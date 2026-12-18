// Run both local services and stop them together on Ctrl+C or a startup failure.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import net from "node:net";

const python =
  process.platform === "win32"
    ? ".venv/Scripts/python.exe"
    : ".venv/bin/python";
if (!existsSync(python)) {
  console.error(
    "Create .venv and install backend/requirements.txt first. See README.md.",
  );
  process.exit(1);
}
async function checkPort(port) {
  await new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", () =>
      reject(
        new Error(
          `Port ${port} is already in use. Stop the existing local service before starting dev:local.`,
        ),
      ),
    );
    server.listen(port, "127.0.0.1", () => server.close(resolve));
  });
}
try {
  await checkPort(5000);
  await checkPort(8080);
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop());
for (const [command, args] of [
  [python, ["backend/app.py"]],
  [
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--strictPort"],
  ],
]) {
  const child = spawn(command, args, {
    stdio: "inherit",
    env: { ...process.env, HOST: "127.0.0.1", PYTHONUNBUFFERED: "1" },
  });
  children.push(child);
  child.on("error", (error) => {
    console.error(error.message);
    stop(1);
  });
  child.on("exit", (code) => {
    if (!stopping) stop(code || 1);
  });
}
console.log("CropCare: http://localhost:8080 · Ctrl+C stops both services.");
