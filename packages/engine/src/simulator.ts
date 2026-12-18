// Fog Mode — Deterministic simulator payload builders for the 4 chaos presets

import type { TelemetryPing, ChaosPreset } from "./types";

// Base time is 2 hours from now so all scheduled/actual ETAs are in the future
function baseTime(): string {
  return new Date(Date.now() + 120 * 60 * 1000).toISOString();
}

function nowIsoMinus(minutes: number): string {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60 * 1000).toISOString();
}

export interface SimulatedPingResult {
  preset: ChaosPreset;
  ping: TelemetryPing;
  description: string;
}

export function buildNormalWinterHaze(
  journeyId: string,
  legId: string,
  trainNumber: string,
  station: string,
): SimulatedPingResult {
  const b = baseTime();
  return {
    preset: "NORMAL_WINTER_HAZE",
    ping: {
      journeyId,
      legId,
      trainNumber,
      station,
      scheduledEta: b,
      actualEta: addMinutes(b, 15),
      lastPingAt: nowIsoMinus(2), // fresh 2m-old signal
      platform: 2,
      status: "delayed",
    },
    description: "+15m delay, fresh 2m-old signal",
  };
}

export function buildGpsBlackout(
  journeyId: string,
  legId: string,
  trainNumber: string,
  station: string,
): SimulatedPingResult {
  const b = baseTime();
  return {
    preset: "GPS_BLACKOUT",
    ping: {
      journeyId,
      legId,
      trainNumber,
      station,
      scheduledEta: b,
      actualEta: undefined, // patchy — no actual ETA
      lastPingAt: nowIsoMinus(95), // 95m stale
      platform: 2,
      status: "delayed",
    },
    description: "95m stale telemetry — widens uncertainty band without panic spam",
  };
}

export function buildSuddenFogCascade(
  journeyId: string,
  legId: string,
  trainNumber: string,
  station: string,
): SimulatedPingResult {
  const b = baseTime();
  return {
    preset: "SUDDEN_FOG_CASCADE",
    ping: {
      journeyId,
      legId,
      trainNumber,
      station,
      scheduledEta: b,
      actualEta: addMinutes(b, 95), // +95m delay
      lastPingAt: nowIsoMinus(5), // fresh but very late
      platform: 2,
      status: "delayed",
    },
    description: "+95m delay — transitions to AT_RISK/MISSED, fires exactly ONE SNS email",
  };
}

export function buildPlatformSwapOscillation(
  journeyId: string,
  legId: string,
  trainNumber: string,
  station: string,
  oscillationIndex: number,
): SimulatedPingResult {
  const b = baseTime();
  const offsets = [-2, 0, +2]; // minutes around the threshold
  const offset = offsets[oscillationIndex % 3];

  return {
    preset: "PLATFORM_SWAP_OSCILLATION",
    ping: {
      journeyId,
      legId,
      trainNumber,
      station,
      scheduledEta: b,
      actualEta: addMinutes(b, 28 + offset),
      lastPingAt: nowIsoMinus(1),
      platform: 4, // platform swap from leg 1's platform 2
      status: "delayed",
    },
    description: `Jittery ping ${oscillationIndex + 1}/3 hovering around threshold — proves hysteresis + idempotency`,
  };
}

export function buildAllOscillationPings(
  journeyId: string,
  legId: string,
  trainNumber: string,
  station: string,
): SimulatedPingResult[] {
  return [0, 1, 2].map((i) =>
    buildPlatformSwapOscillation(journeyId, legId, trainNumber, station, i)
  );
}
