import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { WebSocket } from "ws";
import express from "express";
import { DNF_TIME, type MultiplayerSetup } from "@shared/multiplayer";
import { MultiplayerRace } from "../server/multiplayerRace";
import { Limits, registerRoutes } from "../server/routes";
import { closestRival } from "../server/websocket";

const setup: MultiplayerSetup = {
  circuitId: "silverstone", operation: "Addition", raceLength: 20,
  difficultyMode: "locked", lockedDifficulty: "beginner", powerUpsEnabled: true,
};
const sum = (display: string) => display.split("+").reduce((a, n) => a + Number(n), 0);

test("the server sends the same questions, hides answers and ignores duplicates", () => {
  const race = new MultiplayerRace(setup, 0);
  const q = race.view("host", 0).question!;
  assert.deepEqual(q, race.view("guest", 0).question);
  assert.deepEqual(Object.keys(q).sort(), ["display", "id"]);
  assert.equal(race.answer("host", 1, sum(q.display), 800)?.correct, true);
  assert.equal(race.answer("host", 1, sum(q.display), 900), undefined);
  assert.equal(race.answer("host", 2, 1, 900), undefined);
  assert.equal(race.view("host", 1000).mine.sectors.length, 1);
  assert.equal(race.answer("guest", 1, sum(q.display) + 1, 1000)?.correct, false);
  assert.equal(race.view("guest", 1100).mine.mistakes, 1);
  assert.deepEqual(race.view("host", 1600).question, race.view("guest", 1600).question);
});

test("the server controls energy, boost questions, distance and expiry", () => {
  const race = new MultiplayerRace(setup, 0);
  race.power("host", "aero", 10);
  race.power("host", "overtake", 10);
  assert.equal(race.view("host", 10).aero, "off");
  assert.equal(race.view("host", 10).boostMs, 0);
  for (const seat of ["host","guest"] as const) {
    race.answer(seat, 1, sum(race.view(seat, 1).question!.display), 500);
  }
  const normal = race.view("host", 1000).question!;
  race.power("host", "overtake", 1000);
  const harder = race.view("host", 1100).question!;
  assert.notEqual(harder.id, normal.id);
  assert.equal(race.answer("host", normal.id, 0, 1100), undefined);
  race.answer("host", harder.id, sum(harder.display), 1250);
  assert.equal(race.view("host", 1250).mine.sectors.length, 3);
  assert.equal(race.expireBoost("host", 3000), true);
  assert.equal(race.view("host", 3000).energy, 0);
});

test("realism uses retries and penalties, then retires on too many mistakes", () => {
  const race = new MultiplayerRace({ ...setup, raceLength: 52 }, 0);
  const q = race.view("guest", 0).question!;
  for (let i = 1; i <= 27; i++) {
    const result = race.answer("guest", i, sum(q.display) + 1, 1000 * i);
    if (i === 4) assert.equal(result?.penalty, 5000);
    if (i === 5) assert.equal(result?.penalty, 10000);
  }
  const { mine } = race.view("guest", 28000);
  assert.equal(mine.sectors.length, 0);
  assert.equal(mine.finish, DNF_TIME);
});

test("matching chooses the closest band and waits before widening by one level", () => {
  const queue = new Map([["a",{skill:0,since:0}],["b",{skill:1,since:0}],["c",{skill:3,since:0}]]);
  assert.equal(closestRival(queue, "a", 10000), undefined);
  assert.equal(closestRival(queue, "a", 15000), "b");
  assert.equal(closestRival(queue, "c", 30000), undefined);
  queue.set("d", {skill:0,since:16000});
  assert.equal(closestRival(queue, "a", 17000), "d");
});

test("limits reset per key after a minute", () => {
  const limits = new Limits();
  assert.ok(limits.take("key", 1, 0));
  assert.equal(limits.take("key", 1, 50000), false);
  assert.ok(limits.take("other", 1, 50000));
  limits.sweep(60000);
  assert.ok(limits.take("key", 1, 60000));
});

test("local room sessions require an approved origin, bind one socket and reject fabricated progress", async t => {
  const app = express(), server = createServer(app);
  const wss = registerRoutes(server, app);
  t.after(() => {
    for (const ws of Array.from(wss.clients)) ws.terminate();
    wss.close();
    server.close();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const base = "http://127.0.0.1:" + address.port;
  const origin = process.env.MULTIPLAYER_ORIGINS?.split(",")[0] || base;
  const request = (body: unknown, from = origin) => fetch(base + "/api/multiplayer/session", {
    method: "POST", headers: { Origin: from, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const host = { kind: "host", setup };
  assert.equal((await request(host, "https://unrelated.invalid")).status, 403);
  assert.equal((await request({ ...host, name: "driver" })).status, 400);
  assert.equal((await request({ kind: "host", setup: { ...setup, raceLength: 1 } })).status, 400);
  const { ticket } = await (await request(host)).json();
  const open = async () => {
    const ws = new WebSocket(base.replace("http", "ws") + "/ws", { origin });
    await once(ws, "open");
    ws.send(JSON.stringify({ ticket }));
    return { ws, event: JSON.parse(String((await once(ws, "message"))[0])) };
  };
  const first = await open();
  assert.match(first.event.code, /^[A-Z0-9]{6}$/);
  assert.equal(first.event.seat, "host");
  assert.equal((await open()).event.fatal, true);
  first.ws.send(JSON.stringify({ type: "progress_update", progress: 20 }));
  assert.equal(JSON.parse(String((await once(first.ws, "message"))[0])).fatal, true);
});
