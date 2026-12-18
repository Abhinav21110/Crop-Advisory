import { useQuery } from "@tanstack/react-query";
import { MapPin, CloudSun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fieldRequest } from "@/services/fieldWorkspace";

type Weather = {
  location: string;
  source: string;
  sourceUrl: string;
  updatedAt: string;
  timezone: string;
  temperatureC: number;
  precipitationChance: number;
  forecastDate: string;
};

function useWeather(fieldId: string) {
  return useQuery({
    queryKey: ["workspace-weather", fieldId],
    queryFn: async () => {
      const data = await fieldRequest<Weather>(
        `/api/workspace/weather?fieldId=${encodeURIComponent(fieldId)}`,
      );
      const dateParts =
        typeof data?.forecastDate === "string"
          ? data.forecastDate.match(/^(\d{4})-(\d{2})-(\d{2})$/)
          : null;
      const parsedForecastDate = dateParts
        ? new Date(
            Date.UTC(
              Number(dateParts[1]),
              Number(dateParts[2]) - 1,
              Number(dateParts[3]),
            ),
          )
        : null;
      const isValidForecastDate = Boolean(
        dateParts &&
        parsedForecastDate?.toISOString().slice(0, 10) === data?.forecastDate,
      );
      if (
        !data ||
        typeof data.location !== "string" ||
        typeof data.source !== "string" ||
        typeof data.sourceUrl !== "string" ||
        typeof data.updatedAt !== "string" ||
        typeof data.timezone !== "string" ||
        !Number.isFinite(data.temperatureC) ||
        !Number.isFinite(data.precipitationChance) ||
        !isValidForecastDate ||
        !Number.isFinite(Date.parse(data.updatedAt)) ||
        data.precipitationChance < 0 ||
        data.precipitationChance > 100
      ) {
        throw new Error(
          "The weather service returned incomplete forecast details.",
        );
      }
      try {
        new Intl.DateTimeFormat(undefined, { timeZone: data.timezone });
        if (new URL(data.sourceUrl).protocol !== "https:") {
          throw new Error("Source URL must use HTTPS.");
        }
      } catch {
        throw new Error(
          "The weather service returned invalid location or source details.",
        );
      }
      return data;
    },
    retry: false,
    refetchOnWindowFocus: true,
  });
}

export default function WeatherPanel({ fieldId }: { fieldId: string }) {
  const weather = useWeather(fieldId);
  const forecastDate = weather.data?.forecastDate;
  const formattedForecastDate = forecastDate
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeZone: "UTC",
      }).format(new Date(`${forecastDate}T12:00:00Z`))
    : null;
  const updated = weather.data
    ? new Intl.DateTimeFormat("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: weather.data.timezone,
        timeZoneName: "short",
      }).format(new Date(weather.data.updatedAt))
    : null;
  return (
    <section
      className="weather-panel"
      aria-labelledby="weather-heading"
      aria-busy={weather.isPending}
    >
      <div className="weather-heading-row">
        <div>
          <h3 id="weather-heading">
            <CloudSun size={23} aria-hidden="true" /> Weather
          </h3>
        </div>
        {weather.data && (
          <p className="weather-place">
            <MapPin size={15} aria-hidden="true" />
            {weather.data.location}
          </p>
        )}
      </div>
      {weather.isPending ? (
        <p className="weather-state" role="status">
          Loading local forecast…
        </p>
      ) : weather.isError ? (
        <div className="weather-state" role="status">
          <span>Weather is unavailable right now.</span>
          <Button
            className="weather-retry"
            type="button"
            onClick={() => weather.refetch()}
            disabled={weather.isFetching}
          >
            {weather.isFetching ? "Trying again…" : "Try again"}
          </Button>
        </div>
      ) : weather.data ? (
        <>
          <div className="weather-values">
            <div>
              <span>Current temperature</span>
              <strong>{weather.data.temperatureC}°C</strong>
            </div>
            <div>
              <span>Peak precipitation chance · {formattedForecastDate}</span>
              <strong>{weather.data.precipitationChance}%</strong>
            </div>
          </div>
          <div className="weather-meta">
            <span>
              Forecast retrieved{" "}
              <time dateTime={weather.data.updatedAt}>{updated}</time> (
              {weather.data.timezone})
            </span>
            <span>
              Source:{" "}
              <a href={weather.data.sourceUrl} target="_blank" rel="noreferrer">
                {weather.data.source}
              </a>
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}
