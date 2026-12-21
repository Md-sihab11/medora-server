import { ObjectId, type Collection } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type { NewSupportTicket, SupportTicketDocument, SupportTicketStatus } from "./support.types.js";

const collection = (): Collection<SupportTicketDocument> =>
  getDatabase().collection<SupportTicketDocument>("support_tickets");

export const ensureSupportIndexes = async (): Promise<void> => {
  await collection().createIndex(
    { status: 1, createdAt: -1 },
    { name: "support_status_created" }
  );
  await collection().createIndex(
    { email: 1, createdAt: -1 },
    { name: "support_email_created" }
  );
};

export const insertSupportTicket = async (
  input: NewSupportTicket
): Promise<SupportTicketDocument> => {
  const ticket: SupportTicketDocument = { _id: new ObjectId(), ...input };
  await collection().insertOne(ticket);
  return ticket;
};

export const listSupportTickets = (
  pagination: { skip: number; limit: number },
  status?: SupportTicketStatus
): Promise<SupportTicketDocument[]> =>
  collection()
    .find(status ? { status } : {})
    .sort({ createdAt: -1 })
    .skip(pagination.skip)
    .limit(pagination.limit)
    .toArray();

export const countSupportTickets = (status?: SupportTicketStatus): Promise<number> =>
  collection().countDocuments(status ? { status } : {});

export const updateSupportTicketStatus = async (
  id: ObjectId,
  status: SupportTicketStatus
): Promise<SupportTicketDocument | null> => {
  const now = new Date();
  const result = await collection().updateOne(
    { _id: id },
    {
      $set: {
        status,
        updatedAt: now,
        resolvedAt: status === "RESOLVED" || status === "CLOSED" ? now : null,
      },
    }
  );

  if (!result.matchedCount) return null;
  return collection().findOne({ _id: id });
};
