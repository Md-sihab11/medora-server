
import type { Request, Response } from "express";
import { ObjectId, type Filter } from "mongodb";

import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { getDatabase } from "../../config/database.js";

import {
  insertSupportTicket,
  listSupportTickets,
  updateSupportTicket,
} from "./support.repository.js";

import type {
  SupportCategory,
  SupportStatus,
  SupportTicketDocument,
} from "./support.types.js";

const toPublicTicket = (ticket: SupportTicketDocument) => ({
  id: ticket._id.toString(),
  userId: ticket.userId.toString(),
  subject: ticket.subject,
  category: ticket.category,
  message: ticket.message,
  appointmentId: ticket.appointmentId?.toString() ?? null,
  status: ticket.status,
  adminReply: ticket.adminReply,
  repliedAt: ticket.repliedAt,
  createdAt: ticket.createdAt,
  updatedAt: ticket.updatedAt,
});

const getPagination = (req: Request) => {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 20);

  if (
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(limit) ||
    page < 1 ||
    limit < 1 ||
    limit > 100
  ) {
    throw new AppError(400, "Invalid pagination values");
  }

  return { page, limit };
};

export const createSupportTicket = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const body = req.body as {
      subject: string;
      category: SupportCategory;
      message: string;
      appointmentId?: string;
    };

    if (body.appointmentId) {
      const appointmentId = new ObjectId(body.appointmentId);
      const appointment = await getDatabase()
        .collection("appointments")
        .findOne({ _id: appointmentId });

      if (!appointment) {
        throw new AppError(404, "Related appointment not found");
      }

      if (req.currentUser.role === "PATIENT") {
        if (!appointment.patientId?.equals(new ObjectId(req.currentUser.id))) {
          throw new AppError(
            403,
            "You can only attach your own appointment to a support ticket"
          );
        }
      } else if (req.currentUser.role === "DOCTOR") {
        const doctor = await getDatabase()
          .collection("doctors")
          .findOne({ userId: new ObjectId(req.currentUser.id) });

        if (!doctor || !appointment.doctorId?.equals(doctor._id)) {
          throw new AppError(
            403,
            "You can only attach an appointment assigned to you"
          );
        }
      }
    }

    const now = new Date();

    const ticket = await insertSupportTicket({
      userId: new ObjectId(req.currentUser.id),
      subject: body.subject,
      category: body.category,
      message: body.message,
      appointmentId: body.appointmentId
        ? new ObjectId(body.appointmentId)
        : null,
      status: "OPEN",
      adminReply: null,
      repliedBy: null,
      repliedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    sendResponse(res, 201, {
      success: true,
      message: "Support ticket created successfully",
      data: toPublicTicket(ticket),
    });
  }
);

export const listMySupportTickets = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const { page, limit } = getPagination(req);

    const result = await listSupportTickets(
      { userId: new ObjectId(req.currentUser.id) },
      page,
      limit
    );

    sendResponse(res, 200, {
      success: true,
      message: "Your support tickets retrieved successfully",
      data: result.records.map(toPublicTicket),
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        pages: result.pages,
      },
    });
  }
);

export const listAllSupportTickets = asyncHandler(
  async (req: Request, res: Response) => {
    const { page, limit } = getPagination(req);

    const status =
      typeof req.query.status === "string"
        ? req.query.status
        : undefined;

    const category =
      typeof req.query.category === "string"
        ? req.query.category
        : undefined;

    const validStatuses: SupportStatus[] = [
      "OPEN",
      "IN_PROGRESS",
      "RESOLVED",
      "CLOSED",
    ];

    const validCategories: SupportCategory[] = [
      "GENERAL",
      "BILLING",
      "APPOINTMENT",
      "TECHNICAL",
      "OTHER",
    ];

    if (status && !validStatuses.includes(status as SupportStatus)) {
      throw new AppError(400, "Invalid support ticket status");
    }

    if (category && !validCategories.includes(category as SupportCategory)) {
      throw new AppError(400, "Invalid support ticket category");
    }

    const filter: Filter<SupportTicketDocument> = {};

    if (status) filter.status = status as SupportStatus;
    if (category) filter.category = category as SupportCategory;

    const result = await listSupportTickets(filter, page, limit);

    sendResponse(res, 200, {
      success: true,
      message: "Support tickets retrieved successfully",
      data: result.records.map(toPublicTicket),
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        pages: result.pages,
      },
    });
  }
);

export const adminUpdateSupportTicket = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.currentUser) {
      throw new AppError(401, "Authentication required");
    }

    const ticketId = getRouteParam(req.params.id);

    if (!ticketId || !ObjectId.isValid(ticketId)) {
      throw new AppError(400, "Invalid support ticket ID");
    }

    const body = req.body as {
      status?: SupportStatus;
      adminReply?: string | null;
    };

    const changes: Partial<
      Pick<
        SupportTicketDocument,
        "status" | "adminReply" | "repliedBy" | "repliedAt"
      >
    > = {};

    if (body.status !== undefined) {
      changes.status = body.status;
    }

    if (body.adminReply !== undefined) {
      changes.adminReply = body.adminReply;
      changes.repliedBy = new ObjectId(req.currentUser.id);
      changes.repliedAt = body.adminReply ? new Date() : null;
    }

    const updated = await updateSupportTicket(
      new ObjectId(ticketId),
      changes
    );

    if (!updated) {
      throw new AppError(404, "Support ticket not found");
    }

    sendResponse(res, 200, {
      success: true,
      message: "Support ticket updated successfully",
      data: toPublicTicket(updated),
    });
  }
);
