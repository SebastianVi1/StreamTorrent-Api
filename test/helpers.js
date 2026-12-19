/**
 * Runs the real server against a local seeder, so the tests need no public torrents.
 */

import { spawn } from "node:child_process";
import crypto from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebTorrent from "webtorrent";

const serverFile = fileURLToPath(new URL("../src/server.js", import.meta.url));

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until(check, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for: ${check}`);
    await sleep(50);
  }
}

async function freePort() {
  const server = net.createServer().listen(0);
  await once(server, "listening");
  const { port } = server.address();
  server.close();
  await once(server, "close");
  return port;
}

const makeTempDir = () => fs.mkdtempSync(path.join(os.tmpdir(), "stream-test-"));
const removeDir = (dir) => fs.rmSync(dir, { recursive: true, force: true });

/** Starts the server in an empty directory, with `env` on top of the defaults. */
export async function startServer(t, env = {}) {
  const cwd = makeTempDir();
  const port = await freePort();
  const server = spawn(process.execPath, [serverFile], {
    cwd,
    env: { ...process.env, PORT: port, RATE_LIMIT_MAX_REQUESTS: 1000, ...env },
    stdio: "ignore",
  });
  t.after(async () => {
    if (server.exitCode === null) {
      server.kill("SIGKILL");
      await once(server, "exit");
    }
    removeDir(cwd);
  });

  const api = `http://127.0.0.1:${port}/api`;
  await until(() => fetch(`${api}/ping`).then((res) => res.ok, () => false));

  return {
    cwd,
    api,
    torrentUrl: (magnet) => `${api}/torrent/${encodeURIComponent(magnet)}`,
    stream(magnet, range = "bytes=0-") {
      return fetch(this.torrentUrl(magnet), { headers: { Range: range } });
    },
    status: () => fetch(`${api}/status`).then((res) => res.json()),
  };
}

/** Seeds random data. The magnet points straight at this seeder. */
export async function startSeeder(t, { size = 1024 * 1024, name = "movie.mp4", port, content } = {}) {
  content ??= crypto.randomBytes(size);
  port ??= await freePort();
  const dir = makeTempDir();
  const client = new WebTorrent({ dht: false, tracker: false, lsd: false, utp: false, torrentPort: port });
  const stop = () => new Promise((resolve) => (client.destroyed ? resolve() : client.destroy(resolve)));
  t.after(async () => {
    await stop();
    removeDir(dir);
  });

  const torrent = await new Promise((resolve, reject) => {
    client.on("error", reject);
    client.seed(content, { name, announce: [], path: dir }, resolve);
  });
  const magnet = `magnet:?xt=urn:btih:${torrent.infoHash}&x.pe=127.0.0.1:${port}`;
  return { content, port, magnet, stop };
}
