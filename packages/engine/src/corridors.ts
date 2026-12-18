// Fog Mode — Seed dataset: North/East India winter fog junction corridors
// Realistic station codes, platforms, and base transfer times for the four
// corridors referenced in the product plan.

import type { Corridor, OnwardTrain } from "./types";

export const CORRIDORS: Corridor[] = [
  {
    corridorId: "corridor-ndls-cnb-lko",
    name: "New Delhi -> Kanpur Central -> Lucknow",
    legs: [
      {
        legId: "leg-ndls-cnb",
        trainNumber: "12033",
        from: "New Delhi (NDLS)",
        to: "Kanpur Central (CNB)",
        platform: 2,
        baseTransferMinutes: 10,
      },
      {
        legId: "leg-cnb-lko",
        trainNumber: "12034",
        from: "Kanpur Central (CNB)",
        to: "Lucknow Charbagh (LKO)",
        platform: 4,
        baseTransferMinutes: 10,
      },
    ],
    onwardCandidates: [
      {
        trainNumber: "14207",
        from: "Kanpur Central (CNB)",
        to: "Lucknow Charbagh (LKO)",
        departure: "2026-12-20T11:30:00+05:30",
        platform: 3,
        availableSeats: 42,
        marginMinutes: 0,
        confidenceTag: "HIGH",
      },
      {
        trainNumber: "12229",
        from: "Kanpur Central (CNB)",
        to: "Lucknow Charbagh (LKO)",
        departure: "2026-12-20T13:15:00+05:30",
        platform: 2,
        availableSeats: 18,
        marginMinutes: 0,
        confidenceTag: "MEDIUM",
      },
      {
        trainNumber: "12531",
        from: "Kanpur Central (CNB)",
        to: "Lucknow Charbagh (LKO)",
        departure: "2026-12-20T15:45:00+05:30",
        platform: 4,
        availableSeats: 60,
        marginMinutes: 0,
        confidenceTag: "HIGH",
      },
    ] as OnwardTrain[],
  },
  {
    corridorId: "corridor-pnbe-ddu-ndls",
    name: "Patna -> Deen Dayal Upadhyaya -> New Delhi",
    legs: [
      {
        legId: "leg-pnbe-ddu",
        trainNumber: "12303",
        from: "Patna Junction (PNBE)",
        to: "Pt. Deen Dayal Upadhyaya Jn (DDU)",
        platform: 5,
        baseTransferMinutes: 12,
      },
      {
        legId: "leg-ddu-ndls",
        trainNumber: "12304",
        from: "Pt. Deen Dayal Upadhyaya Jn (DDU)",
        to: "New Delhi (NDLS)",
        platform: 3,
        baseTransferMinutes: 12,
      },
    ],
    onwardCandidates: [
      {
        trainNumber: "12301",
        from: "Pt. Deen Dayal Upadhyaya Jn (DDU)",
        to: "New Delhi (NDLS)",
        departure: "2026-12-20T14:00:00+05:30",
        platform: 2,
        availableSeats: 30,
        marginMinutes: 0,
        confidenceTag: "HIGH",
      },
      {
        trainNumber: "12305",
        from: "Pt. Deen Dayal Upadhyaya Jn (DDU)",
        to: "New Delhi (NDLS)",
        departure: "2026-12-20T16:30:00+05:30",
        platform: 1,
        availableSeats: 22,
        marginMinutes: 0,
        confidenceTag: "MEDIUM",
      },
    ] as OnwardTrain[],
  },
  {
    corridorId: "corridor-hwh-gaya-ddu",
    name: "Howrah -> Gaya -> Deen Dayal Upadhyaya",
    legs: [
      {
        legId: "leg-hwh-gaya",
        trainNumber: "12321",
        from: "Howrah Junction (HWH)",
        to: "Gaya Junction (GAYA)",
        platform: 8,
        baseTransferMinutes: 15,
      },
      {
        legId: "leg-gaya-ddu",
        trainNumber: "12322",
        from: "Gaya Junction (GAYA)",
        to: "Pt. Deen Dayal Upadhyaya Jn (DDU)",
        platform: 2,
        baseTransferMinutes: 15,
      },
    ],
    onwardCandidates: [
      {
        trainNumber: "12303",
        from: "Pt. Deen Dayal Upadhyaya Jn (DDU)",
        to: "New Delhi (NDLS)",
        departure: "2026-12-20T17:00:00+05:30",
        platform: 5,
        availableSeats: 12,
        marginMinutes: 0,
        confidenceTag: "LOW",
      },
      {
        trainNumber: "12301",
        from: "Pt. Deen Dayal Upadhyaya Jn (DDU)",
        to: "New Delhi (NDLS)",
        departure: "2026-12-20T20:15:00+05:30",
        platform: 2,
        availableSeats: 45,
        marginMinutes: 0,
        confidenceTag: "HIGH",
      },
    ] as OnwardTrain[],
  },
];

export function findCorridor(corridorId: string): Corridor | undefined {
  return CORRIDORS.find((c) => c.corridorId === corridorId);
}
