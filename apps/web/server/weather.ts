import { z } from "zod";

import { forecastSchema, type Forecast } from "../lib/forecast";
const temperature = z.number().min(-90).max(65);
const daily = z.object({
  time: z.array(z.string()).length(3),
  temperature_2m_min: z.array(temperature).length(3),
  temperature_2m_max: z.array(temperature).length(3),
  precipitation_probability_max: z.array(z.number().min(0).max(100)).length(3),
});
export function forecastUrl(lat: number, lon: number, timezone: string) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(z.number().min(-90).max(90).parse(lat)),
    longitude: String(z.number().min(-180).max(180).parse(lon)),
    timezone,
    daily:
      "temperature_2m_min,temperature_2m_max,precipitation_probability_max",
    forecast_days: "3",
  }).toString();
  return url;
}
export function parseForecast(
  input: unknown,
  timezone: string,
  retrievedAt: string,
): Forecast {
  const data = z.object({ daily }).parse(input).daily;
  return forecastSchema.parse({
    source: "Open-Meteo",
    retrievedAt,
    timezone,
    days: data.time.map((date, i) => ({
      date,
      min: data.temperature_2m_min[i],
      max: data.temperature_2m_max[i],
      rain: data.precipitation_probability_max[i],
    })),
  });
}
export async function fetchForecast(
  lat: number,
  lon: number,
  timezone: string,
): Promise<Forecast> {
  const response = await fetch(forecastUrl(lat, lon, timezone), {
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
    redirect: "error",
  });
  if (
    !response.ok ||
    Number(response.headers.get("content-length") ?? 0) > 32768 ||
    !response.body
  )
    throw new Error("weather_unavailable");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 32768) throw new Error("weather_unavailable");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return parseForecast(
    JSON.parse(Buffer.concat(chunks).toString("utf8")),
    timezone,
    new Date().toISOString(),
  );
}
