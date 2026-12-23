import express, { type Express, type Request, type Response, type NextFunction } from "express";
import { randomBytes } from "node:crypto";
import type { Server, IncomingMessage } from "node:http";
import { z } from "zod";
import { CODE_CHARS, CODE_LENGTH, type Entry } from "@shared/multiplayer";
import { setupSchema } from "./setupSchema";
import { setupWebSocket } from "./websocket";

const entrySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("host"), setup: setupSchema }).strict(),
  z.object({ kind: z.literal("join"), code: z.string().length(CODE_LENGTH)
    .refine(code => [...code].every(c => CODE_CHARS.includes(c))) }).strict(),
  z.object({ kind: z.literal("find"), skill: z.number().int().min(0).max(4) }).strict(),
]);

export class Limits {
  private buckets = new Map<string, { until: number; count: number }>();
  take(key: string, limit: number, now = Date.now()) {
    let bucket = this.buckets.get(key);
    if (!bucket || now >= bucket.until) {
      if (!bucket && this.buckets.size >= 10_000) return false;
      bucket = { until: now + 60_000, count: 0 };
      this.buckets.set(key, bucket);
    }
    return ++bucket.count <= limit;
  }
  sweep(now: number) {
    for (const [key, bucket] of this.buckets) if (now >= bucket.until) this.buckets.delete(key);
  }
}

export function registerRoutes(server: Server, app: Express) {
  const origins = new Set((process.env.MULTIPLAYER_ORIGINS ?? "").split(",").map(v => v.trim()).filter(Boolean));
  const matching = process.env.MULTIPLAYER_MATCHMAKING === "true" ||
    (process.env.NODE_ENV === "development" && process.env.MULTIPLAYER_MATCHMAKING !== "false");
  const limits = new Limits();
  const tickets = new Map<string, { entry: Entry; until: number; origin: string }>();

  function allowed(req: IncomingMessage) {
    const origin = req.headers.origin;
    if (!origin || origin === "null") return false;
    if (origins.size) return origins.has(origin);
    return origin === "https://" + req.headers.host || origin === "http://" + req.headers.host;
  }
  function address(req: IncomingMessage) {
    const forwarded = process.env.RENDER === "true" && req.headers["x-forwarded-for"];
    return (typeof forwarded === "string" && forwarded.split(",").at(-1)?.trim()) || req.socket.remoteAddress || "unknown";
  }

  app.get("/healthz", (_req, res) => res.json({ ok: true }));
  app.use("/api/multiplayer", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.vary("Origin");
    if (req.headers.origin || req.method !== "GET") {
      if (!allowed(req)) return res.sendStatus(403);
      res.set("Access-Control-Allow-Origin", req.headers.origin!);
      res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.set("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    if (!limits.take("http:" + address(req), 120)) return res.sendStatus(429);
    next();
  });
  app.get("/api/multiplayer", (_req, res) => res.json({ version: 2, matching }));
  app.post("/api/multiplayer/session", express.json({ limit: "2kb" }), (req, res) => {
    const parsed = entrySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Check the room code or race setup." });
    if (parsed.data.kind === "find" && !matching) return res.sendStatus(403);
    if (!limits.take("entries:" + address(req), 30) || tickets.size >= 2000) return res.sendStatus(429);
    const ticket = randomBytes(32).toString("base64url");
    tickets.set(ticket, { entry: parsed.data, origin: req.headers.origin!, until: Date.now() + 30_000 });
    res.json({ ticket });
  });
  app.use("/api", (_req, res) => res.sendStatus(404));
  app.use("/api", (_err: unknown, _req: Request, res: Response, _next: NextFunction) => res.sendStatus(400));

  const cleanup = setInterval(() => {
    const now = Date.now();
    limits.sweep(now);
    for (const [key, t] of tickets) if (t.until <= now) tickets.delete(key);
  }, 15_000);
  cleanup.unref();
  server.once("close", () => clearInterval(cleanup));

  return setupWebSocket(server, req => allowed(req) && limits.take("socket:" + address(req), 60),
    (key, origin) => {
      const ticket = tickets.get(key);
      if (!ticket || ticket.origin !== origin || ticket.until <= Date.now()) return;
      tickets.delete(key);
      return ticket.entry;
    });
}
