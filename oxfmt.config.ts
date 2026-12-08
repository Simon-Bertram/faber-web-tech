import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  astro: true,
  // Tailwind v4 custom @theme — sort against the web app stylesheet
  sortTailwindcss: {
    ...ultracite.sortTailwindcss,
    stylesheet: "./apps/web/src/styles/global.css",
  },
});
