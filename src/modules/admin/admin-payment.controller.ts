
import type { Request, Response } from "express";
import { ObjectId, type Filter } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { getDatabase } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import type { PaymentDocument, PaymentStatus } from "../payments/payment.types.js";
import { reconcilePendingStripePayment } from "../payments/payment.service.js";

const getQueryString = (
  value: unknown
): string | undefined =>
  typeof value === "string" && value.trim()
    ? value.trim()
    : undefined;

const parseDate = (
  value: string,
  field: string,
  endOfDay = false
): Date => {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, `Invalid ${field} date`);
  }

  // A date-only "to" value includes the entire specified day.
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return date;
};

const toAdminPayment = (payment: PaymentDocument) => ({
  id: payment._id.toString(),
  appointmentId: payment.appointmentId.toString(),
  patientId: payment.patientId.toString(),
  amount: payment.amount,
  currency: payment.currency,
  status: payment.status,
  transactionId: payment.stripePaymentIntentId ?? payment.stripeCheckoutSessionId ?? null,
  createdAt: payment.createdAt,
  updatedAt: payment.updatedAt,
  paidAt: payment.paidAt,
});

export const listAdminPayments = asyncHandler(
  async (req: Request, res: Response) => {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    if (!Number.isSafeInteger(page) || !Number.isSafeInteger(limit)) {
      throw new AppError(400, "Invalid pagination values");
    }

    const status = getQueryString(req.query.status);
    const patientId = getQueryString(req.query.patientId);
    const appointmentId = getQueryString(req.query.appointmentId);
    const from = getQueryString(req.query.from);
    const to = getQueryString(req.query.to);

    const validStatuses: PaymentStatus[] = [
      "PENDING",
      "SUCCEEDED",
      "FAILED",
    ];

    if (status && !validStatuses.includes(status as PaymentStatus)) {
      throw new AppError(400, "Invalid payment status");
    }

    if (patientId && !ObjectId.isValid(patientId)) {
      throw new AppError(400, "Invalid patient ID");
    }

    if (appointmentId && !ObjectId.isValid(appointmentId)) {
      throw new AppError(400, "Invalid appointment ID");
    }

    const filter: Filter<PaymentDocument> = {};

    if (status) {
      filter.status = status as PaymentStatus;
    }

    if (patientId) {
      filter.patientId = new ObjectId(patientId);
    }

    if (appointmentId) {
      filter.appointmentId = new ObjectId(appointmentId);
    }

    if (from || to) {
      const dateFilter: { $gte?: Date; $lt?: Date } = {};

      if (from) {
        dateFilter.$gte = parseDate(from, "from");
      }

      if (to) {
        dateFilter.$lt = parseDate(to, "to", true);
      }

      if (
        dateFilter.$gte &&
        dateFilter.$lt &&
        dateFilter.$gte >= dateFilter.$lt
      ) {
        throw new AppError(400, "The from date must be earlier than the to date");
      }

      filter.createdAt = dateFilter;
    }

    const payments = getDatabase().collection<PaymentDocument>("payments");

    // Reconcile outstanding Stripe sessions before returning the admin ledger.
    // This makes the admin page accurate even if Stripe's webhook was delayed.
    const pendingFilter: Filter<PaymentDocument> = { ...filter, status: "PENDING" };
    const pendingPayments = await payments
      .find(pendingFilter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(100)
      .toArray();
    if (pendingPayments.length > 0) {
      await Promise.all(pendingPayments.map(reconcilePendingStripePayment));
    }

    const [records, total] = await Promise.all([
      payments
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      payments.countDocuments(filter),
    ]);

    sendResponse(res, 200, {
      success: true,
      message: "Payments retrieved successfully",
      data: records.map(toAdminPayment),
      meta: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  }
);

export const getAdminPaymentById = asyncHandler(
  async (req: Request, res: Response) => {
    const paymentId = getRouteParam(req.params.id);

    if (!paymentId || !ObjectId.isValid(paymentId)) {
      throw new AppError(400, "Invalid payment ID");
    }

    const payment = await getDatabase()
      .collection<PaymentDocument>("payments")
      .findOne({ _id: new ObjectId(paymentId) });

    if (!payment) {
      throw new AppError(404, "Payment not found");
    }

    sendResponse(res, 200, {
      success: true,
      message: "Payment details retrieved successfully",
      data: toAdminPayment(payment),
    });
  }
);
