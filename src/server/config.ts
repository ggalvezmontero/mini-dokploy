export const config = {
  domainBase: process.env.DOMAIN_BASE ?? "127.0.0.1.sslip.io",
  traefikNetwork: process.env.TRAEFIK_NETWORK ?? "mini-dokploy_traefik-public",
  buildsDir: process.env.BUILDS_DIR ?? "/app/builds",
  imagePrefix: process.env.IMAGE_PREFIX ?? "mini-dokploy",
  stackName: process.env.STACK_NAME ?? "mini-dokploy",
};
