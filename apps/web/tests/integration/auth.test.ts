import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma } from "../../server/db";
import { issueCode, verifyCode } from "../../lib/auth/codes";
import { otpHash, assertMutationRequest } from "../../lib/auth/security";
const emails: string[] = [];
function address() {
  const email = `qa-${randomUUID()}@example.test`;
  emails.push(email);
  return email;
}
afterAll(async () => {
  await prisma.verificationCode.deleteMany({
    where: { email: { in: emails } },
  });
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.authRateLimit.deleteMany({
    where: { key: { startsWith: "email:" } },
  });
  await prisma.$disconnect();
});
describe("real Postgres code verification", () => {
  it("sends through a replaceable delivery interface and only consumes once under retries", async () => {
    const email = address();
    let code = "";
    await issueCode(email, {
      sendCode: async (_email, value) => {
        code = value;
      },
    });
    expect(code).toMatch(/^\d{6}$/);
    const stored = await prisma.verificationCode.findFirstOrThrow({
      where: { email },
    });
    expect(stored.codeHash).not.toBe(code);
    const results = await Promise.all([
      verifyCode(email, code),
      verifyCode(email, code),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await verifyCode(email, code)).toBeNull();
  });
  it("rejects expired codes and caps concurrent wrong attempts", async () => {
    const email = address();
    await prisma.verificationCode.create({
      data: {
        email,
        codeHash: otpHash(email, "123456"),
        expiresAt: new Date(Date.now() - 1000),
      },
    });
    expect(await verifyCode(email, "123456")).toBeNull();
    const active = await prisma.verificationCode.create({
      data: {
        email,
        codeHash: otpHash(email, "123456"),
        expiresAt: new Date(Date.now() + 600000),
      },
    });
    await Promise.all(
      Array.from({ length: 8 }, () => verifyCode(email, "999999")),
    );
    expect(
      (
        await prisma.verificationCode.findUniqueOrThrow({
          where: { id: active.id },
        })
      ).attempts,
    ).toBe(5);
    expect(await verifyCode(email, "123456")).toBeNull();
  });
  it("enforces cooldown atomically and invalidates the earlier code after resend", async () => {
    const email = address();
    const delivered: string[] = [];
    const delivery = {
      sendCode: async (_email: string, code: string) => {
        delivered.push(code);
      },
    };
    await Promise.all(
      Array.from({ length: 4 }, () => issueCode(email, delivery)),
    );
    expect(delivered).toHaveLength(1);
    await prisma.verificationCode.updateMany({
      where: { email },
      data: { createdAt: new Date(Date.now() - 61000) },
    });
    // Cooldown requests also count toward the five-per-hour recipient budget.
    await issueCode(email, delivery);
    expect(delivered).toHaveLength(2);
    expect(await verifyCode(email, delivered[0])).toBeNull();
    expect(await verifyCode(email, delivered[1])).not.toBeNull();
    await prisma.verificationCode.updateMany({
      where: { email },
      data: { createdAt: new Date(Date.now() - 61000) },
    });
    await issueCode(email, delivery);
    expect(delivered).toHaveLength(2);
  });
  it("ignores malformed recipients and rejects cross-origin mutations", async () => {
    let sends = 0;
    await issueCode("not-email", {
      sendCode: async () => {
        sends++;
      },
    });
    expect(sends).toBe(0);
    expect(() =>
      assertMutationRequest(
        new Request("http://127.0.0.1:3000/api/fields", {
          headers: { origin: "https://untrusted.test", host: "127.0.0.1:3000" },
        }),
      ),
    ).toThrow("forbidden");
  });
});
