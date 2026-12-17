import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@fogmode/engine": path.resolve(__dirname, "../engine/src"),
    },
  },
  server: {
    port: 5173,
    open: true,
  },
});
