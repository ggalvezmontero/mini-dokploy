import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import simpleGit from "simple-git";
import { config } from "../config";

export async function cloneRepo(gitUrl: string, targetDir: string): Promise<void> {
  if (fs.existsSync(targetDir)) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  fs.mkdirSync(targetDir, { recursive: true });
  await simpleGit().clone(gitUrl, targetDir, ["--depth", "1"]);
}

export async function buildImage(
  contextDir: string,
  dockerfilePath: string,
  imageTag: string,
  onLog?: (line: string) => void
): Promise<void> {
  const dockerfile = path.join(contextDir, dockerfilePath);

  if (!fs.existsSync(dockerfile)) {
    throw new Error(`Dockerfile not found at ${dockerfilePath}`);
  }

  // Resolve dockerfile to an absolute path so Docker CLI finds it
  // regardless of the process CWD.  The user supplies dockerfilePath as a
  // repo-root-relative path (e.g. "Dockerfile" or "apps/web/Dockerfile").
  const absoluteDockerfile = path.resolve(contextDir, dockerfilePath);

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(
      "docker",
      ["build", "-f", absoluteDockerfile, "-t", imageTag, contextDir],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    const handleChunk = (chunk: Buffer) => {
      const text = chunk.toString();
      for (const line of text.split("\n")) {
        const trimmed = line.trim();
        if (trimmed) onLog?.(trimmed);
      }
    };

    proc.stdout.on("data", handleChunk);
    proc.stderr.on("data", handleChunk);

    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`docker build exited with code ${code}`));
    });

    proc.on("error", (err) => reject(err));
  });
}

export function getBuildDir(deploymentId: string): string {
  const dir = path.join(config.buildsDir, deploymentId);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

export function getImageTag(deploymentId: string): string {
  // Docker image names must be lowercase
  return `${config.imagePrefix}/${deploymentId.toLowerCase()}:latest`;
}
