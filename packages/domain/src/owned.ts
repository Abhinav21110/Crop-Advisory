import { z } from "zod";
const id = z.uuid();
const timezone = z
  .string()
  .max(100)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Invalid timezone");
const field = z
  .object({
    id: id.optional(),
    name: z.string().trim().min(1).max(120),
    crop: z.string().trim().min(1).max(100).optional(),
    areaHectares: z.number().positive().max(9_999_999).finite().optional(),
    timezone: timezone.optional(),
    locationLabel: z.string().trim().max(160).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
  })
  .strict();
const season = z
  .object({
    id: id.optional(),
    fieldId: id,
    crop: z.string().trim().min(1).max(100),
    sowingDate: z.iso.date().optional(),
    status: z.enum(["active", "closed"]).optional(),
  })
  .strict();
const observation = z
  .object({
    id: id.optional(),
    fieldId: id,
    seasonId: id.optional(),
    observedAt: z.iso.datetime({ offset: true }).optional(),
    note: z.string().trim().min(1).max(2000).optional(),
    mediaId: id.optional(),
  })
  .strict();
const concern = z
  .object({
    id: id.optional(),
    fieldId: id,
    seasonId: id.optional(),
    title: z.string().trim().min(1).max(160),
    status: z.enum(["open", "monitoring", "treated", "resolved"]).optional(),
  })
  .strict();
const task = z
  .object({
    id: id.optional(),
    fieldId: id,
    seasonId: id.optional(),
    concernId: id.optional(),
    title: z.string().trim().min(1).max(160),
    dueDate: z.iso.date().optional(),
    timezone: timezone.optional(),
    completedAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .strict();
export const createSchemas = {
  field,
  season,
  observation: observation.refine(
    (value) => !!(value.note || value.mediaId),
    "Observation needs a note or photo",
  ),
  concern,
  task,
};
const nonempty = <T extends z.ZodRawShape>(shape: T) =>
  z
    .object(shape)
    .strict()
    .refine((value) => Object.keys(value).length > 0, "No changes supplied");
export const patchSchemas = {
  field: nonempty(field.omit({ id: true }).partial().shape),
  season: nonempty(season.omit({ id: true, fieldId: true }).partial().shape),
  observation: nonempty(
    observation
      .omit({ id: true, fieldId: true, seasonId: true, mediaId: true })
      .partial().shape,
  ),
  concern: nonempty(
    concern.omit({ id: true, fieldId: true, seasonId: true }).partial().shape,
  ),
  task: nonempty(
    task
      .omit({ id: true, fieldId: true, seasonId: true, concernId: true })
      .partial().shape,
  ),
};
export type OwnedTable = keyof typeof createSchemas;
export const mutationVersion = z.number().int().positive();
