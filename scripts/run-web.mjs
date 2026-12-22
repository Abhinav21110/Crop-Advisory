import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
if (existsSync(".env")) process.loadEnvFile(".env");
const mode = process.argv[2] ?? "dev";
if (!["dev", "start"].includes(mode)) throw new Error("Expected dev or start");
process.env.NEXT_TELEMETRY_DISABLED ??= "1";
// Next dev forks a server. Load env in this wrapper so unsupported Node CLI
// env-file flags never get forwarded into the child's NODE_OPTIONS.
const child = spawn(
  process.execPath,
  [
    resolve("node_modules/next/dist/bin/next"),
    mode,
    "apps/web",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3000",
  ],
  { stdio: "inherit", env: process.env },
);
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stopping = true;
    child.kill(signal);
  });
child.once("error", (error) => {
  console.error(error.message);
  process.exitCode = 1;
});
child.once("exit", (code) => {
  process.exitCode = stopping ? 0 : (code ?? 1);
});
