import { defineConfig } from "vite";
import preact from "@preact/preset-vite";

// O app fica em src/app e é gerado em dist/, que o Worker entrega (ver wrangler.jsonc).
export default defineConfig({
  root: "src/app",
  publicDir: "../../public",
  plugins: [preact()],
  build: {
    outDir: "../../dist",
    emptyOutDir: true,
    target: "es2022",
    assetsInlineLimit: 0,
  },
});
