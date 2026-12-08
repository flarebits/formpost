import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite";

// Used by `cf dev` / `cf build`; reads cloudflare.config.ts.
export default defineConfig({ plugins: [cloudflare()] });
