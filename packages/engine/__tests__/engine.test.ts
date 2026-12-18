import { describe, it, expect } from "vitest";
import {
  calculateUncertaintyBand,
  confidenceFromMinutes,
  stalenessLabel,
  calculateBuffer,
  buildRiskEvaluation,
  buildIdempotencyKey,
  findFallbackConnections,
  MOBILITY_CONFIGS,
  PLATFORM_PENALTIES,
  CORRIDORS,
  findCorridor,
  buildNormalWinterHaze,
  buildGpsBlackout,
  buildSuddenFogCascade,
  buildAllOscillationPings,
  type TelemetryPing,
  type RiskState,
  type EngineConfig,
} from "../src/index";

const TEST_JOURNEY = "journey-ndls-cnb-lko-001";
const LEG_ID = "leg-ndls-cnb";

const BASE_CONFIG: EngineConfig = {
  cooldownMinutes: 10,
  staleThresholdMinutes: 45,
  blackoutThresholdMinutes: 90,
  defaultMobility: "SOLO_LIGHT",
  defaultPlatform: "SAME_PLATFORM",
};

function nowIso(): string {
  return new Date().toISOString();
}

function addMinutesToNow(minutes: number): string {
  return new Date(Date.now() + minutes * 60 * 1000).toISOString();
}

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60 * 1000).toISOString();
}

function makePing(overrides: Partial<TelemetryPing> = {}): TelemetryPing {
  return {
    journeyId: TEST_JOURNEY,
    legId: LEG_ID,
    trainNumber: "12033",
    station: "New Delhi (NDLS)",
    scheduledEta: addMinutesToNow(120), // 2 hours from now
    actualEta: undefined,
    lastPingAt: nowIso(),
    platform: 2,
    status: "scheduled",
    ...overrides,
  };
}

describe("corridors seed data", () => {
  it("contains the NDLS->CNB->LKO corridor", () => {
    const c = findCorridor("corridor-ndls-cnb-lko");
    expect(c).toBeDefined();
    expect(c!.name).toContain("Kanpur");
    expect(c!.legs).toHaveLength(2);
  });

  it("contains PNBE->DDU->NDLS and HWH->GAYA->DDU", () => {
    expect(findCorridor("corridor-pnbe-ddu-ndls")).toBeDefined();
    expect(findCorridor("corridor-hwh-gaya-ddu")).toBeDefined();
  });
});

describe("uncertainty band & staleness decay", () => {
  it("fresh on-time ping yields high confidence and narrow band", () => {
    const ping = makePing({
      actualEta: addMinutesToNow(120),
      lastPingAt: minutesAgo(2), // 2m ago
    });
    const band = calculateUncertaintyBand(ping, BASE_CONFIG);

    expect(band.confidence).toBeGreaterThan(0.9);
    expect(band.stalenessLabel).toBe("FRESH");
    expect(band.minutesSinceLastPing).toBeLessThan(15);
    expect(new Date(band.earliestEta).getTime()).toBeLessThanOrEqual(
      new Date(band.expectedEta).getTime()
    );
    expect(new Date(band.expectedEta).getTime()).toBeLessThanOrEqual(
      new Date(band.worstCaseEta).getTime()
    );
  });

  it("120m stale GPS blackout widens band dramatically and confidence decays", () => {
    const fresh = makePing({
      lastPingAt: minutesAgo(2),
    });
    const stale = makePing({
      actualEta: undefined,
      lastPingAt: minutesAgo(120), // 120m ago
    });

    const freshBand = calculateUncertaintyBand(fresh, BASE_CONFIG);
    const staleBand = calculateUncertaintyBand(stale, BASE_CONFIG);

    expect(freshBand.confidence).toBeGreaterThan(staleBand.confidence);
    expect(staleBand.stalenessLabel).toBe("BLACKOUT");
    expect(staleBand.confidence).toBeLessThan(0.3);

    const freshWidth =
      new Date(freshBand.worstCaseEta).getTime() - new Date(freshBand.earliestEta).getTime();
    const staleWidth =
      new Date(staleBand.worstCaseEta).getTime() - new Date(staleBand.earliestEta).getTime();
    expect(staleWidth).toBeGreaterThan(freshWidth * 3);
  });

  it("staleness label thresholds are correct", () => {
    expect(stalenessLabel(10)).toBe("FRESH");
    expect(stalenessLabel(30)).toBe("AGING");
    expect(stalenessLabel(60)).toBe("STALE");
    expect(stalenessLabel(120)).toBe("BLACKOUT");
  });

  it("confidence halves every 30 minutes", () => {
    const c0 = confidenceFromMinutes(0);
    const c30 = confidenceFromMinutes(30);
    const c60 = confidenceFromMinutes(60);
    expect(c0).toBeCloseTo(1.0, 2);
    expect(c30).toBeCloseTo(0.5, 2);
    expect(c60).toBeCloseTo(0.25, 2);
  });
});

describe("platform-transfer buffer calculator", () => {
  it("SOLO_LIGHT same platform has small buffer", () => {
    const buf = calculateBuffer("SAME_PLATFORM", "SOLO_LIGHT");
    expect(buf.requiredBufferMinutes).toBeGreaterThan(0);
    expect(buf.baseWalkMinutes).toBe(5);
    expect(buf.platformChangePenaltyMinutes).toBe(0);
  });

  it("ELDERLY_WHEELCHAIR on foot-over-bridge has largest buffer", () => {
    const solo = calculateBuffer("SAME_PLATFORM", "SOLO_LIGHT");
    const elderlyFob = calculateBuffer("FOOT_OVER_BRIDGE", "ELDERLY_WHEELCHAIR");
    expect(elderlyFob.requiredBufferMinutes).toBeGreaterThan(solo.requiredBufferMinutes);
    expect(elderlyFob.mobilityBufferMinutes).toBe(15);
  });

  it("mobility configs are monotonic in buffer size", () => {
    const solo = MOBILITY_CONFIGS["SOLO_LIGHT"].baseBufferMinutes;
    const heavy = MOBILITY_CONFIGS["HEAVY_LUGGAGE"].baseBufferMinutes;
    const elderly = MOBILITY_CONFIGS["ELDERLY_WHEELCHAIR"].baseBufferMinutes;
    expect(solo).toBeLessThan(heavy);
    expect(heavy).toBeLessThan(elderly);
  });
});

describe("hysteresis state machine", () => {
  it("fresh on-time connection is SAFE with no alert", () => {
    const ping = makePing({
      actualEta: addMinutesToNow(120),
      lastPingAt: minutesAgo(2),
    });
    const band = calculateUncertaintyBand(ping, BASE_CONFIG);
    const buf = calculateBuffer("SAME_PLATFORM", "SOLO_LIGHT");

    const eval1 = buildRiskEvaluation({
      journeyId: TEST_JOURNEY,
      ping,
      band,
      buffer: buf,
      config: BASE_CONFIG,
    });

    expect(eval1.state).toBe("SAFE");
    expect(eval1.shouldAlert).toBe(false);
    expect(eval1.transitioned).toBe(true); // initial entry
    expect(eval1.idempotencyKey).toContain("fog:");
    expect(eval1.idempotencyKey).toContain(TEST_JOURNEY);
  });

  it("oscillation jitter produces at most one alert across jittery pings", () => {
    // 5 pings bouncing around WATCH/AT_RISK threshold
    const pings = [
      makePing({ actualEta: addMinutesToNow(20) }), // margin ~20m
      makePing({ actualEta: addMinutesToNow(12) }), // margin ~12m
      makePing({ actualEta: addMinutesToNow(22) }), // margin ~22m
      makePing({ actualEta: addMinutesToNow(10) }), // margin ~10m
      makePing({ actualEta: addMinutesToNow(25) }), // margin ~25m
    ];

    let previous: RiskState | undefined;
    const keys = new Set<string>();
    let alertCount = 0;

    for (const ping of pings) {
      const band = calculateUncertaintyBand(ping, BASE_CONFIG);
      const buf = calculateBuffer("SAME_PLATFORM", "SOLO_LIGHT");
      const result = buildRiskEvaluation({
        journeyId: TEST_JOURNEY,
        ping,
        band,
        buffer: buf,
        previousState: previous,
        config: BASE_CONFIG,
      });
      previous = result.state;
      keys.add(result.idempotencyKey);
      if (result.shouldAlert) alertCount++;
    }

    // Hysteresis + idempotency: at most ONE alert across oscillation
    expect(alertCount).toBeLessThanOrEqual(1);
    // Different states produce different keys
    expect(keys.size).toBeGreaterThan(1);
  });

  it("deterministic idempotency key equality across identical retries", () => {
    const ping = makePing({ actualEta: addMinutesToNow(10) });
    const band = calculateUncertaintyBand(ping, BASE_CONFIG);
    const buf = calculateBuffer("SAME_PLATFORM", "SOLO_LIGHT");

    const a = buildRiskEvaluation({
      journeyId: TEST_JOURNEY,
      ping,
      band,
      buffer: buf,
      config: BASE_CONFIG,
    });
    const b = buildRiskEvaluation({
      journeyId: TEST_JOURNEY,
      ping,
      band,
      buffer: buf,
      config: BASE_CONFIG,
    });

    expect(a.idempotencyKey).toBe(b.idempotencyKey);
    expect(buildIdempotencyKey(TEST_JOURNEY, "AT_RISK", 10)).toBe(
      buildIdempotencyKey(TEST_JOURNEY, "AT_RISK", 10)
    );
    expect(buildIdempotencyKey(TEST_JOURNEY, "AT_RISK", 10)).not.toBe(
      buildIdempotencyKey(TEST_JOURNEY, "AT_RISK", 15)
    );
  });

  it("ELDERLY_WHEELCHAIR + platform swap escalates vs SOLO_LIGHT same platform", () => {
    const ping = makePing({
      actualEta: addMinutesToNow(35), // ~35m margin — borderline
      lastPingAt: minutesAgo(2),
      platform: 4,
    });
    const band = calculateUncertaintyBand(ping, BASE_CONFIG);

    const soloSame = buildRiskEvaluation({
      journeyId: TEST_JOURNEY,
      ping,
      band,
      buffer: calculateBuffer("SAME_PLATFORM", "SOLO_LIGHT"),
      config: BASE_CONFIG,
    });
    const elderlyFob = buildRiskEvaluation({
      journeyId: TEST_JOURNEY,
      ping,
      band,
      buffer: calculateBuffer("FOOT_OVER_BRIDGE", "ELDERLY_WHEELCHAIR"),
      previousState: soloSame.state,
      config: BASE_CONFIG,
    });

    // Elderly + platform swap should escalate or hold >= solo same-platform
    const rank: Record<RiskState, number> = { SAFE: 0, WATCH: 1, AT_RISK: 2, MISSED: 3 };
    expect(rank[elderlyFob.state]).toBeGreaterThanOrEqual(rank[soloSame.state]);
  });

  it("already-missed connection returns valid ranked fallback trains", () => {
    const ping = makePing({
      actualEta: addMinutesToNow(120),
      lastPingAt: minutesAgo(5),
      status: "cancelled",
    });
    const band = calculateUncertaintyBand(ping, BASE_CONFIG);
    const buf = calculateBuffer("SAME_PLATFORM", "SOLO_LIGHT");

    const result = buildRiskEvaluation({
      journeyId: TEST_JOURNEY,
      ping,
      band,
      buffer: buf,
      config: BASE_CONFIG,
    });

    expect(result.state).toBe("MISSED");
    expect(result.reasonCodes).toContain("CONNECTION_MISSED");

    const corridor = findCorridor("corridor-ndls-cnb-lko");
    const fallback = findFallbackConnections({
      candidates: corridor!.onwardCandidates,
      expectedEta: band.expectedEta,
      requiredBufferMinutes: buf.requiredBufferMinutes,
      earliestEta: band.earliestEta,
      confidence: band.confidence,
    });

    expect(fallback.allRanked.length).toBeGreaterThan(0);
    expect(fallback.primary).toBeDefined();
    if (fallback.primary) {
      expect(fallback.primary.feasible).toBe(true);
      expect(fallback.primary.marginMinutes).toBeDefined();
    }
    // allRanked should be sorted: feasible first, then margin desc
    for (let i = 1; i < fallback.allRanked.length; i++) {
      const prev = fallback.allRanked[i - 1];
      const curr = fallback.allRanked[i];
      if (prev.feasible === curr.feasible) {
        expect(curr.marginMinutes).toBeLessThanOrEqual(prev.marginMinutes);
      }
    }
  });
});

describe("simulator payload builders", () => {
  it("normal winter haze: fresh ping, +15m delay", () => {
    const sim = buildNormalWinterHaze(TEST_JOURNEY, LEG_ID, "12033", "NDLS");
    expect(sim.preset).toBe("NORMAL_WINTER_HAZE");
    expect(sim.ping.actualEta).toBeDefined();
    const band = calculateUncertaintyBand(sim.ping, BASE_CONFIG);
    expect(band.stalenessLabel).toBe("FRESH");
  });

  it("GPS blackout: no actual ETA, 95m stale", () => {
    const sim = buildGpsBlackout(TEST_JOURNEY, LEG_ID, "12033", "NDLS");
    expect(sim.preset).toBe("GPS_BLACKOUT");
    expect(sim.ping.actualEta).toBeUndefined();
    const band = calculateUncertaintyBand(sim.ping, BASE_CONFIG);
    expect(band.stalenessLabel).toBe("BLACKOUT");
    expect(band.confidence).toBeLessThan(0.3);
  });

  it("sudden fog cascade: +95m delay, fresh signal", () => {
    const sim = buildSuddenFogCascade(TEST_JOURNEY, LEG_ID, "12033", "NDLS");
    expect(sim.preset).toBe("SUDDEN_FOG_CASCADE");
    expect(sim.ping.actualEta).toBeDefined();
    const band = calculateUncertaintyBand(sim.ping, BASE_CONFIG);
    expect(band.stalenessLabel).toBe("FRESH");
    // Expected ETA should be ~95m late from scheduled
    const scheduledMs = new Date(sim.ping.scheduledEta).getTime();
    const expectedMs = new Date(band.expectedEta).getTime();
    const delayMinutes = (expectedMs - scheduledMs) / (60 * 1000);
    expect(delayMinutes).toBeGreaterThan(90);
  });

  it("platform swap oscillation: 3 jittery pings hover around threshold", () => {
    const pings = buildAllOscillationPings(TEST_JOURNEY, LEG_ID, "12033", "NDLS");
    expect(pings).toHaveLength(3);
    expect(pings.every((p) => p.preset === "PLATFORM_SWAP_OSCILLATION")).toBe(true);
    expect(pings.every((p) => p.ping.platform === 4)).toBe(true);
    // Actual ETAs should jitter around ~28m
    const sched = new Date(pings[0].ping.scheduledEta).getTime();
    const delays = pings.map((p) => {
      const actual = new Date(p.ping.actualEta!).getTime();
      return (actual - sched) / (60 * 1000);
    });
    expect(delays.some((d) => d < 30)).toBe(true);
    expect(delays.some((d) => d > 30)).toBe(true);
  });
});
