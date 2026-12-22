import { describe, expect, it, vi, afterEach } from "vitest";
import { forecastUrl, parseForecast, fetchForecast } from "../server/weather";

const input = {
  daily: {
    time: ["2026-12-22", "2026-12-23", "2026-12-24"],
    temperature_2m_min: [12, 13, 14],
    temperature_2m_max: [23, 24, 25],
    precipitation_probability_max: [10, 20, 30],
  },
};
afterEach(() => vi.unstubAllGlobals());
describe("field forecast", () => {
  it("requests only the fixed provider with validated coordinates and timezone", () => {
    const url = forecastUrl(0, 0, "Asia/Kolkata");
    expect(url.hostname).toBe("api.open-meteo.com");
    expect(url.searchParams.get("timezone")).toBe("Asia/Kolkata");
    expect(() => forecastUrl(91, 0, "UTC")).toThrow();
  });
  it("maps validated daily values with retrieval time", () => {
    const parsed = parseForecast(
      input,
      "Asia/Kolkata",
      "2026-12-22T12:00:00.000Z",
    );
    expect(parsed.days[0]).toEqual({
      date: "2026-12-22",
      min: 12,
      max: 23,
      rain: 10,
    });
    expect(parsed.source).toBe("Open-Meteo");
  });
  it("rejects malformed and out-of-range data", () => {
    expect(() =>
      parseForecast(
        {
          daily: { ...input.daily, precipitation_probability_max: [0, 101, 0] },
        },
        "UTC",
        new Date().toISOString(),
      ),
    ).toThrow();
    expect(() =>
      parseForecast(
        {
          daily: {
            ...input.daily,
            time: ["2026-02-30", "2026-12-23", "2026-12-24"],
          },
        },
        "UTC",
        new Date().toISOString(),
      ),
    ).toThrow();
  });
  it("rejects oversized responses and provider errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response("x", { headers: { "content-length": "99999" } }),
        )
        .mockResolvedValueOnce(new Response("", { status: 503 })),
    );
    await expect(fetchForecast(0, 0, "UTC")).rejects.toThrow();
    await expect(fetchForecast(0, 0, "UTC")).rejects.toThrow();
  });
});
