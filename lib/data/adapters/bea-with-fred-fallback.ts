import { fredFallbackForBeaSource } from "../source-registry";
import type { AdapterOptions, IndicatorReading, IndicatorSourceDefinition } from "../types";
import { fetchBeaReadings } from "./bea";
import { fetchFredReadings } from "./fred";

type BeaFallbackOptions = AdapterOptions & {
  beaApiKey?: string;
  fredApiKey?: string;
};

/** Keep BEA primary, but recover Core PCE when BEA transiently fails. */
export async function fetchBeaReadingsWithFredFallback(
  sources: readonly IndicatorSourceDefinition[],
  options: BeaFallbackOptions = {},
): Promise<IndicatorReading[]> {
  const directReadings = await fetchBeaReadings(sources, options.beaApiKey, options);
  const unavailableIds = new Set(
    directReadings
      .filter((reading) => reading.freshness === "unavailable")
      .map((reading) => reading.id),
  );

  if (!options.fredApiKey || unavailableIds.size === 0) return directReadings;

  const fallbackSources = sources
    .filter((source) => unavailableIds.has(source.id))
    .map(fredFallbackForBeaSource)
    .filter((source): source is IndicatorSourceDefinition => source !== null);
  if (fallbackSources.length === 0) return directReadings;

  const fallbackReadings = await fetchFredReadings(fallbackSources, options.fredApiKey, options);
  const successfulFallbacks = new Map(
    fallbackReadings
      .filter((reading) => reading.freshness !== "unavailable")
      .map((reading) => [reading.id, reading]),
  );
  return directReadings.map((reading) => successfulFallbacks.get(reading.id) ?? reading);
}
