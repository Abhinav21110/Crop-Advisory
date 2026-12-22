import { prisma } from "../db";
import { hashSecret, newCode, otpHash } from "./security";
import { otpDelivery, type OtpDelivery } from "./delivery";
import { z } from "zod";
const emailSchema = z.email().max(254);
export async function issueCode(
  input: unknown,
  delivery: OtpDelivery = otpDelivery,
) {
  const parsed = emailSchema.safeParse(
    typeof input === "string" ? input.trim().toLowerCase() : input,
  );
  if (!parsed.success) return;
  const email = parsed.data;
  const code = newCode();
  const issued = await prisma.$transaction(async (tx) => {
    const now = new Date();
    // One global budget plus a recipient budget. Untrusted forwarded headers cannot reset it.
    const budgets = [
      { key: "global:otp", window: 60_000, max: 60 },
      { key: `email:${hashSecret(email)}`, window: 3_600_000, max: 5 },
    ];
    for (const budget of budgets) {
      await tx.$executeRaw`INSERT INTO auth_rate_limits(key,window_start,count) VALUES (${budget.key},${now},0) ON CONFLICT(key) DO NOTHING`;
      await tx.$queryRaw`SELECT key FROM auth_rate_limits WHERE key=${budget.key} FOR UPDATE`;
      const row = await tx.authRateLimit.findUniqueOrThrow({
        where: { key: budget.key },
      });
      const expired =
        now.valueOf() - row.windowStart.valueOf() >= budget.window;
      if (!expired && row.count >= budget.max) return false;
      await tx.authRateLimit.update({
        where: { key: budget.key },
        data: expired
          ? { windowStart: now, count: 1 }
          : { count: { increment: 1 } },
      });
    }
    const recent = await tx.verificationCode.findFirst({
      where: { email, createdAt: { gt: new Date(now.valueOf() - 60_000) } },
    });
    if (recent) return false;
    await tx.verificationCode.updateMany({
      where: { email, consumedAt: null },
      data: { consumedAt: now },
    });
    await tx.verificationCode.create({
      data: {
        email,
        codeHash: otpHash(email, code),
        expiresAt: new Date(now.valueOf() + 600_000),
      },
    });
    return true;
  });
  if (issued) {
    try {
      await delivery.sendCode(email, code);
    } catch {
      /* The public response remains non-enumerating. A later resend can recover. */
    }
  }
}
export async function verifyCode(inputEmail: unknown, inputCode: unknown) {
  const email =
    typeof inputEmail === "string" ? inputEmail.trim().toLowerCase() : "";
  const code = typeof inputCode === "string" ? inputCode : "";
  if (!emailSchema.safeParse(email).success || !/^\d{6}$/.test(code))
    return null;
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{ id: string; code_hash: string }>
    >`SELECT id,code_hash FROM verification_codes WHERE email=${email} AND consumed_at IS NULL AND expires_at>now() AND attempts<5 ORDER BY created_at DESC LIMIT 1 FOR UPDATE`;
    const row = rows[0];
    if (!row) return null;
    if (row.code_hash !== otpHash(email, code)) {
      await tx.verificationCode.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      return null;
    }
    await tx.verificationCode.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    return tx.user.upsert({
      where: { email },
      create: { email, emailVerified: new Date() },
      update: { emailVerified: new Date() },
    });
  });
}
