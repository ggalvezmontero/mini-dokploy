/**
 * In-memory log manager for build/deploy pipelines.
 *
 * Each deployment gets a ring-buffered log (capped at MAX_LINES so a
 * runaway build can't exhaust heap).  Subscribers receive every new line
 * via an EventEmitter, so the SSE endpoint can stream them in real time
 * and replay the history to late-joining clients.
 */

import { EventEmitter } from "events";

const MAX_LINES = 2000;

interface LogEntry {
  ts: number;   // Unix ms
  text: string;
}

// Singleton emitter shared across the process lifetime.
const emitter = new EventEmitter();
emitter.setMaxListeners(200); // Allow many concurrent SSE clients

const store = new Map<string, LogEntry[]>();

function eventKey(deploymentId: string) {
  return `log:${deploymentId}`;
}

/** Append a log line for a deployment and broadcast it to subscribers. */
export function appendLog(deploymentId: string, text: string): void {
  if (!store.has(deploymentId)) {
    store.set(deploymentId, []);
  }
  const lines = store.get(deploymentId)!;
  const entry: LogEntry = { ts: Date.now(), text };

  // Ring-buffer: drop oldest line when over cap
  if (lines.length >= MAX_LINES) {
    lines.shift();
  }
  lines.push(entry);

  emitter.emit(eventKey(deploymentId), entry);
}

/** Return all buffered log entries for a deployment (may be empty). */
export function getLogs(deploymentId: string): LogEntry[] {
  return store.get(deploymentId) ?? [];
}

/** Clear buffered logs for a deployment (called at redeploy start). */
export function clearLogs(deploymentId: string): void {
  store.delete(deploymentId);
}

/**
 * Subscribe to new log lines for a deployment.
 * Returns an unsubscribe function — call it when the SSE connection closes.
 */
export function subscribeToLogs(
  deploymentId: string,
  callback: (entry: LogEntry) => void
): () => void {
  const key = eventKey(deploymentId);
  emitter.on(key, callback);
  return () => emitter.off(key, callback);
}
