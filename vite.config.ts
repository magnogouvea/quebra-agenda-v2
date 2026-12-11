import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// v2: proxy /api -> Azure em dev fica para depois; por ora base relativa.
export default defineConfig({
  base: "./",
  plugins: [react()],
});
