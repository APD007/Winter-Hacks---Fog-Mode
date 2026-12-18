# Project Plan: Fog Mode (Winter Hacks 2026)

## 1. Product Scope
- **Instant Visual Impact:** Load app with pre-populated journey (`NDLS` -> `CNB` -> `LKO`) + `ELDERLY_WHEELCHAIR` preset to demonstrate value immediately.
- **Interactive UI:** Users can CRUD journeys, select mobility presets (`SOLO_LIGHT`, `HEAVY_LUGGAGE`, `ELDERLY_WHEELCHAIR`), and subscribe email for SNS.
- **Transparency:** UI clearly differentiates "Simulated Telemetry" (demo-mode) from "Live Adapter" slots.

## 2. Core Risk Engine (`/packages/engine`)
- **Telemetry Decay:** Model uncertainty as an interval `[earliestEta, expectedEta, worstCaseEta]`. Decay confidence exponentially: if stale > 60m, widen band significantly, trigger `WATCH` state without firing alerts.
- **Transfer Buffer:** `(BaseWalkingTime) + (PlatformChangePenalty) + (CrowdMultiplier) + (MobilityBuffer)`.
- **Hysteresis Engine:** State machine (`SAFE -> WATCH -> AT_RISK -> MISSED`) with asymmetric thresholds. Entry to `AT_RISK` requires stricter confidence than exit.
- **Alert Suppression:** Idempotency via `(journeyId, targetState, transitionEpochWindow)`. SNS alerts only fire on state *transitions*, not sustained risk.
- **Recovery Logic:** Return ranked next trains using `expectedEta` + buffer; identify tighter connections using `earliestEta` + buffer.

## 3. AWS Architecture (`/infra/template.yaml`)
- **DynamoDB:** `evaluation-history` (partition key: `evaluationId`, sort key: `timestamp` or separate ledger; TTL enabled on `ttl` attribute). Use conditional writes `attribute_not_exists(idempotencyKey)` to guarantee exactly-once SNS delivery.
- **Lambda:** `nodejs24.x`, ESM modules, `esbuild` bundled.
    - `ApiFunction`: HTTP API routes for CRUD + chaos injection + SNS status.
    - `EvaluatorFunction`: EventBridge handler (Schedule + Custom Event Bus).
- **SNS:** Email subscription with `FilterPolicy` on `journeyId`.
- **Local Testing:** Infrastructure-agnostic logic (`TelemetryProvider` interface) allows unit tests to run via Vitest without AWS credentials.

## 4. Simulation & Inspector (`/web`)
- **Fog Chaos Simulator:** 4 presets (Normal, GPS Blackout, Fog Cascade, Platform Oscillation) to prove hysteresis and idempotency.
- **Live AWS Proof Inspector:** Collapsible panel showing:
    - EventBridge event context.
    - DynamoDB conditional write outcomes (`SENT` vs `SUPPRESSED`).
    - Risk math breakdown (the "uncertainty band").
    - SNS `MessageId` (proving cloud integration).

## 5. Monorepo & Milestone Plan
- **Shared Code:** Use `npm workspaces` + `esbuild` path mapping (TS `paths` / `ts-node` config) to resolve `@fogmode/engine` in `infra` functions.

### Milestones
1. **Engine Core:** Implement risk logic, uncertainty bands, hysteresis. (`feat: engine core & hysteresis logic`)
2. **Infra Scaffold:** SAM template + DynamoDB schema + SNS topic. (`feat: aws sam scaffold`)
3. **API Logic:** Evaluate Lambda + Api Lambda (CRUD/Read). (`feat: lambda handlers & eventbridge trigger`)
4. **Dashboard:** Basic UI + Journey cards + Simulator controls. (`feat: web dashboard scaffold`)
5. **Integration:** Hook Simulator to chaos API + Inspector. (`feat: aws proof inspector & chaos simulation`)
6. **Deploy & Polish:** Amplify setup, SNS subscription confirm, final checks. (`feat: final deployment & amplify hosting`)

### Key Verification Commands
- `npm test --workspace=@fogmode/engine`
- `npm run typecheck`
- `sam build --template infra/template.yaml`
- `sam validate --template infra/template.yaml --lint`
