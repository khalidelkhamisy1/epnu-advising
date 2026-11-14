import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Libraries go in their own chunks: they change rarely, so browsers keep them cached across app updates (optimisation, 2026-11-14).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (id.includes("@supabase")) return "supabase";
          if (/[\/](react|react-dom|react-router|react-router-dom|scheduler|@remix-run)[\/]/.test(id)) return "react";
        },
      },
    },
  },
});
