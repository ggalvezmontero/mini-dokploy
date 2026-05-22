import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { trpc } from "@/utils/trpc";

type LabelRow = { key: string; value: string };

export default function DeployPage() {
  const router = useRouter();
  const [gitUrl, setGitUrl] = useState("https://github.com/traefik/whoami.git");
  const [dockerfilePath, setDockerfilePath] = useState("Dockerfile");
  const [exposedPort, setExposedPort] = useState(80);
  const [name, setName] = useState("");
  const [labels, setLabels] = useState<LabelRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const create = trpc.create.useMutation({
    onSuccess: () => router.push("/"),
    onError: (err) => setError(err.message),
  });

  function addLabelRow() {
    setLabels((prev) => [...prev, { key: "", value: "" }]);
  }

  function updateLabel(index: number, field: "key" | "value", value: string) {
    setLabels((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    );
  }

  function removeLabel(index: number) {
    setLabels((prev) => prev.filter((_, i) => i !== index));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const customLabels = labels
      .filter((l) => l.key.trim())
      .map((l) => ({ key: l.key.trim(), value: l.value }));

    create.mutate({
      gitUrl,
      dockerfilePath,
      exposedPort,
      name: name.trim() || undefined,
      customLabels: customLabels.length ? customLabels : undefined,
    });
  }

  return (
    <>
      <Head>
        <title>New deployment · Mini-Dokploy</title>
      </Head>
      <div className="container">
        <header className="header">
          <div>
            <h1>New deployment</h1>
            <p className="muted">Clone, build, and expose via Traefik on sslip.io</p>
          </div>
          <Link href="/" className="btn">
            Back
          </Link>
        </header>

        <form className="card" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="gitUrl">Git repository URL</label>
            <input
              id="gitUrl"
              type="url"
              required
              value={gitUrl}
              onChange={(e) => setGitUrl(e.target.value)}
              placeholder="https://github.com/org/repo.git"
            />
          </div>

          <div className="field">
            <label htmlFor="dockerfile">Dockerfile path (inside the cloned repo)</label>
            <input
              id="dockerfile"
              required
              value={dockerfilePath}
              onChange={(e) => setDockerfilePath(e.target.value)}
              placeholder="Dockerfile"
            />
            <p className="muted field-hint">
              After clone, the app builds from that repo’s root. Use a path like{" "}
              <code>Dockerfile</code> or <code>apps/api/Dockerfile</code> — not a path on
              your laptop. The server (Docker container) never sees your local folders unless
              you mount them yourself.
            </p>
          </div>

          <div className="field">
            <label htmlFor="port">Exposed port (container port Traefik routes to)</label>
            <input
              id="port"
              type="number"
              required
              min={1}
              max={65535}
              value={exposedPort}
              onChange={(e) => setExposedPort(Number(e.target.value))}
            />
          </div>

          <div className="field">
            <label htmlFor="name">Display name (optional)</label>
            <input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="my-app"
            />
          </div>

          <div className="field">
            <label>Custom Docker labels (optional, merged with Traefik labels)</label>
            {labels.map((row, i) => (
              <div key={i} className="label-row">
                <input
                  placeholder="key"
                  value={row.key}
                  onChange={(e) => updateLabel(i, "key", e.target.value)}
                />
                <input
                  placeholder="value"
                  value={row.value}
                  onChange={(e) => updateLabel(i, "value", e.target.value)}
                />
                <button type="button" className="btn btn-danger" onClick={() => removeLabel(i)}>
                  ×
                </button>
              </div>
            ))}
            <button type="button" className="btn" onClick={addLabelRow}>
              Add label
            </button>
          </div>

          {error && <p className="error">{error}</p>}

          <button type="submit" className="btn btn-primary" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Deploy"}
          </button>
        </form>
      </div>
    </>
  );
}
