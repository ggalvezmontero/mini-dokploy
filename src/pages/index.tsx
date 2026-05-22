import Head from "next/head";
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";
import { trpc } from "@/utils/trpc";

// ── Status badge ──────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  return <span className={`status status-${status}`}>{status}</span>;
}

// ── Live log panel (SSE) ──────────────────────────────────────────────────────

interface LogEntry {
  ts?: number;
  text?: string;
  done?: boolean;
}

function LogPanel({
  deploymentId,
  onClose,
}: {
  deploymentId: string;
  onClose: () => void;
}) {
  const [lines, setLines] = useState<LogEntry[]>([]);
  const [streaming, setStreaming] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLines([]);
    setStreaming(true);

    const es = new EventSource(`/api/logs/${deploymentId}`);

    es.onmessage = (evt: MessageEvent<string>) => {
      try {
        const entry = JSON.parse(evt.data) as LogEntry;
        if (entry.done) {
          setStreaming(false);
          es.close();
          return;
        }
        setLines((prev) => [...prev, entry]);
      } catch {
        /* ignore malformed */
      }
    };

    es.onerror = () => {
      setStreaming(false);
      es.close();
    };

    return () => es.close();
  }, [deploymentId]);

  // Auto-scroll to bottom on new lines
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [lines]);

  function fmt(ts?: number) {
    if (!ts) return "";
    return new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  return (
    <tr>
      <td colSpan={5} style={{ padding: 0 }}>
        <div className="log-panel">
          <div className="log-panel-header">
            <span className="muted" style={{ fontSize: "0.72rem" }}>
              {streaming ? (
                <span style={{ color: "var(--warning)" }}>● streaming…</span>
              ) : (
                <span style={{ color: "var(--muted)" }}>— done —</span>
              )}
            </span>
            <button
              className="btn"
              style={{ padding: "0.15rem 0.55rem", fontSize: "0.75rem" }}
              onClick={onClose}
            >
              ✕ Close
            </button>
          </div>
          <div className="log-body">
            {lines.length === 0 && streaming && (
              <span className="muted">Waiting for logs…</span>
            )}
            {lines.length === 0 && !streaming && (
              <span className="muted">No logs recorded for this deployment.</span>
            )}
            {lines.map((l, i) => (
              <div key={i} className="log-line">
                <span className="log-ts">{fmt(l.ts)}</span>
                <span>{l.text}</span>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        </div>
      </td>
    </tr>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function HomePage() {
  const {
    data: deployments,
    isLoading,
    refetch,
  } = trpc.list.useQuery(undefined, { refetchInterval: 3000 });

  const redeploy = trpc.redeploy.useMutation({ onSuccess: () => refetch() });
  const remove = trpc.remove.useMutation({ onSuccess: () => refetch() });

  // ID of the deployment whose log panel is open (null = none)
  const [openLogId, setOpenLogId] = useState<string | null>(null);

  function toggleLog(id: string) {
    setOpenLogId((prev) => (prev === id ? null : id));
  }

  return (
    <>
      <Head>
        <title>Mini-Dokploy</title>
      </Head>
      <div className="container">
        <header className="header">
          <div>
            <h1>Mini-Dokploy</h1>
            <p className="muted">
              Deploy Git repos as Docker Swarm services behind Traefik
            </p>
          </div>
          <Link href="/deploy" className="btn btn-primary">
            + New deployment
          </Link>
        </header>

        <section className="card">
          {isLoading && <p className="muted">Loading deployments…</p>}

          {!isLoading && (!deployments || deployments.length === 0) && (
            <p className="muted">
              No deployments yet.{" "}
              <Link href="/deploy" style={{ color: "var(--accent)" }}>
                Create one →
              </Link>
            </p>
          )}

          {deployments && deployments.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Status</th>
                  <th>URL</th>
                  <th>Repo</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {deployments.map((d) => (
                  <React.Fragment key={d.id}>
                    <tr>
                      <td>
                        <strong>{d.name}</strong>
                        <br />
                        <span
                          className="muted"
                          style={{ fontSize: "0.72rem", fontFamily: "monospace" }}
                        >
                          {d.id}
                        </span>
                      </td>

                      <td>
                        <StatusBadge status={d.status} />
                        {d.statusMessage && (
                          <div
                            className="muted"
                            title={d.statusMessage}
                            style={{
                              fontSize: "0.72rem",
                              marginTop: "0.25rem",
                              maxWidth: "200px",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {d.statusMessage}
                          </div>
                        )}
                      </td>

                      <td>
                        {d.status === "running" ? (
                          <a href={d.url} target="_blank" rel="noreferrer">
                            {d.url}
                          </a>
                        ) : (
                          <span className="muted">{d.url}</span>
                        )}
                      </td>

                      <td>
                        <span
                          className="muted"
                          style={{ fontSize: "0.8rem", wordBreak: "break-all" }}
                        >
                          {d.gitUrl}
                          <br />
                          <span style={{ fontFamily: "monospace" }}>
                            {d.dockerfilePath}
                          </span>{" "}
                          · port {d.exposedPort}
                        </span>
                      </td>

                      <td>
                        <div className="actions">
                          <button
                            className={`btn${openLogId === d.id ? " btn-active" : ""}`}
                            onClick={() => toggleLog(d.id)}
                            title="View build & deploy logs"
                          >
                            Logs
                          </button>
                          <button
                            className="btn"
                            disabled={redeploy.isPending}
                            onClick={() => {
                              // Open logs automatically when re-deploying
                              setOpenLogId(d.id);
                              redeploy.mutate({ id: d.id });
                            }}
                          >
                            Redeploy
                          </button>
                          <button
                            className="btn btn-danger"
                            disabled={remove.isPending}
                            onClick={() => {
                              if (confirm(`Remove deployment "${d.name}"?`)) {
                                if (openLogId === d.id) setOpenLogId(null);
                                remove.mutate({ id: d.id });
                              }
                            }}
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>

                    {openLogId === d.id && (
                      <LogPanel
                        deploymentId={d.id}
                        onClose={() => setOpenLogId(null)}
                      />
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
