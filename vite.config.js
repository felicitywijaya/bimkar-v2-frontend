import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    host: "0.0.0.0",
    allowedHosts: ["ui-bimkar.gpu3.petra.ac.id"],
    proxy: {
      "/riasec-api": {
        target: "http://localhost:8000",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/riasec-api/, ""),
      },
      "/personality-api": {
        target: "http://localhost:8001",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/personality-api/, ""),
      },
    },
  },
});
