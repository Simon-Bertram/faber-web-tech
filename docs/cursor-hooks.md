# Cursor agent hooks in this project

You already know **format-on-save** (fix the file the moment it changes) and **CI typecheck** (prove the whole tree still compiles before merge). Cursor **hooks** are the same idea, wired to _agent_ events instead of your editor save key or GitHub Actions.

This guide teaches how Faber uses two hooks so agents leave code formatted and type-clean without burning context on endless fix loops.

## Before the formal names: one agent turn

Imagine you ask the agent to add a Hono route in `apps/server/src/index.ts`.

1. The agent edits the file. Imports are messy; a quote style is wrong.
2. Something quietly runs Ultracite on **that file only**. The edit is not blocked; the file is just cleaned.
3. The agent finishes its turn and claims it is done.
4. Something runs `tsc -b` across the monorepo. If types fail, Cursor feeds the errors back and the agent gets another short turn to fix them—up to three times.

Those two “somethings” are the hooks. Everything else in this doc is detail on that story.

## Mental model (two stages)

Hooks are small commands Cursor runs on agent events. They read a JSON payload on **stdin**. Human diagnostics go to **stderr** so they never corrupt the protocol.

This repo configures only two stages in [`.cursor/hooks.json`](../.cursor/hooks.json):

| Stage | Event | Job | Speed / cost |
| --- | --- | --- | --- |
| Fast cleanup | `afterFileEdit` | Official `ultracite fix --hook` on the edited file | Cheap, per edit |
| Type gate | `stop` | Monorepo `tsc -b` once per completed turn | Heavier, once at the end |

**Authoritative hook file:** [`.cursor/hooks.json`](../.cursor/hooks.json). Grok Build also reads this file, so we do **not** add a separate `.grok/hooks/ultracite.json` (that would double-run the after-edit fix). Cursor is the source of truth for both Cursor and Grok Build in this repo.

```mermaid
sequenceDiagram
  participant Agent
  participant AfterEdit as afterFileEdit
  participant Ultracite
  participant Stop as stop
  participant Tsc as tsc_b
  Agent->>AfterEdit: file edited
  AfterEdit->>Ultracite: fix --hook one file
  Ultracite-->>AfterEdit: done
  AfterEdit-->>Agent: observe only
  Agent->>Stop: turn completed
  Stop->>Tsc: pnpm exec tsc -b
  alt types pass
    Tsc-->>Stop: ok
    Stop-->>Agent: empty JSON
  else types fail and loop_count under 3
    Tsc-->>Stop: errors
    Stop-->>Agent: followup_message with trimmed errors
  end
```

Why split them? Formatting after every keystroke-scale edit is fine. Full-monorepo typecheck after every edit is not. Put the expensive gate at turn end; put the cheap cleanup on each edit.

## Layer 1 — after-edit Ultracite

**Command in hooks.json:** `pnpm exec ultracite fix --hook`

### What it does

1. Reads the agent hook payload from **stdin** (Cursor sends `file_path`).
2. Fixes **only** that file. Skips paths outside the project, missing files, and files none of the linters handle.
3. On Oxlint + Oxfmt, `--hook` formats and applies safe fixes. Oxlint’s `--fix` does **not** remove unused imports, so mid-turn import wiring is safe without a Biome-style `--skip=correctness/noUnusedImports`.

`afterFileEdit` is **observe-only** in Cursor: it does not feed remaining lint issues back into the agent’s next step. Remaining problems still show up when you run `pnpm run check`.

### Worked example (I do)

Agent edits `apps/server/src/index.ts` and leaves inconsistent quotes / import order.

- Payload includes `file_path: "apps/server/src/index.ts"`.
- Ultracite rewrites that file on disk via Oxfmt + Oxlint safe fixes.
- Cursor continues.

If the agent instead touched `packages/db/migrations/0001_foo.sql`, Ultracite skips it—SQL is not in the lintable set.

## Layer 2 — stop type gate

**Script:** [`.cursor/hooks/stop-typecheck.sh`](../.cursor/hooks/stop-typecheck.sh)

### What it does

1. Reads `status` and `loop_count` from the payload.
2. Runs the typecheck only when `status === "completed"` **and** `loop_count < 3`.
3. Runs `pnpm exec tsc -b --pretty false` from the repo root.
4. On success: prints `{}`.
5. On failure: prints JSON with `followup_message` containing the first 80 lines of compiler output so the agent continues and fixes types.

Aborted or errored turns skip the gate. Hitting `loop_count >= 3` also skips, matching `loop_limit: 3` in `hooks.json`, so you do not get an infinite repair loop.

### Why `tsc -b`, not `tsc --noEmit`

Root [`tsconfig.json`](../tsconfig.json) is a **solution** file: `"files": []` plus `references` to apps and packages. Plain `tsc --noEmit` at the root typechecks nothing useful. `tsc -b` builds the project graph.

This hook deliberately does **not** run `pnpm check-types` (Turbo) or `astro check`. Those are slower and broader. The stop gate is a TypeScript safety net, not a substitute for your full local/CI check.

### Worked example (I do)

The agent finishes a turn that introduced `const n: number = "1"`.

- `status` is `completed`, `loop_count` is `0`.
- `tsc -b` fails; stderr/stdout capture holds the error lines.
- Hook stdout becomes something like:

```json
{
  "followup_message": "TypeScript check (`tsc -b`) failed. Fix these type errors before finishing:\n\n..."
}
```

Cursor injects that as a follow-up. The agent gets another turn. If it still fails twice more, `loop_count` reaches the limit and the gate stops nudging—you take over.

## How to use this while working

**Expect**

- Edited TS/JS/Astro/JSON files may change again immediately after the agent writes them (Ultracite).
- A “done” agent turn may continue once or twice if `tsc -b` fails.
- Pre-existing type errors anywhere in the referenced graph can trigger follow-ups even if the agent did not touch that package. Keep the tree green when you can.

**Still run yourself when it matters**

| Command | When |
| --- | --- |
| `pnpm run check` | Full Ultracite (Oxlint + Oxfmt) check |
| `pnpm run check-types` | Turbo package scripts (`astro check` for web, package `tsc`, etc.) |
| `pnpm exec tsc -b --pretty false` | Same gate the stop hook uses |

Hooks reduce agent mess. They do not replace review or CI.

## Debug and smoke tests

1. Cursor **Command Palette → Output → Hooks** — see script runs, stdout JSON, stderr logs.
2. Smoke after-edit (missing file → no-op / skip):

```bash
printf '%s' '{"file_path":"/tmp/does-not-exist.ts"}' | pnpm exec ultracite fix --hook
```

3. Smoke stop skip (aborted → `{}`):

```bash
printf '%s' '{"status":"aborted","loop_count":0}' | .cursor/hooks/stop-typecheck.sh
```

4. Smoke stop typecheck (completed → `{}` or a `followup_message` object):

```bash
printf '%s' '{"status":"completed","loop_count":0}' | .cursor/hooks/stop-typecheck.sh
```

The stop script must stay executable (`chmod +x .cursor/hooks/stop-typecheck.sh`). It parses/emits JSON with `node` (no `jq` required).

## Changing the hooks safely

- Edit [`.cursor/hooks.json`](../.cursor/hooks.json) for timeouts / `loop_limit` / the after-edit command; edit `stop-typecheck.sh` for type-gate behavior.
- Keep stop-hook **stdout** pure JSON. Send diagnostics with `>&2`.
- Prefer the official `ultracite fix --hook` for after-edit; do not add a second after-edit fixer beside it.
- Do not add `.grok/hooks/ultracite.json` while `.cursor/hooks.json` already runs Ultracite—Grok would fix twice.
- Do not restore root `tsc --noEmit` as the stop command without changing `tsconfig.json`—it would falsely pass.

## Failure modes

| Symptom | Likely cause |
| --- | --- |
| Hook never appears in Output → Hooks | Path wrong in `hooks.json`, or Cursor needs a reload after config change |
| Agent loops fixing types then stops with errors left | Hit `loop_limit` / `loop_count >= 3`; fix remaining errors manually or with `pnpm exec tsc -b` |
| Stop hook “works” but Cursor ignores the result | Non-JSON junk on stdout (logs not redirected to stderr) |
| Stop always reports success despite obvious TS bugs | Someone swapped `tsc -b` for root `tsc --noEmit` on the solution `tsconfig` |
| Follow-ups about packages the agent did not touch | Dirty monorepo; `tsc -b` checks the full reference graph |
| After-edit runs twice under Grok Build | A separate Grok Ultracite hook was added alongside `.cursor/hooks.json` |

## Check yourself

Answer before peeking. One sentence each is enough.

1. An agent edit leaves bad formatting in a `.ts` file _and_ a type error in another package. Which hook addresses which problem, and when does each run?
2. Why does this project’s stop hook call `tsc -b` instead of `tsc --noEmit` at the repo root?
3. Why does this repo skip a dedicated Grok Build Ultracite hook file?

### Answers

1. **Formatting:** `afterFileEdit` / `ultracite fix --hook`, immediately after the file edit. **Types:** `stop` / `tsc -b`, when the turn completes (and only while under the loop limit).
2. Root `tsconfig.json` is a solution (`files: []` + project references). `tsc --noEmit` there checks nothing useful; `tsc -b` walks the referenced packages.
3. Grok Build already reads `.cursor/hooks.json`; a second `.grok/hooks/ultracite.json` would double-run the after-edit fix.
