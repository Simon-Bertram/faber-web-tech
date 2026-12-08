import { defineConfig } from "oxlint";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";

export default defineConfig({
  env: core.env,
  extends: [core, antiSlop],
  // Match prior Biome excludes; skip TS sibling emit under src/
  ignorePatterns: [
    ...core.ignorePatterns,
    "**/.astro/**",
    "**/.wrangler/**",
    "**/dist/**",
    "**/drizzle/**",
    "**/src/**/*.js",
    // Sibling emit next to TypeScript entrypoints
    "packages/infra/alchemy.run.js",
    "apps/server/tsdown.config.js",
    // One-off debug script, not product code
    "scripts/**",
    // Ambient declaration files trip anti-slop's JS plugin (range crash)
    "**/*.d.ts",
  ],
  rules: {
    // Hono/oRPC handlers often discard unused params (context, c, opts)
    "no-unused-vars": [
      "error",
      {
        args: "none",
        caughtErrorsIgnorePattern: "^_",
        varsIgnorePattern: "^_",
      },
    ],

    // Repo style: function declarations (matches existing code + agent rules)
    "func-style": "off",
    // Declarations are hoisted; keep call-before-define helpers as-is
    "no-use-before-define": [
      "error",
      {
        classes: true,
        functions: false,
        variables: true,
      },
    ],

    // Astro/component filenames are PascalCase by design
    "unicorn/filename-case": "off",

    // Prefer short why-comments; Ultracite core bans inline comments
    "no-inline-comments": "off",

    // Hono / Cloudflare Workers middleware use callback-style next()
    "node/callback-return": "off",
    "promise/prefer-await-to-callbacks": "off",
    // Fire-and-forget .then() chains in portal UI scripts
    "promise/always-return": "off",
    "promise/catch-or-return": "off",

    // Better Auth / plugin hooks require async signatures even without await
    "require-await": "off",

    // Empty noops / .catch(() => {}) are intentional in UI wiring
    "no-empty-function": "off",

    // packages/db re-exports schema modules by design
    "oxc/no-barrel-file": "off",

    // Project standard prefers unknown at boundaries over any
    "anti-slop/no-unknown-parameters": "off",
    "anti-slop/no-unknown-returns": "off",

    // Intentional TS patterns in this codebase — keep other anti-slop rules on
    "anti-slop/require-safety-comment-for-type-assertion": "off",
    "anti-slop/no-runtime-typeof": "off",
    "anti-slop/no-conditional-empty-object-spread": "off",
    "anti-slop/no-known-value-widening": "off",
    "anti-slop/no-chained-type-assertions": "off",
    "anti-slop/no-unsafe-dictionary-type": "off",
    "anti-slop/no-array-filter-map": "off",
    // Autofixed once; remaining runs crash the anti-slop JS plugin on some files
    "anti-slop/require-readable-spacing": "off",
  },
  overrides: [
    {
      files: ["packages/env/src/server.ts"],
      rules: {
        // Ambient Env merge via path reference — import style cannot replace this
        "typescript/triple-slash-reference": "off",
      },
    },
  ],
});
