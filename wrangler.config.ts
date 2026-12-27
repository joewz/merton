import { defineWranglerConfig } from "wrangler/experimental-config";

// Build settings used by cf. Everything else is in cloudflare.config.ts.
export default defineWranglerConfig({
  assetsDirectory: "./public",
  types: { generate: false },
});
