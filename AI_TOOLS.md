# AI Tools Disclosure — Fog Mode

| Date | Tool | Usage | Files affected |
|------|------|-------|----------------|
| 2026-12-18 | Claude Code | Project planning, monorepo scaffold, SAM template, React dashboard, engine logic, test scaffolding | All files in repo |

## Simulated vs live data

Rail telemetry in this project is **simulated** for the hackathon demo. There is no live Indian Railways feed integration. A clearly labeled banner appears in the UI ("Simulated rail telemetry — not a live feed") and this README states the same. Future live-feed adapters would replace the simulated data source without changing the evaluation engine or AWS wiring.

## SNS delivery

Live delivery uses **SNS Email subscriptions**. SMS is strictly represented as a clearly labeled simulated preview/adapter, because India SMS via SNS requires DLT registration and SMS sandbox verification, which would block the demo timeline.