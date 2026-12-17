// Fog Mode Lambda — read latest evaluation from DynamoDB for the frontend
// Invoked via HTTP API Gateway v2.
// Strictly async/await, AWS SDK v3.

import { DynamoDBClient, QueryCommand } from "@aws-sdk/client-dynamodb";

const TABLE_NAME = process.env.TABLE_NAME ?? "fog-mode-evaluations";
const REGION = process.env.AWS_REGION ?? "ap-south-1";

const ddb = new DynamoDBClient({ region: REGION });

export const handler = async (): Promise<{
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}> => {
  // Return the most recent evaluation for the demo journey
  const result = await ddb.send(
    new QueryCommand({
      TableName: TABLE_NAME,
      IndexName: "IdempotencyKeyIndex",
      ScanIndexForward: false,
      Limit: 1,
    })
  );

  const item = result.Items?.[0];
  const body = item
    ? {
        evaluationId: item.evaluationId?.S,
        idempotencyKey: item.idempotencyKey?.S,
        journeyId: item.journeyId?.S,
        leg1Id: item.leg1Id?.S,
        leg2Id: item.leg2Id?.S,
        evaluatedAt: item.evaluatedAt?.S,
        riskLevel: item.riskLevel?.S,
        reason: item.reason?.S,
        recommendedAction: item.recommendedAction?.S,
        platformChangeMinutes: Number(item.platformChangeMinutes?.N ?? 0),
        telemetryStale: item.telemetryStale?.BOOL ?? false,
        lastTelemetryUpdate: item.lastTelemetryUpdate?.S ?? null,
        ttl: item.ttl?.N ? Number(item.ttl.N) : null,
      }
    : null;

  return {
    statusCode: 200,
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
    },
    body: JSON.stringify(body),
  };
};
