export interface ServerBindings {
  ADMIN_EMAILS: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CORS_ORIGIN: string;
  DB: D1Database;
  EMAIL: SendEmail;
  INTAKE_ASSETS: R2Bucket;
  TURNSTILE_HOSTNAMES: string;
  TURNSTILE_SECRET_KEY: string;
}
