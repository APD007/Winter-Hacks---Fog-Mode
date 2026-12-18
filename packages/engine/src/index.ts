// Fog Mode — Connection Risk Engine public API
// Pure TypeScript, zero AWS SDK dependencies.

import type { RiskState } from "./types";

export type {
  MobilityPreset,
  PlatformScenario,
  RiskState,
  ReasonCode,
  ChaosPreset,
  TelemetryPing,
  CorridorLeg,
  Corridor,
  OnwardTrain,
  MobilityConfig,
  UncertaintyBand,
  BufferCalculation,
  RiskEvaluation,
  FallbackConnection,
  FallbackResult,
  TelemetryProvider,
  EngineConfig,
} from "./types";
export type { SimulatedPingResult } from "./simulator";
export {
  CORRIDORS,
  findCorridor,
} from "./corridors";
export { MOBILITY_CONFIGS, PLATFORM_PENALTIES, DEFAULT_CONFIG } from "./types";
export {
  calculateUncertaintyBand,
  confidenceFromMinutes,
  stalenessLabel,
  minutesSince,
} from "./uncertainty";
export { calculateBuffer } from "./buffer";
export {
  evaluateRiskState,
  buildRiskEvaluation,
  buildIdempotencyKey,
  STATE_RANK,
} from "./hysteresis";
export { findFallbackConnections } from "./fallback";
export {
  buildNormalWinterHaze,
  buildGpsBlackout,
  buildSuddenFogCascade,
  buildPlatformSwapOscillation,
  buildAllOscillationPings,
} from "./simulator";

// NotificationAdapter interface — types only. Live SNS adapter lives in /infra.
export interface NotificationAdapter {
  sendAlert(payload: {
    journeyId: string;
    state: RiskState;
    reason: string;
    idempotencyKey: string;
  }): Promise<void>;
}
