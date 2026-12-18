
import type { Request, Response } from "express";
import { ObjectId } from "mongodb";

import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";

import { env } from "../../config/env.js";
import { stripe } from "../../config/stripe.js";

import {
    findAppointmentById,
    updateAppointmentPaymentStatus,
} from "../appointments/appointment.repository.js";

import {
    insertPayment,
    findPaymentByAppointmentId,
    updatePaymentCheckoutSession,
    findPaymentBySessionId,
    preparePaymentForRetry,
    updatePaymentStatus,
} from "./payment.repository.js";


// ============================================
// CREATE STRIPE CHECKOUT SESSION
// ============================================


export const createCheckoutSession = asyncHandler(
    async (req: Request, res: Response) => {
        if (!req.currentUser) {
            throw new AppError(401, "Authentication required");
        }

        const appointmentId = new ObjectId(
            req.body.appointmentId as string
        );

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

        let payment = await findPaymentByAppointmentId(appointmentId);

        if (payment) {
            if (payment.status === "SUCCEEDED") {
                throw new AppError(409, "Appointment is already paid");
            }

            // Retry only failed payments or incomplete checkout attempts.
            if (
                payment.status !== "FAILED" &&
                !(
                    payment.status === "PENDING" &&
                    payment.stripeCheckoutSessionId === null
                )
            ) {
                throw new AppError(
                    409,
                    "A payment attempt is already in progress"
                );
            }

            const prepared = await preparePaymentForRetry(payment._id);

            if (!prepared) {
                throw new AppError(
                    409,
                    "Payment could not be prepared for retry"
                );
            }
        } else {
            const now = new Date();

            payment = await insertPayment({
                appointmentId,
                patientId,
                amount: appointment.consultationFee,
                currency: "bdt",
                status: "PENDING",
                stripeCheckoutSessionId: null,
                stripePaymentIntentId: null,
                createdAt: now,
                updatedAt: now,
                paidAt: null,
            });
        }

        try {
            const session = await stripe.checkout.sessions.create(
                {
                    mode: "payment",

                    line_items: [
                        {
                            price_data: {
                                currency: "bdt",
                                product_data: {
                                    name: "Medora Doctor Consultation",
                                },
                                unit_amount: Math.round(
                                    appointment.consultationFee * 100
                                ),
                            },
                            quantity: 1,
                        },
                    ],

                    metadata: {
                        paymentId: payment._id.toString(),
                        appointmentId: appointmentId.toString(),
                        patientId: req.currentUser.id,
                    },

                    success_url: `${env.CLIENT_URL}/appointments/payment/success?session_id={CHECKOUT_SESSION_ID}`,
                    cancel_url: `${env.CLIENT_URL}/appointments/payment/cancel`,
                },
                {
                    idempotencyKey: `medora-payment-${payment._id.toString()}-${new ObjectId().toString()}`,
                }
            );

            if (!session.url) {
                throw new Error("Stripe checkout URL was not returned");
            }

            const updated = await updatePaymentCheckoutSession(
                payment._id,
                session.id
            );

            if (!updated) {
                throw new Error("Unable to save Stripe checkout session");
            }

            await updateAppointmentPaymentStatus(
                appointmentId,
                "PENDING"
            );

            sendResponse(res, 201, {
                success: true,
                message: "Stripe checkout session created",
                data: {
                    paymentId: payment._id.toString(),
                    checkoutUrl: session.url,
                },
            });
        } catch (error) {
            console.error("Stripe checkout creation failed:", error);

            throw new AppError(
                500,
                "Unable to initialize payment"
            );
        }
    }
);


// ============================================
// GET APPOINTMENT PAYMENT STATUS
// ============================================

export const getAppointmentPaymentStatus = asyncHandler(
    async (req: Request, res: Response) => {
        if (!req.currentUser) {
            throw new AppError(401, "Authentication required");
        }

        const { appointmentId } = req.params;

        if (!/^[a-f\d]{24}$/i.test(appointmentId)) {
            throw new AppError(400, "Invalid appointment ID");
        }

        const appointmentObjectId = new ObjectId(appointmentId);

        const appointment = await findAppointmentById(
            appointmentObjectId
        );

        if (!appointment) {
            throw new AppError(404, "Appointment not found");
        }

        if (
            !appointment.patientId.equals(
                new ObjectId(req.currentUser.id)
            )
        ) {
            throw new AppError(
                403,
                "You cannot view this payment"
            );
        }

        const payment = await findPaymentByAppointmentId(
            appointmentObjectId
        );

        let paymentStatus: string;

        if (payment) {
            paymentStatus =
                payment.status === "SUCCEEDED"
                    ? "PAID"
                    : payment.status;
        } else {
            paymentStatus =
                appointment.paymentStatus === "NOT_INTEGRATED"
                    ? "NOT_STARTED"
                    : appointment.paymentStatus;
        }

        sendResponse(res, 200, {
            success: true,
            message: "Payment status retrieved successfully",
            data: {
                appointmentId: appointment._id.toString(),
                paymentStatus,
                payment: payment
                    ? {
                        paymentId: payment._id.toString(),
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
// ============================================
// HANDLE STRIPE WEBHOOK
// ============================================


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

    if (!env.STRIPE_WEBHOOK_SECRET) {
        res.status(500).json({
            success: false,
            message: "Stripe webhook secret is not configured",
        });
        return;
    }

    let event;

    try {
        event = stripe.webhooks.constructEvent(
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
        let status: "SUCCEEDED" | "FAILED" | null = null;
        let sessionId: string | null = null;
        let paymentIntentId: string | null = null;

        if (
            event.type === "checkout.session.completed" ||
            event.type === "checkout.session.async_payment_succeeded"
        ) {
            const session = event.data.object;

            if (session.payment_status === "paid") {
                status = "SUCCEEDED";
            }

            sessionId = session.id;

            paymentIntentId =
                typeof session.payment_intent === "string"
                    ? session.payment_intent
                    : session.payment_intent?.id ?? null;
        }

        if (
            event.type === "checkout.session.async_payment_failed" ||
            event.type === "checkout.session.expired"
        ) {
            const session = event.data.object;

            status = "FAILED";
            sessionId = session.id;
        }

        if (!status || !sessionId) {
            res.status(200).json({
                received: true,
                message: "Event ignored",
            });
            return;
        }

        const payment = await findPaymentBySessionId(sessionId);

        if (!payment) {
            res.status(200).json({
                received: true,
                message: "Old or unknown payment session ignored",
            });
            return;
        }

        await updatePaymentStatus(
            sessionId,
            status,
            paymentIntentId
        );

        const latestPayment =
            await findPaymentBySessionId(sessionId);

        if (!latestPayment) {
            res.status(200).json({
                received: true,
                message: "Payment session is no longer active",
            });
            return;
        }

        if (latestPayment.status === "SUCCEEDED") {
            await updateAppointmentPaymentStatus(
                latestPayment.appointmentId,
                "PAID"
            );
        } else if (latestPayment.status === "FAILED") {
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

