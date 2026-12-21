import type { ObjectId } from "mongodb";

export type SupportTicketStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
export type SupportTicketCategory = "GENERAL" | "BOOKING" | "PAYMENT" | "ACCOUNT" | "DOCTOR";

export interface SupportTicketDocument {
  _id: ObjectId;
  name: string;
  email: string;
  subject: string;
  message: string;
  category: SupportTicketCategory;
  status: SupportTicketStatus;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}

export type NewSupportTicket = Omit<SupportTicketDocument, "_id">;
