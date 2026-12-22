import { z } from "zod";
import { dailyEvents } from "./daily";
import {
  createSchemas,
  patchSchemas,
  mutationVersion,
  type OwnedTable,
} from "@crop-advisory/domain";
import { prisma } from "../db";
import type { Prisma } from "../../generated/prisma/client";
export type Table = OwnedTable;
type Data = Record<string, unknown>;
type Row = Data & {
  id: string;
  ownerId: string;
  version: number;
  fieldId?: string;
  seasonId?: string | null;
  concernId?: string | null;
  status?: string;
};
type Transaction = Prisma.TransactionClient;
interface Repository {
  findMany(args: Data): Promise<Row[]>;
  findFirst(args: Data): Promise<Row | null>;
  create(args: Data): Promise<Row>;
  updateMany(args: Data): Promise<{ count: number }>;
}
// Only this closed table union can select a repository; caller data never selects a model.
const repository = (tx: Transaction, table: Table) =>
  tx[table] as unknown as Repository;
export class MissingRecord extends Error {
  constructor() {
    super("not_found");
  }
}
export class VersionConflict extends Error {
  constructor() {
    super("version_conflict");
  }
}
export class ClosedSeason extends Error {
  constructor() {
    super("closed_season");
  }
}
export class InvalidReference extends Error {
  constructor() {
    super("invalid_reference");
  }
}
export async function lockOwner(tx: Transaction, ownerId: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "User" WHERE id = ${ownerId}::uuid FOR UPDATE`;
  if (!rows.length) throw new MissingRecord();
}
async function owned(
  tx: Transaction,
  table: Table,
  ownerId: string,
  id: string,
) {
  const row = await repository(tx, table).findFirst({
    where: { id: z.uuid().parse(id), ownerId, deletedAt: null },
  });
  if (!row) throw new MissingRecord();
  return row;
}
async function links(
  tx: Transaction,
  table: Table,
  ownerId: string,
  data: Data,
) {
  if (table === "field") return;
  const field = await tx.field.findFirst({
    where: { id: String(data.fieldId), ownerId, deletedAt: null },
  });
  if (!field) throw new InvalidReference();
  if (field.archived) throw new Error("archived_field");
  if (data.seasonId) {
    const season = await tx.season.findFirst({
      where: {
        id: String(data.seasonId),
        ownerId,
        fieldId: field.id,
        deletedAt: null,
      },
    });
    if (!season) throw new InvalidReference();
    if (season.status !== "active") throw new ClosedSeason();
  }
  if (data.concernId) {
    const concern = await tx.concern.findFirst({
      where: {
        id: String(data.concernId),
        ownerId,
        fieldId: field.id,
        deletedAt: null,
      },
    });
    if (!concern || concern.seasonId !== (data.seasonId ?? null))
      throw new InvalidReference();
  }
}
function dates(table: Table, data: Data): Data {
  const copy = { ...data };
  for (const key of ["sowingDate", "dueDate", "observedAt", "completedAt"])
    if (typeof copy[key] === "string")
      copy[key] = new Date(copy[key] as string);
  if (table === "observation" && !copy.observedAt) copy.observedAt = new Date();
  if (table === "season" && copy.status === "closed")
    copy.closedAt = new Date();
  return copy;
}
export async function listRecords(
  table: Table,
  ownerId: string,
  where: Data = {},
) {
  const allowed =
    table === "field"
      ? []
      : table === "season"
        ? ["fieldId", "status"]
        : ["fieldId", "seasonId", ...(table === "concern" ? ["status"] : [])];
  const filter: Data = {};
  for (const [key, value] of Object.entries(where)) {
    if (!allowed.includes(key)) throw new InvalidReference();
    filter[key] = key.endsWith("Id")
      ? z.uuid().parse(value)
      : z.string().max(24).parse(value);
  }
  return repository(prisma, table).findMany({
    where: { ...filter, ownerId, deletedAt: null },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    take: 500,
  });
}
export async function getRecord(table: Table, ownerId: string, id: string) {
  return owned(prisma, table, ownerId, id);
}
export async function createRecord(
  table: Table,
  ownerId: string,
  input: Data,
  transaction?: Transaction,
) {
  const parsed = createSchemas[table].parse(input) as Data;
  if (table === "season" && parsed.status === "closed")
    throw new ClosedSeason();
  if (table === "task" && parsed.completedAt)
    throw new Error("invalid_completion");
  const mutate = async (tx: Transaction) => {
    await lockOwner(tx, ownerId);
    await links(tx, table, ownerId, parsed);
    const { mediaId, ...safe } = dates(table, parsed);
    const media = mediaId
      ? await tx.mediaAsset.findFirst({
          where: {
            id: String(mediaId),
            ownerId,
            status: "ready",
            observationId: null,
            deletedAt: null,
          },
        })
      : null;
    if (mediaId && !media) throw new InvalidReference();
    const record = await repository(tx, table).create({
      data: { ...safe, ownerId },
    });
    if (media)
      await tx.mediaAsset.update({
        where: { id: media.id },
        data: { observationId: record.id, version: { increment: 1 } },
      });
    await dailyEvents(tx, table, ownerId, record);
    return record;
  };
  return transaction ? mutate(transaction) : prisma.$transaction(mutate);
}
export async function updateRecord(
  table: Table,
  ownerId: string,
  id: string,
  expectedVersion: number,
  input: Data,
  transaction?: Transaction,
) {
  mutationVersion.parse(expectedVersion);
  const parsed = patchSchemas[table].parse(input) as Data;
  const mutate = async (tx: Transaction) => {
    await lockOwner(tx, ownerId);
    const current = await owned(tx, table, ownerId, id);
    if (current.version !== expectedVersion) throw new VersionConflict();
    if (table === "season" && current.status === "closed")
      throw new ClosedSeason();
    await links(tx, table, ownerId, { ...current, ...parsed });
    if (table === "season" && parsed.status === "closed") {
      const unfinished = await tx.task.count({
        where: { seasonId: id, ownerId, deletedAt: null, completedAt: null },
      });
      const concerns = await tx.concern.count({
        where: {
          seasonId: id,
          ownerId,
          deletedAt: null,
          status: { not: "resolved" },
        },
      });
      if (unfinished || concerns) throw new Error("unfinished_work");
    }
    if (table === "task" && current.completedAt)
      throw new Error("completed_task");
    if (
      table === "task" &&
      (parsed.checkup || parsed.completionNote) &&
      !parsed.completedAt
    )
      throw new Error("invalid_completion");
    const safe = dates(table, parsed);
    // Editing only the note must preserve the original visit time.
    if (table === "observation" && !parsed.observedAt) delete safe.observedAt;
    const result = await repository(tx, table).updateMany({
      where: { id, ownerId, version: expectedVersion, deletedAt: null },
      data: { ...safe, version: { increment: 1 } },
    });
    if (!result.count) throw new VersionConflict();
    const record = await owned(tx, table, ownerId, id);
    await dailyEvents(tx, table, ownerId, record, current);
    return record;
  };
  return transaction ? mutate(transaction) : prisma.$transaction(mutate);
}
export async function deleteRecord(
  table: Table,
  ownerId: string,
  id: string,
  expectedVersion: number,
  transaction?: Transaction,
) {
  mutationVersion.parse(expectedVersion);
  const mutate = async (tx: Transaction) => {
    await lockOwner(tx, ownerId);
    const current = await owned(tx, table, ownerId, id);
    if (current.version !== expectedVersion) throw new VersionConflict();
    if (table === "season" && current.status === "closed")
      throw new ClosedSeason();
    await links(tx, table, ownerId, current);
    if (table === "season") {
      const count =
        (await tx.observation.count({
          where: { ownerId, seasonId: id, deletedAt: null },
        })) +
        (await tx.concern.count({
          where: { ownerId, seasonId: id, deletedAt: null },
        })) +
        (await tx.task.count({
          where: { ownerId, seasonId: id, deletedAt: null },
        }));
      if (count) throw new Error("season_has_records");
    }
    const deletedAt = new Date();
    const result = await repository(tx, table).updateMany({
      where: { id, ownerId, version: expectedVersion, deletedAt: null },
      data: { deletedAt, version: { increment: 1 } },
    });
    if (!result.count) throw new VersionConflict();
    if (table === "task")
      await dailyEvents(
        tx,
        table,
        ownerId,
        { ...current, deletedAt, version: expectedVersion + 1 },
        current,
      );
    return { id, deletedAt, version: expectedVersion + 1 };
  };
  return transaction ? mutate(transaction) : prisma.$transaction(mutate);
}
