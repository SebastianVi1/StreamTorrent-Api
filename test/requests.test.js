import assert from "node:assert/strict";
import { test } from "node:test";
import { startServer } from "./helpers.js";

test("files on the server can't be read", async (t) => {
  const server = await startServer(t);
  const res = await fetch(`${server.api}/stream/${"..%2F".repeat(20)}etc%2Fhosts`);
  assert.equal(res.status, 404);
});
