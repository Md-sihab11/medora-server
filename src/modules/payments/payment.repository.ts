import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { PaymentDocument, PaymentStatus } from "./payment.types.js";

const collection = (): Collection<PaymentDocument> =>
  getDatabase().collection<PaymentDocument>("payments");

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
  const payment: PaymentDocument = { _id: new ObjectId(), ...input };
  await collection().insertOne(payment);
  return payment;
};

export const findPaymentByAppointmentId = (
  appointmentId: ObjectId
): Promise<PaymentDocument | null> =>
  collection().findOne({ appointmentId });

export const findPaymentsByAppointmentIds = (
  appointmentIds: ObjectId[]
): Promise<PaymentDocument[]> =>
  appointmentIds.length
    ? collection().find({ appointmentId: { $in: appointmentIds } }).toArray()
    : Promise.resolve([]);

export const findPaymentBySessionId = (
  sessionId: string
): Promise<PaymentDocument | null> =>
  collection().findOne({ stripeCheckoutSessionId: sessionId });

export const findPaymentByIdAndAttemptId = (
  paymentId: ObjectId,
  attemptId: string
): Promise<PaymentDocument | null> =>
  collection().findOne({ _id: paymentId, stripeAttemptId: attemptId });

export const initializePendingPaymentAttempt = async (
  paymentId: ObjectId,
  expectedUpdatedAt: Date,
  attemptId: string
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      _id: paymentId,
      status: "PENDING",
      stripeCheckoutSessionId: null,
      stripeAttemptId: { $exists: false },
      updatedAt: expectedUpdatedAt,
    },
    {
      $set: {
        stripeAttemptId: attemptId,
        updatedAt: new Date(),
      },
    }
  );

  return result.modifiedCount === 1;
};

export const preparePaymentForRetry = async (
  paymentId: ObjectId,
  expectedUpdatedAt: Date,
  attemptId: string
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      _id: paymentId,
      status: "FAILED",
      updatedAt: expectedUpdatedAt,
    },
    {
      $set: {
        status: "PENDING",
        stripeAttemptId: attemptId,
        stripeCheckoutSessionId: null,
        stripeCheckoutUrl: null,
        stripeLastCheckedAt: null,
        stripePaymentIntentId: null,
        paidAt: null,
        updatedAt: new Date(),
      },
    }
  );

  return result.modifiedCount === 1;
};

export const markUnstartedPaymentAttemptFailed = async (
  paymentId: ObjectId,
  attemptId: string
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      _id: paymentId,
      stripeAttemptId: attemptId,
      status: "PENDING",
      stripeCheckoutSessionId: null,
    },
    {
      $set: {
        status: "FAILED",
        updatedAt: new Date(),
      },
    }
  );

  return result.modifiedCount === 1;
};

export const updatePaymentCheckoutSession = async (
  paymentId: ObjectId,
  attemptId: string,
  sessionId: string,
  checkoutUrl: string | null
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      _id: paymentId,
      stripeAttemptId: attemptId,
      status: "PENDING",
      $or: [
        { stripeCheckoutSessionId: null },
        { stripeCheckoutSessionId: sessionId },
      ],
    },
    {
      $set: {
        stripeCheckoutSessionId: sessionId,
        stripeCheckoutUrl: checkoutUrl,
        updatedAt: new Date(),
      },
    }
  );

  return result.matchedCount === 1;
};

export const attachWebhookCheckoutSession = async (
  paymentId: ObjectId,
  attemptId: string,
  sessionId: string
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      _id: paymentId,
      stripeAttemptId: attemptId,
      status: { $in: ["PENDING", "FAILED"] },
      $or: [
        { stripeCheckoutSessionId: null },
        { stripeCheckoutSessionId: sessionId },
      ],
    },
    {
      $set: {
        stripeCheckoutSessionId: sessionId,
        updatedAt: new Date(),
      },
    }
  );

  return result.matchedCount === 1;
};

/**
 * Claim a provider reconciliation check without changing the payment business
 * updatedAt timestamp. This avoids querying Stripe on every dashboard poll.
 */
export const claimStripeStatusCheck = async (
  paymentId: ObjectId,
  checkedAt: Date,
  intervalMs: number
): Promise<boolean> => {
  const staleBefore = new Date(checkedAt.getTime() - intervalMs);
  const result = await collection().updateOne(
    {
      _id: paymentId,
      status: "PENDING",
      stripeCheckoutSessionId: { $type: "string" },
      $or: [
        { stripeLastCheckedAt: { $exists: false } },
        { stripeLastCheckedAt: null },
        { stripeLastCheckedAt: { $lt: staleBefore } },
      ],
    },
    { $set: { stripeLastCheckedAt: checkedAt } }
  );

  return result.modifiedCount === 1;
};

export const saveStripeCheckoutUrl = async (
  paymentId: ObjectId,
  sessionId: string,
  checkoutUrl: string | null
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      _id: paymentId,
      stripeCheckoutSessionId: sessionId,
      status: "PENDING",
    },
    { $set: { stripeCheckoutUrl: checkoutUrl } }
  );

  return result.matchedCount === 1;
};

export const updatePaymentStatus = async (
  sessionId: string,
  status: "SUCCEEDED" | "FAILED",
  paymentIntentId: string | null
): Promise<boolean> => {
  const allowedStatuses: PaymentStatus[] =
    status === "SUCCEEDED" ? ["PENDING", "FAILED"] : ["PENDING"];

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
        stripeCheckoutUrl: null,
        updatedAt: new Date(),
      },
    }
  );

  return result.modifiedCount === 1;
};
