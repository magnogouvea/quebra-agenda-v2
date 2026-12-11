import { useMemo } from "react";
import { MapaChoropleth, type UfDado } from "../mapa/MapaChoropleth";
import { metricasPorUf } from "./dados";

// Vitrine: todos os estados têm dados (fictícios).
export function MapaBrasil() {
  const dados = useMemo(() => {
    const m: Record<string, UfDado> = {};
    for (const u of metricasPorUf()) m[u.sigla] = { total: u.total, concl: u.concl, quebras: u.quebras, qb: u.qb };
    return m;
  }, []);
  return <MapaChoropleth dados={dados} />;
}
