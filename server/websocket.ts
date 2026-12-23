import { randomInt } from "node:crypto";
import type { Server, IncomingMessage } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { z } from "zod";
import { CODE_CHARS, CODE_LENGTH, ROOM_PING_MS, ROOM_TIMEOUT_MS, MATCH_WAIT_MS,
  type Entry, type MultiplayerEvent, type MultiplayerSetup, type Seat, type RaceState } from "@shared/multiplayer";
import { DIFFICULTY_LEVELS } from "@shared/mathEngine";
import { RACE_LENGTH } from "@shared/raceRules";
import { setupSchema } from "./setupSchema";
import { MultiplayerRace, other } from "./multiplayerRace";

const actionSchema = z.union([
  z.object({ type: z.literal("setup"), setup: setupSchema }).strict(),
  z.object({ type: z.literal("ready"), ready: z.boolean() }).strict(),
  z.object({ type: z.enum(["start", "again", "aero", "overtake", "pong"]) }).strict(),
  z.object({ type: z.literal("answer"), id: z.number().int().positive(), value: z.number().int().min(0).max(999999999) }).strict(),
]);

type Peer = {
  ws: WebSocket;
  name: string;
  seat: Seat;
  room?: Room;
  seen: number;
  again: boolean;
};
type Slot = { skill: number; since: number };
interface Room {
  code: string | null;
  setup: MultiplayerSetup;
  host: Peer;
  guest?: Peer;
  ready: boolean;
  touched: number;
  race?: MultiplayerRace;
  lit: number;
}
const aliases = ["Comet", "Otter", "Panda", "Orca", "Falcon", "Tiger", "Lynx", "Koala", "Rocket", "Eagle", "Fox", "Badger"];
function alias() {
  return aliases[randomInt(aliases.length)] + " " + randomInt(10, 100);
}

export function closestRival<T>(queue: Map<T, Slot>, player: T, now: number) {
  const slot = queue.get(player)!;
  let best: T | undefined;
  let distance = Infinity;
  for (const [candidate, rival] of queue) {
    if (candidate === player) continue;
    const gap = Math.abs(slot.skill - rival.skill);
    if (gap > 1 || (gap && now - Math.min(slot.since, rival.since) < 15_000)) continue;
    if (gap < distance) { best = candidate; distance = gap; }
  }
  return best;
}

function send(p: Peer, event: MultiplayerEvent) {
  if (p.ws.readyState === WebSocket.OPEN) p.ws.send(JSON.stringify(event));
}
function error(p: Peer, message: string, fatal = false) {
  send(p, { type: "error", message, fatal });
  if (fatal) p.ws.close(1008);
}
function peers(room: Room) {
  return room.guest ? [room.host, room.guest] : [room.host];
}
function lobby(room: Room) {
  for (const p of peers(room)) {
    const rival = room[other(p.seat)];
    send(p, { type: "room", seat: p.seat, name: p.name, code: room.code, setup: room.setup,
      ready: room.ready, active: !!room.race, again: p.again, rival: rival?.name ?? "",
      rivalLeft: !!rival && rival.ws.readyState !== WebSocket.OPEN });
  }
}
function syncRace(room: Room, now: number, actor?: Peer, grade?: RaceState["grade"]) {
  if (!room.race || room.lit) return;
  for (const p of peers(room)) {
    const state = room.race.view(p.seat, now);
    if (p === actor) state.grade = grade;
    send(p, state);
  }
}
function start(room: Room, now: number) {
  room.lit = 1;
  room.race = new MultiplayerRace(room.setup, now + 5000);
  for (const p of peers(room)) {
    p.again = false;
    send(p, { type: "lights", lit: 1 });
  }
}

export function setupWebSocket(server: Server, allow: (req: IncomingMessage) => boolean,
  consume: (ticket: string, origin: string) => Entry | undefined) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
  const rooms = new Set<Room>();
  const codes = new Map<string, Room>();
  const queue = new Map<Peer, Slot>();

  function forget(room: Room) {
    rooms.delete(room);
    if (room.code) codes.delete(room.code);
  }

  function pair(now: number) {
    for (const [host, slot] of queue) {
      const guest = closestRival(queue, host, now);
      if (!guest) continue;
      const band = Math.min(slot.skill, queue.get(guest)!.skill);
      queue.delete(host);
      queue.delete(guest);
      const room: Room = { host, guest, code: null, ready: true, touched: now, lit: 0, setup: {
        circuitId: "silverstone", operation: "Addition", difficultyMode: "locked",
        lockedDifficulty: DIFFICULTY_LEVELS[band], raceLength: RACE_LENGTH, powerUpsEnabled: false,
      }};
      rooms.add(room);
      host.room = guest.room = room;
      guest.seat = "guest";
      if (guest.name === host.name) guest.name = "Swift 01";
      lobby(room);
      start(room, now);
    }
  }

  function enter(p: Peer, entry: Entry, now: number) {
    if (entry.kind === "find") {
      queue.set(p, { skill: entry.skill, since: now });
      send(p, { type: "queued" });
      pair(now);
      return;
    }
    if (entry.kind === "host") {
      let code: string;
      do {
        code = Array.from({ length: CODE_LENGTH }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join("");
      } while (codes.has(code));
      p.room = { host: p, setup: entry.setup, code, touched: now, ready: false, lit: 0 };
      rooms.add(p.room);
      codes.set(code, p.room);
    } else {
      const room = codes.get(entry.code);
      if (!room || room.guest || room.race || room.host.ws.readyState !== WebSocket.OPEN) {
        return error(p, "Room unavailable. Check the code or ask for a new one.", true);
      }
      room.guest = p;
      room.touched = now;
      p.room = room;
      p.seat = "guest";
      if (p.name === room.host.name) p.name = "Swift 01";
    }
    lobby(p.room);
  }

  function act(p: Peer, data: unknown, now: number) {
    const parsed = actionSchema.safeParse(data);
    if (!parsed.success) return error(p, "Unsupported race action.", true);
    const message = parsed.data;
    const room = p.room;
    if (message.type === "pong" || !room) return;
    const rival = room[other(p.seat)];
    const both = rival?.ws.readyState === WebSocket.OPEN;
    const host = p.seat === "host";
    room.touched = now;
    if (room.race) {
      if (room.race.result) {
        if (message.type !== "again" || !both) return;
        p.again = true;
        if (rival.again) {
          room.race = undefined;
          room.ready = false;
          for (const driver of peers(room)) driver.again = false;
          lobby(room);
          if (!room.code) start(room, now);
        } else lobby(room);
        return;
      }
      if (room.lit) return;
      if (message.type === "answer") {
        const grade = room.race.answer(p.seat, message.id, message.value, now);
        if (grade) syncRace(room, now, p, grade);
        else send(p, { ...room.race.view(p.seat, now), acknowledged: true });
      } else if (message.type === "overtake" || message.type === "aero") {
        room.race.power(p.seat, message.type, now);
        send(p, room.race.view(p.seat, now));
      }
      return;
    }
    if (message.type === "setup" && host) {
      room.setup = message.setup;
      room.ready = false;
    } else if (message.type === "ready" && !host && both) {
      room.ready = message.ready;
    } else if (message.type === "start" && host && both && room.ready) {
      start(room, now);
      return;
    } else return error(p, "Check that both drivers are ready.");
    lobby(room);
  }

  const tick = setInterval(() => {
    const now = Date.now();
    for (const [p, slot] of queue) {
      if (now - slot.since >= MATCH_WAIT_MS || p.ws.readyState !== WebSocket.OPEN) {
        queue.delete(p);
        error(p, "No rival available yet. Try again or host a race.", true);
      }
    }
    if (queue.size > 1) pair(now);
    for (const room of rooms) {
      if (now - room.touched > (room.race && !room.race.result ? 30 : 10) * 60_000) {
        forget(room);
        for (const p of peers(room)) error(p, "This room expired. Create a new one to race.", true);
        continue;
      }
      if (!room.race || room.race.result) continue;
      if (room.lit) {
        const lit = now >= room.race.start ? 0 : 6 - Math.ceil((room.race.start - now) / 1000);
        if (lit === room.lit) continue;
        room.lit = lit;
        if (lit) for (const p of peers(room)) send(p, { type: "lights", lit });
        else syncRace(room, now);
      } else {
        for (const p of peers(room)) {
          if (room.race.expireBoost(p.seat, now)) send(p, room.race.view(p.seat, now));
        }
      }
    }
  }, 100);
  tick.unref();
  server.once("close", () => clearInterval(tick));

  server.on("upgrade", (req, socket, head) => {
    if (req.url !== "/ws") {
      if (process.env.NODE_ENV === "production") socket.destroy();
      return;
    }
    if (!allow(req) || wss.clients.size >= 1000) return socket.destroy();
    wss.handleUpgrade(req, socket, head, ws => wss.emit("connection", ws, req));
  });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    const p: Peer = { ws, name: alias(), seat: "host", seen: Date.now(), again: false };
    let authenticated = false;
    let count = 0, since = Date.now();
    const heartbeat = setInterval(() => {
      if (!authenticated || Date.now() - p.seen >= ROOM_TIMEOUT_MS) return ws.terminate();
      send(p, { type: "ping" });
    }, ROOM_PING_MS);
    ws.on("error", () => ws.terminate());
    ws.on("message", (raw, binary) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const now = Date.now();
      if (now - since >= 1000) { count = 0; since = now; }
      if (binary || ++count > 12) return ws.close(1008);
      let data;
      try { data = JSON.parse(raw.toString()); } catch { return ws.close(1008); }
      p.seen = now;
      if (!authenticated) {
        const entry = typeof data?.ticket === "string" && consume(data.ticket, req.headers.origin!);
        if (!entry) return error(p, "This session expired. Please try again.", true);
        authenticated = true;
        enter(p, entry, now);
      } else act(p, data, now);
    });
    ws.on("close", () => {
      clearInterval(heartbeat);
      queue.delete(p);
      const room = p.room;
      if (!room || !rooms.has(room)) return;
      const rival = room[other(p.seat)];
      if (!rival || rival.ws.readyState !== WebSocket.OPEN) return forget(room);
      room.ready = false;
      const active = room.race && !room.race.result;
      if (active) room.race!.retire(p.seat);
      lobby(room);
      if (active) syncRace(room, Date.now());
    });
  });
  return wss;
}
