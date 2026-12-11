import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base: na raiz em dev; sob /quebra-agenda-v2/ no build (GitHub Pages serve em subcaminho).
// Dá pra sobrescrever com BASE_PATH="/" se um dia for pra raiz (Azure, domínio próprio).
export default defineConfig(({ command }) => ({
  base: process.env.BASE_PATH ?? (command === "build" ? "/quebra-agenda-v2/" : "/"),
  plugins: [react()],
}));
