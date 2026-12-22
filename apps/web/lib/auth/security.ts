import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";

export const hashSecret = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function otpHash(email: string, code: string) {
  const secret = process.env.AUTH_OTP_SECRET ?? process.env.AUTH_SECRET;
  if (!secret)
    throw new Error("AUTH_OTP_SECRET or AUTH_SECRET must be configured");
  return createHmac("sha256", secret).update(`${email}:${code}`).digest("hex");
}
export const newCode = () =>
  randomInt(0, 1_000_000).toString().padStart(6, "0");
export const newGuestToken = () => randomBytes(32).toString("base64url");
export function assertMutationRequest(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) throw new Error("forbidden");
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    throw new Error("forbidden");
  }
  if (!["http:", "https:"].includes(parsed.protocol))
    throw new Error("forbidden");
  if (parsed.host.toLowerCase() !== host.split(",")[0]!.trim().toLowerCase())
    throw new Error("forbidden");
}
