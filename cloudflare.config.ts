import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };
import w from "./wrangler.json" with { type: "json" };

// wrangler.json is the single source of truth: the Deploy button reads it, cf reads it through here.
const kv: { binding: string; id?: string } = w.kv_namespaces[0];
const rl = w.ratelimits[0];

export default defineConfig({
  worker: {
    name: w.name,
    entrypoint,
    compatibilityDate: w.compatibility_date,
    compatibilityFlags: w.compatibility_flags,
    env: {
      FLAREBITS_FORMPOST: bindings.kv({ id: kv.id }),
      RATE_LIMITER: bindings.rateLimit({ namespace: rl.namespace_id, simple: { limit: rl.simple.limit, period: rl.simple.period as 10 | 60 } }),
      EMAIL: bindings.sendEmail(),
      // DEFAULT_TURNSTILE_SECRET is optional: bindings.secret() would make it required and block the first deploy.
    },
  },
});
