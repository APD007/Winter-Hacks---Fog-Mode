# Fog Mode — Winter Hacks 2026 (Bharat Builds Tour)

Train connection alert system built on AWS serverless. Helps commuters know if their connecting train is at risk when the first leg runs late, with explicit handling of patchy rail telemetry and variable platform-change times.

## The problem

You're taking two trains home. The first is running late. Fog Mode evaluates whether your connection is at risk and suggests the next available service — with a heads-up alert before you miss it.

## Stack

| Layer | Tech |
|-------|------|
| Engine | Pure TypeScript (`packages/engine`) |
| Infra | AWS SAM (`ap-south-1`) |
| Frontend | React + Vite + TypeScript + Tailwind (`packages/web`) |
| AWS services | EventBridge, Lambda, DynamoDB, SNS, API Gateway |

## Hard constraints

- **One vertical slice** — one train pair, no auth, no route selection UI
- **AWS mandate** — real serverless stack; no mock infra
- **India SNS** — SMS is simulated (preview adapter only); live delivery via SNS Email
- **Budget** — `PAY_PER_REQUEST` DynamoDB, Lambda outside VPC, no NAT Gateway, no RDS, no EC2
- **Local dev** — SAM CLI / LocalStack without changing application logic
- **Honesty** — simulated rail telemetry is clearly labeled in UI and README

## Project structure

```
fog-mode/
├── packages/engine          # Pure TS connection-risk logic + tests
├── packages/web             # React + Vite + Tailwind dashboard
├── infra/                   # AWS SAM template + Lambda source
├── AI_TOOLS.md              # AI usage disclosure
├── package.json             # Root workspace config
└── template.yaml            # (SAM template lives in infra/)
```

## Verification commands

```bash
# Engine tests
npm test --workspace=@fogmode/engine

# Web production build
npm run build --workspace=@fogmode/web

# Validate SAM template
sam validate --template infra/template.yaml

# Deploy to AWS (ap-south-1)
sam deploy --template-file infra/template.yaml --stack-name fog-mode --capabilities CAPABILITY_IAM --region ap-south-1
```

## Demo video (3 minutes)

The demo shows:
1. Two legs of a journey (scheduled vs actual times)
2. Connection risk evaluation (safe / at risk / missed)
3. AWS Artifacts panel: Lambda invocation timestamp, DynamoDB state, idempotency key, SNS MessageId
4. Manual "Simulate delay" trigger to fire the alert flow on camera
5. Clearly labeled **simulated rail telemetry** banner

## AI disclosure

See [`AI_TOOLS.md`](AI_TOOLS.md) for a log of Claude Code usage during development.

## License

MIT