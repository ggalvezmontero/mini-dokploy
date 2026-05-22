import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { db } from "../db";
import { deployments } from "../db/schema";
import {
  createDeployment,
  deleteDeployment,
  redeployDeployment,
} from "../deploy/pipeline";
import { publicProcedure, router } from "./trpc";

const customLabelsSchema = z
  .array(z.object({ key: z.string().min(1), value: z.string() }))
  .optional();

function labelsToRecord(
  labels?: { key: string; value: string }[]
): Record<string, string> | undefined {
  if (!labels?.length) return undefined;
  return Object.fromEntries(labels.map((l) => [l.key, l.value]));
}

export const appRouter = router({
  list: publicProcedure.query(async () => {
    return db
      .select()
      .from(deployments)
      .orderBy(desc(deployments.createdAt));
  }),

  get: publicProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ input }) => {
      const [row] = await db
        .select()
        .from(deployments)
        .where(eq(deployments.id, input.id));
      return row ?? null;
    }),

  create: publicProcedure
    .input(
      z.object({
        gitUrl: z.string().url(),
        dockerfilePath: z.string().min(1),
        exposedPort: z.number().int().min(1).max(65535),
        name: z.string().optional(),
        customLabels: customLabelsSchema,
      })
    )
    .mutation(async ({ input }) => {
      return createDeployment({
        gitUrl: input.gitUrl,
        dockerfilePath: input.dockerfilePath,
        exposedPort: input.exposedPort,
        name: input.name,
        customLabels: labelsToRecord(input.customLabels),
      });
    }),

  redeploy: publicProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => {
      return redeployDeployment(input.id);
    }),

  remove: publicProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ input }) => {
      await deleteDeployment(input.id);
      return { ok: true };
    }),
});

export type AppRouter = typeof appRouter;
