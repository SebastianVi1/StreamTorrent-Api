import assert from "node:assert/strict";
import { once } from "node:events";
import http from "node:http";
import { buffer } from "node:stream/consumers";
import { test } from "node:test";
import { startSeeder, startServer } from "./helpers.js";

test("files on the server can't be read", async (t) => {
  const server = await startServer(t);
  const res = await fetch(`${server.api}/stream/${"..%2F".repeat(20)}etc%2Fhosts`);
  assert.equal(res.status, 404);
});

test("a title with a percent sign can be streamed", async (t) => {
  const { magnet } = await startSeeder(t);
  const server = await startServer(t);
  const res = await server.stream(`${magnet}&dn=${encodeURIComponent("100% Wolf")}`);
  assert.equal(res.status, 206);
});

test("a suffix range returns the end of the file", async (t) => {
  const { magnet, content } = await startSeeder(t);
  const server = await startServer(t);
  const res = await server.stream(magnet, "bytes=-500");
  const size = content.length;
  assert.equal(res.status, 206);
  assert.equal(res.headers.get("content-range"), `bytes ${size - 500}-${size - 1}/${size}`);
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), content.subarray(-500));
});

test("the first byte can be requested on its own", async (t) => {
  const { magnet, content } = await startSeeder(t);
  const server = await startServer(t);

  // fetch() ignores surplus bytes; this client reports them as an error
  const options = { headers: { Range: "bytes=0-0" }, agent: false };
  const [res] = await once(http.get(server.torrentUrl(magnet), options), "response");
  const body = await buffer(res);
  assert.equal(res.headers["content-length"], "1");
  assert.deepEqual(body, content.subarray(0, 1));
});

test("a rejected request doesn't count as a connection", async (t) => {
  const { magnet } = await startSeeder(t);
  const server = await startServer(t);
  const res = await server.stream(magnet, "bytes=999999999-");
  assert.equal(res.status, 416);
  assert.equal((await server.status()).totalConnections, 0);
});

test("an invalid magnet link is a bad request", async (t) => {
  const server = await startServer(t);
  assert.equal((await server.stream("not a magnet link")).status, 400);
});
