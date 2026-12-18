// Fog Mode — Pure TypeScript Connection Risk Engine
// Zero AWS SDK dependencies. Fully testable with Vitest.

export type MobilityPreset = "SOLO_LIGHT" | "HEAVY_LUGGAGE" | "ELDERLY_WHEELCHAIR";

export type PlatformScenario =
  | "SAME_PLATFORM"
  | "FOOT_OVER_BRIDGE"
  | "ELEVATOR_AVAILABLE"
  | "STAIRS_ONLY";

export type RiskState = "SAFE" | "WATCH" | "AT_RISK" | "MISSED";

export type ReasonCode =
  | "ON_TIME"
  | "MINOR_DELAY"
  | "STALE_TELEMETRY"
  | "TIGHT_BUFFER"
  | "PLATFORM_SWAP_PENALTY"
  | "FOG_CROWD_MULTIPLIER"
  | "CONNECTION_MISSED"
  | "FALLBACK_REQUIRED";

export type ChaosPreset =
  | "NORMAL_WINTER_HAZE"
  | "GPS_BLACKOUT"
  | "SUDDEN_FOG_CASCADE"
  | "PLATFORM_SWAP_OSCILLATION";

export interface TelemetryPing {
  journeyId: string;
  legId: string;
  trainNumber: string;
  station: string;
  scheduledEta: string; // ISO 8601
  actualEta?: string; // ISO 8601, undefined when patchy/stale
  lastPingAt: string; // ISO 8601 — when this telemetry was last refreshed
  platform?: number;
  status: "scheduled" | "delayed" | "cancelled" | "arrived" | "departed";
}

export interface CorridorLeg {
  legId: string;
  trainNumber: string;
  from: string;
  to: string;
  platform: number;
  baseTransferMinutes: number; // typical walking time on this junction
}

export interface Corridor {
  corridorId: string;
  name: string;
  legs: CorridorLeg[];
  onwardCandidates: OnwardTrain[];
}

export interface OnwardTrain {
  trainNumber: string;
  from: string;
  to: string;
  departure: string; // ISO 8601
  platform: number;
  availableSeats?: number;
  marginMinutes: number; // filled in by fallback finder
  confidenceTag: "HIGH" | "MEDIUM" | "LOW"; // filled in by fallback finder
}

export interface MobilityConfig {
  baseBufferMinutes: number;
  fogMultiplier: number;
  crowdMultiplier: number;
  description: string;
}

export interface UncertaintyBand {
  earliestEta: string; // ISO 8601
  expectedEta: string; // ISO 8601
  worstCaseEta: string; // ISO 8601
  confidence: number; // 0.0 to 1.0
  minutesSinceLastPing: number;
  stalenessLabel: "FRESH" | "AGING" | "STALE" | "BLACKOUT";
}

export interface BufferCalculation {
  requiredBufferMinutes: number;
  baseWalkMinutes: number;
  platformChangePenaltyMinutes: number;
  fogCrowdMultiplier: number;
  mobilityBufferMinutes: number;
}

export interface RiskEvaluation {
  journeyId: string;
  state: RiskState;
  previousState?: RiskState;
  transitioned: boolean;
  reasonCodes: ReasonCode[];
  uncertaintyBand: UncertaintyBand;
  buffer: BufferCalculation;
  cooldownActive: boolean;
  idempotencyKey: string;
  shouldAlert: boolean;
  evaluatedAt: string; // ISO 8601
}

export interface FallbackConnection {
  train: OnwardTrain;
  marginMinutes: number;
  feasible: boolean;
  confidenceTag: "HIGH" | "MEDIUM" | "LOW";
}

export interface FallbackResult {
  primary: FallbackConnection | null;
  alternatives: FallbackConnection[];
  allRanked: FallbackConnection[];
}

export interface TelemetryProvider {
  getLatestPing(legId: string): Promise<TelemetryPing | null>;
  getOnwardCandidates(station: string, after: string): Promise<OnwardTrain[]>;
}

export interface EngineConfig {
  cooldownMinutes: number;
  staleThresholdMinutes: number;
  blackoutThresholdMinutes: number;
  defaultMobility: MobilityPreset;
  defaultPlatform: PlatformScenario;
}

export const DEFAULT_CONFIG: EngineConfig = {
  cooldownMinutes: 10,
  staleThresholdMinutes: 45,
  blackoutThresholdMinutes: 90,
  defaultMobility: "SOLO_LIGHT",
  defaultPlatform: "SAME_PLATFORM",
};

export const MOBILITY_CONFIGS: Record<MobilityPreset, MobilityConfig> = {
  SOLO_LIGHT: {
    baseBufferMinutes: 5,
    fogMultiplier: 1.0,
    crowdMultiplier: 1.0,
    description: "Solo traveller, light baggage",
  },
  HEAVY_LUGGAGE: {
    baseBufferMinutes: 10,
    fogMultiplier: 1.25,
    crowdMultiplier: 1.15,
    description: "Heavy luggage — slower platform movement",
  },
  ELDERLY_WHEELCHAIR: {
    baseBufferMinutes: 15,
    fogMultiplier: 1.5,
    crowdMultiplier: 1.3,
    description: "Elderly / wheelchair — needs elevators, extra time",
  },
};

export const PLATFORM_PENALTIES: Record<PlatformScenario, number> = {
  SAME_PLATFORM: 0,
  FOOT_OVER_BRIDGE: 5,
  ELEVATOR_AVAILABLE: 3,
  STAIRS_ONLY: 7,
};
