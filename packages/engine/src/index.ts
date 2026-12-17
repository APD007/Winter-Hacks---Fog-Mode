// Fog Mode — Pure evaluation engine
// No AWS dependencies, no framework dependencies. Easy to unit test and run locally.

export type RiskLevel = "safe" | "at-risk" | "missed";

export interface TrainLeg {
  legId: string;
  trainNumber: string;
  from: string;
  to: string;
  scheduledArrival: string; // ISO 8601
  actualArrival?: string; // ISO 8601, undefined when patchy/missing
  scheduledDeparture?: string; // ISO 8601, for the connecting leg
  platform?: number;
  status: "scheduled" | "delayed" | "cancelled" | "arrived" | "departed";
}

export interface ConnectionEvaluation {
  evaluationId: string;
  idempotencyKey: string;
  leg1Id: string;
  leg2Id: string;
  evaluatedAt: string; // ISO 8601
  riskLevel: RiskLevel;
  reason: string;
  recommendedAction: string;
  platformChangeMinutes: number;
  telemetryStale: boolean;
  lastTelemetryUpdate?: string;
}

export interface EngineConfig {
  platformChangeMinutes: number;
  stalenessThresholdMinutes: number;
}

const DEFAULT_CONFIG: EngineConfig = {
  platformChangeMinutes: 10,
  stalenessThresholdMinutes: 15,
};

/**
 * Generate a deterministic idempotency key so re-evaluations of the same
 * leg pair within the same window don't create duplicate alerts.
 */
export function generateIdempotencyKey(
  leg1Id: string,
  leg2Id: string,
  evaluationWindowMinutes: number = 30
): string {
  const windowSlot = Math.floor(Date.now() / (evaluationWindowMinutes * 60 * 1000));
  return `fog:${leg1Id}:${leg2Id}:${windowSlot}`;
}

/**
 * Check whether telemetry is stale (patchy/missing updates).
 */
export function isTelemetryStale(
  lastUpdated?: string,
  thresholdMinutes: number = DEFAULT_CONFIG.stalenessThresholdMinutes
): boolean {
  if (!lastUpdated) return true;
  const elapsed = Date.now() - new Date(lastUpdated).getTime();
  return elapsed > thresholdMinutes * 60 * 1000;
}

/**
 * Evaluate connection risk between two legs.
 * The "hard part": patchy telemetry + variable platform change times.
 */
export function evaluateConnectionRisk(
  leg1: TrainLeg,
  leg2: TrainLeg,
  config: EngineConfig = DEFAULT_CONFIG
): ConnectionEvaluation {
  const idempotencyKey = generateIdempotencyKey(leg1.legId, leg2.legId);
  const lastTelemetryUpdate = leg1.actualArrival ?? leg1.scheduledArrival;
  const telemetryStale = isTelemetryStale(lastTelemetryUpdate, config.stalenessThresholdMinutes);

  const actualArrival = leg1.actualArrival ? new Date(leg1.actualArrival).getTime() : null;
  const scheduledArrival = new Date(leg1.scheduledArrival).getTime();
  const leg2Departure = leg2.scheduledDeparture
    ? new Date(leg2.scheduledDeparture).getTime()
    : null;

  let riskLevel: RiskLevel = "safe";
  let reason: string;
  let recommendedAction: string;

  if (leg1.status === "cancelled" || leg2.status === "cancelled") {
    riskLevel = "missed";
    reason = "One or both legs are cancelled.";
    recommendedAction = "Find an alternative train or file a TDR/refund claim.";
  } else if (leg2Departure !== null && actualArrival !== null) {
    const minutesAvailable = (leg2Departure - actualArrival) / (1000 * 60) - config.platformChangeMinutes;

    if (minutesAvailable < 0) {
      riskLevel = "missed";
      reason = `First train arrives ${Math.abs(Math.round(minutesAvailable + config.platformChangeMinutes))} min after the connecting train departs (including ${config.platformChangeMinutes} min platform change).`;
      recommendedAction = "Take the next available service to your destination.";
    } else if (minutesAvailable < 10) {
      riskLevel = "at-risk";
      reason = `Only ${Math.round(minutesAvailable)} min buffer after platform change.`;
      recommendedAction = "Move to the connecting platform immediately; alert sent.";
    } else {
      riskLevel = "safe";
      reason = `${Math.round(minutesAvailable)} min buffer after platform change.`;
      recommendedAction = "Proceed to the connecting platform at leisure.";
    }
  } else if (telemetryStale) {
    riskLevel = "at-risk";
    reason = "Train tracking data is patchy/stale. Connection status cannot be confirmed.";
    recommendedAction = "Assume delay until confirmed. Monitor for updates.";
  } else if (actualArrival !== null && actualArrival > scheduledArrival) {
    const delayMinutes = (actualArrival - scheduledArrival) / (1000 * 60);
    riskLevel = "at-risk";
    reason = `First train is running ${Math.round(delayMinutes)} min late.`;
    recommendedAction = "Verify platform and monitor for platform change.";
  } else {
    riskLevel = "safe";
    reason = "Both legs on schedule.";
    recommendedAction = "Proceed to the connecting platform.";
  }

  return {
    evaluationId: `eval-${Date.now()}`,
    idempotencyKey,
    leg1Id: leg1.legId,
    leg2Id: leg2.legId,
    evaluatedAt: new Date().toISOString(),
    riskLevel,
    reason,
    recommendedAction,
    platformChangeMinutes: config.platformChangeMinutes,
    telemetryStale,
    lastTelemetryUpdate,
  };
}
