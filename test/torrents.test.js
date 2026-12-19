import assert from "node:assert/strict";
import { test } from "node:test";
import { startSeeder, startServer } from "./helpers.js";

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
