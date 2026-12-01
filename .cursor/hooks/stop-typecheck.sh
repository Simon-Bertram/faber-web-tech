#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"

STATUS="$(printf '%s' "$PAYLOAD" | node -e '
  let raw = "";
  process.stdin.on("data", (chunk) => { raw += chunk; });
  process.stdin.on("end", () => {
    try {
      const data = JSON.parse(raw || "{}");
      process.stdout.write(typeof data.status === "string" ? data.status : "completed");
    } catch {
      process.stdout.write("completed");
    }
  });
')"

LOOP_COUNT="$(printf '%s' "$PAYLOAD" | node -e '
  let raw = "";
  process.stdin.on("data", (chunk) => { raw += chunk; });
  process.stdin.on("end", () => {
    try {
      const data = JSON.parse(raw || "{}");
      const count = Number(data.loop_count ?? 0);
      process.stdout.write(Number.isFinite(count) ? String(count) : "0");
    } catch {
      process.stdout.write("0");
    }
  });
')"

# Only type-check when a turn completes normally and within loop guard
if [ "$STATUS" != "completed" ] || [ "$LOOP_COUNT" -ge 3 ]; then
  printf '{}\n'
  exit 0
fi

export PATH="$HOME/.local/share/pnpm:$HOME/Library/pnpm:$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

# Root tsconfig is a solution file; tsc -b is the monorepo type gate
TSC_OUTPUT=""
if TSC_OUTPUT="$(pnpm exec tsc -b --pretty false 2>&1)"; then
  printf '{}\n'
  exit 0
fi

TRIMMED_ERRORS="$(printf '%s' "$TSC_OUTPUT" | head -n 80)"

printf '%s' "$TRIMMED_ERRORS" | node -e '
  let errors = "";
  process.stdin.on("data", (chunk) => { errors += chunk; });
  process.stdin.on("end", () => {
    process.stdout.write(JSON.stringify({
      followup_message:
        "TypeScript check (`tsc -b`) failed. Fix these type errors before finishing:\n\n" +
        errors,
    }) + "\n");
  });
'
