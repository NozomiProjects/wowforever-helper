"use client";

import { useMemo, useState } from "react";
import type { AchievementsData } from "@/lib/blizzard";

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const fmt = (ts: number | null) => (ts ? new Date(ts).toLocaleDateString("es-MX") : "—");

export default function AchievementsList({ data }: { data: AchievementsData }) {
  const [q, setQ] = useState("");
  const [onlyPoints, setOnlyPoints] = useState(false);

  const recent = data.completed.slice(0, 5);
  const list = useMemo(() => {
    const n = norm(q.trim());
    return data.completed.filter(
      (a) => (!onlyPoints || (a.points ?? 0) > 0) && (!n || norm(a.name).includes(n) || norm(a.description ?? "").includes(n)),
    );
  }, [data, q, onlyPoints]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 text-center">
        <div className="rounded-lg border border-white/10 bg-black/40 p-4">
          <div className="text-3xl font-bold text-gold">{data.totalPoints}</div>
          <div className="text-xs uppercase text-white/40">Puntos de logro</div>
        </div>
        <div className="rounded-lg border border-white/10 bg-black/40 p-4">
          <div className="text-3xl font-bold text-gold">{data.total}</div>
          <div className="text-xs uppercase text-white/40">Logros completados</div>
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-sm uppercase tracking-widest text-white/50">Recientes</h2>
        <ul className="space-y-1 text-sm">
          {recent.map((a) => (
            <li key={a.id} className="flex justify-between rounded bg-white/5 px-3 py-2">
              <span>{a.name}</span>
              <span className="text-white/40">{fmt(a.completedAt)}</span>
            </li>
          ))}
          {recent.length === 0 && <li className="text-white/40">Sin logros completados.</li>}
        </ul>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar logro…"
            className="flex-1 rounded border border-white/20 bg-black/40 px-3 py-2 text-sm outline-none focus:border-gold"
          />
          <label className="flex items-center gap-2 text-sm text-white/70">
            <input type="checkbox" checked={onlyPoints} onChange={(e) => setOnlyPoints(e.target.checked)} />
            Solo con puntos
          </label>
          <span className="text-sm text-white/40">{list.length} resultados</span>
        </div>
        <ul className="space-y-2">
          {list.map((a) => (
            <li key={a.id} className="rounded border border-white/10 bg-black/40 p-3 text-sm">
              <div className="flex justify-between gap-2">
                <b>{a.name}</b>
                <span className="whitespace-nowrap text-gold">{a.points !== null ? `${a.points} pts` : ""}</span>
              </div>
              {a.description && <p className="text-white/60">{a.description}</p>}
              <p className="mt-1 text-xs text-white/40">Completado: {fmt(a.completedAt)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
