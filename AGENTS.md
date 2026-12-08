# Project Overview

## Vision

Marketing and client-management platform for a solo web developer. The public site is a fast lead engine focused on business outcomes; the authenticated portal gives clients transparent project tracking as a premium delivery touchpoint.

## Tech Stack

- **Public site**: Astro + Tailwind — zero-JS by default
- **Client portal interactivity**: Preact islands (`preact/hooks`, `@preact/signals`) — not React
- **Backend**: Hono on Cloudflare Workers
- **API**: oRPC · **ORM**: Drizzle · **DB**: Cloudflare D1
- **Auth**: Better-Auth
- **Bot verification**: Cloudflare Turnstile ([docs/turnstile.md](docs/turnstile.md) — never allow localhost on the production widget)
- **Observability**: Evlog ([docs/logging.md](docs/logging.md))
- **Dependencies**: pnpm catalog / workspace ([docs/dependencies.md](docs/dependencies.md))
- **Agent hooks**: after-edit Ultracite + stop `tsc -b` ([docs/cursor-hooks.md](docs/cursor-hooks.md))

Portal operator flows: [docs/client-portal.md](docs/client-portal.md).

---

# Agent Routing & Workflows

## Directory & Package Map

| Directory / Package | Role | Key paths |
| :-- | :-- | :-- |
| `apps/web` | Astro UI + Preact islands | `src/pages`, `src/components`, `src/layouts`, `src/styles`, `src/middleware.ts`, `src/lib/orpc.ts`, `src/lib/auth-client.ts` |
| `apps/server` | Hono Worker API | `src/index.ts` |
| `packages/api` | oRPC procedures & schemas | `src/routers/`, `src/context.ts` |
| `packages/auth` | Better-Auth config | `src/index.ts` |
| `packages/db` | Drizzle schema & D1 migrations | `src/schema/`, `migrations/`, `drizzle/`, `src/index.ts` |
| `packages/infra` | Alchemy / Cloudflare wiring | `alchemy.run.ts` |
| `packages/env` | Shared env validation | — |
| `packages/config` | Shared tooling config | — |

## When to Load What

Activate the matching skill or follow the glob rule before specialized work:

| Area | Load |
| :-- | :-- |
| Astro / marketing UI | Rules `10-astro`, `20-tailwind`, `30-wcag` |
| Preact islands / portal UI (`.tsx`) | Rule `21-preact` — no `react` / `react-dom` |
| Auth | Skills `better-auth-best-practices`, `better-auth-security-best-practices`, `email-and-password-best-practices` |
| Hono / oRPC | Skill `hono` + rule `40-hono-orpc` |
| Database | Rule `50-drizzle-d1` |
| Logging / audit | Skills `review-logging-patterns`, `build-audit-logs` + rule `60-evlog` |
| Monorepo / lint | Skills `turborepo`, `ultracite` |

## Recommended Order of Edits

### 1. Full-stack feature (bottom-up)

1. `packages/infra` / `packages/env` — bindings & env
2. `packages/db` — schema, then `pnpm run db:generate`
3. `packages/auth` — if access model changes
4. `packages/api` — procedures & Zod schemas
5. `apps/server` — mount routes / middleware
6. `apps/web` — Astro pages; Preact islands only where client interactivity is required
7. Verify: `pnpm dlx ultracite fix` and `pnpm run check-types`

### 2. Frontend-only

1. Edit under `apps/web/src/` (`.astro` first; Preact `.tsx` per rule `21-preact`)
2. Follow `30-wcag` for a11y
3. `pnpm dlx ultracite fix`

### 3. Backend & API-only

1. Skill `hono` before changing `apps/server`
2. `packages/db` if models change (`pnpm run db:generate`)
3. `packages/api/src/routers/`
4. Confirm mounts in `apps/server/src/index.ts`
5. `pnpm run check-types`

### 4. Authentication

1. Skills `better-auth-best-practices` + `better-auth-security-best-practices`
2. `packages/auth/src/index.ts`
3. Auth schema in `packages/db/src/schema/auth.ts` if needed → `pnpm run db:generate`
4. Client: `apps/web/src/lib/auth-client.ts`, `apps/web/src/middleware.ts`

### 5. Infrastructure

1. `packages/infra/alchemy.run.ts`
2. Mirror bindings in `apps/web/src/env.d.ts` and `apps/server/src/index.ts`
3. Test with `alchemy dev` or a stage deploy

---

# Verification & Tooling

- Format: `pnpm dlx ultracite fix` · check: `pnpm dlx ultracite check`
- Types: `pnpm run check-types` (also gated on agent stop — [docs/cursor-hooks.md](docs/cursor-hooks.md))
- Prefer short **why**-comments at non-obvious spots; Ultracite (Oxlint + Oxfmt) cover the rest — see the `ultracite` skill for standards the engine cannot enforce
- Package manager: `pnpm` / `pnpm dlx` only — catalog bumps in [docs/dependencies.md](docs/dependencies.md)

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
