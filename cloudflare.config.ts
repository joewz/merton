import { defineConfig } from "cf/config";

// A static site: Cloudflare serves the files in public/ as they are. Publish with: npm run deploy
export default defineConfig({
  worker: {
    name: "merton",
    compatibilityDate: "2026-12-25",
    domains: ["mertoninc.ca", "www.mertoninc.ca"],
  },
});
