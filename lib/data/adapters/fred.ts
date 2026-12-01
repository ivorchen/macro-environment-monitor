import { createReading, unavailableReading } from "../freshness";
import type { AdapterOptions, IndicatorReading, IndicatorSourceDefinition } from "../types";

type FredResponse = {
  observations?: FredObservation[];
  error_message?: string;
};

type FredObservation = {
  date: string;
  value: string;
};

function numericObservations(observations: FredObservation[] | undefined) {
  return (observations ?? []).filter((observation) => {
    const value = Number(observation.value);
    return observation.value !== "." && Number.isFinite(value);
  });
}

function resolveFredValue(
  source: IndicatorSourceDefinition,
  observations: FredObservation[],
): { value: number; observation: FredObservation } | null {
  const latest = observations[0];
  if (!latest) return null;

  if (source.calculation === "period-change") {
    const previous = observations[1];
    return previous ? { value: Number(latest.value) - Number(previous.value), observation: latest } : null;
  }

  if (source.calculation === "year-over-year-percent") {
    for (const candidate of observations) {
      const candidateDate = new Date(`${candidate.date}T00:00:00Z`);
      const previousYear = observations.find((observation) => {
        const observationDate = new Date(`${observation.date}T00:00:00Z`);
        return (
          observationDate.getUTCFullYear() === candidateDate.getUTCFullYear() - 1 &&
          observationDate.getUTCMonth() === candidateDate.getUTCMonth() &&
          Number(observation.value) !== 0
        );
      });
      if (previousYear) {
        return {
          value: (Number(candidate.value) / Number(previousYear.value) - 1) * 100,
          observation: candidate,
        };
      }
    }
    return null;
  }

  return { value: Number(latest.value), observation: latest };
}

export async function fetchFredReadings(
  sources: readonly IndicatorSourceDefinition[],
  apiKey: string | undefined,
  options: AdapterOptions = {},
): Promise<IndicatorReading[]> {
  const now = options.now ?? new Date();
  const fetcher = options.fetcher ?? fetch;

  if (!apiKey) {
    return sources.map((source) =>
      unavailableReading(
        source,
        "configuration-required",
        "Add FRED_API_KEY to enable this source.",
        now,
      ),
    );
  }

  return Promise.all(
    sources.map(async (source) => {
      try {
        const url = new URL("https://api.stlouisfed.org/fred/series/observations");
        url.searchParams.set("series_id", source.seriesId ?? "");
        url.searchParams.set("api_key", apiKey);
        url.searchParams.set("file_type", "json");
        url.searchParams.set("sort_order", "desc");
        url.searchParams.set(
          "limit",
          source.calculation === "year-over-year-percent" ? "24" : "12",
        );

        const response = await fetcher(url, {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(8_000),
        });
        const payload = (await response.json()) as FredResponse;

        if (!response.ok) {
          throw new Error(payload.error_message || `FRED returned ${response.status}`);
        }

        const observations = numericObservations(payload.observations);
        const resolved = resolveFredValue(source, observations);

        if (!resolved) {
          return unavailableReading(source, "missing-observation", "FRED returned insufficient numeric observations for this calculation.", now);
        }

        const reading = createReading(source, resolved.value, resolved.observation.date, now);
        if (source.calculation === "year-over-year-percent" && resolved.observation !== observations[0]) {
          reading.latestSourceObservationDate = observations[0].date;
        }
        return reading;
      } catch (error) {
        return unavailableReading(
          source,
          "source-failed",
          error instanceof Error ? error.message : "FRED request failed.",
          now,
        );
      }
    }),
  );
}
