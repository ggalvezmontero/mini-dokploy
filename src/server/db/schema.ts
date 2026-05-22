import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";

export const deployments = sqliteTable("deployments", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  gitUrl: text("git_url").notNull(),
  dockerfilePath: text("dockerfile_path").notNull(),
  exposedPort: integer("exposed_port").notNull(),
  customLabels: text("custom_labels"), // JSON string
  subdomain: text("subdomain").notNull(),
  url: text("url").notNull(),
  serviceName: text("service_name"),
  imageTag: text("image_tag"),
  status: text("status").notNull().default("pending"), // pending | building | deploying | running | failed | removing
  statusMessage: text("status_message"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type Deployment = typeof deployments.$inferSelect;
export type NewDeployment = typeof deployments.$inferInsert;
