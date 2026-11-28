import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { seedIfEmpty } from "./seed";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __neuroaiDb?: Promise<Db> };

/**
 * One database handle per server process.
 * - DATABASE_URL set (Neon, production): Postgres over HTTP.
 * - DATABASE_URL empty (local development): embedded PGlite in .data/pglite,
 *   so nobody has to install Postgres to run the project.
 * Migrations from ./drizzle and the demo seed run once on first use.
 */
export function getDb(): Promise<Db> {
  globalForDb.__neuroaiDb ??= init().catch((error: unknown) => {
    globalForDb.__neuroaiDb = undefined;
    throw error;
  });
  return globalForDb.__neuroaiDb;
}

async function init(): Promise<Db> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  const url = process.env.DATABASE_URL;
  let db: Db;

  if (url) {
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { migrate } = await import("drizzle-orm/neon-http/migrator");
    const neonDb = drizzle(url, { schema });
    await migrate(neonDb, { migrationsFolder });
    db = neonDb as unknown as Db;
  } else {
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // Vercel's filesystem is read-only except /tmp; locally keep data in the project.
    const dataDir = process.env.VERCEL
      ? "/tmp/neuroai-pglite"
      : path.join(process.cwd(), ".data", "pglite");
    await mkdir(dataDir, { recursive: true });
    const pgliteDb = drizzle({ connection: { dataDir }, schema });
    await migrate(pgliteDb, { migrationsFolder });
    db = pgliteDb as unknown as Db;
  }

  await seedIfEmpty(db);
  return db;
}
