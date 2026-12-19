import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { startSeeder, startServer, until } from "./helpers.js";

test("simultaneous requests share a torrent that is still loading", async (t) => {
  const { magnet } = await startSeeder(t);
  const server = await startServer(t);
  const responses = await Promise.all([
    server.stream(magnet),
    server.stream(magnet, "bytes=1000-"),
    fetch(`${server.torrentUrl(magnet)}/info`),
  ]);
  assert.deepEqual(responses.map((res) => res.status), [206, 206, 200]);
  assert.equal((await server.status()).totalTorrents, 1);
});

test("a torrent that timed out can be tried again", async (t) => {
  const seeder = await startSeeder(t);
  await seeder.stop();
  const server = await startServer(t, { TORRENT_START_TIMEOUT_MS: 1000 });
  assert.equal((await server.stream(seeder.magnet)).status, 500);

  await startSeeder(t, { content: seeder.content, port: seeder.port });
  assert.equal((await server.stream(seeder.magnet)).status, 206);
});

test("removing a torrent only deletes files in downloads/", async (t) => {
  const { magnet } = await startSeeder(t, { name: "../keep" });
  const server = await startServer(t, {
    TORRENT_TIMEOUT_MS: 300,
    CLEANUP_INTERVAL_MS: 100,
    FILE_CLEANUP_DELAY_MS: 100,
  });
  const keep = path.join(server.cwd, "keep");
  const downloads = path.join(server.cwd, "downloads");
  fs.mkdirSync(keep);

  const res = await server.stream(magnet);
  assert.equal(res.status, 206);
  await res.arrayBuffer();
  await until(async () => (await server.status()).totalTorrents === 0);
  await until(() => fs.readdirSync(downloads).length === 0);
  assert.ok(fs.existsSync(keep));
});
