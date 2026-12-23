import type { Request, Response } from "express";
import { ObjectId } from "mongodb";
import { getDatabase } from "../../config/database.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { sendResponse } from "../../lib/api-response.js";
import type { CreateContactMessageInput } from "./contact.schemas.js";

type ContactMessageDocument = {
  _id: ObjectId;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: "NEW" | "IN_REVIEW" | "RESOLVED";
  adminReply: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export const createContactMessage = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as CreateContactMessageInput;
  const now = new Date();
  const document: ContactMessageDocument = {
    _id: new ObjectId(),
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    subject: input.subject.trim(),
    message: input.message.trim(),
    status: "NEW",
    adminReply: null,
    createdAt: now,
    updatedAt: now,
  };
  await getDatabase().collection<ContactMessageDocument>("contact_messages").insertOne(document);
  sendResponse(res, 201, {
    success: true,
    message: "Your message has been sent to Medora support",
    data: { id: document._id.toString(), status: document.status, createdAt: document.createdAt },
  });
});
