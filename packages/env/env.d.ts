/// <reference types="@cloudflare/workers-types" />

/** Server Worker bindings. Keep in sync with `packages/infra/alchemy.run.ts`. */
export interface CloudflareEnv {
  ADMIN_EMAILS: string;
  AXIOM_API_KEY: string;
  AXIOM_DATASET: string;
  BETTER_AUTH_SECRET: string;
  BETTER_AUTH_URL: string;
  CORS_ORIGIN: string;
  DB: D1Database;
  EMAIL: SendEmail;
  INTAKE_ASSETS: R2Bucket;
  TURNSTILE_HOSTNAMES: string;
  TURNSTILE_SECRET_KEY: string;
}

declare global {
  type Env = CloudflareEnv;
}

declare module "cloudflare:workers" {
  namespace Cloudflare {
    // Empty interface required for Cloudflare Workers Env declaration merging
    export interface Env extends CloudflareEnv {}
  }
}
