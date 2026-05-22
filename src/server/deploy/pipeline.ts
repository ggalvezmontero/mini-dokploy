import fs from "fs";
import { eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { db } from "../db";
import { deployments } from "../db/schema";
import { buildTraefikLabels, deploymentUrl } from "../docker/labels";
import {
  buildImage,
  cloneRepo,
  getBuildDir,
  getImageTag,
} from "../docker/build";
import {
  createDeploymentService,
  removeService,
} from "../docker/services";
import { appendLog, clearLogs } from "../logs/manager";

const activeJobs = new Set<string>();

function parseCustomLabels(json?: string | null): Record<string, string> | undefined {
  if (!json?.trim()) return undefined;
  try {
    return JSON.parse(json) as Record<string, string>;
  } catch {
    return undefined;
  }
}

async function updateStatus(
  id: string,
  status: string,
  message?: string,
  extra?: Partial<typeof deployments.$inferInsert>
) {
  await db
    .update(deployments)
    .set({
      status,
      statusMessage: message ?? null,
      updatedAt: new Date(),
      ...extra,
    })
    .where(eq(deployments.id, id));
}

/** Log a line to both the in-memory stream and the DB status message. */
function log(id: string, text: string) {
  appendLog(id, text);
}

export async function runDeployPipeline(deploymentId: string): Promise<void> {
  if (activeJobs.has(deploymentId)) return;
  activeJobs.add(deploymentId);

  try {
    const [row] = await db
      .select()
      .from(deployments)
      .where(eq(deployments.id, deploymentId));

    if (!row) return;

    const serviceName = row.serviceName ?? `deploy-${deploymentId}`;
    const imageTag = getImageTag(deploymentId);
    const buildDir = getBuildDir(deploymentId);

    // ── Step 1: Remove old service on redeploy ────────────────────────────
    if (row.serviceName) {
      log(deploymentId, "── Removing previous service…");
      await updateStatus(deploymentId, "deploying", "Removing previous service…");
      await removeService(serviceName).catch(() => undefined);
    }

    // ── Step 2: Clone ─────────────────────────────────────────────────────
    log(deploymentId, `── Cloning ${row.gitUrl} …`);
    await updateStatus(deploymentId, "building", "Cloning repository…");
    await cloneRepo(row.gitUrl, buildDir);
    log(deploymentId, "✓ Clone complete");

    // ── Step 3: Docker build ──────────────────────────────────────────────
    log(deploymentId, `── Building image ${imageTag} …`);
    await updateStatus(deploymentId, "building", "Building Docker image…");
    await buildImage(buildDir, row.dockerfilePath, imageTag, (line) => {
      log(deploymentId, line);
      // Keep latest build line in status message (truncated)
      void updateStatus(deploymentId, "building", line.slice(0, 200));
    });
    log(deploymentId, "✓ Image built");

    // ── Step 4: Create/update Swarm service ───────────────────────────────
    const customLabels = parseCustomLabels(row.customLabels);
    const labels = buildTraefikLabels(
      deploymentId,
      row.subdomain,
      row.exposedPort,
      customLabels
    );

    log(deploymentId, "── Creating Docker Swarm service…");
    await updateStatus(deploymentId, "deploying", "Creating Docker service…");
    await createDeploymentService(serviceName, imageTag, labels);

    log(deploymentId, `✓ Service live → ${row.url}`);
    await updateStatus(deploymentId, "running", "Deployment is live", {
      serviceName,
      imageTag,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log(deploymentId, `✗ Pipeline failed: ${message}`);
    await updateStatus(deploymentId, "failed", message.slice(0, 500));
  } finally {
    activeJobs.delete(deploymentId);
  }
}

export interface CreateDeploymentInput {
  gitUrl: string;
  dockerfilePath: string;
  exposedPort: number;
  name?: string;
  customLabels?: Record<string, string>;
}

export async function createDeployment(input: CreateDeploymentInput) {
  const id = nanoid(10);
  const subdomain = `app-${id.toLowerCase()}`;
  const serviceName = `deploy-${id}`;
  const url = deploymentUrl(subdomain);

  const record = {
    id,
    name: input.name ?? subdomain,
    gitUrl: input.gitUrl,
    dockerfilePath: input.dockerfilePath,
    exposedPort: input.exposedPort,
    customLabels: input.customLabels
      ? JSON.stringify(input.customLabels)
      : null,
    subdomain,
    url,
    serviceName,
    status: "pending",
    statusMessage: "Queued",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  await db.insert(deployments).values(record);

  // Kick off pipeline asynchronously — HTTP response returns immediately
  clearLogs(id);
  void runDeployPipeline(id);

  return record;
}

export async function redeployDeployment(id: string) {
  const [row] = await db
    .select()
    .from(deployments)
    .where(eq(deployments.id, id));

  if (!row) throw new Error("Deployment not found");

  clearLogs(id);
  await updateStatus(id, "pending", "Redeploy queued");
  void runDeployPipeline(id);

  return row;
}

export async function deleteDeployment(id: string) {
  const [row] = await db
    .select()
    .from(deployments)
    .where(eq(deployments.id, id));

  if (!row) throw new Error("Deployment not found");

  await updateStatus(id, "removing", "Removing service…");

  if (row.serviceName) {
    await removeService(row.serviceName).catch(() => undefined);
  }

  const buildDir = getBuildDir(id);
  if (fs.existsSync(buildDir)) {
    fs.rmSync(buildDir, { recursive: true, force: true });
  }

  await db.delete(deployments).where(eq(deployments.id, id));
}
