import { spawnSync } from "node:child_process";

const maxAttempts = 6;
const baseDelayMs = 8000;

for (let attempt = 1; attempt <= maxAttempts; attempt++) {
  console.log(`prisma migrate deploy (attempt ${attempt}/${maxAttempts})`);
  const result = spawnSync("npx", ["prisma", "migrate", "deploy"], {
    encoding: "utf8",
    shell: true,
    env: process.env,
  });

  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  if (result.status === 0) {
    process.stdout.write(output);
    process.exit(0);
  }

  process.stdout.write(output);
  const locked = /P1002|advisory lock|Timed out trying to acquire/i.test(output);
  if (!locked || attempt === maxAttempts) {
    process.exit(result.status ?? 1);
  }

  const waitMs = baseDelayMs * attempt;
  console.log(`Migrate lock busy — retrying in ${Math.round(waitMs / 1000)}s…`);
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waitMs);
}

process.exit(1);
