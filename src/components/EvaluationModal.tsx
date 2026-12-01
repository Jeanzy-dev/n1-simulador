import { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Gauge,
  ShieldAlert,
  ShieldCheck,
  Timer,
  Trophy,
  Wrench,
  X,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { EfficiencyGrade } from '../types/simulator';

const GRADE_STYLES: Record<EfficiencyGrade, { label: string; className: string }> = {
  S: {
    label: 'Sobresaliente',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  A: {
    label: 'Excelente',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  B: {
    label: 'Bueno',
    className: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  C: {
    label: 'Aceptable',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  D: {
    label: 'Mejorable',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

function formatTimeMMSS(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function EvaluationModal() {
  const evaluation = useSimulatorStore((s) => s.evaluation);
  const tickets = useSimulatorStore((s) => s.tickets);
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const progressByTicketId = useSimulatorStore((s) => s.progressByTicketId);
  const dismissEvaluation = useSimulatorStore((s) => s.dismissEvaluation);
  const selectTicket = useSimulatorStore((s) => s.selectTicket);

  useEffect(() => {
    if (!evaluation) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissEvaluation();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [evaluation, dismissEvaluation]);

  if (!evaluation) return null;

  const activeTicket = tickets.find((t) => t.id === activeTicketId) ?? null;

  const nextPendingTicket =
    tickets.find(
      (t) =>
        t.id !== activeTicketId &&
        progressByTicketId[t.id]?.status !== 'resuelto',
    ) ?? null;

  const scorePercent =
    evaluation.maxScore > 0
      ? Math.max(0, Math.min(100, Math.round((evaluation.score / evaluation.maxScore) * 100)))
      : 0;

  const gradeMeta = GRADE_STYLES[evaluation.grade];
  const slaMinutes = Math.max(1, Math.round(evaluation.slaSeconds / 60));

  const handleGoToNextTicket = () => {
    if (!nextPendingTicket) return;
    dismissEvaluation();
    selectTicket(nextPendingTicket.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="evaluation-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          dismissEvaluation();
        }
      }}
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        {/* Cabecera */}
        <div
          className={`px-6 py-4 border-b flex items-center justify-between gap-4 shrink-0 ${
            evaluation.resolved
              ? 'bg-emerald-50 border-emerald-200'
              : 'bg-amber-50 border-amber-200'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center border shadow-xs shrink-0 ${
                evaluation.resolved
                  ? 'bg-white border-emerald-200 text-emerald-600'
                  : 'bg-white border-amber-200 text-amber-600'
              }`}
            >
              {evaluation.resolved ? (
                <Trophy className="w-5 h-5" />
              ) : (
                <AlertTriangle className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="evaluation-modal-title"
                className="text-base font-semibold text-slate-900"
              >
                {evaluation.resolved
                  ? '¡Incidente Resuelto con Éxito!'
                  : 'Incidente Aún Pendiente'}
              </h2>
              <p className="text-xs text-slate-600 truncate">
                {activeTicket
                  ? `${activeTicket.code} · ${activeTicket.title}`
                  : 'Evaluación del escenario activo'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={dismissEvaluation}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white/80 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contenido desplazable */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-white">
          {evaluation.resolved ? (
            <>
              {/* Puntuación final, Grado y Eficiencia */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                      Puntuación Final
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border font-terminal text-xs font-bold ${gradeMeta.className}`}
                      title={`Calificación ${evaluation.grade}: ${gradeMeta.label}`}
                    >
                      <span>Grado {evaluation.grade}</span>
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-terminal text-3xl font-bold text-slate-900">
                      {evaluation.score}
                    </span>
                    <span className="font-terminal text-sm text-slate-500">
                      / {evaluation.maxScore} pts
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full transition-all"
                      style={{ width: `${scorePercent}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                      Tasa de Eficiencia
                    </span>
                    <Gauge className="w-4 h-4 text-blue-600" />
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-terminal text-3xl font-bold text-slate-900">
                      {evaluation.efficiencyRate}%
                    </span>
                    <span className="text-xs text-slate-500">
                      ({evaluation.stepsTaken} pasos · óptimo: {evaluation.optimalSteps})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    {evaluation.stepsTaken <= evaluation.optimalSteps
                      ? 'Excelente precisión: resolviste el caso dentro del rango óptimo.'
                      : 'Resuelto correctamente. Puedes practicar reducir pasos redundantes.'}
                  </p>
                </div>
              </div>

              {/* Tiempo vs. SLA y Diagnóstico previo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                      <Timer className="w-3.5 h-3.5 text-slate-500" />
                      Tiempo vs. SLA
                    </span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                        evaluation.withinSla
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border-rose-200'
                      }`}
                    >
                      {evaluation.withinSla ? 'En SLA' : 'SLA excedido'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-terminal text-lg font-bold text-slate-900">
                      {formatTimeMMSS(evaluation.elapsedSeconds)}
                    </span>
                    <span className="font-terminal text-xs text-slate-500">
                      / {slaMinutes} min objetivo
                    </span>
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    evaluation.diagnosticBeforeFix
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-amber-50/70 border-amber-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {evaluation.diagnosticBeforeFix ? (
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 text-amber-600" />
                    )}
                    <span className="text-[11px] uppercase tracking-wider font-semibold text-slate-700">
                      Diagnóstico Previo
                    </span>
                  </div>
                  <p
                    className={`text-xs font-semibold ${
                      evaluation.diagnosticBeforeFix
                        ? 'text-emerald-700'
                        : 'text-amber-800'
                    }`}
                  >
                    {evaluation.diagnosticBeforeFix
                      ? 'Verificado antes de actuar'
                      : 'Solución sin diagnóstico previo (-15 pts)'}
                  </p>
                </div>
              </div>

              {/* Causa Raíz (SOLO visible cuando evaluation.resolved === true) */}
              <div className="rounded-xl bg-blue-50/60 border border-blue-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-600" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-700">
                    Análisis de Causa Raíz
                  </h3>
                </div>
                <div className="space-y-1.5">
                  <h4 className="text-sm font-semibold text-slate-900">
                    {evaluation.rootCauseTitle}
                  </h4>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {evaluation.rootCauseExplanation}
                  </p>
                </div>
                <div className="rounded-lg bg-emerald-50/60 border border-emerald-200 p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Solución recomendada / Buenas prácticas N1</span>
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {evaluation.recommendedFix}
                  </p>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-800 leading-relaxed">
              Todavía existen condiciones sin cumplir en el equipo del usuario.
              Revisa la lista de verificación inferior y continúa el diagnóstico
              antes de cerrar el ticket.
            </div>
          )}

          {/* Estado de condiciones de verificación */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-500" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                Verificación Técnica
              </h3>
            </div>
            <ul className="space-y-1.5">
              {evaluation.conditionsStatus.map((cond, idx) => (
                <li
                  key={idx}
                  className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border text-xs ${
                    cond.met
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50/70 border-amber-200 text-amber-900'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {cond.met ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                    <span className="leading-snug">{cond.description}</span>
                  </div>
                  <span
                    className={`font-terminal text-[10px] font-semibold shrink-0 uppercase ${
                      cond.met ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {cond.met ? 'OK' : 'Pendiente'}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Penalizaciones (si existen) */}
          {evaluation.penalties.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-700">
                  Penalizaciones Registradas
                </h3>
              </div>
              <ul className="space-y-1.5">
                {evaluation.penalties.map((penalty, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900"
                  >
                    <span>{penalty.reason}</span>
                    <span className="font-terminal font-semibold text-rose-700 shrink-0">
                      -{penalty.points} pts
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Pie de acciones */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/80 flex items-center justify-end gap-2.5 shrink-0">
          {evaluation.resolved ? (
            <>
              <button
                type="button"
                onClick={dismissEvaluation}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
              >
                Cerrar resumen
              </button>
              {nextPendingTicket ? (
                <button
                  type="button"
                  onClick={handleGoToNextTicket}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                >
                  <span>Siguiente ticket ({nextPendingTicket.code})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200">
                  <Trophy className="w-3.5 h-3.5" />
                  ¡Todos los tickets resueltos!
                </span>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={dismissEvaluation}
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              Seguir investigando
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
