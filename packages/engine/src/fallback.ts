// Fog Mode — Ranked fallback connection finder
// Given an expected ETA + required buffer, return next connecting trains
// ranked by safest feasible margin.

import type {
  OnwardTrain,
  FallbackConnection,
  FallbackResult,
  UncertaintyBand,
  BufferCalculation,
} from "./types";

function parseIso(iso: string): Date {
  return new Date(iso);
}

export function findFallbackConnections({
  candidates,
  expectedEta,
  requiredBufferMinutes,
  earliestEta,
  confidence,
}: {
  candidates: OnwardTrain[];
  expectedEta: string;
  requiredBufferMinutes: number;
  earliestEta: string;
  confidence: number;
}): FallbackResult {
  const expectedMs = parseIso(expectedEta).getTime();
  const earliestMs = parseIso(earliestEta).getTime();
  const bufferMs = requiredBufferMinutes * 60 * 1000;

  const primaryThresholdMs = expectedMs + bufferMs; // safest feasible margin
  const tightThresholdMs = earliestMs + bufferMs;   // tighter alternatives

  const ranked: FallbackConnection[] = candidates.map((train) => {
    const depMs = parseIso(train.departure).getTime();
    const marginMs = depMs - expectedMs - bufferMs;
    const marginMinutes = Math.round(marginMs / (1000 * 60));
    const feasible = marginMinutes >= 0;

    let confidenceTag: "HIGH" | "MEDIUM" | "LOW";
    if (marginMinutes >= 30) confidenceTag = "HIGH";
    else if (marginMinutes >= 10) confidenceTag = "MEDIUM";
    else confidenceTag = "LOW";

    // Override with telemetry confidence if very low
    if (confidence < 0.4 && confidenceTag === "HIGH") confidenceTag = "MEDIUM";
    if (confidence < 0.2) confidenceTag = "LOW";

    return {
      train: { ...train, marginMinutes, confidenceTag },
      marginMinutes,
      feasible,
      confidenceTag,
    };
  });

  // Sort: feasible first, then by margin descending
  ranked.sort((a, b) => {
    if (a.feasible === b.feasible) return b.marginMinutes - a.marginMinutes;
    return a.feasible ? -1 : 1;
  });

  const primary = ranked.find((r) => r.feasible) ?? null;
  const alternatives = ranked.filter(
    (r) => !r.feasible && r.marginMinutes >= (tightThresholdMs - expectedMs - bufferMs) / (1000 * 60) - 60
  );

  return {
    primary,
    alternatives,
    allRanked: ranked,
  };
}
