import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

// The FHE relayer SDK uses WASM + web workers; cross-origin isolation headers
// let it use multi-threaded encryption where the browser supports it.
// The same headers are set for production in ../vercel.json.
const isolationHeaders = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  root: here,
  envDir: here,
  build: {
    outDir: resolve(here, "dist"),
    emptyOutDir: true,
    target: "esnext",
  },
  worker: { format: "es" },
  optimizeDeps: {
    exclude: ["@zama-fhe/relayer-sdk"],
  },
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
});
