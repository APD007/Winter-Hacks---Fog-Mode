// Fog Mode Lambda — evaluate connection risk and persist to DynamoDB + SNS
// Runs on a schedule (EventBridge rate(5 minutes)) via SAM.

import { DynamoDBClient, PutItemCommand } from "@aws-sdk/client-dynamodb";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";
import {
  evaluateConnectionRisk,
  generateIdempotencyKey,
  type TrainLeg,
  type ConnectionEvaluation,
} from "@fogmode/engine";

const TABLE_NAME = process.env.TABLE_NAME ?? "fog-mode-evaluations";
const TOPIC_ARN = process.env.TOPIC_ARN ?? "";
const REGION = process.env.AWS_REGION ?? "ap-south-1";

const ddb = new DynamoDBClient({ region: REGION });
const sns = new SNSClient({ region: REGION });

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

  // Idempotency: skip if we already evaluated this key in the current window
  const existing = await ddb.send(
    new PutItemCommand({
      TableName: TABLE_NAME,
      Item: {
        evaluationId: { S: evaluation.evaluationId },
        idempotencyKey: { S: evaluation.idempotencyKey },
        leg1Id: { S: evaluation.leg1Id },
        leg2Id: { S: evaluation.leg2Id },
        evaluatedAt: { S: evaluation.evaluatedAt },
        riskLevel: { S: evaluation.riskLevel },
        reason: { S: evaluation.reason },
        recommendedAction: { S: evaluation.recommendedAction },
        platformChangeMinutes: { N: String(evaluation.platformChangeMinutes) },
        telemetryStale: { BOOL: evaluation.telemetryStale },
        lastTelemetryUpdate: { S: evaluation.lastTelemetryUpdate ?? "" },
      },
      ConditionExpression: "attribute_not_exists(idempotencyKey)",
    })
  );

  // Publish to SNS when at-risk or missed (the alert path)
  if (evaluation.riskLevel === "at-risk" || evaluation.riskLevel === "missed") {
    await sns.send(
      new PublishCommand({
        TopicArn: TOPIC_ARN,
        Subject: `Fog Mode alert: ${evaluation.riskLevel}`,
        Message: JSON.stringify(evaluation, null, 2),
        MessageAttributes: {
          riskLevel: { DataType: "String", StringValue: evaluation.riskLevel },
          idempotencyKey: { DataType: "String", StringValue: evaluation.idempotencyKey },
        },
      })
    );
  }

  console.log("Evaluation complete", evaluation.idempotencyKey, evaluation.riskLevel);
  return evaluation;
};
