import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { AppError } from "../../application/errors/app-error.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import { getRouteParam } from "../../lib/helpers.js";
import { parsePagination } from "../../lib/pagination.js";
import {
  countSupportTickets,
  insertSupportTicket,
  listSupportTickets,
  updateSupportTicketStatus,
} from "./support.repository.js";
import type { SupportTicketStatus } from "./support.types.js";

export const createSupportTicket = asyncHandler(async (req: Request, res: Response) => {
  const now = new Date();
  const ticket = await insertSupportTicket({
    ...req.body,
    email: (req.body.email as string).trim().toLowerCase(),
    status: "OPEN",
    createdAt: now,
    updatedAt: now,
    resolvedAt: null,
  });

  sendResponse(res, 201, {
    success: true,
    message: "Your support request has been submitted",
    data: {
      id: ticket._id.toString(),
      status: ticket.status,
      createdAt: ticket.createdAt,
    },
  });
});

export const getSupportTickets = asyncHandler(async (req: Request, res: Response) => {
  const pagination = parsePagination(req, { defaultLimit: 20, maxLimit: 100 });
  const status = typeof req.query.status === "string" ? req.query.status : undefined;
  if (status && !["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"].includes(status)) {
    throw new AppError(400, "Invalid support ticket status");
  }

  const [tickets, total] = await Promise.all([
    listSupportTickets(pagination, status as SupportTicketStatus | undefined),
    countSupportTickets(status as SupportTicketStatus | undefined),
  ]);

  sendResponse(res, 200, {
    success: true,
    message: "Support tickets retrieved",
    data: tickets.map((ticket) => ({
      id: ticket._id.toString(),
      name: ticket.name,
      email: ticket.email,
      subject: ticket.subject,
      message: ticket.message,
      category: ticket.category,
      status: ticket.status,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      resolvedAt: ticket.resolvedAt,
    })),
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      pages: Math.ceil(total / pagination.limit),
    },
  });
});

export const changeSupportTicketStatus = asyncHandler(async (req: Request, res: Response) => {
  const ticketId = getRouteParam(req.params.id);
  if (!ticketId || !ObjectId.isValid(ticketId)) {
    throw new AppError(400, "Invalid support ticket id");
  }

  const status = (req.body as { status: SupportTicketStatus }).status;
  const updated = await updateSupportTicketStatus(new ObjectId(ticketId), status);
  if (!updated) throw new AppError(404, "Support ticket not found");

  sendResponse(res, 200, {
    success: true,
    message: "Support ticket updated",
    data: { id: updated._id.toString(), status: updated.status, resolvedAt: updated.resolvedAt },
  });
});
