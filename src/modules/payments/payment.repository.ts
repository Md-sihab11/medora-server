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
  await collection().createIndex(
    { gatewayTransactionId: 1 },
    {
      unique: true,
      partialFilterExpression: { gatewayTransactionId: { $type: "string" } },
      name: "payments_gateway_transaction_unique",
    }
  );
  await collection().createIndex(
    { status: 1, createdAt: -1 },
    { name: "payments_status_created" }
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
        gateway: "STRIPE",
        gatewayTransactionId: null,
        gatewaySessionKey: null,
        gatewayCheckoutUrl: null,
        stripeAttemptId: attemptId,
        stripeCheckoutSessionId: null,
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
  sessionId: string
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
        updatedAt: new Date(),
      },
    }
  );

  return result.modifiedCount === 1;
};


export const findPaymentByGatewayTransactionId = (
  transactionId: string
): Promise<PaymentDocument | null> =>
  collection().findOne({ gatewayTransactionId: transactionId, gateway: "SSLCOMMERZ" });

export const prepareSslCommerzPaymentForRetry = async (
  paymentId: ObjectId,
  expectedUpdatedAt: Date,
  transactionId: string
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
        gateway: "SSLCOMMERZ",
        gatewayTransactionId: transactionId,
        gatewaySessionKey: null,
        gatewayValidationId: null,
        bankTransactionId: null,
        paidAt: null,
        updatedAt: new Date(),
      },
    }
  );
  return result.modifiedCount === 1;
};

export const updateSslCommerzSession = async (
  paymentId: ObjectId,
  transactionId: string,
  sessionKey: string,
  checkoutUrl: string
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      _id: paymentId,
      gateway: "SSLCOMMERZ",
      gatewayTransactionId: transactionId,
      status: "PENDING",
    },
    {
      $set: {
        gatewaySessionKey: sessionKey,
        gatewayCheckoutUrl: checkoutUrl,
        updatedAt: new Date(),
      },
    }
  );
  return result.matchedCount === 1;
};

export const updateSslCommerzPaymentStatus = async (
  transactionId: string,
  result: {
    status: "SUCCEEDED" | "FAILED";
    validationId?: string;
    bankTransactionId?: string;
    cardType?: string;
    riskLevel?: number;
  }
): Promise<boolean> => {
  const allowedStatuses: PaymentStatus[] =
    result.status === "SUCCEEDED" ? ["PENDING", "FAILED"] : ["PENDING"];

  const response = await collection().updateOne(
    {
      gateway: "SSLCOMMERZ",
      gatewayTransactionId: transactionId,
      status: { $in: allowedStatuses },
    },
    {
      $set: {
        status: result.status,
        ...(result.validationId ? { gatewayValidationId: result.validationId } : {}),
        ...(result.bankTransactionId ? { bankTransactionId: result.bankTransactionId } : {}),
        ...(result.cardType ? { cardType: result.cardType } : {}),
        ...(result.riskLevel !== undefined ? { riskLevel: result.riskLevel } : {}),
        paidAt: result.status === "SUCCEEDED" ? new Date() : null,
        updatedAt: new Date(),
      },
    }
  );
  return response.modifiedCount === 1;
};

export const listPaymentsForPatient = (
  patientId: ObjectId,
  pagination: { skip: number; limit: number }
): Promise<PaymentDocument[]> =>
  collection()
    .find({ patientId })
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countPaymentsForPatient = (patientId: ObjectId): Promise<number> =>
  collection().countDocuments({ patientId });

export const listPaymentsForAdmin = (
  pagination: { skip: number; limit: number },
  status?: PaymentStatus
): Promise<PaymentDocument[]> =>
  collection()
    .find(status ? { status } : {})
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countPaymentsForAdmin = (status?: PaymentStatus): Promise<number> =>
  collection().countDocuments(status ? { status } : {});


export const saveSslCommerzRiskLevel = async (
  transactionId: string,
  riskLevel: number
): Promise<boolean> => {
  const result = await collection().updateOne(
    {
      gateway: "SSLCOMMERZ",
      gatewayTransactionId: transactionId,
      status: "PENDING",
    },
    { $set: { riskLevel, updatedAt: new Date() } }
  );
  return result.matchedCount === 1;
};
