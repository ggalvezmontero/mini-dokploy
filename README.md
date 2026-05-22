# Mini-Dokploy

**Summary:** A small control panel you run on your own machine. Paste a Git URL and Dockerfile path, and it clones the repo, builds an image, starts a **Docker Swarm service**, and puts the app behind **Traefik** at something like `http://app-abc123.127.0.0.1.sslip.io`. No cloud, no K8s — meant for local demos and learning.

**Stack:** TypeScript, Next.js (Pages Router), tRPC, SQLite + Drizzle, Docker Swarm + Traefik v3.

> **Heads up:** The app talks to the Docker socket. Treat it like root access on your host. Fine on localhost; do not expose it to the internet without auth and hardening.

---

## Quick start

**You need:** Docker with Swarm, macOS or Linux, ports **80** and **8080** free.

```bash
git clone <your-repo-url>
cd mini-dokploy
chmod +x start.sh
./start.sh
```

| | URL |
|---|---|
| App UI | http://dokploy.127.0.0.1.sslip.io |
| Traefik dashboard | http://127.0.0.1:8080/dashboard/ |

**Smoke test:** **+ New deployment** → Git URL `https://github.com/traefik/whoami.git`, Dockerfile `Dockerfile`, port `80` → **Deploy** → open **Logs**, then the app URL when status is **running**.

**Remove the stack:**

```bash
docker stack rm mini-dokploy
```

---

## Local dev (UI only)

Full deploys need the socket and overlay network from `./start.sh`. For front-end / API work:

```bash
npm install
npm run dev   # http://localhost:3000
```

---

## How it works

```
Browser → dokploy.*.sslip.io → Traefik :80 → mini-dokploy :3000
                                      │
                    docker.sock       │  clone → docker build → service create
                                      ▼
              user app on overlay network mini-dokploy_traefik-public
              Traefik routes Host(`app-<id>.*.sslip.io`) → container port
```

**Pieces**

- **UI / API** — Next.js + tRPC: create, list, redeploy, remove.
- **State** — SQLite (Drizzle): deployment id, status, subdomain, service name.
- **Deploy** — `simple-git` (shallow clone) → `docker build` (CLI, streamed logs) → `dockerode` `createService` on the Traefik overlay.
- **Routing** — Traefik Swarm provider; labels on the **service** (not only the container spec).
- **DNS** — [sslip.io](https://sslip.io) so `*.127.0.0.1.sslip.io` resolves to localhost without editing `/etc/hosts`.
- **Logs** — In-memory buffer + SSE (`GET /api/logs/:id`); UI replays history then streams new lines.

**One deployment**

1. Row created (`pending`), subdomain `app-<id>`.
2. Pipeline runs in the background (HTTP returns right away).
3. Clone into `/app/builds/<id>`, build `mini-dokploy/<id>:latest`.
4. Create Swarm service with Traefik labels (+ optional custom labels).
5. Status → `running` or `failed`.

Redeploy removes the old service and runs clone → build → create again. Remove deletes the service, build folder, and DB row.

---

## Tradeoffs (honest)

- **Swarm on one node** — Fits “Docker services” + Traefik; heavier than Compose-only.
- **dockerode + `docker build` CLI** — API for services, CLI for build logs; two ways to talk to Docker.
- **In-process jobs** — No Redis; restart kills in-flight deploys; one replica only.
- **SQLite, `CREATE TABLE IF NOT EXISTS`** — Simple; not HA; schema changes are manual.
- **Logs in memory** — Cheap; gone after restart; capped at 2000 lines per deploy.
- **Socket on the app container** — Convenient; any deployment can run arbitrary containers on the host.
- **`sslip.io`** — Needs DNS; some networks block it.

---

## Possible next steps

- Auth (e.g. BetterAuth) and per-user deployments
- Persist logs in the DB
- Wait for `docker service ps` Running before marking **running**
- Rollback to previous image tag
- Private repos (deploy keys / tokens)
- Build in DinD so untrusted Dockerfiles don’t use the host socket
- CPU / memory limits on services

---

## How AI was used on this project

This repo was built for a short take-home scope. AI sped up boilerplate; anything that could break production networking or security was checked by hand.

**Where AI helped**

- First pass on scaffolding: tRPC router, Drizzle schema, Next pages, base `Dockerfile`, `docker-stack.yml`, `start.sh`.
- SSE log endpoint and `LogPanel` wiring after the flow was sketched (replay buffer → subscribe → UI).
- README drafts (this file was rewritten again manually for tone and length).

**Where I did the real work**

- **Traefik + Swarm** — Read Traefik docs and matched overlay name to `--providers.swarm.network`, manager placement, and **service-level** labels. Easy to get wrong: labels only on `ContainerSpec` won’t route in Swarm mode.
- **`docker build -f`** — Found during review: path must be absolute when process CWD ≠ build context (`path.resolve(contextDir, dockerfilePath)` in `src/server/docker/build.ts`).
- **Security** — Documented socket risk, arbitrary Git URLs, and untrusted Dockerfiles instead of hiding them behind “demo only” wording.
- **Tradeoffs and roadmap** — My calls on what to ship vs defer.

**What I did not do**

- Let the model “explain” Swarm networking without verifying against docs and a real `./start.sh` deploy.
- Ship generated Traefik/Docker config without running the whoami sample end-to-end.

**Rule of thumb:** AI for repetitive structure; human for integration points (Traefik labels, network names, socket, build paths) and for anything that runs on the host.

---

## License

MIT
