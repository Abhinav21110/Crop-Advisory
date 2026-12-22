import { z } from "zod";

export const timestampSchema = z.iso.datetime({ offset: true });
export const recordBaseSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  version: z.number().int().positive(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  deletedAt: timestampSchema.nullable().default(null),
});

export const fieldSchema = recordBaseSchema.extend({
  name: z.string().trim().min(1).max(120),
  crop: z.string().trim().min(1).max(100).optional(),
  areaHectares: z.number().positive().finite().optional(),
});

export const observationSchema = recordBaseSchema
  .extend({
    fieldId: z.uuid(),
    observedAt: timestampSchema,
    note: z.string().trim().min(1).max(2000).optional(),
    photo: z
      .object({
        storageKey: z.string().trim().min(1),
        contentType: z.string().trim().min(1),
        sizeBytes: z.number().int().positive(),
      })
      .optional(),
  })
  .refine((item) => Boolean(item.note || item.photo), {
    message: "Observation needs a note or photo",
  });

export const taskSchema = recordBaseSchema.extend({
  fieldId: z.uuid(),
  title: z.string().trim().min(1).max(160),
  dueDate: z.iso.date().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  completed: z.boolean().default(false),
});

export type Field = z.infer<typeof fieldSchema>;
export type Observation = z.infer<typeof observationSchema>;
export type Task = z.infer<typeof taskSchema>;

export {
  createSchemas,
  patchSchemas,
  mutationVersion,
  type OwnedTable,
} from "./owned";
