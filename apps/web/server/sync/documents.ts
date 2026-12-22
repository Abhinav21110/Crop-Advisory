import type { Prisma } from "../../generated/prisma/client";
export const entities = [
  "concern",
  "field",
  "mediaAsset",
  "observation",
  "season",
  "task",
  "timelineEntry",
] as const;
export type SyncEntity = (typeof entities)[number];
export type Document = Record<string, unknown> & {
  id: string;
  ownerId: string;
  version: number;
};
interface ReadModel {
  findFirst(args: Record<string, unknown>): Promise<Document | null>;
  findMany(args: Record<string, unknown>): Promise<Document[]>;
}
export const model = (tx: Prisma.TransactionClient, entity: SyncEntity) =>
  tx[entity] as unknown as ReadModel;
const camel = (key: string) =>
  key.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase());
export function document(input: Record<string, unknown>): Document {
  const output: Record<string, unknown> = {};
  for (const [raw, value] of Object.entries(input)) {
    const key = camel(raw);
    if (value == null) {
      output[key] = value;
      continue;
    }
    if (["areaHectares", "latitude", "longitude", "yieldKg"].includes(key))
      output[key] = Number(value);
    else if (["sowingDate", "dueDate"].includes(key))
      output[key] = String(
        value instanceof Date ? value.toISOString() : value,
      ).slice(0, 10);
    else if (key.endsWith("At"))
      output[key] = new Date(value as string | Date).toISOString();
    else output[key] = JSON.parse(JSON.stringify(value));
  }
  return output as Document;
}
export const equal = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
