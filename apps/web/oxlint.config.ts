import { defineConfig } from "oxlint";
import astro from "ultracite/oxlint/astro";

import root from "../../oxlint.config.ts";

// Oxlint lints each file with its nearest config alone, so this extends the
// root config and repeats the properties that extends doesn't carry over.
export default defineConfig({
  env: root.env,
  extends: [root, astro],
  ignorePatterns: root.ignorePatterns,
  rules: {
    // Astro <script> blocks are page-scoped; Oxlint still treats them as globals
    "no-implicit-globals": "off",
    // Carousel/UI scripts capture mutable let state in event handlers by design
    "no-loop-func": "off",
  },
  overrides: [
    {
      files: ["src/lib/turnstile.ts"],
      rules: {
        "promise/avoid-new": "off",
        "no-await-in-loop": "off",
      },
    },
  ],
});
