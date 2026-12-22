import { prisma } from "../apps/web/server/db";
import { lockOwner } from "../apps/web/server/services/core";
import { deletePrivate } from "../apps/web/server/media/storage";
async function main() {
  const url = new URL(process.env.DATABASE_URL ?? "");
  if (
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    url.port !== "55432"
  )
    throw new Error("Cleanup only supports the local Compose database");
  const assets = await prisma.mediaAsset.findMany({
    where: {
      status: "pending",
      deletedAt: null,
      expiresAt: { lt: new Date() },
    },
    take: 500,
  });
  let removed = 0;
  for (const asset of assets)
    await prisma.$transaction(
      async (tx) => {
        await lockOwner(tx, asset.ownerId);
        const current = await tx.mediaAsset.findFirst({
          where: {
            id: asset.id,
            status: "pending",
            deletedAt: null,
            expiresAt: { lt: new Date() },
          },
        });
        if (!current) return;
        await deletePrivate(asset.storageKey + ".pending");
        await deletePrivate(asset.storageKey);
        await tx.mediaAsset.update({
          where: { id: asset.id },
          data: { deletedAt: new Date(), version: { increment: 1 } },
        });
        removed++;
      },
      { timeout: 30000 },
    );
  console.log(
    `${removed} expired upload allocations cleaned. Original legacy archives are retained.`,
  );
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
