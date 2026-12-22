import { z } from "zod";
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(s);
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
  });
const temperature = z.number().min(-90).max(65);
export const forecastSchema = z.object({
  source: z.literal("Open-Meteo"),
  retrievedAt: z.iso.datetime(),
  timezone: z.string().refine((zone) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone });
      return true;
    } catch {
      return false;
    }
  }),
  days: z
    .array(
      z.object({
        date: day,
        min: temperature,
        max: temperature,
        rain: z.number().min(0).max(100),
      }),
    )
    .length(3),
});
export type Forecast = z.infer<typeof forecastSchema>;
