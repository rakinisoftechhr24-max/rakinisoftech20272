import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 12000,
    strictPort: true,
    allowedHosts: [".adcproxy.io", ".all-hands.dev"],
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
        configure(proxy) {
          // The dev server serves the app on a different origin than the API,
          // so drop the browser Origin header and let the API treat it as internal.
          proxy.on("proxyReq", (request) => request.removeHeader("origin"));
        },
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/livekit-client/")) return "livekit-client";
          if (id.includes("/node_modules/@livekit/") || id.includes("/node_modules/@bufbuild/")) return "livekit-protocol";
        },
      },
    },
  },
});
