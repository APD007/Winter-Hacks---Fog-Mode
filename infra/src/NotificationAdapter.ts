// Fog Mode — NotificationAdapter
// Cleanly typed notification channel abstraction.
//
// Channels:
//   - "email": Live delivery via SNS with per-journey FilterPolicy (MessageAttributes).
//   - "sms":   Strictly a simulated preview/adapter. India SMS via SNS is blocked
//              by SMS sandbox + DLT registration, so SMS is never actually sent.

import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";

export type NotificationChannel = "email" | "sms";

export interface NotificationPayload {
  journeyId: string;
  riskLevel: "safe" | "at-risk" | "missed";
  reason: string;
  recommendedAction: string;
  evaluatedAt: string;
  idempotencyKey: string;
}

export class NotificationAdapter {
  private readonly client: SNSClient;
  private readonly topicArn: string;

  constructor(client: SNSClient, topicArn: string) {
    this.client = client;
    this.topicArn = topicArn;
  }

  /**
   * Send an alert. Email goes to SNS with journeyId filter attribute so each
   * subscriber only receives their own journey's alerts. SMS is simulated only.
   */
  async sendAlert(
    payload: NotificationPayload,
    channel: NotificationChannel = "email"
  ): Promise<void> {
    if (channel === "sms") {
      // Simulated preview — never actually sent in this hackathon build.
      // Future live SMS adapter would replace this block after DLT + sandbox approval.
      console.log("[SIMULATED SMS PREVIEW]", JSON.stringify(payload));
      return;
    }

    await this.client.send(
      new PublishCommand({
        TopicArn: this.topicArn,
        Subject: `Fog Mode alert: ${payload.riskLevel}`,
        Message: JSON.stringify(payload, null, 2),
        MessageAttributes: {
          journeyId: { DataType: "String", StringValue: payload.journeyId },
          riskLevel: { DataType: "String", StringValue: payload.riskLevel },
          idempotencyKey: { DataType: "String", StringValue: payload.idempotencyKey },
        },
      })
    );
  }
}
