import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import fs from "fs";
import path from "path";

const dbPath =
  process.env.DATABASE_PATH ?? path.join(process.cwd(), "data", "mini-dokploy.db");

const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir, { recursive: true });
}

const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");

export const db = drizzle(sqlite, { schema });

export function initDb() {
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS deployments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      git_url TEXT NOT NULL,
      dockerfile_path TEXT NOT NULL,
      exposed_port INTEGER NOT NULL,
      custom_labels TEXT,
      subdomain TEXT NOT NULL,
      url TEXT NOT NULL,
      service_name TEXT,
      image_tag TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      status_message TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
}

initDb();
