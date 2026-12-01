#!/usr/bin/env bash
set -euo pipefail

PAYLOAD="$(cat)"

FILE_PATH="$(printf '%s' "$PAYLOAD" | node -e '
  let raw = "";
  process.stdin.on("data", (chunk) => { raw += chunk; });
  process.stdin.on("end", () => {
    try {
      const data = JSON.parse(raw || "{}");
      process.stdout.write(typeof data.file_path === "string" ? data.file_path : "");
    } catch {
      process.stdout.write("");
    }
  });
')"

if [ -z "$FILE_PATH" ]; then
  printf '{}\n'
  exit 0
fi

# Skip generated artifacts, dependencies, and non-lintable paths
case "$FILE_PATH" in
  */node_modules/*|*/.astro/*|*/.wrangler/*|*/dist/*|*/.output/*|*/.turbo/*|*/drizzle/*|*/.cursor/*)
    printf '{}\n'
    exit 0
    ;;
esac

# Only run Ultracite on extensions Biome handles in this repo
case "$FILE_PATH" in
  *.ts|*.tsx|*.mts|*.cts|*.js|*.jsx|*.mjs|*.cjs|*.astro|*.json|*.jsonc) ;;
  *)
    printf '{}\n'
    exit 0
    ;;
esac

# Skip declaration files even though they match *.ts
case "$FILE_PATH" in
  *.d.ts)
    printf '{}\n'
    exit 0
    ;;
esac

if [ ! -f "$FILE_PATH" ]; then
  printf '{}\n'
  exit 0
fi

# Ensure pnpm / project binaries are on PATH in non-interactive hook shells
export PATH="$HOME/.local/share/pnpm:$HOME/Library/pnpm:$HOME/.bun/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"

# Preserve unused-import skip so mid-turn wiring is not deleted mid-edit
pnpm exec ultracite fix --skip=correctness/noUnusedImports -- "$FILE_PATH" >&2 || true

printf '{}\n'
