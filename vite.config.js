import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const API_TARGET = process.env.API_ORIGIN || "http://localhost:8787";
const allowedHosts = [".adcproxy.io", ".all-hands.dev"];

// The dev server and `vite preview` serve the app on a different origin than the
// API, so drop the browser Origin header and let the API treat it as internal.
const proxy = {
  "/api": {
    target: API_TARGET,
    changeOrigin: true,
    configure(handler) {
      handler.on("proxyReq", (request) => request.removeHeader("origin"));
    },
  },
};

export default defineConfig({
  plugins: [react()],
  server: { port: 12000, strictPort: true, allowedHosts, proxy },
  // `npm run preview` serves the built bundle on the same port and proxy, so the
  // production build can be checked against the real API before it is deployed.
  preview: { host: true, port: 12000, strictPort: true, allowedHosts, proxy },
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
