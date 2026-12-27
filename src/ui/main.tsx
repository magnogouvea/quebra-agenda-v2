import "./tema"; // primeiro: o tema salvo vale antes de pintar
import "./bootstrap";
import "./vidroProtecao"; // modo leve automático do vidro em máquina fraca (Farol v7.00)
import "./vidroLiquido"; // Liquid Glass "líquido" (Farol v7.00): gota, mola e lente
import "./vidroLiquidoMoldura"; // menus, janelas, avisos, áreas que abrem e campos (Farol v6.98)
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./overrides.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
