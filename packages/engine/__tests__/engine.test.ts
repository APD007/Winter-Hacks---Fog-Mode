import { describe, it, expect } from "vitest";
import {
  evaluateConnectionRisk,
  generateIdempotencyKey,
  isTelemetryStale,
  type TrainLeg,
  type EngineConfig,
} from "./index";

const leg1OnTime: TrainLeg = {
  legId: "leg-1",
  trainNumber: "12345",
  from: "New Delhi",
  to: "Agra",
  scheduledArrival: "2026-12-20T08:00:00+05:30",
  actualArrival: "2026-12-20T08:00:00+05:30",
  status: "arrived",
  platform: 2,
};

const leg2DepartsLater: TrainLeg = {
  legId: "leg-2",
  trainNumber: "12346",
  from: "Agra",
  to: "Jaipur",
  scheduledArrival: "2026-12-20T08:00:00+05:30",
  scheduledDeparture: "2026-12-20T09:00:00+05:30",
  status: "scheduled",
  platform: 4,
};

describe("generateIdempotencyKey", () => {
  it("returns a deterministic key for the same leg pair within the same window", () => {
    const a = generateIdempotencyKey("leg-1", "leg-2");
    const b = generateIdempotencyKey("leg-1", "leg-2");
    expect(a).toBe(b);
    expect(a).toContain("fog:leg-1:leg-2:");
  });

  it("changes key across different windows", () => {
    // Different leg pairs produce different keys
    const a = generateIdempotencyKey("leg-1", "leg-2");
    const b = generateIdempotencyKey("leg-1", "leg-3");
    expect(a).not.toBe(b);
  });
});

describe("isTelemetryStale", () => {
  it("returns true when no lastUpdated is provided", () => {
    expect(isTelemetryStale(undefined)).toBe(true);
  });

  it("returns false for recent telemetry", () => {
    const now = new Date().toISOString();
    expect(isTelemetryStale(now, 15)).toBe(false);
  });

  it("returns true for old telemetry", () => {
    const stale = new Date(Date.now() - 30 * 60 * 1000).toISOString(); // 30 min ago
    expect(isTelemetryStale(stale, 15)).toBe(true);
  });
});

describe("evaluateConnectionRisk", () => {
  const baseConfig: EngineConfig = { platformChangeMinutes: 10, stalenessThresholdMinutes: 15 };

  it("returns safe when both legs on schedule with ample buffer", () => {
    const result = evaluateConnectionRisk(leg1OnTime, leg2DepartsLater, baseConfig);
    expect(result.riskLevel).toBe("safe");
    expect(result.platformChangeMinutes).toBe(10);
    expect(result.idempotencyKey).toContain("fog:");
  });

  it("returns at-risk when buffer is under 10 minutes", () => {
    const tightLeg2: TrainLeg = { ...leg2DepartsLater, scheduledDeparture: "2026-12-20T08:15:00+05:30" };
    const result = evaluateConnectionRisk(leg1OnTime, tightLeg2, baseConfig);
    expect(result.riskLevel).toBe("at-risk");
    expect(result.reason).toContain("buffer");
  });

  it("returns missed when first train arrives after second departs", () => {
    const lateLeg1: TrainLeg = { ...leg1OnTime, actualArrival: "2026-12-20T09:30:00+05:30" };
    const result = evaluateConnectionRisk(lateLeg1, leg2DepartsLater, baseConfig);
    expect(result.riskLevel).toBe("missed");
    expect(result.recommendedAction).toContain("alternative");
  });

  it("returns at-risk when telemetry is stale", () => {
    const staleLeg1: TrainLeg = {
      ...leg1OnTime,
      actualArrival: new Date(Date.now() - 60 * 60 * 1000).toISOString(), // 1 hour ago
      scheduledArrival: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    };
    const result = evaluateConnectionRisk(staleLeg1, leg2DepartsLater, baseConfig);
    expect(result.riskLevel).toBe("at-risk");
    expect(result.telemetryStale).toBe(true);
    expect(result.reason).toContain("patchy");
  });

  it("returns missed when a leg is cancelled", () => {
    const cancelledLeg2: TrainLeg = { ...leg2DepartsLater, status: "cancelled" };
    const result = evaluateConnectionRisk(leg1OnTime, cancelledLeg2, baseConfig);
    expect(result.riskLevel).toBe("missed");
  });
});
