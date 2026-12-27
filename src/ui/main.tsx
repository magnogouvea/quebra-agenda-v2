import "./tema"; // primeiro: o tema salvo vale antes de pintar
import "./bootstrap";
import "./vidroLiquido"; // Liquid Glass "líquido" (Farol v6.97): gota, mola e lente
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./overrides.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
