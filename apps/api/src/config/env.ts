import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const booleanFromEnv = (defaultValue: boolean) =>
  z
    .preprocess((value) => {
      if (typeof value === "boolean") {
        return value;
      }

      if (typeof value === "string") {
        return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
      }

      return value;
    }, z.boolean())
    .default(defaultValue);

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional());
const optionalUrl = z.preprocess(emptyToUndefined, z.string().url().optional());
const optionalEmail = z.preprocess(
  emptyToUndefined,
  z.string().trim().toLowerCase().email().optional(),
);

export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(3000),
    APP_VERSION: z.string().min(1).default("0.1.0"),
    CORS_ORIGIN: z.string().min(1).default("http://localhost:5173"),
    WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
    DATABASE_URL: optionalUrl,
    REDIS_HOST: z.string().min(1).default("localhost"),
    REDIS_PORT: z.coerce.number().int().positive().default(6379),
    SESSION_COOKIE_NAME: z.string().min(1).default("enc_session"),
    SESSION_TTL_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(60 * 60 * 24 * 7),
    SESSION_COOKIE_SECURE: booleanFromEnv(false),
    DEV_AUTH_ENABLED: booleanFromEnv(true),
    PIN_PEPPER: optionalString,
    PIN_REISSUE_MAX_PER_DAY: z.coerce.number().int().positive().default(2),
    ADMIN_EMAIL: optionalEmail,
    ADMIN_NAME: z.string().trim().min(1).default("Administrator"),
    OIDC_ISSUER: optionalUrl,
    OIDC_CLIENT_ID: optionalString,
    OIDC_CLIENT_SECRET: optionalString,
    OIDC_REDIRECT_URI: optionalUrl,
    OIDC_SCOPES: z.string().min(1).default("openid email profile"),
    OIDC_AUTO_PROVISION: booleanFromEnv(true),
    S3_ENDPOINT: optionalUrl,
    S3_REGION: optionalString,
    S3_BUCKET: optionalString,
    S3_ACCESS_KEY_ID: optionalString,
    S3_SECRET_ACCESS_KEY: optionalString,
    S3_FORCE_PATH_STYLE: booleanFromEnv(true),
    MAX_UPLOAD_FILE_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .default(25 * 1024 * 1024),
    SMTP_HOST: optionalString,
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    SMTP_FROM: optionalString,
    SYSTEM_BACKUP_DIR: optionalString,
    PG_DUMP_PATH: optionalString,
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === "production" && !env.DATABASE_URL) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "DATABASE_URL is required in production.",
      });
    }

    if (env.NODE_ENV === "production" && !env.SESSION_COOKIE_SECURE) {
      context.addIssue({
        code: "custom",
        path: ["SESSION_COOKIE_SECURE"],
        message: "SESSION_COOKIE_SECURE must be true in production.",
      });
    }

    if (env.NODE_ENV === "production" && !env.PIN_PEPPER) {
      context.addIssue({
        code: "custom",
        path: ["PIN_PEPPER"],
        message: "PIN_PEPPER is required in production.",
      });
    }

    const oidcValues = [
      env.OIDC_ISSUER,
      env.OIDC_CLIENT_ID,
      env.OIDC_CLIENT_SECRET,
      env.OIDC_REDIRECT_URI,
    ];
    const configuredValues = oidcValues.filter(Boolean).length;

    if (configuredValues > 0 && configuredValues < oidcValues.length) {
      context.addIssue({
        code: "custom",
        path: ["OIDC_ISSUER"],
        message:
          "OIDC_ISSUER, OIDC_CLIENT_ID, OIDC_CLIENT_SECRET, and OIDC_REDIRECT_URI must be set together.",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  return envSchema.parse(config);
}
