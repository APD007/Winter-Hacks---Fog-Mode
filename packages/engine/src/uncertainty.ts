// Fog Mode — Exponential staleness confidence decay & arrival uncertainty band

import type {
  TelemetryPing,
  UncertaintyBand,
  EngineConfig,
} from "./types";
import { DEFAULT_CONFIG } from "./types";

const MS_PER_MIN = 60_000;
const DECAY_HALF_LIFE_MINUTES = 30; // confidence halves every 30m of staleness

function isoNow(): string {
  return new Date().toISOString();
}

function parseIso(iso: string): Date {
  return new Date(iso);
}

export function minutesSince(lastIso: string): number {
  return (Date.now() - new Date(lastIso).getTime()) / MS_PER_MIN;
}

/**
 * Exponential confidence decay: 1.0 at t=0, 0.5 at halfLife, tending to 0.
 */
export function confidenceFromMinutes(minutes: number): number {
  return Math.exp((-Math.LN2 * minutes) / DECAY_HALF_LIFE_MINUTES);
}

export function stalenessLabel(minutes: number): "FRESH" | "AGING" | "STALE" | "BLACKOUT" {
  if (minutes < 15) return "FRESH";
  if (minutes < 45) return "AGING";
  if (minutes < 90) return "STALE";
  return "BLACKOUT";
}

export function calculateUncertaintyBand(
  ping: TelemetryPing,
  config: EngineConfig = DEFAULT_CONFIG as EngineConfig,
): UncertaintyBand {
  const now = Date.now();
  const minsSincePing = minutesSince(ping.lastPingAt);
  const scheduledDate = parseIso(ping.scheduledEta);
  const scheduledMs = scheduledDate.getTime();

  // Use current date if actualEta is missing to avoid "Invalid time"
  const actualDate = ping.actualEta ? parseIso(ping.actualEta) : scheduledDate;
  const actualMs = actualDate.getTime();

  const expectedMs = ping.actualEta ? actualMs : scheduledMs;
  const confidence = confidenceFromMinutes(minsSincePing);

  // ... (rest of function same)
  const baseUncertaintyMs = 5 * MS_PER_MIN;
  const maxUncertaintyMs = 45 * MS_PER_MIN;
  const uncertaintyMs = baseUncertaintyMs + (1 - confidence) * (maxUncertaintyMs - baseUncertaintyMs);

  const earliestMs = expectedMs - uncertaintyMs;
  const worstCaseMs = expectedMs + uncertaintyMs;

  return {
    earliestEta: new Date(earliestMs).toISOString(),
    expectedEta: new Date(expectedMs).toISOString(),
    worstCaseEta: new Date(worstCaseMs).toISOString(),
    confidence,
    minutesSinceLastPing: Math.round(minsSincePing),
    stalenessLabel: stalenessLabel(minsSincePing),
  };
}
