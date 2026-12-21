import type { ObjectId } from "mongodb";

export type PaymentStatus = "PENDING" | "SUCCEEDED" | "FAILED";
export type PaymentGateway = "SSLCOMMERZ" | "STRIPE";

export interface PaymentDocument {
  _id: ObjectId;
  appointmentId: ObjectId;
  patientId: ObjectId;
  amount: number;
  currency: "bdt";
  status: PaymentStatus;
  gateway?: PaymentGateway;
  gatewayTransactionId?: string;
  gatewaySessionKey?: string | null;
  gatewayCheckoutUrl?: string | null;
  gatewayValidationId?: string | null;
  bankTransactionId?: string | null;
  cardType?: string | null;
  riskLevel?: number | null;
  stripeAttemptId?: string;
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  paidAt: Date | null;
}
