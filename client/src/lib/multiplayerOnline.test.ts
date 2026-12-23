import assert from "node:assert/strict";
import { test } from "node:test";
import { roomEndpoints, startingBand } from "./multiplayerOnline";

test("web and bundled iOS clients use the configured service over HTTPS and WSS", () => {
  for (const origin of ["capacitor://localhost", "https://example.org"]) {
    assert.deepEqual(roomEndpoints("https://rooms.example.org/", origin), {
      http: "https://rooms.example.org/api/multiplayer", ws: "wss://rooms.example.org/ws",
    });
    assert.equal(roomEndpoints("http://rooms.example.org", origin), null);
  }
  assert.equal(roomEndpoints(undefined, "capacitor://localhost"), null);
  assert.equal(roomEndpoints("", "http://192.168.0.2:8081")?.ws, "ws://192.168.0.2:8081/ws");
});

test("only addition facts seed the starting band for new rivals", () => {
  const quick = { seen: 12, correct: 12, ewmaMs: 1200, bestMs: 1000, lastMs: 1200, lastAt: 500 };
  assert.equal(startingBand({}), 0);
  assert.equal(startingBand({ "4x4": quick }), 0);
  assert.equal(startingBand({ "4+4": quick }), 3);
  assert.equal(startingBand({ "4+4": { ...quick, correct: 6 } }), 0);
});
