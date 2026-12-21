import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const optionalSecret = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    PORT: z.coerce.number().int().positive().default(5000),

    MONGODB_URI: z.string().trim().min(1, "MONGODB_URI is required"),

    DB_NAME: z.string().trim().min(1, "DB_NAME is required"),

    JWT_SECRET: z
      .string()
      .trim()
      .min(32, "JWT_SECRET must be at least 32 characters"),

    JWT_EXPIRES_IN: z.string().trim().min(1).default("7d"),

    CLIENT_URL: z.string().url(),
    API_BASE_URL: z.string().url().default("http://localhost:5000"),

    GOOGLE_API_KEY: optionalSecret,
    GOOGLE_CLIENT_ID: optionalSecret,
    SSLCOMMERZ_STORE_ID: optionalSecret,
    SSLCOMMERZ_STORE_PASSWORD: optionalSecret,
    SSLCOMMERZ_IS_LIVE: z.string().optional().default("false").transform((value) => value.toLowerCase() === "true"),

    ADMIN_NAME: z.string().trim().optional(),

    ADMIN_EMAIL: z
      .string()
      .trim()
      .email()
      .or(z.literal(""))
      .optional()
      .transform((value) => value?.trim().toLowerCase() || undefined),

    ADMIN_PASSWORD: z
      .string()
      .min(8)
      .or(z.literal(""))
      .optional(),

    STRIPE_SECRET_KEY: optionalSecret,
    STRIPE_PUBLISHABLE_KEY: optionalSecret,
    STRIPE_WEBHOOK_SECRET: optionalSecret,
  })
  .superRefine((data, ctx) => {
    const stripeConfigured = Boolean(
      data.STRIPE_SECRET_KEY || data.STRIPE_WEBHOOK_SECRET
    );

    const sslConfigured = Boolean(
      data.SSLCOMMERZ_STORE_ID || data.SSLCOMMERZ_STORE_PASSWORD
    );

    if (sslConfigured && (!data.SSLCOMMERZ_STORE_ID || !data.SSLCOMMERZ_STORE_PASSWORD)) {
      ctx.addIssue({
        code: "custom",
        path: ["SSLCOMMERZ_STORE_PASSWORD"],
        message: "Both SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD are required",
      });
    }

    if (stripeConfigured) {
      if (!data.STRIPE_SECRET_KEY) {
        ctx.addIssue({
          code: "custom",
          path: ["STRIPE_SECRET_KEY"],
          message: "STRIPE_SECRET_KEY is required when Stripe is enabled",
        });
      }

      if (!data.STRIPE_WEBHOOK_SECRET) {
        ctx.addIssue({
          code: "custom",
          path: ["STRIPE_WEBHOOK_SECRET"],
          message: "STRIPE_WEBHOOK_SECRET is required when Stripe is enabled",
        });
      }
    }

    if (
      data.NODE_ENV === "production" &&
      new URL(data.API_BASE_URL).protocol !== "https:"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["API_BASE_URL"],
        message: "API_BASE_URL must use HTTPS in production",
      });
    }

    if (
      data.NODE_ENV === "production" &&
      new URL(data.CLIENT_URL).protocol !== "https:"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["CLIENT_URL"],
        message: "CLIENT_URL must use HTTPS in production",
      });
    }
  });

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error(
    "Invalid environment variables:",
    parsedEnv.error.flatten().fieldErrors
  );

  throw new Error("Environment validation failed");
}

export const env = parsedEnv.data;
