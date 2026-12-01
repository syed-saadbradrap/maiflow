/**
 * Starts an embedded PostgreSQL instance for local development when Docker
 * is unavailable. Data is stored under .mailflow-pg/
 */
import EmbeddedPostgres from "embedded-postgres";
import path from "node:path";
import fs from "node:fs";

const dataDir = path.join(process.cwd(), ".mailflow-pg");
const port = Number(process.env.MAILFLOW_PG_PORT || 5432);

async function main() {
  fs.mkdirSync(dataDir, { recursive: true });

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "mailflow",
    password: "mailflow",
    port,
    persistent: true,
    autoRehydrateSymlinks: true,
  });

  console.log(`Starting embedded PostgreSQL on port ${port}...`);
  await pg.initialise();
  await pg.start();
  try {
    await pg.createDatabase("mailflow");
  } catch {
    // Database may already exist on subsequent runs.
  }

  console.log("Embedded PostgreSQL is ready");
  console.log(`DATABASE_URL=postgresql://mailflow:mailflow@localhost:${port}/mailflow?schema=public`);
  console.log("Press Ctrl+C to stop");

  const stop = async () => {
    console.log("\nStopping embedded PostgreSQL...");
    await pg.stop();
    process.exit(0);
  };

  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
