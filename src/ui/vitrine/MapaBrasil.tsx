import { useEffect, useMemo, useRef, useState } from "react";
import { corFaixa, fmtNum, fmtPct } from "../../core/utils.js";
import { QuebraService as QS } from "../domain";
import { metricasPorUf, type UfMetrica } from "./dados";

const W = 640;

type Geo = { features: { geometry: any; properties: { sigla: string; name: string } }[] };

function bounds(features: Geo["features"]) {
  let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
  const scan = (ring: number[][]) => {
    for (const [lon, lat] of ring) {
      if (lon < minLon) minLon = lon;
      if (lon > maxLon) maxLon = lon;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  };
  for (const f of features) {
    const g = f.geometry;
    if (g.type === "Polygon") g.coordinates.forEach(scan);
    else if (g.type === "MultiPolygon") g.coordinates.forEach((p: number[][][]) => p.forEach(scan));
  }
  return { minLon, maxLon, minLat, maxLat };
}

export function MapaBrasil() {
  const [geo, setGeo] = useState<Geo | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; m: UfMetrica } | null>(null);
  const caixaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/geo/br-uf.min.geojson")
      .then((r) => r.json())
      .then(setGeo)
      .catch(() => setGeo(null));
  }, []);

  const metr = useMemo(() => metricasPorUf(), []);
  const porUf = useMemo(() => Object.fromEntries(metr.map((m) => [m.sigla, m])), [metr]);

  const { paths, H } = useMemo(() => {
    if (!geo) return { paths: [] as { sigla: string; d: string; cor: string }[], H: 560 };
    const b = bounds(geo.features);
    const lonSpan = b.maxLon - b.minLon;
    const latSpan = b.maxLat - b.minLat;
    const k = Math.cos((((b.minLat + b.maxLat) / 2) * Math.PI) / 180);
    const H = Math.round(W * (latSpan / (lonSpan * k)));
    const px = (lon: number) => ((lon - b.minLon) / lonSpan) * W;
    const py = (lat: number) => ((b.maxLat - lat) / latSpan) * H;
    const ringD = (ring: number[][]) => "M" + ring.map(([lon, lat]) => `${px(lon).toFixed(1)} ${py(lat).toFixed(1)}`).join("L") + "Z";
    const polyD = (coords: number[][][]) => coords.map(ringD).join("");
    const paths = geo.features.map((f) => {
      const g = f.geometry;
      const d = g.type === "Polygon" ? polyD(g.coordinates) : g.coordinates.map(polyD).join("");
      const m = porUf[f.properties.sigla];
      const cor = m ? corFaixa(QS.faixa(m.qb)) : "#e2e8f0";
      return { sigla: f.properties.sigla, d, cor };
    });
    return { paths, H };
  }, [geo, porUf]);

  function aoMover(e: React.MouseEvent, sigla: string) {
    const m = porUf[sigla];
    const box = caixaRef.current?.getBoundingClientRect();
    if (!m || !box) return;
    setHover({ x: e.clientX - box.left, y: e.clientY - box.top, m });
  }

  return (
    <div className="mapa-wrap" ref={caixaRef} style={{ position: "relative" }}>
      {!geo ? (
        <p className="text-muted">Carregando mapa…</p>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="mapa-svg" role="img" aria-label="QB% por estado">
          {paths.map((p) => (
            <path
              key={p.sigla}
              d={p.d}
              fill={p.cor}
              stroke="#ffffff"
              strokeWidth={0.8}
              onMouseMove={(e) => aoMover(e, p.sigla)}
              onMouseLeave={() => setHover(null)}
              style={{ cursor: "pointer", transition: "opacity .15s", opacity: hover && hover.m.sigla !== p.sigla ? 0.55 : 1 }}
            />
          ))}
        </svg>
      )}
      {hover ? (
        <div
          className="mapa-tip"
          style={{ left: Math.min(hover.x + 14, W - 150), top: hover.y + 12 }}
        >
          <strong>
            {hover.m.sigla} · {hover.m.nome}
          </strong>
          <div>Total: {fmtNum(hover.m.total)}</div>
          <div>Concluídas: {fmtNum(hover.m.concl)}</div>
          <div>Quebras: {fmtNum(hover.m.quebras)}</div>
          <div className="mapa-tip-qb" style={{ color: corFaixa(QS.faixa(hover.m.qb)) }}>
            QB% {fmtPct(hover.m.qb)} · {QS.faixa(hover.m.qb)?.rotulo}
          </div>
        </div>
      ) : null}
    </div>
  );
}
