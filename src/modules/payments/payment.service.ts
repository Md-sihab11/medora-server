import type Stripe from "stripe";
import { getStripeClient } from "../../config/stripe.js";
import { updateAppointmentPaymentStatus } from "../appointments/appointment.repository.js";
import {
  claimStripeStatusCheck,
  findPaymentByAppointmentId,
  findPaymentBySessionId,
  saveStripeCheckoutUrl,
  updatePaymentStatus,
} from "./payment.repository.js";
import type { PaymentDocument } from "./payment.types.js";

const STRIPE_STATUS_CHECK_INTERVAL_MS = 10_000;

const toPaymentIntentId = (
  paymentIntent: string | Stripe.PaymentIntent | null
): string | null =>
  typeof paymentIntent === "string"
    ? paymentIntent
    : paymentIntent?.id ?? null;

export const syncStoredStripeSession = async (
  payment: PaymentDocument,
  session: Stripe.Checkout.Session
): Promise<"PENDING" | "SUCCEEDED" | "FAILED" | "IGNORED"> => {
  const metadata = session.metadata ?? {};
  if (
    session.id !== payment.stripeCheckoutSessionId ||
    metadata.paymentId !== payment._id.toString() ||
    metadata.appointmentId !== payment.appointmentId.toString() ||
    metadata.patientId !== payment.patientId.toString() ||
    (payment.stripeAttemptId && metadata.attemptId !== payment.stripeAttemptId)
  ) {
    console.error("Stripe session does not match the stored Medora payment", {
      paymentId: payment._id.toString(),
      sessionId: session.id,
    });
    return "IGNORED";
  }

  let nextStatus: "SUCCEEDED" | "FAILED" | null = null;
  if (session.payment_status === "paid") {
    const expectedAmount = Math.round(payment.amount * 100);
    const receivedCurrency = session.currency?.toLowerCase();
    if (
      receivedCurrency !== payment.currency ||
      session.amount_total !== expectedAmount
    ) {
      console.error("Stripe payment amount or currency mismatch", {
        paymentId: payment._id.toString(),
        sessionId: session.id,
        expectedAmount,
        receivedAmount: session.amount_total,
        expectedCurrency: payment.currency,
        receivedCurrency,
      });
      return "IGNORED";
    }
    nextStatus = "SUCCEEDED";
  } else if (session.status === "expired") {
    nextStatus = "FAILED";
  }

  if (!nextStatus) return "PENDING";

  await updatePaymentStatus(
    session.id,
    nextStatus,
    toPaymentIntentId(session.payment_intent)
  );
  const latestPayment = await findPaymentBySessionId(session.id);

  if (latestPayment?.status === "SUCCEEDED") {
    const updated = await updateAppointmentPaymentStatus(
      latestPayment.appointmentId,
      "PAID"
    );
    if (!updated) {
      console.error("Successful Stripe payment could not update its appointment", {
        paymentId: latestPayment._id.toString(),
        appointmentId: latestPayment.appointmentId.toString(),
      });
    }
    return "SUCCEEDED";
  }

  if (latestPayment?.status === "FAILED") {
    await updateAppointmentPaymentStatus(
      latestPayment.appointmentId,
      "FAILED"
    );
    return "FAILED";
  }

  return "PENDING";
};

/**
 * Reconcile one pending payment against Stripe.
 * Shared by patient, doctor and admin read endpoints so all dashboards see
 * the same provider-confirmed payment state even if a webhook was delayed.
 */
export const reconcilePendingStripePayment = async (
  payment: PaymentDocument
): Promise<PaymentDocument> => {
  if (
    payment.status !== "PENDING" ||
    !payment.stripeCheckoutSessionId
  ) {
    return payment;
  }

  const checkedAt = new Date();
  const claimed = await claimStripeStatusCheck(
    payment._id,
    checkedAt,
    STRIPE_STATUS_CHECK_INTERVAL_MS
  );

  if (claimed) {
    try {
      const session = await getStripeClient().checkout.sessions.retrieve(
        payment.stripeCheckoutSessionId
      );
      await syncStoredStripeSession(payment, session);
      await saveStripeCheckoutUrl(
        payment._id,
        session.id,
        session.status === "open" ? session.url : null
      );
    } catch (error) {
      // Keep the last known state. A verified webhook or a later dashboard
      // refresh can complete reconciliation if Stripe is temporarily unavailable.
      console.error("Stripe payment reconciliation failed:", error);
    }
  }

  return (
    await findPaymentByAppointmentId(payment.appointmentId)
  ) ?? payment;
};
