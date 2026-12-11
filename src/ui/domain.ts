// Ponte sobre o núcleo de domínio portado (JS). A tipagem será endurecida
// módulo a módulo; por ora o núcleo entra como `any` controlado nesta fronteira.
import { QuebraService as QuebraService_ } from "../core/QuebraService.js";
import { CONFIG as CONFIG_ } from "../core/config.js";
import { ToaLeitor as ToaLeitor_ } from "../core/ToaLeitor.js";
import { LeitorXlsx as LeitorXlsx_ } from "../core/LeitorXlsx.js";
import { fmtNum as fmtNum_, fmtPct as fmtPct_ } from "../core/utils.js";

export const QuebraService: any = QuebraService_;
export const CONFIG: any = CONFIG_;
export const ToaLeitor: any = ToaLeitor_;
export const LeitorXlsx: any = LeitorXlsx_;
export const fmtNum = fmtNum_ as (n: number) => string;
export const fmtPct = fmtPct_ as (v: number | null | undefined) => string;

// Faixas de QB% (OK / Atenção / Alerta / Crítico) vêm do config do núcleo.
export const FAIXAS = CONFIG.faixas as {
  ate: number;
  chave: "ok" | "atencao" | "alerta" | "critico";
  rotulo: string;
  legenda: string;
  cor: string;
}[];
