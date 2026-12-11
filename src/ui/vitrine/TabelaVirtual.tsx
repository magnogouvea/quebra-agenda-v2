import { useVirtualizer } from "@tanstack/react-virtual";
import { useMemo, useRef, useState } from "react";
import { fmtNum } from "../../core/utils.js";
import { baseGrande } from "./dados";

const TODAS = baseGrande(20000);

export function TabelaVirtual() {
  const [q, setQ] = useState("");
  const [soQuebra, setSoQuebra] = useState(false);
  const parentRef = useRef<HTMLDivElement>(null);

  const linhas = useMemo(() => {
    const t = q.trim().toUpperCase();
    return TODAS.filter((l) => {
      if (soQuebra && !l.qb) return false;
      if (!t) return true;
      return l.os.includes(t) || l.uf.includes(t) || l.cidade.includes(t) || l.canal.includes(t) || l.parceiro.includes(t) || l.un.includes(t);
    });
  }, [q, soQuebra]);

  const v = useVirtualizer({
    count: linhas.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 34,
    overscan: 12,
  });

  return (
    <div>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
        <input
          className="form-control form-control-sm"
          style={{ maxWidth: 280 }}
          placeholder="Filtrar (OS, UF, cidade, canal, parceiro…)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button
          type="button"
          className={`btn btn-sm ${soQuebra ? "btn-danger" : "btn-outline-danger"}`}
          onClick={() => setSoQuebra((s) => !s)}
        >
          <i className="fas fa-circle-exclamation me-1"></i>Só com quebra
        </button>
        <span className="text-muted small ms-auto">
          {fmtNum(linhas.length)} de {fmtNum(TODAS.length)} OS · rolagem virtualizada
        </span>
      </div>

      <div className="tbl-virt-cab">
        <span style={{ width: 90 }}>OS</span>
        <span style={{ width: 44 }}>UF</span>
        <span style={{ flex: 1 }}>Cidade</span>
        <span style={{ width: 120 }}>U.N</span>
        <span style={{ width: 130 }}>Canal</span>
        <span style={{ width: 130 }}>Status</span>
        <span style={{ flex: 1 }}>Código de baixa</span>
        <span style={{ width: 70 }}>Janela</span>
      </div>

      <div ref={parentRef} className="tbl-virt-corpo">
        <div style={{ height: v.getTotalSize(), position: "relative" }}>
          {v.getVirtualItems().map((item) => {
            const l = linhas[item.index];
            return (
              <div
                key={item.key}
                className={`tbl-virt-linha${l.qb ? " e-quebra" : ""}`}
                style={{ transform: `translateY(${item.start}px)` }}
              >
                <span style={{ width: 90 }} className="mono">{l.os}</span>
                <span style={{ width: 44 }}>{l.uf}</span>
                <span style={{ flex: 1 }}>{l.cidade}</span>
                <span style={{ width: 120 }}>{l.un}</span>
                <span style={{ width: 130 }}>{l.canal}</span>
                <span style={{ width: 130 }}>{l.status}</span>
                <span style={{ flex: 1 }} className={l.qb ? "txt-quebra" : "text-muted"}>{l.cb || "—"}</span>
                <span style={{ width: 70 }}>{l.janela}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
