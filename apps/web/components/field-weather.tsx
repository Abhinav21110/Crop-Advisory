"use client";
import { useEffect, useState } from "react";
import { localDatabase, type LocalRecord } from "../lib/offline";
import { forecastSchema, type Forecast } from "../lib/forecast";

const copy = {
  en: {
    title: "Field forecast",
    refresh: "Refresh forecast",
    location: "Save confirmed field coordinates to see a forecast.",
    unavailable: "Weather is unavailable. Your journal is still ready to use.",
    loading: "Loading forecast…",
    cached: "Cached forecast",
    stale: "Stale forecast",
    updated: "Retrieved",
    rain: "Rain chance",
    source: "Source",
    pending: "Sync the field location to refresh its forecast.",
  },
  hi: {
    title: "खेत का मौसम पूर्वानुमान",
    refresh: "पूर्वानुमान ताज़ा करें",
    location: "पूर्वानुमान के लिए खेत के पक्के निर्देशांक सहेजें।",
    unavailable: "मौसम उपलब्ध नहीं है। डायरी इस्तेमाल कर सकते हैं।",
    loading: "पूर्वानुमान लोड हो रहा है…",
    cached: "सहेजा हुआ पूर्वानुमान",
    stale: "पुराना पूर्वानुमान",
    updated: "प्राप्त किया",
    rain: "बारिश की संभावना",
    source: "स्रोत",
    pending: "पूर्वानुमान ताज़ा करने के लिए खेत का स्थान सिंक करें।",
  },
};
const staleAfter = 6 * 60 * 60 * 1000;
export function FieldWeather({
  field,
  language,
  ownerId,
}: {
  field: LocalRecord | undefined;
  language: "en" | "hi";
  ownerId: string;
}) {
  const t = copy[language];
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    forecast?: Forecast;
    cached?: boolean;
    failed?: boolean;
    loading?: boolean;
    stale?: boolean;
  }>();
  const lat = field?.data.latitude,
    lon = field?.data.longitude,
    zone = field?.data.timezone;
  const id = field?.id;
  const synced = field?.syncState === "synced";
  const valid =
    typeof lat === "number" &&
    Number.isFinite(lat) &&
    Math.abs(lat) <= 90 &&
    typeof lon === "number" &&
    Number.isFinite(lon) &&
    Math.abs(lon) <= 180 &&
    typeof zone === "string";
  const key = JSON.stringify([ownerId, id, lat, lon, zone]);
  useEffect(() => {
    const online = () => setAttempt((n) => n + 1);
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);
  useEffect(() => {
    if (!id || !valid || !synced) return;
    const controller = new AbortController();
    const metadataKey = "forecast:" + id;
    const metadata = localDatabase(ownerId).metadata;
    async function load() {
      setResult((previous) =>
        previous?.key === key
          ? { ...previous, loading: true }
          : { key, loading: true },
      );
      try {
        if (!navigator.onLine) throw new Error("offline");
        const response = await fetch(
          `/api/fields/${encodeURIComponent(id!)}/weather`,
          {
            signal: controller.signal,
            cache: "no-store",
            headers: {
              "x-cropcare-owner": ownerId,
              "x-cropcare-field-version": String(field?.serverVersion),
            },
          },
        );
        if (!response.ok) throw new Error("unavailable");
        const forecast = forecastSchema.parse(await response.json());
        if (controller.signal.aborted) return;
        await metadata
          .put({ key: metadataKey, value: { location: key, forecast } })
          .catch(() => {});
        if (!controller.signal.aborted)
          setResult({
            key,
            forecast,
            stale: Date.now() - Date.parse(forecast.retrievedAt) > staleAfter,
          });
      } catch {
        if (controller.signal.aborted) return;
        const saved = await metadata.get(metadataKey).catch(() => undefined);
        const snapshot = saved?.value as
          { location?: string; forecast?: unknown } | undefined;
        const parsed = forecastSchema.safeParse(
          snapshot?.location === key ? snapshot.forecast : undefined,
        );
        if (!controller.signal.aborted)
          setResult({
            key,
            forecast: parsed.success ? parsed.data : undefined,
            cached: true,
            failed: true,
            stale: !!(
              parsed.success &&
              Date.now() - Date.parse(parsed.data.retrievedAt) > staleAfter
            ),
          });
      }
    }
    void load();
    return () => controller.abort();
  }, [id, valid, synced, key, ownerId, attempt, field?.serverVersion]);
  const current = result?.key === key ? result : undefined;
  if (!field) return null;
  const stale = current?.stale;
  const dateLabel = new Intl.DateTimeFormat(
    language === "hi" ? "hi-IN" : "en-IN",
    {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    },
  );
  return (
    <section className="panel field-weather" aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className="section-note">
        {String(field.data.locationLabel || field.data.name || "")}
      </p>
      {!valid ? (
        <p>{t.location}</p>
      ) : !synced ? (
        <p>{t.pending}</p>
      ) : (
        <>
          <div aria-live="polite">
            {current?.loading && <p>{t.loading}</p>}
            {current?.failed && !current.loading && !current.forecast && (
              <p>{t.unavailable}</p>
            )}
            {current?.forecast && (
              <>
                {(stale || current.cached) && (
                  <p>{stale ? t.stale : t.cached}</p>
                )}
                <ul className="forecast-days">
                  {current.forecast.days.map((day) => (
                    <li key={day.date}>
                      <time dateTime={day.date}>
                        {dateLabel.format(new Date(day.date))}
                      </time>
                      <strong>
                        {Math.round(day.min)}°–{Math.round(day.max)}°C
                      </strong>
                      <span>
                        {t.rain} {day.rain}%
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="section-note forecast-source">
                  {t.source}:{" "}
                  <a href="https://open-meteo.com/">
                    {current.forecast.source}
                  </a>{" "}
                </p>
                <p className="section-note forecast-retrieved">
                  {t.updated}{" "}
                  <time dateTime={current.forecast.retrievedAt}>
                    {new Intl.DateTimeFormat(
                      language === "hi" ? "hi-IN" : "en-IN",
                      {
                        timeZone: current.forecast.timezone,
                        dateStyle: "medium",
                        timeStyle: "short",
                      },
                    ).format(new Date(current.forecast.retrievedAt))}
                  </time>
                </p>
              </>
            )}
          </div>
          <button
            className="secondary-button"
            type="button"
            aria-disabled={current?.loading}
            onClick={() => {
              if (!current?.loading) setAttempt((n) => n + 1);
            }}
          >
            {t.refresh}
          </button>
        </>
      )}
    </section>
  );
}
