import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import type Stripe from "stripe";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { env } from "../../config/env.js";
import { getStripeClient } from "../../config/stripe.js";
import { findUserById } from "../users/user.repository.js";
import {
  findAppointmentById,
  updateAppointmentPaymentStatus,
} from "../appointments/appointment.repository.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { parsePagination } from "../../lib/pagination.js";
import {
  attachWebhookCheckoutSession,
  countPaymentsForAdmin,
  countPaymentsForPatient,
  findPaymentByAppointmentId,
  findPaymentByGatewayTransactionId,
  findPaymentByIdAndAttemptId,
  findPaymentBySessionId,
  initializePendingPaymentAttempt,
  insertPayment,
  listPaymentsForAdmin,
  listPaymentsForPatient,
  markUnstartedPaymentAttemptFailed,
  preparePaymentForRetry,
  prepareSslCommerzPaymentForRetry,
  saveSslCommerzRiskLevel,
  updatePaymentCheckoutSession,
  updatePaymentStatus,
  updateSslCommerzPaymentStatus,
  updateSslCommerzSession,
} from "./payment.repository.js";
import {
  createSslCommerzSession,
  querySslCommerzTransaction,
  validateSslCommerzTransaction,
  type SslCommerzValidationResponse,
} from "./sslcommerz.service.js";
import type { PaymentDocument, PaymentStatus } from "./payment.types.js";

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

const paymentProviderAvailable = (gateway: "SSLCOMMERZ" | "STRIPE"): boolean =>
  gateway === "SSLCOMMERZ"
    ? Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD)
    : Boolean(env.STRIPE_SECRET_KEY);

const createPaymentRecord = async (input: {
  appointmentId: ObjectId;
  patientId: ObjectId;
  amount: number;
  gateway: "SSLCOMMERZ" | "STRIPE";
  transactionId?: string;
  attemptId?: string;
}): Promise<PaymentDocument> => {
  const now = new Date();
  return insertPayment({
    appointmentId: input.appointmentId,
    patientId: input.patientId,
    amount: input.amount,
    currency: "bdt",
    status: "PENDING",
    gateway: input.gateway,
    ...(input.transactionId ? { gatewayTransactionId: input.transactionId } : {}),
    ...(input.attemptId ? { stripeAttemptId: input.attemptId } : {}),
    stripeCheckoutSessionId: null,
    stripePaymentIntentId: null,
    createdAt: now,
    updatedAt: now,
    paidAt: null,
  });
};

export const createCheckoutSession = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) throw new AppError(401, "Authentication required");

    const requestedGateway = req.body.gateway as "SSLCOMMERZ" | "STRIPE" | undefined;
    const defaultGateway = paymentProviderAvailable("SSLCOMMERZ")
      ? "SSLCOMMERZ"
      : "STRIPE";
    const gateway = requestedGateway ?? defaultGateway;

    if (!paymentProviderAvailable(gateway)) {
      throw new AppError(503, `${gateway} payments are not configured`);
    }

    const appointmentId = new ObjectId(req.body.appointmentId as string);
    const appointment = await findAppointmentById(appointmentId);
    if (!appointment) throw new AppError(404, "Appointment not found");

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
      appointment.consultationFee < 10 ||
      appointment.consultationFee > 500000
    ) {
      throw new AppError(400, "Consultation fee must be between BDT 10 and BDT 500,000");
    }

    const amountInMinorUnits = Math.round(appointment.consultationFee * 100);
    if (!Number.isSafeInteger(amountInMinorUnits) || amountInMinorUnits <= 0) {
      throw new AppError(400, "Appointment fee is outside the supported payment range");
    }

    const patient = await findUserById(patientId);
    if (!patient || patient.accountStatus !== "ACTIVE") {
      throw new AppError(401, "Patient account is unavailable");
    }

    if (gateway === "SSLCOMMERZ" && !patient.phone) {
      throw new AppError(400, "Add a valid phone number to your profile before starting SSLCommerz checkout");
    }

    let payment: PaymentDocument;
    let attemptId: string | undefined;
    let transactionId: string | undefined;
    const existingPayment = await findPaymentByAppointmentId(appointmentId);

    if (existingPayment) {
      if (existingPayment.status === "SUCCEEDED") {
        throw new AppError(409, "Appointment is already paid");
      }

      if (existingPayment.status === "PENDING") {
        const existingGateway = existingPayment.gateway ?? "STRIPE";
        if (existingGateway !== gateway) {
          throw new AppError(409, "A payment attempt is already in progress with another gateway");
        }

        if (gateway === "SSLCOMMERZ" && existingPayment.gatewayCheckoutUrl) {
          sendResponse(res, 200, {
            success: true,
            message: "Existing SSLCommerz checkout session retrieved",
            data: {
              paymentId: existingPayment._id.toString(),
              gateway,
              checkoutUrl: existingPayment.gatewayCheckoutUrl,
            },
          });
          return;
        }

        if (gateway === "STRIPE" && existingPayment.stripeCheckoutSessionId) {
          throw new AppError(409, "A Stripe checkout session is already in progress");
        }

        if (gateway === "SSLCOMMERZ" && existingPayment.gatewayTransactionId) {
          throw new AppError(409, "An SSLCommerz payment attempt is still being processed");
        }

        if (gateway === "STRIPE" && existingPayment.stripeAttemptId) {
          payment = existingPayment;
          attemptId = existingPayment.stripeAttemptId;
        } else if (gateway === "STRIPE") {
          attemptId = randomUUID();
          const initialized = await initializePendingPaymentAttempt(
            existingPayment._id,
            existingPayment.updatedAt,
            attemptId
          );
          if (!initialized) {
            throw new AppError(409, "Payment state changed. Refresh and try again");
          }
          payment = { ...existingPayment, gateway: "STRIPE", stripeAttemptId: attemptId };
        } else {
          throw new AppError(409, "Payment attempt is already in progress");
        }
      } else {
        if (gateway === "SSLCOMMERZ") {
          transactionId = `CS${Date.now()}${randomUUID().replace(/-/g, "").slice(0, 8)}`.slice(0, 30);
          const prepared = await prepareSslCommerzPaymentForRetry(
            existingPayment._id,
            existingPayment.updatedAt,
            transactionId
          );
          if (!prepared) {
            throw new AppError(409, "Payment state changed. Refresh and try again");
          }
          payment = {
            ...existingPayment,
            status: "PENDING",
            gateway: "SSLCOMMERZ",
            gatewayTransactionId: transactionId,
            gatewaySessionKey: null,
            gatewayCheckoutUrl: null,
            gatewayValidationId: undefined,
            bankTransactionId: undefined,
            cardType: undefined,
            paidAt: null,
            updatedAt: new Date(),
          };
        } else {
          attemptId = randomUUID();
          const prepared = await preparePaymentForRetry(
            existingPayment._id,
            existingPayment.updatedAt,
            attemptId
          );
          if (!prepared) {
            throw new AppError(409, "Payment state changed. Refresh and try again");
          }
          payment = {
            ...existingPayment,
            status: "PENDING",
            gateway: "STRIPE",
            stripeAttemptId: attemptId,
            stripeCheckoutSessionId: null,
            stripePaymentIntentId: null,
            paidAt: null,
            updatedAt: new Date(),
          };
        }
      }
    } else {
      attemptId = gateway === "STRIPE" ? randomUUID() : undefined;
      transactionId = gateway === "SSLCOMMERZ"
        ? `CS${Date.now()}${randomUUID().replace(/-/g, "").slice(0, 8)}`.slice(0, 30)
        : undefined;

      try {
        payment = await createPaymentRecord({
          appointmentId,
          patientId,
          amount: amountInMinorUnits / 100,
          gateway,
          ...(transactionId ? { transactionId } : {}),
          ...(attemptId ? { attemptId } : {}),
        });
      } catch (error) {
        if (isDuplicateKeyError(error)) {
          throw new AppError(409, "A payment attempt already exists. Refresh and try again");
        }
        throw error;
      }
    }

    const appointmentPending = await updateAppointmentPaymentStatus(
      appointmentId,
      "PENDING"
    );

    if (!appointmentPending) {
      if (gateway === "SSLCOMMERZ" && transactionId) {
        await updateSslCommerzPaymentStatus(transactionId, { status: "FAILED" });
      } else if (attemptId) {
        await markUnstartedPaymentAttemptFailed(payment._id, attemptId);
      }
      throw new AppError(409, "Appointment state changed. Payment cannot be started");
    }

    if (gateway === "SSLCOMMERZ") {
      if (!transactionId) {
        throw new AppError(500, "SSLCommerz transaction reference could not be initialized");
      }

      const session = await createSslCommerzSession({
        amount: payment.amount,
        transactionId,
        paymentId: payment._id.toString(),
        appointmentId: appointment._id.toString(),
        patientId: patientId.toString(),
        customerName: patient.name,
        customerEmail: patient.email,
        customerPhone: patient.phone!,
        ...(patient.address ? { customerAddress: patient.address } : {}),
        ...(patient.city ? { customerCity: patient.city } : {}),
        ...(patient.postalCode ? { customerPostalCode: patient.postalCode } : {}),
      });

      const saved = await updateSslCommerzSession(
        payment._id,
        transactionId,
        session.sessionKey,
        session.checkoutUrl
      );

      if (!saved) {
        throw new AppError(503, "SSLCommerz session was created but could not be saved");
      }

      sendResponse(res, 201, {
        success: true,
        message: "SSLCommerz checkout session created",
        data: {
          paymentId: payment._id.toString(),
          gateway,
          checkoutUrl: session.checkoutUrl,
        },
      });
      return;
    }

    if (!attemptId) throw new AppError(500, "Stripe payment attempt could not be initialized");
    const stripe = getStripeClient();
    let session: Stripe.Checkout.Session;

    try {
      session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          line_items: [{
            price_data: {
              currency: "bdt",
              product_data: { name: "CareSync specialist consultation" },
              unit_amount: amountInMinorUnits,
            },
            quantity: 1,
          }],
          client_reference_id: appointmentId.toString(),
          metadata: {
            paymentId: payment._id.toString(),
            appointmentId: appointmentId.toString(),
            patientId: req.currentUser.id,
            attemptId,
          },
          success_url: `${env.CLIENT_URL}/appointments/payment/success?session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${env.CLIENT_URL}/appointments/payment/cancel`,
        },
        { idempotencyKey: `caresync-payment-${payment._id.toString()}-${attemptId}` }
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

      if (statusCode !== undefined && statusCode >= 400 && statusCode < 500 && statusCode !== 429) {
        await markUnstartedPaymentAttemptFailed(payment._id, attemptId);
        await updateAppointmentPaymentStatus(appointmentId, "FAILED");
      }

      throw new AppError(502, "Payment provider is temporarily unavailable. Please retry");
    }

    if (!session.url) throw new AppError(502, "Stripe did not return a checkout URL");

    const saved = await updatePaymentCheckoutSession(payment._id, attemptId, session.id);
    if (!saved) {
      const webhookSavedPayment = await findPaymentBySessionId(session.id);
      if (!webhookSavedPayment || !webhookSavedPayment._id.equals(payment._id)) {
        throw new AppError(503, "Checkout was created but could not be saved. Retry using the same payment attempt");
      }
    }

    sendResponse(res, 201, {
      success: true,
      message: "Stripe checkout session created",
      data: {
        paymentId: payment._id.toString(),
        gateway,
        checkoutUrl: session.url,
      },
    });
  }
);

type SslNotificationBody = Record<string, unknown>;

const bodyString = (body: SslNotificationBody, key: string): string | undefined => {
  const value = body[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
};

const processSslCommerzNotification = async (
  body: SslNotificationBody
): Promise<{ status: "SUCCEEDED" | "FAILED" | "PENDING"; appointmentId: string }> => {
  const transactionId = bodyString(body, "tran_id");
  if (!transactionId) throw new AppError(400, "SSLCommerz transaction reference is missing");

  const payment = await findPaymentByGatewayTransactionId(transactionId);
  if (!payment) throw new AppError(404, "SSLCommerz payment reference was not found");

  const validationId = bodyString(body, "val_id");
  let verified: SslCommerzValidationResponse | null = null;

  if (validationId) {
    verified = await validateSslCommerzTransaction(validationId);
  } else {
    const queried = await querySslCommerzTransaction(transactionId);
    if (
      queried &&
      (queried.status === "VALID" || queried.status === "VALIDATED") &&
      queried.val_id
    ) {
      verified = await validateSslCommerzTransaction(queried.val_id);
    } else {
      verified = queried;
    }
  }

  if (!verified || verified.tran_id !== transactionId) {
    return { status: "PENDING", appointmentId: payment.appointmentId.toString() };
  }

  const verifiedStatus = verified.status?.toUpperCase();

  if (verifiedStatus === "VALID" || verifiedStatus === "VALIDATED") {
    const receivedAmount = Number(verified.amount);
    const receivedCurrency = verified.currency?.toUpperCase();
    const expectedAmount = Number(payment.amount.toFixed(2));

    if (
      !Number.isFinite(receivedAmount) ||
      Math.abs(receivedAmount - expectedAmount) > 0.009 ||
      receivedCurrency !== "BDT" ||
      (verified.store_id && verified.store_id !== env.SSLCOMMERZ_STORE_ID)
    ) {
      console.error("SSLCommerz payment validation mismatch", {
        transactionId,
        expectedAmount,
        receivedAmount: verified.amount,
        receivedCurrency,
      });
      return { status: "PENDING", appointmentId: payment.appointmentId.toString() };
    }

    const riskLevel = Number(verified.risk_level ?? 0);
    if (riskLevel === 1) {
      await saveSslCommerzRiskLevel(transactionId, riskLevel);
      return { status: "PENDING", appointmentId: payment.appointmentId.toString() };
    }

    await updateSslCommerzPaymentStatus(transactionId, {
      status: "SUCCEEDED",
      ...(verified.val_id ? { validationId: verified.val_id } : {}),
      ...(verified.bank_tran_id ? { bankTransactionId: verified.bank_tran_id } : {}),
      ...(verified.card_type ? { cardType: verified.card_type } : {}),
      riskLevel,
    });

    const latest = await findPaymentByGatewayTransactionId(transactionId);
    if (latest?.status === "SUCCEEDED") {
      const appointmentUpdated = await updateAppointmentPaymentStatus(
        latest.appointmentId,
        "PAID"
      );
      if (!appointmentUpdated) {
        console.error("SSLCommerz captured payment could not update appointment state", {
          paymentId: latest._id.toString(),
          appointmentId: latest.appointmentId.toString(),
        });
      }
      return { status: "SUCCEEDED", appointmentId: latest.appointmentId.toString() };
    }
  }

  if (["FAILED", "CANCELLED", "EXPIRED", "UNATTEMPTED"].includes(verifiedStatus ?? "")) {
    await updateSslCommerzPaymentStatus(transactionId, { status: "FAILED" });
    await updateAppointmentPaymentStatus(payment.appointmentId, "FAILED");
    return { status: "FAILED", appointmentId: payment.appointmentId.toString() };
  }

  return { status: "PENDING", appointmentId: payment.appointmentId.toString() };
};

const paymentReturnUrl = (status: string, appointmentId?: string): string => {
  const url = new URL(`/appointments/payment/${status}`, env.CLIENT_URL);
  if (appointmentId) url.searchParams.set("appointmentId", appointmentId);
  return url.toString();
};

export const handleSslCommerzReturn = asyncHandler(async (req: Request, res: Response) => {
  try {
    const result = await processSslCommerzNotification(req.body as SslNotificationBody);
    const status = result.status === "SUCCEEDED"
      ? "success"
      : result.status === "FAILED"
        ? (req.path.endsWith("/cancel") ? "cancel" : "fail")
        : "pending";
    res.redirect(303, paymentReturnUrl(status, result.appointmentId));
  } catch (error) {
    console.error("SSLCommerz return callback failed:", error);
    res.redirect(303, paymentReturnUrl("pending"));
  }
});

export const handleSslCommerzIpn = async (req: Request, res: Response): Promise<void> => {
  try {
    const result = await processSslCommerzNotification(req.body as SslNotificationBody);
    res.status(200).json({ received: true, paymentStatus: result.status });
  } catch (error) {
    console.error("SSLCommerz IPN processing failed:", error);
    res.status(500).json({ received: false });
  }
};

export const getAppointmentPaymentStatus = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) throw new AppError(401, "Authentication required");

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

    const payment = await findPaymentByAppointmentId(appointmentObjectId);
    const paymentStatus = payment
      ? payment.status === "SUCCEEDED" ? "PAID" : payment.status
      : appointment.paymentStatus === "NOT_INTEGRATED" ? "NOT_STARTED" : appointment.paymentStatus;

    sendResponse(res, 200, {
      success: true,
      message: "Payment status retrieved successfully",
      data: {
        appointmentId: appointment._id.toString(),
        paymentStatus,
        payment: payment ? {
          paymentId: payment._id.toString(),
          gateway: payment.gateway ?? "STRIPE",
          amount: payment.amount,
          currency: payment.currency,
          paidAt: payment.paidAt,
          createdAt: payment.createdAt,
        } : null,
      },
    });
  }
);

export const getMyPaymentHistory = asyncHandler(async (req: Request, res: Response) => {
  if (!req.currentUser) throw new AppError(401, "Authentication required");
  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 100 });
  const patientId = new ObjectId(req.currentUser.id);
  const [payments, total] = await Promise.all([
    listPaymentsForPatient(patientId, pagination),
    countPaymentsForPatient(patientId),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Payment history retrieved",
    data: payments.map((payment) => ({
      id: payment._id.toString(),
      appointmentId: payment.appointmentId.toString(),
      gateway: payment.gateway ?? "STRIPE",
      transactionId: payment.gatewayTransactionId ?? payment.stripeCheckoutSessionId,
      amount: payment.amount,
      currency: payment.currency.toUpperCase(),
      status: payment.status === "SUCCEEDED" ? "PAID" : payment.status,
      createdAt: payment.createdAt,
      paidAt: payment.paidAt,
    })),
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});

export const getAdminPaymentHistory = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 100 });
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  if (status && !["PENDING", "SUCCEEDED", "FAILED"].includes(status)) {
    throw new AppError(400, "Invalid payment status");
  }

  const [payments, total] = await Promise.all([
    listPaymentsForAdmin(pagination, status as PaymentStatus | undefined),
    countPaymentsForAdmin(status as PaymentStatus | undefined),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Payment transactions retrieved",
    data: payments.map((payment) => ({
      id: payment._id.toString(),
      appointmentId: payment.appointmentId.toString(),
      patientId: payment.patientId.toString(),
      gateway: payment.gateway ?? "STRIPE",
      transactionId: payment.gatewayTransactionId ?? payment.stripeCheckoutSessionId,
      amount: payment.amount,
      currency: payment.currency.toUpperCase(),
      status: payment.status,
      riskLevel: payment.riskLevel ?? 0,
      createdAt: payment.createdAt,
      paidAt: payment.paidAt,
    })),
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});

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
