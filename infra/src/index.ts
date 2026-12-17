// Fog Mode Lambda — evaluate connection risk and persist to DynamoDB + SNS
// Runs on a schedule (EventBridge rate(5 minutes)) via SAM.
// Strictly async/await (no callback parameter), AWS SDK v3.

import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import {
  evaluateConnectionRisk,
  generateIdempotencyKey,
  type TrainLeg,
  type ConnectionEvaluation,
} from "@fogmode/engine";
import { NotificationAdapter, type NotificationPayload } from "./NotificationAdapter";

const TABLE_NAME = process.env.TABLE_NAME ?? "fog-mode-evaluations";
const TOPIC_ARN = process.env.TOPIC_ARN ?? "";
const REGION = process.env.AWS_REGION ?? "ap-south-1";
const JOURNEY_ID = process.env.JOURNEY_ID ?? "demo-journey-ndls-aga-jai";
const TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days TTL on telemetry snapshots

const ddb = new DynamoDBClient({ region: REGION });
const sns = new SNSClient({ region: REGION });
const notifier = new NotificationAdapter(sns, TOPIC_ARN);

// Hardcoded demo route: Delhi -> Agra -> Jaipur
// In production these would come from a real rail feed adapter.
const LEG1: TrainLeg = {
  legId: "leg-ndls-aga",
  trainNumber: "12033",
  from: "New Delhi (NDLS)",
  to: "Agra Cantt (AGC)",
  scheduledArrival: "2026-12-20T08:00:00+05:30",
  actualArrival: "2026-12-20T08:00:00+05:30",
  status: "arrived",
  platform: 2,
};

const LEG2: TrainLeg = {
  legId: "leg-aga-jai",
  trainNumber: "12034",
  from: "Agra Cantt (AGC)",
  to: "Jaipur (JP)",
  scheduledArrival: "2026-12-20T08:00:00+05:30",
  scheduledDeparture: "2026-12-20T09:00:00+05:30",
  status: "scheduled",
  platform: 4,
};

interface LambdaEvent {
  source?: string;
  "detail-type"?: string;
}

export const handler = async (event: LambdaEvent): Promise<ConnectionEvaluation> => {
  console.log("Fog Mode evaluation triggered", JSON.stringify(event));

  const evaluation = evaluateConnectionRisk(LEG1, LEG2);

  const ttl = Math.floor(Date.now() / 1000) + TTL_SECONDS;

  // Idempotency: skip if we already evaluated this key in the current window
  await ddb.send(
    new PutItemCommand({
      TableName: TABLE_NAME,
      Item: {
        evaluationId: { S: evaluation.evaluationId },
        idempotencyKey: { S: evaluation.idempotencyKey },
        journeyId: { S: JOURNEY_ID },
        leg1Id: { S: evaluation.leg1Id },
        leg2Id: { S: evaluation.leg2Id },
        evaluatedAt: { S: evaluation.evaluatedAt },
        riskLevel: { S: evaluation.riskLevel },
        reason: { S: evaluation.reason },
        recommendedAction: { S: evaluation.recommendedAction },
        platformChangeMinutes: { N: String(evaluation.platformChangeMinutes) },
        telemetryStale: { BOOL: evaluation.telemetryStale },
        lastTelemetryUpdate: { S: evaluation.lastTelemetryUpdate ?? "" },
        ttl: { N: String(ttl) },
      },
      ConditionExpression: "attribute_not_exists(idempotencyKey)",
    })
  );

  // Publish to SNS when at-risk or missed (the alert path)
  // MessageAttributes include journeyId for per-journey FilterPolicy delivery.
  if (evaluation.riskLevel === "at-risk" || evaluation.riskLevel === "missed") {
    const payload: NotificationPayload = {
      journeyId: JOURNEY_ID,
      riskLevel: evaluation.riskLevel,
      reason: evaluation.reason,
      recommendedAction: evaluation.recommendedAction,
      evaluatedAt: evaluation.evaluatedAt,
      idempotencyKey: evaluation.idempotencyKey,
    };

    await notifier.sendAlert(payload, "email");
  }

  console.log("Evaluation complete", evaluation.idempotencyKey, evaluation.riskLevel);
  return evaluation;
};
