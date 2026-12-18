# AI Tools Disclosure — Fog Mode

| Date | Tool | Usage | Files affected |
|------|------|-------|----------------|
| 2026-12-18 | Claude Code | Project planning, monorepo scaffold | Root package.json, .gitignore, tsconfig.base.json, README.md |
| 2026-12-18 | Claude Code | Milestone 1 — Engine core implementation | packages/engine/src/* (types, corridors, uncertainty, buffer, hysteresis, fallback, simulator, index), packages/engine/__tests__/engine.test.ts, packages/engine/package.json, packages/engine/tsconfig.json, packages/engine/vitest.config.ts |

## Simulated vs live data

Rail telemetry in this project is **simulated** for the hackathon demo. There is no live Indian Railways feed integration. A clearly labeled banner appears in the UI ("Simulated rail telemetry — not a live feed") and this README states the same. Future live-feed adapters would replace the simulated data source without changing the evaluation engine or AWS wiring.

## SNS delivery

Live delivery uses **SNS Email subscriptions**. SMS is strictly represented as a clearly labeled simulated preview/adapter, because India SMS via SNS requires DLT registration and SMS sandbox verification, which would block the demo timeline.