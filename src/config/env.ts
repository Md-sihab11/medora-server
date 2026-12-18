
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z
    .object({
        NODE_ENV: z
            .enum(["development", "production", "test"])
            .default("development"),

        PORT: z.coerce.number().int().positive().default(5000),

        MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),

        DB_NAME: z.string().min(1, "DB_NAME is required"),

        JWT_SECRET: z
            .string()
            .min(32, "JWT_SECRET must be at least 32 characters"),

        JWT_EXPIRES_IN: z.string().default("7d"),

        CLIENT_URL: z.string().url(),

        GOOGLE_API_KEY: z.string().optional(),

        ADMIN_NAME: z.string().optional(),

        ADMIN_EMAIL: z
            .string()
            .email()
            .or(z.literal(""))
            .optional(),

        ADMIN_PASSWORD: z
            .string()
            .min(8)
            .or(z.literal(""))
            .optional(),

        STRIPE_SECRET_KEY: z.string().optional(),

        STRIPE_PUBLISHABLE_KEY: z.string().optional(),

        STRIPE_WEBHOOK_SECRET: z.string().optional(),
    })
    .superRefine((data, ctx) => {
        if (data.NODE_ENV === "production") {
            const requiredStripeKeys = [
                "STRIPE_SECRET_KEY",
                "STRIPE_PUBLISHABLE_KEY",
                "STRIPE_WEBHOOK_SECRET",
            ] as const;

            for (const key of requiredStripeKeys) {
                if (!data[key]?.trim()) {
                    ctx.addIssue({
                        code: "custom",
                        path: [key],
                        message: `${key} is required in production`,
                    });
                }
            }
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
