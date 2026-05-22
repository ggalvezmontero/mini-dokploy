import { getDocker } from "./client";
import { config } from "../config";

export async function getTraefikNetworkId(): Promise<string> {
  const docker = getDocker();
  const networks = await docker.listNetworks({
    filters: { name: [config.traefikNetwork] },
  });

  const network = networks.find(
    (n) => n.Name === config.traefikNetwork || n.Name?.includes("traefik-public")
  );

  if (!network?.Id) {
    throw new Error(
      `Traefik network "${config.traefikNetwork}" not found. Is the stack deployed?`
    );
  }

  return network.Id;
}

export async function createDeploymentService(
  serviceName: string,
  imageTag: string,
  labels: Record<string, string>
): Promise<string> {
  const docker = getDocker();
  const networkId = await getTraefikNetworkId();

  const service = await docker.createService({
    Name: serviceName,
    Labels: labels,
    TaskTemplate: {
      ContainerSpec: {
        Image: imageTag,
        Labels: labels,
      },
      Networks: [{ Target: networkId }],
      RestartPolicy: { Condition: "any" },
    },
    Mode: { Replicated: { Replicas: 1 } },
    EndpointSpec: {},
  });

  const inspect = await service.inspect();
  return inspect.ID ?? serviceName;
}

export async function removeService(serviceName: string): Promise<void> {
  const docker = getDocker();
  const services = await docker.listServices({
    filters: { name: [serviceName] },
  });

  const svc = services.find((s) => s.Spec?.Name === serviceName);
  if (!svc?.ID) return;

  const service = docker.getService(svc.ID);
  await service.remove();
}

export async function serviceExists(serviceName: string): Promise<boolean> {
  const docker = getDocker();
  const services = await docker.listServices({
    filters: { name: [serviceName] },
  });
  return services.some((s) => s.Spec?.Name === serviceName);
}
