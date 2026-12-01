import {
  Activity,
  AlertTriangle,
  Clock,
  FileText,
  Lightbulb,
  MapPin,
  MessageSquare,
  Phone,
  Sparkles,
  Tag,
  User,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { ActionLogEntry, TicketDifficulty } from '../types/simulator';

const DIFFICULTY_META: Record<TicketDifficulty, { label: string; className: string }> = {
  basico: {
    label: 'Básico',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  intermedio: {
    label: 'Intermedio',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  avanzado: {
    label: 'Avanzado',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

const MODULE_LABELS: Record<ActionLogEntry['module'], string> = {
  terminal: 'CMD',
  chat: 'Chat',
  hardware: 'HW',
  panel: 'Panel',
  bios: 'BIOS',
  ad: 'ADUC',
  m365: 'M365',
  ticket: 'Ticket',
};

export function InspectorSidebar() {
  const tickets = useSimulatorStore((s) => s.tickets);
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const askedQuestionIds = useSimulatorStore((s) => s.askedQuestionIds);
  const discoveredClues = useSimulatorStore((s) => s.discoveredClues);
  const hintsRevealed = useSimulatorStore((s) => s.hintsRevealed);
  const actionLog = useSimulatorStore((s) => s.actionLog);
  const penalties = useSimulatorStore((s) => s.penalties);
  const remediatedWithoutDiagnosis = useSimulatorStore(
    (s) => s.remediatedWithoutDiagnosis,
  );
  const revealNextHint = useSimulatorStore((s) => s.revealNextHint);
  const setActiveTab = useSimulatorStore((s) => s.setActiveTab);

  const activeTicket = tickets.find((t) => t.id === activeTicketId) ?? null;

  if (!activeTicket) {
    return (
      <aside className="w-80 shrink-0 hidden xl:flex flex-col border-l border-slate-200 bg-white p-5 items-center justify-center text-center">
        <FileText className="w-7 h-7 text-slate-300 mb-2" />
        <p className="text-xs text-slate-500">
          Selecciona un ticket para ver su ficha, pistas descubiertas y bitácora
          de acciones.
        </p>
      </aside>
    );
  }

  const difficultyMeta = DIFFICULTY_META[activeTicket.difficulty];
  const visibleHints = activeTicket.hints.slice(0, hintsRevealed);
  const canRevealMoreHints = hintsRevealed < activeTicket.hints.length;
  const totalPenaltyPoints = penalties.reduce((sum, p) => sum + p.points, 0);
  const recentActions = [...actionLog].reverse();

  return (
    <aside className="w-80 shrink-0 hidden xl:flex flex-col border-l border-slate-200 bg-white min-h-0">
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-blue-600" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
            Bitácora del Técnico
          </h2>
        </div>
        {totalPenaltyPoints > 0 && (
          <span
            className="font-terminal text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200"
            title="Penalizaciones acumuladas en este intento"
          >
            -{totalPenaltyPoints} pts
          </span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {remediatedWithoutDiagnosis && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 flex items-start gap-2 text-[11px] text-amber-800">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
            <p className="leading-snug">
              <span className="font-semibold text-amber-900">Sin diagnóstico previo:</span>{' '}
              se aplicó una acción correctiva antes de diagnosticar el incidente (-15 pts).
            </p>
          </div>
        )}

        {/* 1. Ficha del ticket activo */}
        <section className="rounded-lg bg-slate-50/80 border border-slate-200 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-terminal text-xs font-semibold text-blue-700">
              {activeTicket.code}
            </span>
            <div className="flex items-center gap-1.5">
              <span
                className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${difficultyMeta.className}`}
              >
                {difficultyMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-terminal px-1.5 py-0.5 rounded bg-white text-slate-700 border border-slate-200">
                <Clock className="w-2.5 h-2.5 text-slate-400" />
                SLA {activeTicket.slaMinutes}m
              </span>
            </div>
          </div>

          <h3 className="text-xs font-semibold text-slate-900 leading-snug">
            {activeTicket.title}
          </h3>

          <div className="space-y-1 text-[11px] text-slate-600 pt-2 border-t border-slate-200">
            <div className="flex items-center gap-1.5">
              <User className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="text-slate-900 font-medium truncate">
                {activeTicket.requester.name}
              </span>
              <span className="text-slate-300">·</span>
              <span className="truncate">{activeTicket.requester.department}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
              <span className="truncate">{activeTicket.requester.location}</span>
            </div>
            {activeTicket.requester.extension && (
              <div className="flex items-center gap-1.5 font-terminal text-[10px]">
                <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                <span>Ext. {activeTicket.requester.extension}</span>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-200">
            <span className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 block mb-1">
              Síntoma reportado
            </span>
            <p className="text-xs text-slate-700 leading-relaxed bg-white border border-slate-200 rounded-lg p-2.5 italic">
              &ldquo;{activeTicket.reportedSymptom}&rdquo;
            </p>
          </div>
        </section>

        {/* 2. Pistas descubiertas del chat */}
        <section className="rounded-lg bg-slate-50/80 border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-800">
                Pistas Descubiertas
              </h3>
            </div>
            <span className="font-terminal text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              {discoveredClues.length}
            </span>
          </div>

          {discoveredClues.length === 0 ? (
            <div className="space-y-2.5">
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Aún no has recopilado pistas. Realiza preguntas de descarte en
                la pestaña <span className="font-medium text-slate-900">Chat de Usuario</span>.
              </p>
              {askedQuestionIds.length === 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-white" />
                  <span>Entrevistar al usuario</span>
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-1.5">
              {discoveredClues.map((clue, index) => (
                <li
                  key={`${clue}-${index}`}
                  className="flex items-start gap-2 text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5"
                >
                  <Tag className="w-3 h-3 text-blue-600 mt-0.5 shrink-0" />
                  <span className="leading-snug">{clue}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 3. Sistema de ayuda progresiva */}
        <section className="rounded-lg bg-slate-50/80 border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-800">
                Ayuda Progresiva
              </h3>
            </div>
            <span className="font-terminal text-[10px] text-slate-500">
              {hintsRevealed} / {activeTicket.hints.length}
            </span>
          </div>

          {visibleHints.length > 0 && (
            <ol className="space-y-2">
              {visibleHints.map((hint, idx) => (
                <li
                  key={idx}
                  className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-2 leading-relaxed"
                >
                  <span className="font-terminal text-[10px] font-semibold text-amber-700 mr-1.5">
                    #{idx + 1}
                  </span>
                  {hint}
                </li>
              ))}
            </ol>
          )}

          <button
            type="button"
            onClick={revealNextHint}
            disabled={!canRevealMoreHints}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border-slate-300 shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>
              {canRevealMoreHints
                ? 'Solicitar pista (-5 pts)'
                : 'Todas las pistas reveladas'}
            </span>
          </button>
        </section>

        {/* 4. Registro de acciones recientes */}
        <section className="rounded-lg bg-slate-50/80 border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-800">
                Registro de Acciones
              </h3>
            </div>
            <span className="font-terminal text-[10px] text-slate-500">
              {actionLog.length}
            </span>
          </div>

          {recentActions.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              Sin acciones registradas en este ticket todavía.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
              {recentActions.map((entry) => {
                const isDestructive = Boolean(entry.isDestructive);

                return (
                  <div
                    key={entry.id}
                    className={`rounded-lg px-2.5 py-2 border text-[11px] space-y-0.5 ${
                      isDestructive
                        ? 'bg-rose-50 border-rose-200 text-rose-800'
                        : 'bg-white border-slate-200 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isDestructive && (
                          <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                        )}
                        <span
                          className={`font-terminal text-[10px] px-1.5 py-0.2 rounded border ${
                            isDestructive
                              ? 'bg-rose-100 text-rose-800 border-rose-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {MODULE_LABELS[entry.module]}
                        </span>
                        <span className="font-medium truncate">
                          {entry.action}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {entry.scoreDelta !== 0 && (
                          <span
                            className={`font-terminal text-[10px] font-semibold ${
                              entry.scoreDelta < 0
                                ? 'text-rose-600'
                                : 'text-emerald-600'
                            }`}
                          >
                            {entry.scoreDelta > 0
                              ? `+${entry.scoreDelta}`
                              : entry.scoreDelta}
                          </span>
                        )}
                        <span className="font-terminal text-[10px] text-slate-400">
                          {entry.timestamp}
                        </span>
                      </div>
                    </div>

                    {entry.detail && (
                      <p
                        className={`text-[10px] leading-snug break-words ${
                          isDestructive ? 'text-rose-700' : 'text-slate-500'
                        }`}
                      >
                        {entry.detail}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}
