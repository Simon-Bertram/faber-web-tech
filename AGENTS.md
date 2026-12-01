# Project Overview

## Vision
A marketing and client management platform for a solo web developer. The public-facing site acts as a lead generation engine optimized for speed and conversion, emphasizing business outcomes (profitability, operational efficiency). The authenticated portal provides clients with transparent project tracking, serving as a premium touchpoint that differentiates the agency from competitors.

## Tech Stack

- **Frontend**: Astro
- **Backend**: Hono
- **Hosting**: Cloudflare Workers
- **Typesafe API**: oRPC
- **Database ORM**: Drizzle ORM
- **Database**: Cloudflare D1
- **Authentication**: Better-Auth
- **Bot verification**: Cloudflare Turnstile (see [docs/turnstile.md](docs/turnstile.md) — production vs local test keys; never allow localhost on the production widget)
- **Observability**: Evlog (see [docs/logging.md](docs/logging.md))
- **Dependencies**: pnpm catalog / workspace (see [docs/dependencies.md](docs/dependencies.md))
- **Cursor agent hooks**: after-edit Ultracite + stop `tsc -b` gate (see [docs/cursor-hooks.md](docs/cursor-hooks.md))

---

# Agent Routing & Workflow Guidelines

## Directory & Package Map

| Directory / Package | Role & Technology | Key Files to Examine / Modify |
| :--- | :--- | :--- |
| `apps/web` | Frontend UI (Astro, TailwindCSS) | Pages (`src/pages`), Components (`src/components`), Layouts (`src/layouts`), Styles (`src/styles`), Middleware (`src/middleware.ts`), Client API callers (`src/lib/orpc.ts`, `src/lib/auth-client.ts`) |
| `apps/server` | API runtime on Cloudflare Workers (Hono) | Server entry (`src/index.ts`), CORS, Hono route handlers, oRPC OpenAPI fetch handlers, Better-Auth handler |
| `packages/api` | End-to-end typesafe API definitions (oRPC) | Routers (`src/routers/`), Context (`src/context.ts`), procedure contracts, input/output validation schemas |
| `packages/auth` | Authentication logic (Better-Auth) | Auth configuration (`src/index.ts`), session definitions, plugins |
| `packages/db` | Database layer (Drizzle ORM & Cloudflare D1) | Table schemas (`src/schema/`), D1 SQL migrations (`migrations/`), Drizzle Kit metadata (`drizzle/`), client instantiation (`src/index.ts`) |
| `packages/infra` | Infrastructure-as-Code (Alchemy & Cloudflare) | Worker topologies, D1 database definitions, KV namespaces, and environment wiring in `alchemy.run.ts` |
| `packages/env` | Shared environment validation | Environment schemas and validation logic |
| `packages/config` | Shared tooling configuration | Shared configs across workspace packages |

## Skill Routing Matrix

Always activate and follow the corresponding skill before beginning specialized work:

- **Frontend & UI / Conversion Optimization**:
  - `modern-web-guidance`: Consult for modern CSS, layout patterns, container queries, view transitions, and accessible web standards.
  - `debug-optimize-lcp` & `chrome-devtools`: Consult for performance audits, Core Web Vitals (CWV), Largest Contentful Paint (LCP), and browser inspection.
  - `a11y-debugging`: Consult for accessibility checks, keyboard navigation, tap targets, and ARIA attributes.
- **Authentication & Security**:
  - `better-auth-best-practices`: Core Better-Auth server/client configuration, plugins, and session management.
  - `better-auth-security-best-practices`: Rate limiting, secret management, CSRF protection, trusted origins, and cookie security.
  - `email-and-password-best-practices`: Password policies, verification flows, and credential authentication.
- **Observability & Logging**:
  - `review-logging-patterns` & `build-audit-logs`: Implementing wide events, Evlog structured logging, audit trails, and drain adapters.
- **Backend (Hono)**:
  - `hono`: Hono routing, middleware, context, and request testing patterns. Use when editing `apps/server` or other Hono handlers.
- **Monorepo & Code Standards**:
  - `turborepo`: Managing task pipelines, caching, and monorepo boundaries in `turbo.json`.
  - `ultracite`: Linting and formatting rules via Biome (`pnpm dlx ultracite fix`).

## Recommended Order of Edits

To preserve type safety, prevent broken builds, and ensure smooth data flow, follow these dependency-aware edit orders:

### 1. Full-Stack Feature Flow (Bottom-Up)
When adding a new end-to-end capability:
1. **Infrastructure & Environment** (`packages/infra`, `packages/env`): Declare any new Cloudflare bindings (D1, KV, Images) or environment variables in `alchemy.run.ts`.
2. **Database Schema & Migrations** (`packages/db`): Define new tables or fields in `packages/db/src/schema/`, then run `pnpm run db:generate`.
3. **Authentication & Authorization** (`packages/auth`): Update Better-Auth models, permissions, or plugins if the feature impacts user access.
4. **API Contracts & Procedures** (`packages/api`): Build typed oRPC procedures, input schemas, and query/mutation resolvers using DB and auth context.
5. **Backend Server Mounting** (`apps/server`): Expose procedures in the router or attach new Hono middleware/routes if outside oRPC.
6. **Frontend Consumption & UI** (`apps/web`): Build Astro components, pages, forms, and interactive islands consuming `orpc` or `authClient`.
7. **Standards Verification**: Run `pnpm dlx ultracite fix` and `pnpm run check-types`.

### 2. Frontend-Only Edits (Astro & UI)
When refining UI, responsiveness, or conversion flows:
1. Update markup, layouts, and styles under `apps/web/src/`.
2. Ensure accessibility standards using `a11y-debugging`.
3. Check performance implications using `debug-optimize-lcp`.
4. Run `pnpm dlx ultracite fix`.

### 3. Backend & API-Only Edits (Hono & oRPC)
When changing server endpoints or business logic:
1. Review the `hono` skill before changing Hono handlers in `apps/server`.
2. Touch `packages/db` if data models need updating (and regenerate migrations).
3. Update procedures, validators, or routers in `packages/api/src/routers/`.
4. Verify Hono handlers in `apps/server/src/index.ts`.
5. Run `pnpm run check-types`.

### 4. Authentication Edits (Better-Auth)
When configuring auth providers, policies, or session handling:
1. Review `better-auth-best-practices` and `better-auth-security-best-practices`.
2. Modify auth setup in `packages/auth/src/index.ts`.
3. Update auth schema in `packages/db/src/schema/auth.ts` if adding plugins with custom tables; run `pnpm run db:generate`.
4. Update client-side authentication calls in `apps/web/src/lib/auth-client.ts` or `apps/web/src/middleware.ts`.

### 5. Infrastructure Edits (Cloudflare / Alchemy)
When modifying Cloudflare resources, bindings, or deployment topology:
1. Modify `packages/infra/alchemy.run.ts`.
2. Mirror any new bindings in `apps/web/src/env.d.ts` and `apps/server/src/index.ts`.
3. Test locally using `alchemy dev` or stage deployments.

---

# Ultracite Code Standards

This project uses **Ultracite**, a zero-config preset that enforces strict code quality standards through automated formatting and linting.

## Quick Reference

- **Format code**: `pnpm dlx ultracite fix`
- **Check for issues**: `pnpm dlx ultracite check`
- **Diagnose setup**: `pnpm dlx ultracite doctor`

Biome (the underlying engine) provides robust linting and formatting. Most issues are automatically fixable.

---

## Core Principles

Write code that is **accessible, performant, type-safe, and maintainable**. Focus on clarity and explicit intent over brevity.

### Type Safety & Explicitness

- Use explicit types for function parameters and return values when they enhance clarity
- Prefer `unknown` over `any` when the type is genuinely unknown
- Use const assertions (`as const`) for immutable values and literal types
- Leverage TypeScript's type narrowing instead of type assertions
- Use meaningful variable names instead of magic numbers - extract constants with descriptive names

### Modern JavaScript/TypeScript

- Use arrow functions for callbacks and short functions
- Prefer `for...of` loops over `.forEach()` and indexed `for` loops
- Use optional chaining (`?.`) and nullish coalescing (`??`) for safer property access
- Prefer template literals over string concatenation
- Use destructuring for object and array assignments
- Use `const` by default, `let` only when reassignment is needed, never `var`

### Async & Promises

- Always `await` promises in async functions - don't forget to use the return value
- Use `async/await` syntax instead of promise chains for better readability
- Handle errors appropriately in async code with try-catch blocks
- Don't use async functions as Promise executors

### React & JSX

- Use function components over class components
- Call hooks at the top level only, never conditionally
- Specify all dependencies in hook dependency arrays correctly
- Use the `key` prop for elements in iterables (prefer unique IDs over array indices)
- Nest children between opening and closing tags instead of passing as props
- Don't define components inside other components
- Use semantic HTML and ARIA attributes for accessibility:
  - Provide meaningful alt text for images
  - Use proper heading hierarchy
  - Add labels for form inputs
  - Include keyboard event handlers alongside mouse events
  - Use semantic elements (`<button>`, `<nav>`, etc.) instead of divs with roles

### Error Handling & Debugging

- Remove `console.log`, `debugger`, and `alert` statements from production code
- Throw `Error` objects with descriptive messages, not strings or other values
- Use `try-catch` blocks meaningfully - don't catch errors just to rethrow them
- Prefer early returns over nested conditionals for error cases

### Code Organization

- Keep functions focused and under reasonable cognitive complexity limits
- Extract complex conditions into well-named boolean variables
- Use early returns to reduce nesting
- Prefer simple conditionals over nested ternary operators
- Group related code together and separate concerns

### Security

- Add `rel="noopener"` when using `target="_blank"` on links
- Avoid `dangerouslySetInnerHTML` unless absolutely necessary
- Don't use `eval()` or assign directly to `document.cookie`
- Validate and sanitize user input

### Performance

- Avoid spread syntax in accumulators within loops
- Use top-level regex literals instead of creating them in loops
- Prefer specific imports over namespace imports
- Avoid barrel files (index files that re-export everything)
- Use proper image components (e.g., Next.js `<Image>`) over `<img>` tags

### Framework-Specific Guidance

**React 19+:**

- Use ref as a prop instead of `React.forwardRef`

### Comments

Prefer self-documenting names and structure. Add a small number of short **why**-comments at non-obvious spots only—not what the syntax already says.

Comment when:

- Intent or tradeoff is non-obvious (security short-circuit, dual error paths, single source of truth across layers)
- A reader would reasonably ask “why is this done this way?”

Do not comment:

- Field labels, class strings, obvious `required`, or line-by-line narration
- Restating types, names, or control flow that the code already shows

Prefer one comment per non-obvious block over many line comments.

Examples in this codebase:

- Contact form frontmatter: why `getActionResult` / `isInputError` split field vs form errors; why values re-bind after a failed submit
- Honeypot: why `company_website` is off-screen / `tabindex="-1"` and treated as success when filled
- Options module: why one module feeds UI + Zod + email labels
- Action handler: clarify honeypot short-circuit returning success only where that outcome is non-obvious

---

## Testing

- Write assertions inside `it()` or `test()` blocks
- Avoid done callbacks in async tests - use async/await instead
- Don't use `.only` or `.skip` in committed code
- Keep test suites reasonably flat - avoid excessive `describe` nesting

## When Biome Can't Help

Biome's linter will catch most issues automatically. Focus your attention on:

1. **Business logic correctness** - Biome can't validate your algorithms
2. **Meaningful naming** - Use descriptive names for functions, variables, and types
3. **Architecture decisions** - Component structure, data flow, and API design
4. **Edge cases** - Handle boundary conditions and error states
5. **User experience** - Accessibility, performance, and usability considerations
6. **Comments** - Follow the Comments subsection above; prefer self-documenting code over narration

---

# Package Manager Execution Guidelines

For catalog bumps, holds, and the safe update workflow, see [docs/dependencies.md](docs/dependencies.md).

## Which Should You Use in a pnpm Project?

Inside a pnpm project or workspace, use the following rules of thumb:

- **For one-off utilities and scaffolding:** Use `pnpm dlx` (e.g., `pnpm dlx create-next-app@latest my-app`, `pnpm dlx knip`).
  - *Why:* It avoids mixing npm's caching mechanism with pnpm, leverages pnpm’s hardlink store for speed, and guarantees that local `node_modules` don't accidentally shadow or mutate the command you intend to run.
- **For running dependencies already in `package.json`:** Use `pnpm <cmd>` or `pnpm exec <cmd>` (e.g., `pnpm eslint .` or `pnpm exec eslint .`).
  - *Why:* These run directly from your project's locked dependencies, ensuring team-wide version parity. Avoid using `npx` or `pnpm dlx` for dependencies you have already installed, as `dlx` will needlessly reinstall them remotely, and `npx` adds unnecessary overhead.
- **When to use `npx`:** Only fall back to `npx` if a specific tool explicitly requires npm's environment or if you are running in an environment where pnpm is not installed.

---

Most formatting and common issues are automatically fixed by Biome. Run `pnpm dlx ultracite fix` before committing to ensure compliance.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
