# Cursor agent hooks in this project

You already know **format-on-save** (fix the file the moment it changes) and **CI typecheck** (prove the whole tree still compiles before merge). Cursor **hooks** are the same idea, wired to *agent* events instead of your editor save key or GitHub Actions.

This guide teaches how Faber uses two hooks so agents leave code formatted and type-clean without burning context on endless fix loops.

## Before the formal names: one agent turn

Imagine you ask the agent to add a Hono route in `apps/server/src/index.ts`.

1. The agent edits the file. Imports are messy; a quote style is wrong.
2. Something quietly runs Ultracite on **that file only**. The edit is not blocked; the file is just cleaned.
3. The agent finishes its turn and claims it is done.
4. Something runs `tsc -b` across the monorepo. If types fail, Cursor feeds the errors back and the agent gets another short turn to fix them—up to three times.

Those two “somethings” are the hooks. Everything else in this doc is detail on that story.

## Mental model (two stages)

Hooks are small shell scripts Cursor runs on agent events. They read a JSON payload on **stdin** and must write a JSON object on **stdout**. Human diagnostics go to **stderr** so they never corrupt the protocol.

This repo configures only two stages in [`.cursor/hooks.json`](../.cursor/hooks.json):

| Stage | Event | Job | Speed / cost |
| --- | --- | --- | --- |
| Fast cleanup | `afterFileEdit` | Ultracite on the edited file | Cheap, per edit |
| Type gate | `stop` | Monorepo `tsc -b` once per completed turn | Heavier, once at the end |

```mermaid
sequenceDiagram
  participant Agent
  participant AfterEdit as afterFileEdit
  participant Ultracite
  participant Stop as stop
  participant Tsc as tsc_b
  Agent->>AfterEdit: file edited
  AfterEdit->>Ultracite: fix one file skip unused imports
  Ultracite-->>AfterEdit: done
  AfterEdit-->>Agent: empty JSON observe only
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

**Script:** [`.cursor/hooks/after-edit-ultracite.sh`](../.cursor/hooks/after-edit-ultracite.sh)

### What it does

1. Reads `file_path` from the hook payload.
2. Skips missing paths, generated trees (`node_modules`, `.astro`, `.wrangler`, `dist`, `.output`, `.turbo`, `drizzle`, `.cursor`), declaration files (`*.d.ts`), and non-lintable extensions.
3. Runs Ultracite on lintable files only:
   `pnpm exec ultracite fix --skip=correctness/noUnusedImports -- "$FILE_PATH"`
4. Always prints `{}` and exits `0`.

`afterFileEdit` is **observe-only** here: it never blocks or rewrites the agent’s tool call. If Ultracite fails, the script still exits cleanly (`|| true`) so a flaky formatter cannot strand the session.

### Why skip unused imports

Ultracite/Biome can delete imports that look unused. Mid-turn, the agent often adds an import *before* the code that uses it, or temporarily leaves a symbol unused while wiring a second file. Auto-removing those imports creates churn and false type errors.

The skip preserves the same behavior the previous whole-repo hook used: format and auto-fix, but leave unused-import cleanup for a deliberate lint pass (`pnpm run check` / `pnpm run fix` without the skip).

### Worked example (I do)

Agent edits `apps/server/src/index.ts` and leaves inconsistent quotes / import order.

- Payload includes `file_path: "apps/server/src/index.ts"`.
- Extension matches; file exists; path is not under a skip directory.
- Ultracite rewrites the file on disk.
- Stdout is still exactly `{}`. Cursor continues.

If the agent instead touched `packages/db/migrations/0001_foo.sql`, the script exits immediately with `{}` and never calls Ultracite—SQL is not in the lintable set.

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
- Unused imports may remain until you or the agent run a full fix without the skip.
- A “done” agent turn may continue once or twice if `tsc -b` fails.
- Pre-existing type errors anywhere in the referenced graph can trigger follow-ups even if the agent did not touch that package. Keep the tree green when you can.

**Still run yourself when it matters**

| Command | When |
| --- | --- |
| `pnpm run check` | Full Ultracite/Biome check, including unused imports |
| `pnpm run check-types` | Turbo package scripts (`astro check` for web, package `tsc`, etc.) |
| `pnpm exec tsc -b --pretty false` | Same gate the stop hook uses |

Hooks reduce agent mess. They do not replace review or CI.

## Debug and smoke tests

1. Cursor **Command Palette → Output → Hooks** — see script runs, stdout JSON, stderr logs.
2. Smoke after-edit (should print `{}`):

```bash
printf '%s' '{"file_path":"/tmp/does-not-exist.ts"}' | .cursor/hooks/after-edit-ultracite.sh
```

3. Smoke stop skip (aborted → `{}`):

```bash
printf '%s' '{"status":"aborted","loop_count":0}' | .cursor/hooks/stop-typecheck.sh
```

4. Smoke stop typecheck (completed → `{}` or a `followup_message` object):

```bash
printf '%s' '{"status":"completed","loop_count":0}' | .cursor/hooks/stop-typecheck.sh
```

Scripts must stay executable (`chmod +x .cursor/hooks/*.sh`). They parse/emit JSON with `node` (no `jq` required).

## Changing the hooks safely

- Edit [`.cursor/hooks.json`](../.cursor/hooks.json) for timeouts / `loop_limit`; edit scripts for behavior.
- Keep **stdout** pure JSON. Send diagnostics with `>&2`.
- Keep after-edit **fail-open** (`|| true`, always `{}`) unless you intentionally want a blocking edit hook.
- Do not restore root `tsc --noEmit` as the stop command without changing `tsconfig.json`—it would falsely pass.
- Preserve `--skip=correctness/noUnusedImports` on after-edit unless you accept mid-turn import deletion.

## Failure modes

| Symptom | Likely cause |
| --- | --- |
| Hook never appears in Output → Hooks | Path wrong in `hooks.json`, script not executable, or Cursor needs a reload after config change |
| Imports vanish while the agent is still mid-feature | `--skip=correctness/noUnusedImports` removed from after-edit |
| Agent loops fixing types then stops with errors left | Hit `loop_limit` / `loop_count >= 3`; fix remaining errors manually or with `pnpm exec tsc -b` |
| Hook “works” but Cursor ignores the result | Non-JSON junk on stdout (logs not redirected to stderr) |
| Stop always reports success despite obvious TS bugs | Someone swapped `tsc -b` for root `tsc --noEmit` on the solution `tsconfig` |
| Follow-ups about packages the agent did not touch | Dirty monorepo; `tsc -b` checks the full reference graph |

## Check yourself

Answer before peeking. One sentence each is enough.

1. An agent edit leaves bad formatting in a `.ts` file *and* a type error in another package. Which hook addresses which problem, and when does each run?
2. Why does this project’s stop hook call `tsc -b` instead of `tsc --noEmit` at the repo root?
3. You remove `--skip=correctness/noUnusedImports` from the after-edit script. What new failure mode should you expect during a multi-step agent turn?

### Answers

1. **Formatting:** `afterFileEdit` / Ultracite, immediately after the file edit. **Types:** `stop` / `tsc -b`, when the turn completes (and only while under the loop limit).
2. Root `tsconfig.json` is a solution (`files: []` + project references). `tsc --noEmit` there checks nothing useful; `tsc -b` walks the referenced packages.
3. Ultracite may delete imports that look unused while the agent is still wiring code, causing churn and cascading type errors mid-turn.
