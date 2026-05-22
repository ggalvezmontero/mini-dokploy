import { config } from "../config";

export function buildTraefikLabels(
  deploymentId: string,
  subdomain: string,
  exposedPort: number,
  customLabels?: Record<string, string>
): Record<string, string> {
  const routerName = `deploy-${deploymentId}`;
  const host = `${subdomain}.${config.domainBase}`;

  const labels: Record<string, string> = {
    "traefik.enable": "true",
    [`traefik.http.routers.${routerName}.rule`]: `Host(\`${host}\`)`,
    [`traefik.http.routers.${routerName}.entrypoints`]: "web",
    [`traefik.http.services.${routerName}.loadbalancer.server.port`]:
      String(exposedPort),
    "mini-dokploy.deployment-id": deploymentId,
  };

  if (customLabels) {
    for (const [key, value] of Object.entries(customLabels)) {
      labels[key] = value;
    }
  }

  return labels;
}

export function deploymentUrl(subdomain: string): string {
  return `http://${subdomain}.${config.domainBase}`;
}
