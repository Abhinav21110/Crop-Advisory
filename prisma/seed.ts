import { prisma } from "../apps/web/server/db";
async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.port !== "55432"
  )
    throw new Error("Seed only supports the local Compose database");
  const user = await prisma.user.upsert({
    where: { email: "sample-farmer@example.test" },
    update: {},
    create: {
      id: "11111111-1111-4111-8111-111111111111",
      email: "sample-farmer@example.test",
      name: "Labeled sample farmer",
    },
  });
  const fieldId = "22222222-2222-4222-8222-222222222222";
  const existing = await prisma.field.findUnique({ where: { id: fieldId } });
  if (existing && existing.ownerId !== user.id)
    throw new Error(
      "Seed field belongs to another account; refusing to reassign it",
    );
  await prisma.field.upsert({
    where: { id: fieldId },
    update: {},
    create: {
      id: fieldId,
      ownerId: user.id,
      name: "Sample · North plot",
      crop: "Wheat",
      timezone: "Asia/Kolkata",
    },
  });
  await prisma.season.upsert({
    where: { id: "33333333-3333-4333-8333-333333333333" },
    update: {},
    create: {
      id: "33333333-3333-4333-8333-333333333333",
      ownerId: user.id,
      fieldId,
      crop: "Wheat",
      sowingDate: new Date("2026-11-15"),
    },
  });
  console.log(
    "Local sample owner and field are ready. Sign in through the local email-code flow; no fixed credentials are created.",
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
