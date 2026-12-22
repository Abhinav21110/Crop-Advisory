import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { prisma } from "../db";
import { createSchemas, patchSchemas } from "@crop-advisory/domain";
import {
  createRecord,
  updateRecord,
  deleteRecord,
  lockOwner,
} from "../services/core";
import type { Prisma } from "../../generated/prisma/client";
import {
  document,
  equal,
  entities,
  model,
  type Document,
  type SyncEntity,
} from "./documents";
export const operationSchema = z
  .object({
    operationId: z.uuid(),
    entity: z.enum(["field", "season", "observation", "concern", "task"]),
    recordId: z.uuid(),
    action: z.enum(["create", "update", "delete"]),
    baseVersion: z.number().int().positive().nullable(),
    changes: z.record(z.string(), z.unknown()),
  })
  .strict();
export type Operation = z.infer<typeof operationSchema>;
export type Result = {
  operationId: string;
  status: "applied" | "conflict" | "blocked";
  record?: Document;
  serverRecord?: Document;
  reason?: string;
  conflictingFields?: string[];
};
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => JSON.stringify(k) + ":" + stable(v))
      .join(",")}}`;
  return JSON.stringify(value);
}
const fingerprint = (op: Operation) =>
  createHash("sha256").update(stable(op)).digest("hex");
async function apply(
  tx: Prisma.TransactionClient,
  ownerId: string,
  op: Operation,
): Promise<Result> {
  const currentRaw = await model(tx, op.entity).findFirst({
    where: { id: op.recordId, ownerId },
  });
  const current = currentRaw ? document(currentRaw) : undefined;
  const conflict = (reason: string, fields: string[] = []) => ({
    operationId: op.operationId,
    status: "conflict" as const,
    serverRecord: current,
    reason,
    conflictingFields: fields,
  });
  if (op.action === "create") {
    if (op.baseVersion !== null) throw new Error("invalid_base_version");
    if (current) return conflict("record_exists");
    const input = createSchemas[op.entity].parse({
      ...op.changes,
      id: op.recordId,
    }) as Record<string, unknown>;
    if (op.changes.id && op.changes.id !== op.recordId)
      throw new Error("invalid_record_id");
    return {
      operationId: op.operationId,
      status: "applied",
      record: document(await createRecord(op.entity, ownerId, input, tx)),
    };
  }
  if (!current)
    return {
      operationId: op.operationId,
      status: "blocked",
      reason: "record_unavailable",
    };
  if (op.baseVersion === null || op.baseVersion > current.version)
    throw new Error("invalid_base_version");
  if (current.deletedAt) {
    if (op.action === "delete")
      return {
        operationId: op.operationId,
        status: "applied",
        record: current,
      };
    return conflict("record_deleted");
  }
  if (op.action === "update") patchSchemas[op.entity].parse(op.changes);
  else if (Object.keys(op.changes).length) throw new Error("invalid_delete");
  if (current.version !== op.baseVersion) {
    if (op.action === "delete") return conflict("changed_before_delete");
    const history = await tx.syncChange.findFirst({
      where: {
        ownerId,
        entity: op.entity,
        recordId: op.recordId,
        record: { path: ["version"], equals: op.baseVersion },
      },
      orderBy: { sequence: "desc" },
    });
    if (!history) return conflict("base_expired");
    const base = document(history.record as Record<string, unknown>);
    const fields = Object.keys(op.changes).filter(
      (key) =>
        !equal(base[key], current[key]) &&
        !equal(op.changes[key], current[key]),
    );
    if (fields.length) return conflict("overlapping_changes", fields);
  }
  if (op.action === "delete") {
    await deleteRecord(op.entity, ownerId, op.recordId, current.version, tx);
    const deleted = await model(tx, op.entity).findFirst({
      where: { id: op.recordId, ownerId },
    });
    return {
      operationId: op.operationId,
      status: "applied",
      record: document(deleted!),
    };
  }
  return {
    operationId: op.operationId,
    status: "applied",
    record: document(
      await updateRecord(
        op.entity,
        ownerId,
        op.recordId,
        current.version,
        op.changes,
        tx,
      ),
    ),
  };
}
export async function pushOperations(
  ownerId: string,
  inputs: unknown[],
): Promise<Result[]> {
  const operations = z.array(operationSchema).min(1).max(100).parse(inputs);
  const results: Result[] = [];
  for (const op of operations) {
    const result = await prisma.$transaction(async (tx) => {
      await lockOwner(tx, ownerId);
      const key = {
        ownerId_operationId: { ownerId, operationId: op.operationId },
      };
      const prior = await tx.syncReceipt.findUnique({ where: key });
      const digest = fingerprint(op);
      if (prior) {
        if (prior.fingerprint !== digest)
          throw new Error("operation_id_reused");
        return prior.result as unknown as Result;
      }
      // A savepoint keeps a rejected domain mutation from aborting the receipt transaction.
      await tx.$executeRawUnsafe("SAVEPOINT sync_mutation");
      let result: Result;
      try {
        result = await apply(tx, ownerId, op);
        await tx.$executeRawUnsafe("RELEASE SAVEPOINT sync_mutation");
      } catch (error) {
        await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT sync_mutation");
        const reason =
          error instanceof Error ? error.message : "invalid_operation";
        const known = [
          "closed_season",
          "archived_field",
          "invalid_completion",
          "completed_task",
          "unfinished_work",
          "season_has_records",
          "invalid_reference",
          "not_found",
          "invalid_base_version",
          "invalid_record_id",
          "invalid_delete",
        ];
        if (
          !(error instanceof z.ZodError) &&
          !known.includes(reason) &&
          (error as { code?: string }).code !== "P2002" &&
          (error as { code?: string }).code !== "P2003"
        )
          throw error;
        const raw = await model(tx, op.entity).findFirst({
          where: { id: op.recordId, ownerId },
        });
        result = {
          operationId: op.operationId,
          status: "blocked",
          reason: known.includes(reason) ? reason : "invalid_operation",
          ...(raw ? { serverRecord: document(raw) } : {}),
        };
      }
      await tx.syncReceipt.create({
        data: {
          ownerId,
          operationId: op.operationId,
          fingerprint: digest,
          result: JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue,
        },
      });
      return result;
    });
    results.push(result);
  }
  return results;
}
type Cursor = {
  ownerId: string;
  epoch: string;
  mode: "bootstrap" | "changes";
  sequence: string;
  afterEntity?: SyncEntity;
  afterId?: string;
};
function signature(body: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("sync_not_configured");
  return createHmac("sha256", secret)
    .update("cropcare-sync:" + body)
    .digest("base64url");
}
function encode(cursor: Cursor) {
  const body = Buffer.from(JSON.stringify(cursor)).toString("base64url");
  return body + "." + signature(body);
}
function decode(token: string, ownerId: string): Cursor {
  if (token.length > 2048) throw new Error("invalid_cursor");
  const [body, sig, ...rest] = token.split(".");
  if (!body || !sig || rest.length) throw new Error("invalid_cursor");
  const wanted = Buffer.from(signature(body));
  const received = Buffer.from(sig);
  if (wanted.length !== received.length || !timingSafeEqual(wanted, received))
    throw new Error("invalid_cursor");
  const value = z
    .object({
      ownerId: z.uuid(),
      epoch: z.uuid(),
      mode: z.enum(["bootstrap", "changes"]),
      sequence: z.string().regex(/^\d+$/),
      afterEntity: z.enum(entities).optional(),
      afterId: z.uuid().optional(),
    })
    .strict()
    .parse(JSON.parse(Buffer.from(body, "base64url").toString()));
  if (value.ownerId !== ownerId) throw new Error("invalid_cursor");
  return value;
}
export async function pullChanges(
  ownerId: string,
  token?: string,
  requestedLimit = 100,
) {
  const limit = z.number().int().min(1).max(200).parse(requestedLimit);
  await prisma.$executeRaw`INSERT INTO sync_state(owner_id) VALUES (${ownerId}::uuid) ON CONFLICT(owner_id) DO NOTHING`;
  const state = await prisma.syncState.findUniqueOrThrow({
    where: { ownerId },
  });
  const cursor = token
    ? decode(token, ownerId)
    : {
        ownerId,
        epoch: state.epoch,
        mode: "bootstrap" as const,
        sequence: String(state.sequence),
      };
  if (cursor.epoch !== state.epoch || BigInt(cursor.sequence) > state.sequence)
    throw new Error("cursor_expired");
  if (cursor.mode === "bootstrap") {
    const rows: { entity: SyncEntity; record: Document }[] = [];
    for (const entity of entities) {
      if (cursor.afterEntity && entity < cursor.afterEntity) continue;
      const where: Record<string, unknown> = { ownerId };
      if (entity === cursor.afterEntity && cursor.afterId)
        where.id = { gt: cursor.afterId };
      const found = await model(prisma, entity).findMany({
        where,
        orderBy: { id: "asc" },
        take: limit + 1 - rows.length,
      });
      rows.push(
        ...found.map((record) => ({ entity, record: document(record) })),
      );
      if (rows.length > limit) break;
    }
    const more = rows.length > limit;
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    const next: Cursor =
      more && last
        ? { ...cursor, afterEntity: last.entity, afterId: last.record.id }
        : {
            ownerId,
            epoch: state.epoch,
            mode: "changes",
            sequence: cursor.sequence,
          };
    return {
      changes: page.map((row) => ({
        seq: cursor.sequence,
        entity: row.entity,
        recordId: row.record.id,
        record: row.record,
      })),
      cursor: encode(next),
      hasMore: true,
      reset: !token,
    };
  }
  const after = BigInt(cursor.sequence);
  const first = await prisma.syncChange.findFirst({
    where: { ownerId },
    orderBy: { sequence: "asc" },
  });
  if (first && after < first.sequence - BigInt(1))
    throw new Error("cursor_expired");
  const rows = await prisma.syncChange.findMany({
    where: { ownerId, sequence: { gt: after, lte: state.sequence } },
    orderBy: { sequence: "asc" },
    take: limit + 1,
  });
  const page = rows.slice(0, limit);
  const next = page.at(-1)?.sequence ?? after;
  return {
    changes: page.map((row) => ({
      seq: String(row.sequence),
      entity: row.entity,
      recordId: row.recordId,
      record: document(row.record as Record<string, unknown>),
    })),
    cursor: encode({
      ownerId,
      epoch: state.epoch,
      mode: "changes",
      sequence: String(next),
    }),
    hasMore: rows.length > limit,
  };
}
