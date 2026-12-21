
import type { ObjectId } from "mongodb";

export const SUPPORT_CATEGORIES = [
  "GENERAL",
  "BILLING",
  "APPOINTMENT",
  "TECHNICAL",
  "OTHER",
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const SUPPORT_STATUSES = [
  "OPEN",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
] as const;

export type SupportStatus = (typeof SUPPORT_STATUSES)[number];

export interface SupportTicketDocument {
  _id: ObjectId;
  userId: ObjectId;
  subject: string;
  category: SupportCategory;
  message: string;
  appointmentId: ObjectId | null;
  status: SupportStatus;
  adminReply: string | null;
  repliedBy: ObjectId | null;
  repliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NewSupportTicket = Omit<SupportTicketDocument, "_id">;
