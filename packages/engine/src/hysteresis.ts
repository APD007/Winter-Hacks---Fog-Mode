// Fog Mode — Hysteresis state machine for connection risk
// States: SAFE -> WATCH -> AT_RISK -> MISSED
// Asymmetric entry/exit thresholds prevent alert flapping.

import type {
  RiskState,
  ReasonCode,
  RiskEvaluation,
  UncertaintyBand,
  BufferCalculation,
  TelemetryPing,
  EngineConfig,
} from "./types";

export const STATE_RANK: Record<RiskState, number> = {
  SAFE: 0,
  WATCH: 1,
  AT_RISK: 2,
  MISSED: 3,
};

// Margin thresholds (minutes) for entering each state from the one below.
// To ENTER AT_RISK you need <= 15 min margin; to EXIT back to WATCH you need > 25 min.
const ENTRY_THRESHOLDS: Record<RiskState, number> = {
  SAFE: Infinity,
  WATCH: 30,
  AT_RISK: 15,
  MISSED: -5,
};

const EXIT_THRESHOLDS: Record<RiskState, number> = {
  SAFE: -Infinity,
  WATCH: 40,
  AT_RISK: 25,
  MISSED: 5,
};

export function buildIdempotencyKey(
  journeyId: string,
  targetState: RiskState,
  delayBucketMinutes: number,
): string {
  const bucket = Math.floor(delayBucketMinutes / 5) * 5;
  return `fog:${journeyId}:${targetState}:${bucket}`;
}

export function evaluateRiskState({
  ping,
  band,
  buffer,
  previousState,
  journeyId,
  config,
}: {
  ping: TelemetryPing;
  band: UncertaintyBand;
  buffer: BufferCalculation;
  previousState?: RiskState;
  journeyId: string;
  config: EngineConfig;
}): {
  state: RiskState;
  transitioned: boolean;
  reasonCodes: ReasonCode[];
  cooldownActive: boolean;
  idempotencyKey: string;
  shouldAlert: boolean;
} {
  const now = Date.now();
  const expectedMs = new Date(band.expectedEta).getTime();
  const worstCaseMs = new Date(band.worstCaseEta).getTime();

  // Available margin: expected arrival to worst-case buffer consumption.
  // Simplified: margin = how many minutes of buffer remain before worst-case Eta exceeds buffer.
  const marginMinutes = Math.max(0, Math.round((expectedMs - now) / (1000 * 60)));

  const reasonCodes: ReasonCode[] = [];

  // Determine candidate state based on margin + staleness
  let candidateState: RiskState = "SAFE";

  if (ping.status === "cancelled" || band.stalenessLabel === "BLACKOUT" && marginMinutes < buffer.requiredBufferMinutes) {
    candidateState = "MISSED";
    reasonCodes.push("CONNECTION_MISSED");
  } else if (band.stalenessLabel === "BLACKOUT") {
    candidateState = "WATCH";
    reasonCodes.push("STALE_TELEMETRY");
  } else if (marginMinutes <= buffer.requiredBufferMinutes && marginMinutes > 0) {
    candidateState = "AT_RISK";
    reasonCodes.push("TIGHT_BUFFER");
  } else if (marginMinutes <= buffer.requiredBufferMinutes + 15) {
    candidateState = "WATCH";
    reasonCodes.push("MINOR_DELAY");
  } else if (band.stalenessLabel === "STALE") {
    candidateState = "WATCH";
    reasonCodes.push("STALE_TELEMETRY");
  }

  // Platform swap penalty escalation
  if (buffer.platformChangePenaltyMinutes > 0 && candidateState === "WATCH") {
    candidateState = "AT_RISK";
    reasonCodes.push("PLATFORM_SWAP_PENALTY");
  }

  // Fog/crowd multiplier: only contributes as a reason code, not automatic escalation
  if (buffer.fogCrowdMultiplier > 1.1 && candidateState === "SAFE" && marginMinutes > 0 && marginMinutes <= 45) {
    candidateState = "WATCH";
    reasonCodes.push("FOG_CROWD_MULTIPLIER");
  }

  // Hysteresis: don't downgrade easily
  let finalState: RiskState = previousState ?? candidateState;
  let transitioned = previousState === undefined; // initial entry counts as a transition

  if (previousState !== undefined) {
    if (STATE_RANK[candidateState] > STATE_RANK[finalState]) {
      // Escalation: always allow upward transitions
      finalState = candidateState;
      transitioned = true;
    } else if (STATE_RANK[candidateState] < STATE_RANK[finalState]) {
      // De-escalation: require exit threshold to be met
      const exitThreshold = EXIT_THRESHOLDS[finalState];
      if (marginMinutes > exitThreshold) {
        finalState = candidateState;
        transitioned = true;
      }
      // else: stay in current state (hysteresis hold)
    }
  }

  // Cooldown check
  const cooldownActive = previousState === finalState && transitioned === false;

  const delayBucket = Math.max(0, Math.round((worstCaseMs - now) / (1000 * 60)));
  const idempotencyKey = buildIdempotencyKey(journeyId, finalState, delayBucket);

  // Alert only on genuine escalation transitions, not on sustained state
  const shouldAlert = transitioned && (finalState === "AT_RISK" || finalState === "MISSED");

  return {
    state: finalState,
    transitioned,
    reasonCodes,
    cooldownActive,
    idempotencyKey,
    shouldAlert,
  };
}

export function buildRiskEvaluation({
  journeyId,
  ping,
  band,
  buffer,
  previousState,
  config,
}: {
  journeyId: string;
  ping: TelemetryPing;
  band: UncertaintyBand;
  buffer: BufferCalculation;
  previousState?: RiskState;
  config: EngineConfig;
}): RiskEvaluation {
  const { state, transitioned, reasonCodes, cooldownActive, idempotencyKey, shouldAlert } =
    evaluateRiskState({ ping, band, buffer, previousState, journeyId, config });

  return {
    journeyId,
    state,
    previousState,
    transitioned,
    reasonCodes,
    uncertaintyBand: band,
    buffer,
    cooldownActive,
    idempotencyKey,
    shouldAlert,
    evaluatedAt: new Date().toISOString(),
  };
}
