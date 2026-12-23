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

    // OAuth secrets stay on the backend. CLIENT_ID / CLIENT_SECRET are
    // intentionally named to match the credentials already configured in Render.
    CLIENT_ID: optionalSecret,
    CLIENT_SECRET: optionalSecret,
    GOOGLE_REDIRECT_URI: z
      .string()
      .trim()
      .url()
      .or(z.literal(""))
      .optional()
      .transform((value) => value || undefined),

    GOOGLE_API_KEY: optionalSecret,

    IMGBB_API_KEY: optionalSecret,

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

    if (Boolean(data.CLIENT_ID) !== Boolean(data.CLIENT_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["CLIENT_SECRET"],
        message: "CLIENT_ID and CLIENT_SECRET must be configured together",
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

    if (
      data.NODE_ENV === "production" &&
      data.GOOGLE_REDIRECT_URI &&
      new URL(data.GOOGLE_REDIRECT_URI).protocol !== "https:"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["GOOGLE_REDIRECT_URI"],
        message: "GOOGLE_REDIRECT_URI must use HTTPS in production",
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
