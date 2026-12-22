import { v5 as stableId } from "uuid";
import type { Prisma } from "../../generated/prisma/client";

type Data = Record<string, unknown>;
/** Called inside the same owner-locked transaction as the mutation and receipt. */
export async function dailyEvents(
  tx: Prisma.TransactionClient,
  entity: string,
  ownerId: string,
  record: Data,
  previous?: Data,
) {
  const fieldId =
    entity === "field" ? String(record.id) : String(record.fieldId);
  const concernId =
    entity === "concern"
      ? String(record.id)
      : record.concernId
        ? String(record.concernId)
        : undefined;
  const append = async (kind: string, payload: Data) => {
    await tx.timelineEntry.create({
      data: {
        ownerId,
        fieldId,
        concernId,
        kind,
        payload: JSON.parse(
          JSON.stringify({
            recordId: record.id,
            seasonId:
              record.seasonId ?? (entity === "season" ? record.id : null),
            ...payload,
          }),
        ) as Prisma.InputJsonValue,
      },
    });
  };
  if (entity === "concern") {
    if (!previous)
      await append("concern_opened", {
        title: record.title,
        status: record.status,
      });
    else if (record.status !== previous.status)
      await append("concern_status", {
        from: previous.status,
        status: record.status,
      });
    if (
      record.treatmentNote &&
      record.treatmentNote !== previous?.treatmentNote
    )
      await append("treatment_recorded", { note: record.treatmentNote });
  }
  if (
    entity === "season" &&
    previous &&
    record.status === "closed" &&
    previous.status !== "closed"
  )
    await append("season_closed", {
      crop: record.crop,
      reflection: record.reflection,
      yieldKg: record.yieldKg,
    });
  if (entity !== "task") return;
  if (record.deletedAt) {
    await append("task_cancelled", { title: record.title });
    return;
  }
  if (!previous)
    await append("task_scheduled", {
      title: record.title,
      dueDate: record.dueDate,
    });
  if (previous && record.dueDate?.toString() !== previous.dueDate?.toString())
    await append("task_rescheduled", {
      title: record.title,
      dueDate: record.dueDate,
    });
  if (!record.completedAt || previous?.completedAt) return;
  await append("task_completed", {
    title: record.title,
    checkup: record.checkup,
    note: record.completionNote,
  });
  if (record.completionNote || record.checkup) {
    await tx.observation.create({
      data: {
        id: stableId("completion-observation", String(record.id)),
        ownerId,
        fieldId,
        seasonId: record.seasonId ? String(record.seasonId) : undefined,
        concernId,
        observedAt: new Date(String(record.completedAt)),
        note: [
          record.checkup ? `Check-up: ${record.checkup}` : "",
          record.completionNote,
        ]
          .filter(Boolean)
          .join(" · "),
      },
    });
  }
  if (!record.recurrenceDays) return;
  if (concernId) {
    const concern = await tx.concern.findFirst({
      where: { id: concernId, ownerId, deletedAt: null },
    });
    if (!concern || concern.status === "resolved") return;
  }
  const due = new Date(
    record.dueDate ? String(record.dueDate) : String(record.completedAt),
  );
  due.setUTCDate(due.getUTCDate() + Number(record.recurrenceDays));
  const next = await tx.task.create({
    data: {
      id: stableId("next-occurrence", String(record.id)),
      predecessorId: String(record.id),
      ownerId,
      fieldId,
      seasonId: record.seasonId ? String(record.seasonId) : undefined,
      concernId,
      title: String(record.title),
      dueDate: due,
      timezone: String(record.timezone),
      recurrenceDays: Number(record.recurrenceDays),
    },
  });
  await tx.timelineEntry.create({
    data: {
      ownerId,
      fieldId,
      concernId,
      kind: "task_scheduled",
      payload: {
        recordId: next.id,
        seasonId: next.seasonId,
        title: next.title,
        dueDate: due.toISOString().slice(0, 10),
      },
    },
  });
}
