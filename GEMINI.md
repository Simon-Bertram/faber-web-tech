# Agent guidance

Project routing, stack, and edit workflows live in [AGENTS.md](AGENTS.md). Follow that file.

## Stack reminders

- Public site: Astro + Tailwind (zero-JS by default)
- Client portal interactivity: **Preact** islands (`preact/hooks`, `@preact/signals`) — not React
- Preact rules: [`.cursor/rules/21-preact.mdc`](.cursor/rules/21-preact.mdc)

## Verification

- Format: `pnpm dlx ultracite fix` · check: `pnpm dlx ultracite check`
- Types: `pnpm run check-types`
- Package manager: `pnpm` / `pnpm dlx` only ([docs/dependencies.md](docs/dependencies.md))
- Standards Biome does not cover: `ultracite` skill
