import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
process.chdir(resolve(dirname(fileURLToPath(import.meta.url)), ".."));

try {
  const output = execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "postgres",
      "psql",
      "-U",
      "crop_advisory",
      "-d",
      "crop_advisory",
      "-tA",
      "-c",
      "SELECT count(*) FROM information_schema.tables WHERE table_name IN ('scaffold_checks','User','fields','media_assets') AND table_schema = 'public'",
    ],
    { encoding: "utf8", timeout: 15000 },
  );
  if (output.trim() !== "4")
    throw new Error(
      "Postgres is reachable but the owned-data migration is missing.",
    );
  console.log("Postgres: query and migrated schema OK");
  const storage = await fetch("http://127.0.0.1:59000/health", {
    signal: AbortSignal.timeout(5000),
  });
  if (!storage.ok || (await storage.json()).status !== "ok")
    throw new Error("Object storage did not pass its HTTP health check.");
  console.log("Private object storage: HTTP health OK");
  const mail = await fetch("http://127.0.0.1:58025/readyz", {
    signal: AbortSignal.timeout(5000),
  });
  if (!mail.ok) throw new Error("Development mail inbox is not ready.");
  console.log("Development mail: HTTP readiness OK");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
