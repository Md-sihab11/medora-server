
import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { PaymentDocument, PaymentStatus } from "./payment.types.js";

const collection = (): Collection<PaymentDocument> =>
  getDatabase().collection("payments");

export const ensurePaymentIndexes = async (): Promise<void> => {
  await collection().createIndex(
    { appointmentId: 1 },
    { unique: true, name: "payments_appointment_unique" }
  );

  await collection().createIndex(
    { stripeCheckoutSessionId: 1 },
    {
      unique: true,
      partialFilterExpression: {
        stripeCheckoutSessionId: { $type: "string" },
      },
      name: "payments_stripe_session_unique",
    }
  );

  await collection().createIndex(
    { patientId: 1, createdAt: -1 },
    { name: "payments_patient_created" }
  );
};

export const insertPayment = async (
  input: Omit<PaymentDocument, "_id">
): Promise<PaymentDocument> => {
  const payment: PaymentDocument = {
    _id: new ObjectId(),
    ...input,
  };

  await collection().insertOne(payment);

  return payment;
};

export const findPaymentByAppointmentId = (
  appointmentId: ObjectId
): Promise<PaymentDocument | null> =>
  collection().findOne({ appointmentId });

export const findPaymentBySessionId = (
  sessionId: string
): Promise<PaymentDocument | null> =>
  collection().findOne({
    stripeCheckoutSessionId: sessionId,
  });

// Prepare an existing failed payment for retry
export const preparePaymentForRetry = async (
  paymentId: ObjectId
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      _id: paymentId,
      $or: [
        { status: "FAILED" },
        {
          status: "PENDING",
          stripeCheckoutSessionId: null,
        },
      ],
    },
    {
      $set: {
        status: "PENDING",
        stripeCheckoutSessionId: null,
        stripePaymentIntentId: null,
        paidAt: null,
        updatedAt: new Date(),
      },
    }
  );

  return result.matchedCount === 1;
};

export const updatePaymentCheckoutSession = async (
  id: ObjectId,
  sessionId: string
): Promise<boolean> => {
  const result = await collection().updateOne(
    { _id: id, status: "PENDING" },
    {
      $set: {
        stripeCheckoutSessionId: sessionId,
        updatedAt: new Date(),
      },
    }
  );

  return result.matchedCount === 1;
};

export const updatePaymentStatus = async (
  sessionId: string,
  status: "SUCCEEDED" | "FAILED",
  paymentIntentId: string | null
): Promise<boolean> => {
  const allowedStatuses: PaymentStatus[] =
    status === "SUCCEEDED"
      ? ["PENDING", "FAILED"]
      : ["PENDING"];

  const result = await collection().updateOne(
    {
      stripeCheckoutSessionId: sessionId,
      status: { $in: allowedStatuses },
    },
    {
      $set: {
        status,
        ...(paymentIntentId
          ? { stripePaymentIntentId: paymentIntentId }
          : {}),
        paidAt: status === "SUCCEEDED" ? new Date() : null,
        updatedAt: new Date(),
      },
    }
  );

  return result.modifiedCount === 1;
};
