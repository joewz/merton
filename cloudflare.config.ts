import { bindings, defineConfig, triggers } from "cf/config";

// Cloudflare serves the files in public/ as they are. Any other address runs worker/index.js, which
// receives the project form, saves it in the merton-briefs database and emails info@mertoninc.ca.
// Publish with: npm run deploy
export default defineConfig({
  worker: {
    name: "merton",
    entrypoint: "./worker/index.js",
    compatibilityDate: "2026-12-25",
    domains: ["mertoninc.ca", "www.mertoninc.ca"],
    env: {
      DB: bindings.d1({ id: "2a4e5dcf-ce8e-4d9f-9eee-56678113c787", name: "merton-briefs" }),
      EMAIL: bindings.sendEmail({ destinationAddress: "info@mertoninc.ca" }),
      LIMITER: bindings.rateLimit({ namespace: "1001", simple: { limit: 5, period: 60 } }),
    },
    // Resends any notification that did not go out the first time.
    triggers: [triggers.scheduled({ schedule: "*/10 * * * *" })],
    observability: { enabled: true },
  },
});
