import {
  appendFileSync,
  copyFileSync,
  existsSync,
  readFileSync,
} from "node:fs";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
export function prepareLocalEnv(root = process.cwd()) {
  const destination = resolve(root, ".env");
  if (!existsSync(destination))
    copyFileSync(resolve(root, ".env.example"), destination);
  const contents = readFileSync(destination, "utf8");
  if (!/^AUTH_SECRET=.+$/m.test(contents)) {
    const newline = String.fromCharCode(10);
    appendFileSync(
      destination,
      newline +
        "AUTH_SECRET=" +
        randomBytes(48).toString("base64url") +
        newline,
    );
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === new URL(import.meta.url).pathname
)
  prepareLocalEnv();
