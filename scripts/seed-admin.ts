import bcrypt from "bcryptjs";
import { AppError } from "../src/application/errors/app-error.js";
import { closeDatabase, connectDatabase } from "../src/config/database.js";
import { env } from "../src/config/env.js";
import { ACCOUNT_STATUSES, ensureUserIndexes, findUserByEmail, insertUser } from "../src/modules/users/index.js";

const seedAdmin = async (): Promise<void> => {
  const name = env.ADMIN_NAME?.trim();
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new AppError(400, "Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD in .env before running the seed command");
  }
  if (Buffer.byteLength(password, "utf8") > 72) {
    throw new AppError(400, "ADMIN_PASSWORD must not exceed 72 UTF-8 bytes");
  }

  await connectDatabase();
  await ensureUserIndexes();

  if (await findUserByEmail(email)) {
    throw new AppError(409, "An account with ADMIN_EMAIL already exists; seed will not overwrite it");
  }

  const now = new Date();
  await insertUser({
    name,
    email,
    passwordHash: await bcrypt.hash(password, 12),
    role: "ADMIN",
    accountStatus: ACCOUNT_STATUSES.ACTIVE,
    emailVerifiedAt: null,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null,
  });

  console.log("Admin account created successfully.");
};

try {
  await seedAdmin();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Admin seed failed");
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
