// Fog Mode — Dynamic platform-transfer buffer calculator

import type {
  BufferCalculation,
  MobilityPreset,
  PlatformScenario,
  MobilityConfig,
} from "./types";
import { MOBILITY_CONFIGS, PLATFORM_PENALTIES } from "./types";

const FOG_WINTER_MULTIPLIER = 1.15;
const CROWD_EVENING_MULTIPLIER = 1.1;

export function calculateBuffer(
  scenario: PlatformScenario,
  mobility: MobilityPreset,
  configs: Record<MobilityPreset, MobilityConfig> = MOBILITY_CONFIGS,
  penalties: Record<PlatformScenario, number> = PLATFORM_PENALTIES,
): BufferCalculation {
  const mobilityCfg = configs[mobility];
  const platformPenalty = penalties[scenario];

  const baseWalk = mobilityCfg.baseBufferMinutes;
  const fogCrowdMultiplier = FOG_WINTER_MULTIPLIER * CROWD_EVENING_MULTIPLIER;
  const mobilityBuffer = mobilityCfg.baseBufferMinutes;

  const requiredBufferMinutes = Math.ceil(
    (baseWalk + platformPenalty + mobilityBuffer) * fogCrowdMultiplier
  );

  return {
    requiredBufferMinutes,
    baseWalkMinutes: baseWalk,
    platformChangePenaltyMinutes: platformPenalty,
    fogCrowdMultiplier,
    mobilityBufferMinutes: mobilityBuffer,
  };
}
