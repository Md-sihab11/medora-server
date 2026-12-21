
import { ObjectId, type Filter } from "mongodb";
import { getDatabase } from "../../config/database.js";
import type {
  NewSupportTicket,
  SupportTicketDocument,
} from "./support.types.js";

const COLLECTION = "support_tickets";

export const getSupportTicketsCollection = () =>
  getDatabase().collection<SupportTicketDocument>(COLLECTION);

export const ensureSupportIndexes = async (): Promise<void> => {
  const tickets = getSupportTicketsCollection();

  await tickets.createIndex(
    { userId: 1, createdAt: -1 },
    { name: "support_user_created" }
  );

  await tickets.createIndex(
    { status: 1, createdAt: -1 },
    { name: "support_status_created" }
  );

  await tickets.createIndex(
    { category: 1, createdAt: -1 },
    { name: "support_category_created" }
  );
};

export const insertSupportTicket = async (
  input: NewSupportTicket
): Promise<SupportTicketDocument> => {
  const ticket: SupportTicketDocument = {
    _id: new ObjectId(),
    ...input,
  };

  await getSupportTicketsCollection().insertOne(ticket);

  return ticket;
};

export const findSupportTicketById = (
  id: ObjectId
): Promise<SupportTicketDocument | null> =>
  getSupportTicketsCollection().findOne({ _id: id });

export const listSupportTickets = async (
  filter: Filter<SupportTicketDocument>,
  page: number,
  limit: number
) => {
  const tickets = getSupportTicketsCollection();

  const [records, total] = await Promise.all([
    tickets
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    tickets.countDocuments(filter),
  ]);

  return {
    records,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
  };
};

export const updateSupportTicket = async (
  id: ObjectId,
  changes: Partial<
    Pick<
      SupportTicketDocument,
      "status" | "adminReply" | "repliedBy" | "repliedAt"
    >
  >
): Promise<SupportTicketDocument | null> => {
  const result = await getSupportTicketsCollection().updateOne(
    { _id: id },
    {
      $set: {
        ...changes,
        updatedAt: new Date(),
      },
    }
  );

  if (!result.matchedCount) {
    return null;
  }

  return findSupportTicketById(id);
};
