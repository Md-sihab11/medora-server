import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import type Stripe from "stripe";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { env } from "../../config/env.js";
import { getStripeClient } from "../../config/stripe.js";
import {
  findAppointmentById,
  updateAppointmentPaymentStatus,
} from "../appointments/appointment.repository.js";
import { findDoctorById } from "../doctors/doctor.repository.js";
import { findUserById } from "../users/user.repository.js";
import { getClinicsCollection } from "../clinics/clinic.repository.js";
import { getDepartmentsCollection } from "../departments/department.repository.js";
import {
  attachWebhookCheckoutSession,
  claimStripeStatusCheck,
  findPaymentByAppointmentId,
  findPaymentByIdAndAttemptId,
  findPaymentBySessionId,
  initializePendingPaymentAttempt,
  insertPayment,
  markUnstartedPaymentAttemptFailed,
  preparePaymentForRetry,
  updatePaymentCheckoutSession,
  saveStripeCheckoutUrl,
  updatePaymentStatus,
} from "./payment.repository.js";
import type { PaymentDocument } from "./payment.types.js";

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const toPaymentIntentId = (
  paymentIntent: string | Stripe.PaymentIntent | null
): string | null =>
  typeof paymentIntent === "string"
    ? paymentIntent
    : paymentIntent?.id ?? null;

const STRIPE_STATUS_CHECK_INTERVAL_MS = 10_000;

const syncStoredStripeSession = async (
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

  if (!nextStatus) {
    if (session.status !== "open") {
      await saveStripeCheckoutUrl(payment._id, session.id, null);
    }
    return "PENDING";
  }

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

export const createCheckoutSession = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    // Fail before writing a payment record if payment configuration is missing.
    const stripe = getStripeClient();
    const appointmentId = new ObjectId(req.body.appointmentId as string);
    const appointment = await findAppointmentById(appointmentId);

    if (!appointment) {
      throw new AppError(404, "Appointment not found");
    }

    const patientId = new ObjectId(req.currentUser.id);

    if (!appointment.patientId.equals(patientId)) {
      throw new AppError(403, "You cannot pay for this appointment");
    }

    if (appointment.status !== "BOOKED") {
      throw new AppError(409, "Appointment is not available for payment");
    }

    if (appointment.paymentStatus === "PAID") {
      throw new AppError(409, "Appointment is already paid");
    }

    if (
      !Number.isFinite(appointment.consultationFee) ||
      appointment.consultationFee <= 0
    ) {
      throw new AppError(400, "Invalid appointment fee");
    }

    const amountInMinorUnits = Math.round(
      appointment.consultationFee * 100
    );

    if (!Number.isSafeInteger(amountInMinorUnits) || amountInMinorUnits <= 0) {
      throw new AppError(400, "Appointment fee is outside the supported payment range");
    }

    let payment: PaymentDocument;
    const existingPayment = await findPaymentByAppointmentId(appointmentId);

    if (existingPayment) {
      if (existingPayment.status === "SUCCEEDED") {
        throw new AppError(409, "Appointment is already paid");
      }

      if (
        existingPayment.status === "PENDING" &&
        existingPayment.stripeCheckoutSessionId === null
      ) {
        // Reuse the same attempt and idempotency key after an ambiguous
        // Stripe network failure. Concurrent requests will receive one session.
        if (existingPayment.stripeAttemptId) {
          payment = existingPayment;
        } else {
          // Backward compatibility for payment records created before attempt IDs.
          const attemptId = randomUUID();
          const initialized = await initializePendingPaymentAttempt(
            existingPayment._id,
            existingPayment.updatedAt,
            attemptId
          );

          if (!initialized) {
            throw new AppError(
              409,
              "Payment state changed. Refresh and try again"
            );
          }

          payment = {
            ...existingPayment,
            stripeAttemptId: attemptId,
            updatedAt: new Date(),
          };
        }
      } else if (existingPayment.status === "FAILED") {
        const attemptId = randomUUID();
        const prepared = await preparePaymentForRetry(
          existingPayment._id,
          existingPayment.updatedAt,
          attemptId
        );

        if (!prepared) {
          throw new AppError(
            409,
            "Payment state changed. Refresh and try again"
          );
        }

        payment = {
          ...existingPayment,
          status: "PENDING",
          stripeAttemptId: attemptId,
          stripeCheckoutSessionId: null,
          stripePaymentIntentId: null,
          paidAt: null,
          updatedAt: new Date(),
        };
      } else {
        throw new AppError(
          409,
          "A payment attempt is already in progress"
        );
      }
    } else {
      const now = new Date();
      const attemptId = randomUUID();

      try {
        payment = await insertPayment({
          appointmentId,
          patientId,
          amount: amountInMinorUnits / 100,
          currency: "bdt",
          status: "PENDING",
          stripeAttemptId: attemptId,
          stripeCheckoutSessionId: null,
          stripePaymentIntentId: null,
          createdAt: now,
          updatedAt: now,
          paidAt: null,
        });
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new AppError(
            409,
            "A payment attempt already exists. Refresh and try again"
          );
        }
        throw error;
      }
    }

    const attemptId = payment.stripeAttemptId;

    if (!attemptId) {
      throw new AppError(500, "Payment attempt could not be initialized");
    }

    const appointmentPending = await updateAppointmentPaymentStatus(
      appointmentId,
      "PENDING"
    );

    if (!appointmentPending) {
      await markUnstartedPaymentAttemptFailed(
        payment._id,
        attemptId
      );

      throw new AppError(
        409,
        "Appointment state changed. Payment cannot be started"
      );
    }

    let session: Stripe.Checkout.Session;

    try {
      session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          line_items: [
            {
              price_data: {
                currency: "bdt",
                product_data: {
                  name: "Medora Doctor Consultation",
                },
                unit_amount: amountInMinorUnits,
              },
              quantity: 1,
            },
          ],
          client_reference_id: appointmentId.toString(),
          metadata: {
            paymentId: payment._id.toString(),
            appointmentId: appointmentId.toString(),
            patientId: req.currentUser.id,
            attemptId: attemptId,
          },
          success_url: `${env.CLIENT_URL}/payment/success?appointmentId=${appointmentId.toString()}&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${env.CLIENT_URL}/payment/cancel?appointmentId=${appointmentId.toString()}`,
        },
        {
          idempotencyKey: `medora-payment-${payment._id.toString()}-${attemptId}`,
        }
      );
    } catch (error) {
      console.error("Stripe checkout creation failed:", error);

      const statusCode =
        typeof error === "object" &&
        error !== null &&
        "statusCode" in error &&
        typeof error.statusCode === "number"
          ? error.statusCode
          : undefined;

      // Definitive Stripe 4xx responses mean no usable session was created.
      // A timeout/5xx is ambiguous, so keep the same attempt and idempotency key.
      if (
        statusCode !== undefined &&
        statusCode >= 400 &&
        statusCode < 500 &&
        statusCode !== 429
      ) {
        await markUnstartedPaymentAttemptFailed(payment._id, attemptId);
        await updateAppointmentPaymentStatus(appointmentId, "FAILED");
      }

      throw new AppError(
        502,
        "Payment provider is temporarily unavailable. Please retry"
      );
    }

    if (!session.url) {
      throw new AppError(
        502,
        "Stripe did not return a checkout URL"
      );
    }

    const saved = await updatePaymentCheckoutSession(
      payment._id,
      attemptId,
      session.id,
      session.url
    );

    if (!saved) {
      const webhookSavedPayment = await findPaymentBySessionId(session.id);

      if (
        !webhookSavedPayment ||
        !webhookSavedPayment._id.equals(payment._id)
      ) {
        throw new AppError(
          503,
          "Checkout was created but could not be saved. Retry using the same payment attempt"
        );
      }
    }

    sendResponse(res, 201, {
      success: true,
      message: "Stripe checkout session created",
      data: {
        paymentId: payment._id.toString(),
        checkoutUrl: session.url,
      },
    });
  }
);

export const getAppointmentPaymentStatus = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const appointmentId = getRouteParam(req.params.appointmentId);
    if (!appointmentId || !ObjectId.isValid(appointmentId)) {
      throw new AppError(400, "Invalid appointment ID");
    }

    const appointmentObjectId = new ObjectId(appointmentId);
    const appointment = await findAppointmentById(appointmentObjectId);
    if (!appointment) throw new AppError(404, "Appointment not found");

    if (!appointment.patientId.equals(new ObjectId(req.currentUser.id))) {
      throw new AppError(403, "You cannot view this payment");
    }

    let payment = await findPaymentByAppointmentId(appointmentObjectId);
    if (payment?.status === "PENDING") {
      const pendingSessionId = payment.stripeCheckoutSessionId;
      if (
        pendingSessionId &&
        await claimStripeStatusCheck(
          payment._id,
          new Date(),
          STRIPE_STATUS_CHECK_INTERVAL_MS
        )
      ) {
        const pendingPayment = payment;
        try {
          const session = await getStripeClient().checkout.sessions.retrieve(
            pendingSessionId
          );
          await syncStoredStripeSession(pendingPayment, session);
          await saveStripeCheckoutUrl(
            pendingPayment._id,
            session.id,
            session.status === "open" ? session.url : null
          );
        } catch (error) {
          // Keep the locally recorded state. Stripe webhooks can still complete
          // the transition, and the next throttled status check can retry.
          console.error("Stripe payment reconciliation failed:", error);
        }
        payment = await findPaymentByAppointmentId(appointmentObjectId);
      }
    }

    const paymentStatus = payment
      ? payment.status === "SUCCEEDED"
        ? "PAID"
        : payment.status
      : appointment.paymentStatus === "NOT_INTEGRATED"
        ? "NOT_STARTED"
        : appointment.paymentStatus;

    sendResponse(res, 200, {
      success: true,
      message: "Payment status retrieved successfully",
      data: {
        appointmentId: appointment._id.toString(),
        appointmentStatus: appointment.status,
        paymentStatus,
        payment: payment
          ? {
              paymentId: payment._id.toString(),
              transactionId:
                payment.stripePaymentIntentId ?? payment.stripeCheckoutSessionId ?? null,
              checkoutUrl:
                payment.status === "PENDING"
                  ? payment.stripeCheckoutUrl ?? null
                  : null,
              amount: payment.amount,
              currency: payment.currency,
              paidAt: payment.paidAt,
              createdAt: payment.createdAt,
            }
          : null,
      },
    });
  }
);

export const cancelAppointmentPaymentCheckout = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const appointmentId = getRouteParam(req.params.appointmentId);
    if (!appointmentId || !ObjectId.isValid(appointmentId)) {
      throw new AppError(400, "Invalid appointment ID");
    }

    const appointmentObjectId = new ObjectId(appointmentId);
    const appointment = await findAppointmentById(appointmentObjectId);
    if (!appointment) throw new AppError(404, "Appointment not found");
    if (!appointment.patientId.equals(new ObjectId(req.currentUser.id))) {
      throw new AppError(403, "You cannot cancel this payment checkout");
    }

    let payment = await findPaymentByAppointmentId(appointmentObjectId);
    if (!payment || payment.status !== "PENDING") {
      sendResponse(res, 200, {
        success: true,
        message: "Payment is already in a final state",
        data: {
          appointmentId: appointment._id.toString(),
          appointmentStatus: appointment.status,
          paymentStatus: payment?.status === "SUCCEEDED"
            ? "PAID"
            : payment?.status ?? "NOT_STARTED",
        },
      });
      return;
    }

    if (!payment.stripeCheckoutSessionId) {
      sendResponse(res, 200, {
        success: true,
        message: "Checkout is still being prepared. Resume checkout from the payment page.",
        data: {
          appointmentId: appointment._id.toString(),
          appointmentStatus: appointment.status,
          paymentStatus: "PENDING",
        },
      });
      return;
    }

    const stripe = getStripeClient();
    let session = await stripe.checkout.sessions.retrieve(
      payment.stripeCheckoutSessionId
    );

    const initialSync = await syncStoredStripeSession(payment, session);
    if (initialSync === "IGNORED") {
      throw new AppError(409, "Stripe Checkout session does not match this payment");
    }
    payment = await findPaymentByAppointmentId(appointmentObjectId);
    if (!payment || payment.status !== "PENDING") {
      sendResponse(res, 200, {
        success: true,
        message: "Payment status confirmed with Stripe",
        data: {
          appointmentId: appointment._id.toString(),
          appointmentStatus: appointment.status,
          paymentStatus: payment?.status === "SUCCEEDED"
            ? "PAID"
            : payment?.status ?? "NOT_STARTED",
        },
      });
      return;
    }

    if (session.status === "open" && session.payment_status !== "paid") {
      try {
        session = await stripe.checkout.sessions.expire(session.id);
      } catch {
        // A payment may have completed just as the patient cancelled. Retrieve
        // again and trust Stripe's final state rather than assuming cancellation.
        session = await stripe.checkout.sessions.retrieve(session.id);
      }
      await syncStoredStripeSession(payment, session);
      payment = await findPaymentByAppointmentId(appointmentObjectId);
    }

    sendResponse(res, 200, {
      success: true,
      message:
        payment?.status === "SUCCEEDED"
          ? "Payment was completed before checkout could be closed"
          : payment?.status === "FAILED"
            ? "Unpaid checkout was closed successfully"
            : "Stripe is still processing this payment. Do not start another payment.",
      data: {
        appointmentId: appointment._id.toString(),
        appointmentStatus: appointment.status,
        paymentStatus: payment?.status === "SUCCEEDED"
          ? "PAID"
          : payment?.status ?? "PENDING",
      },
    });
  }
);

export const handleStripeWebhook = async (
  req: Request,
  res: Response
): Promise<void> => {
  const signature = req.headers["stripe-signature"];

  if (typeof signature !== "string") {
    res.status(400).json({
      success: false,
      message: "Missing Stripe signature",
    });
    return;
  }

  if (!env.STRIPE_WEBHOOK_SECRET || !Buffer.isBuffer(req.body)) {
    res.status(503).json({
      success: false,
      message: "Stripe webhook is not configured correctly",
    });
    return;
  }

  let event: Stripe.Event;

  try {
    event = getStripeClient().webhooks.constructEvent(
      req.body,
      signature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch {
    res.status(400).json({
      success: false,
      message: "Invalid Stripe webhook signature",
    });
    return;
  }

  try {
    const supportedEvents = new Set([
      "checkout.session.completed",
      "checkout.session.async_payment_succeeded",
      "checkout.session.async_payment_failed",
      "checkout.session.expired",
    ]);

    if (!supportedEvents.has(event.type)) {
      res.status(200).json({ received: true, message: "Event ignored" });
      return;
    }

    const session = event.data.object as Stripe.Checkout.Session;
    const metadata = session.metadata ?? {};
    const paymentId = metadata.paymentId;
    const appointmentId = metadata.appointmentId;
    const patientId = metadata.patientId;
    const attemptId =
      typeof metadata.attemptId === "string" && metadata.attemptId.length > 0
        ? metadata.attemptId
        : undefined;

    if (
      !paymentId ||
      !ObjectId.isValid(paymentId) ||
      !appointmentId ||
      !ObjectId.isValid(appointmentId) ||
      !patientId ||
      !ObjectId.isValid(patientId)
    ) {
      console.error("Stripe webhook has incomplete Medora metadata", {
        eventId: event.id,
        sessionId: session.id,
      });
      res.status(200).json({
        received: true,
        message: "Event ignored because payment metadata is invalid",
      });
      return;
    }

    let payment = await findPaymentBySessionId(session.id);

    if (!payment) {
      if (!attemptId) {
        res.status(200).json({
          received: true,
          message: "Legacy or unknown payment session ignored",
        });
        return;
      }

      payment = await findPaymentByIdAndAttemptId(
        new ObjectId(paymentId),
        attemptId
      );

      if (
        !payment ||
        payment.appointmentId.toString() !== appointmentId ||
        payment.patientId.toString() !== patientId
      ) {
        res.status(200).json({
          received: true,
          message: "Old or unknown payment attempt ignored",
        });
        return;
      }

      const attached = await attachWebhookCheckoutSession(
        payment._id,
        attemptId,
        session.id
      );

      if (!attached) {
        res.status(200).json({
          received: true,
          message: "Stale payment attempt ignored",
        });
        return;
      }

      payment = await findPaymentBySessionId(session.id);
    }

    if (
      !payment ||
      payment._id.toString() !== paymentId ||
      payment.appointmentId.toString() !== appointmentId ||
      payment.patientId.toString() !== patientId ||
      (payment.stripeAttemptId
        ? payment.stripeAttemptId !== attemptId
        : Boolean(attemptId))
    ) {
      res.status(200).json({
        received: true,
        message: "Payment metadata did not match the stored attempt",
      });
      return;
    }

    let nextStatus: "SUCCEEDED" | "FAILED" | null = null;

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      if (session.payment_status === "paid") {
        const expectedAmount = Math.round(payment.amount * 100);
        const receivedCurrency = session.currency?.toLowerCase();

        if (
          receivedCurrency !== payment.currency ||
          session.amount_total !== expectedAmount
        ) {
          console.error("Stripe payment amount or currency mismatch", {
            eventId: event.id,
            paymentId,
            expectedAmount,
            receivedAmount: session.amount_total,
            expectedCurrency: payment.currency,
            receivedCurrency,
          });

          res.status(200).json({
            received: true,
            message: "Payment rejected because amount or currency did not match",
          });
          return;
        }

        nextStatus = "SUCCEEDED";
      }
    } else if (
      event.type === "checkout.session.async_payment_failed" ||
      event.type === "checkout.session.expired"
    ) {
      nextStatus = "FAILED";
    }

    if (!nextStatus) {
      res.status(200).json({
        received: true,
        message: "Payment is not yet complete",
      });
      return;
    }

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
        console.error(
          "Successful Stripe payment could not update its appointment",
          {
            paymentId: latestPayment._id.toString(),
            appointmentId: latestPayment.appointmentId.toString(),
          }
        );
      }
    } else if (latestPayment?.status === "FAILED") {
      await updateAppointmentPaymentStatus(
        latestPayment.appointmentId,
        "FAILED"
      );
    }

    res.status(200).json({
      received: true,
      message: "Payment webhook processed",
    });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error);
    res.status(500).json({
      success: false,
      message: "Webhook processing failed",
    });
  }
};


export const getAppointmentPaymentReceipt = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const appointmentId = getRouteParam(req.params.appointmentId);
  if (!appointmentId || !ObjectId.isValid(appointmentId)) throw new AppError(400, "Invalid appointment ID");
  const appointmentObjectId = new ObjectId(appointmentId);
  const appointment = await findAppointmentById(appointmentObjectId);
  if (!appointment) throw new AppError(404, "Appointment not found");
  if (!appointment.patientId.equals(new ObjectId(req.currentUser.id))) throw new AppError(403, "You cannot view this receipt");

  const payment = await findPaymentByAppointmentId(appointmentObjectId);
  if (!payment || payment.status !== "SUCCEEDED" || !payment.paidAt) {
    throw new AppError(409, "A receipt is available only after payment is confirmed");
  }

  const [doctor, patient, clinic] = await Promise.all([
    findDoctorById(appointment.doctorId),
    findUserById(appointment.patientId),
    getClinicsCollection().findOne({ _id: appointment.clinicId }),
  ]);
  if (!doctor || !patient) throw new AppError(404, "Receipt details are unavailable");
  const [doctorUser, department] = await Promise.all([
    findUserById(doctor.userId),
    getDepartmentsCollection().findOne({ _id: doctor.departmentId }),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Payment receipt retrieved",
    data: {
      receiptNumber: payment._id.toString(),
      transactionId: payment.stripePaymentIntentId ?? payment.stripeCheckoutSessionId ?? payment._id.toString(),
      paidAt: payment.paidAt,
      amount: payment.amount,
      currency: payment.currency,
      patient: { name: patient.name, email: patient.email },
      doctor: {
        name: doctorUser?.name ?? "Medora specialist",
        registrationNumber: doctor.licenseNumber,
        department: department?.name ?? "Medical specialist",
      },
      clinic: clinic ? { name: clinic.name, address: clinic.address, city: clinic.city } : null,
      appointment: {
        id: appointment._id.toString(),
        startAt: appointment.startAt,
        endAt: appointment.endAt,
        reason: appointment.reason,
        mode: appointment.mode ?? "IN_PERSON",
        consultationFee: appointment.consultationFee,
      },
    },
  });
});
