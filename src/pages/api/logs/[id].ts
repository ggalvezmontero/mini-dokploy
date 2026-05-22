/**
 * GET /api/logs/:id
 *
 * Server-Sent Events endpoint that streams build/deploy logs.
 * Protocol:
 *   - On connect: replays all buffered lines, then subscribes to new ones.
 *   - Each event:  data: {"ts":<ms>,"text":"<line>"}\n\n
 *   - On done:     data: {"done":true}\n\n
 *
 * The client can tell the build is finished by watching for the "done"
 * event or by noting that the deployment status changed to running/failed.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getLogs, subscribeToLogs } from "@/server/logs/manager";

export const config = { api: { bodyParser: false } };

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET") {
    res.status(405).end();
    return;
  }

  const { id } = req.query;
  if (typeof id !== "string" || !id) {
    res.status(400).json({ error: "Missing deployment id" });
    return;
  }

  // SSE headers
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // disable nginx/proxy buffering
  res.flushHeaders();

  function send(payload: object) {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    // Flush for proxies that buffer
    if (typeof (res as unknown as { flush?: () => void }).flush === "function") {
      (res as unknown as { flush: () => void }).flush();
    }
  }

  // 1. Replay history
  const history = getLogs(id);
  for (const entry of history) {
    send(entry);
  }

  // 2. Stream new lines
  const unsub = subscribeToLogs(id, (entry) => {
    send(entry);
  });

  // Keep-alive ping every 15 s so the connection doesn't time out
  const ping = setInterval(() => {
    res.write(": ping\n\n");
  }, 15_000);

  req.on("close", () => {
    clearInterval(ping);
    unsub();
  });
}
