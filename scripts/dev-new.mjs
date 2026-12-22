import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
if (!existsSync(".env")) copyFileSync(".env.example", ".env");
if (!/^AUTH_SECRET=.+$/m.test(readFileSync(".env", "utf8")))
  appendFileSync(
    ".env",
    `\nAUTH_SECRET=${randomBytes(48).toString("base64url")}\n`,
  );
process.loadEnvFile(".env");
const database = new URL(process.env.DATABASE_URL ?? "");
if (
  !["localhost", "127.0.0.1"].includes(database.hostname) ||
  database.port !== "55432" ||
  database.pathname !== "/crop_advisory"
) {
  throw new Error(
    "dev:new only migrates the local Compose database on port 55432. Check DATABASE_URL against .env.example.",
  );
}
process.env.NEXT_TELEMETRY_DISABLED = "1";
let active;
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stopping = true;
    active?.kill(signal);
  });
async function run(command, args) {
  if (stopping) throw new Error("Startup stopped.");
  await new Promise((resolve, reject) => {
    active = spawn(command, args, {
      stdio: "inherit",
      env: process.env,
      shell: process.platform === "win32",
    });
    active.once("error", reject);
    active.once("exit", (code, signal) => {
      active = undefined;
      if (code === 0 || stopping) resolve();
      else reject(new Error(command + " failed (" + (signal ?? code) + ")."));
    });
  });
}
async function checkPort() {
  await new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", () =>
      reject(
        new Error(
          "Port 3000 is occupied. Stop the existing preview before running dev:new, or use it at http://localhost:3000.",
        ),
      ),
    );
    probe.listen(3000, "127.0.0.1", () => probe.close(resolve));
  });
}
try {
  await checkPort();
  await run("docker", ["compose", "up", "-d", "--wait"]);
  await run("npm", ["run", "prisma:generate"]);
  await run("npm", ["run", "db:migrate"]);
  await run("npm", ["run", "infra:check"]);
  if (!stopping) {
    console.log("\nCropCare foundation: http://localhost:3000");
    console.log("Legacy guest app remains separate: npm run dev:local");
    console.log(
      "Ctrl+C stops the web process. Local database/storage/mail volumes are retained.\n",
    );
    await run("npm", ["run", "dev:web"]);
  }
} catch (error) {
  if (!stopping) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
