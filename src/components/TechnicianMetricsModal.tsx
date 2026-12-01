import { useEffect, useMemo } from 'react';
import {
  ArrowUpRight,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Gauge,
  Layers,
  ShieldCheck,
  Trophy,
  X,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { EfficiencyGrade, TicketCategory } from '../types/simulator';

const CATEGORY_ORDER: Array<{ id: TicketCategory; label: string }> = [
  { id: 'redes', label: 'Redes' },
  { id: 'hardware', label: 'Hardware' },
  { id: 'impresoras', label: 'Impresoras' },
  { id: 'sistema_operativo', label: 'Sistema Operativo' },
  { id: 'cuentas_ad_m365', label: 'Cuentas AD y M365' },
];

const GRADE_ORDER: EfficiencyGrade[] = ['S', 'A', 'B', 'C', 'D'];

const GRADE_STYLES: Record<EfficiencyGrade, { badge: string; bar: string }> = {
  S: {
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    bar: 'bg-blue-600',
  },
  A: {
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    bar: 'bg-emerald-600',
  },
  B: {
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    bar: 'bg-sky-500',
  },
  C: {
    badge: 'bg-amber-50 text-amber-700 border-amber-200',
    bar: 'bg-amber-500',
  },
  D: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    bar: 'bg-rose-500',
  },
};

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TechnicianMetricsModal() {
  const metricsOpen = useSimulatorStore((s) => s.metricsOpen);
  const setMetricsOpen = useSimulatorStore((s) => s.setMetricsOpen);
  const tickets = useSimulatorStore((s) => s.tickets);
  const progressByTicketId = useSimulatorStore((s) => s.progressByTicketId);
  const selectTicket = useSimulatorStore((s) => s.selectTicket);

  useEffect(() => {
    if (!metricsOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMetricsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [metricsOpen, setMetricsOpen]);

  const stats = useMemo(() => {
    const totalTickets = tickets.length;
    const resolvedEntries = tickets
      .map((ticket) => ({
        ticket,
        progress: progressByTicketId[ticket.id],
      }))
      .filter((item) => item.progress?.status === 'resuelto');

    const resolvedCount = resolvedEntries.length;
    const progressPercent =
      totalTickets > 0 ? Math.round((resolvedCount / totalTickets) * 100) : 0;

    const scores = resolvedEntries
      .map((r) => r.progress?.bestScore)
      .filter((s): s is number => typeof s === 'number');
    const avgScore =
      scores.length > 0
        ? Math.round(scores.reduce((acc, v) => acc + v, 0) / scores.length)
        : null;

    const efficiencies = resolvedEntries
      .map((r) => r.progress?.lastEfficiencyRate)
      .filter((v): v is number => typeof v === 'number');
    const avgEfficiency =
      efficiencies.length > 0
        ? Math.round(
            efficiencies.reduce((acc, v) => acc + v, 0) / efficiencies.length,
          )
        : null;

    const slaTracked = resolvedEntries.filter(
      (r) => typeof r.progress?.withinSla === 'boolean',
    );
    const slaMetCount = slaTracked.filter((r) => r.progress?.withinSla === true).length;
    const slaCompliance =
      slaTracked.length > 0
        ? Math.round((slaMetCount / slaTracked.length) * 100)
        : null;

    const times = resolvedEntries
      .map((r) => r.progress?.bestTimeSeconds)
      .filter((t): t is number => typeof t === 'number');
    const avgTimeSeconds =
      times.length > 0
        ? Math.round(times.reduce((acc, v) => acc + v, 0) / times.length)
        : null;

    const gradeCounts: Record<EfficiencyGrade, number> = {
      S: 0,
      A: 0,
      B: 0,
      C: 0,
      D: 0,
    };
    for (const item of resolvedEntries) {
      const g = item.progress?.bestGrade;
      if (g) gradeCounts[g] += 1;
    }

    const byCategory = CATEGORY_ORDER.map((cat) => {
      const catTickets = tickets.filter((t) => t.category === cat.id);
      const catResolved = catTickets.filter(
        (t) => progressByTicketId[t.id]?.status === 'resuelto',
      );
      const catScores = catResolved
        .map((t) => progressByTicketId[t.id]?.bestScore)
        .filter((s): s is number => typeof s === 'number');
      const catAvg =
        catScores.length > 0
          ? Math.round(catScores.reduce((a, b) => a + b, 0) / catScores.length)
          : null;
      return {
        ...cat,
        total: catTickets.length,
        resolved: catResolved.length,
        avgScore: catAvg,
        percent:
          catTickets.length > 0
            ? Math.round((catResolved.length / catTickets.length) * 100)
            : 0,
      };
    });

    const recentResolved = [...resolvedEntries].sort((a, b) => {
      const ta = a.progress?.resolvedAt ?? '';
      const tb = b.progress?.resolvedAt ?? '';
      return tb.localeCompare(ta);
    });

    const pendingTickets = tickets.filter(
      (t) => progressByTicketId[t.id]?.status !== 'resuelto',
    );

    return {
      totalTickets,
      resolvedCount,
      progressPercent,
      avgScore,
      avgEfficiency,
      slaCompliance,
      avgTimeSeconds,
      gradeCounts,
      byCategory,
      recentResolved,
      pendingTickets,
    };
  }, [tickets, progressByTicketId]);

  if (!metricsOpen) return null;

  const handleJumpToTicket = (ticketId: string) => {
    setMetricsOpen(false);
    selectTicket(ticketId);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="metrics-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setMetricsOpen(false);
        }
      }}
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden text-slate-900">
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-slate-200 bg-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="metrics-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                Métricas de Desempeño del Técnico N1
              </h2>
              <p className="text-xs text-slate-600">
                Consolidado en tiempo real de resolución, eficiencia, cumplimiento de SLA y cobertura por área
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMetricsOpen(false)}
            aria-label="Cerrar métricas"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cuerpo desplazable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-[#f8fafc]">
          {/* KPIs principales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Resueltos */}
            <div className="rounded-xl bg-white border border-slate-200 shadow-xs p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  Tickets Resueltos
                </span>
                <Trophy className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-terminal text-2xl font-bold text-slate-900">
                  {stats.resolvedCount}
                </span>
                <span className="font-terminal text-xs text-slate-500">
                  / {stats.totalTickets}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{ width: `${stats.progressPercent}%` }}
                />
              </div>
            </div>

            {/* Promedio de puntaje */}
            <div className="rounded-xl bg-white border border-slate-200 shadow-xs p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  Puntaje Promedio
                </span>
                <Award className="w-4 h-4 text-blue-600" />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-terminal text-2xl font-bold text-slate-900">
                  {stats.avgScore !== null ? stats.avgScore : '—'}
                </span>
                <span className="font-terminal text-xs text-slate-500">/ 100</span>
              </div>
              <p className="text-[11px] text-slate-500">
                {stats.resolvedCount > 0
                  ? 'Mejor puntuación promedio registrada'
                  : 'Resuelve un ticket para calcular'}
              </p>
            </div>

            {/* Tasa de eficiencia */}
            <div className="rounded-xl bg-white border border-slate-200 shadow-xs p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  Eficiencia Media
                </span>
                <Gauge className="w-4 h-4 text-amber-600" />
              </div>
              <div className="flex items-baseline gap-1">
                <span className="font-terminal text-2xl font-bold text-slate-900">
                  {stats.avgEfficiency !== null ? `${stats.avgEfficiency}%` : '—'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Relación pasos ejecutados vs. óptimos
              </p>
            </div>

            {/* Cumplimiento SLA y tiempo medio */}
            <div className="rounded-xl bg-white border border-slate-200 shadow-xs p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  Cumplimiento SLA
                </span>
                <Clock className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-terminal text-2xl font-bold text-slate-900">
                  {stats.slaCompliance !== null ? `${stats.slaCompliance}%` : '—'}
                </span>
                <span className="font-terminal text-[11px] text-slate-600">
                  Ø{' '}
                  {stats.avgTimeSeconds !== null
                    ? formatDuration(stats.avgTimeSeconds)
                    : '--:--'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Porcentaje en SLA y tiempo medio
              </p>
            </div>
          </div>

          {/* Distribución de calificaciones + Progreso por categoría */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            {/* Distribución S/A/B/C/D */}
            <section className="lg:col-span-2 rounded-xl bg-white border border-slate-200 shadow-xs p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Distribución de Grados
                </h3>
              </div>

              <div className="space-y-2.5">
                {GRADE_ORDER.map((grade) => {
                  const count = stats.gradeCounts[grade];
                  const pct =
                    stats.resolvedCount > 0
                      ? Math.round((count / stats.resolvedCount) * 100)
                      : 0;
                  return (
                    <div key={grade} className="flex items-center gap-2.5">
                      <span
                        className={`w-7 h-6 rounded-md border font-terminal text-xs font-bold flex items-center justify-center shrink-0 ${GRADE_STYLES[grade].badge}`}
                      >
                        {grade}
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${GRADE_STYLES[grade].bar}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-terminal text-xs text-slate-700 w-7 text-right shrink-0">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Progreso por categoría */}
            <section className="lg:col-span-3 rounded-xl bg-white border border-slate-200 shadow-xs p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Progreso por Categoría
                </h3>
              </div>

              <div className="space-y-2.5">
                {stats.byCategory.map((cat) => (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{cat.label}</span>
                      <div className="flex items-center gap-3 font-terminal text-[11px]">
                        <span className="text-slate-500">
                          {cat.resolved} / {cat.total}
                        </span>
                        <span className="text-blue-600 font-medium w-16 text-right">
                          {cat.avgScore !== null ? `${cat.avgScore} pts` : 'Sin datos'}
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all"
                        style={{ width: `${cat.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Tabla de resueltos recientes */}
          <section className="rounded-xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Tickets Resueltos Recientemente
                </h3>
              </div>
              <span className="font-terminal text-[11px] text-slate-500">
                {stats.recentResolved.length} completados
              </span>
            </div>

            {stats.recentResolved.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-500">
                Aún no has resuelto ningún ticket. Completa un incidente para ver tu historial de desempeño aquí.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2 font-semibold">Código</th>
                      <th className="px-4 py-2 font-semibold">Incidente</th>
                      <th className="px-4 py-2 font-semibold text-center">Grado</th>
                      <th className="px-4 py-2 font-semibold text-right">Puntaje</th>
                      <th className="px-4 py-2 font-semibold text-right">Eficiencia</th>
                      <th className="px-4 py-2 font-semibold text-right">Tiempo / SLA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {stats.recentResolved.slice(0, 8).map(({ ticket, progress }) => {
                      const grade = progress?.bestGrade;
                      return (
                        <tr key={ticket.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-2.5 font-terminal font-medium text-blue-600 whitespace-nowrap">
                            {ticket.code}
                          </td>
                          <td className="px-4 py-2.5 text-slate-900 max-w-[260px] truncate">
                            {ticket.title}
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            {grade ? (
                              <span
                                className={`inline-flex items-center justify-center w-6 h-5 rounded border font-terminal text-[11px] font-bold ${GRADE_STYLES[grade].badge}`}
                              >
                                {grade}
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-terminal font-medium text-right text-emerald-700 whitespace-nowrap">
                            {progress?.bestScore !== null && progress?.bestScore !== undefined
                              ? `${progress.bestScore} pts`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 font-terminal text-right text-slate-700 whitespace-nowrap">
                            {progress?.lastEfficiencyRate !== undefined
                              ? `${progress.lastEfficiencyRate}%`
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <span className="font-terminal text-slate-700 mr-1.5">
                              {progress?.bestTimeSeconds !== undefined
                                ? formatDuration(progress.bestTimeSeconds)
                                : '--:--'}
                            </span>
                            {progress?.withinSla !== undefined && (
                              <span
                                className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                                  progress.withinSla
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                                }`}
                              >
                                {progress.withinSla ? 'En SLA' : 'Excedido'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Cola rápida de tickets pendientes */}
          {stats.pendingTickets.length > 0 && (
            <section className="rounded-xl bg-white border border-slate-200 shadow-xs p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Saltar a un Ticket Pendiente
                </h3>
                <span className="font-terminal text-[11px] text-slate-500">
                  {stats.pendingTickets.length} pendientes
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {stats.pendingTickets.slice(0, 6).map((ticket) => (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => handleJumpToTicket(ticket.id)}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 border border-slate-200 text-slate-700 text-left transition-colors cursor-pointer group"
                  >
                    <div className="min-w-0">
                      <span className="font-terminal text-[11px] text-blue-600 block">
                        {ticket.code}
                      </span>
                      <span className="text-xs text-slate-800 group-hover:text-blue-700 truncate block">
                        {ticket.title}
                      </span>
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={() => setMetricsOpen(false)}
            className="px-4 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
          >
            Cerrar panel
          </button>
        </div>
      </div>
    </div>
  );
}
