import { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Headphones,
  RotateCcw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { TicketPriority, TicketStatus } from '../types/simulator';

function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const PRIORITY_STYLES: Record<TicketPriority, { label: string; className: string }> = {
  critica: {
    label: 'Crítica',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  alta: {
    label: 'Alta',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  media: {
    label: 'Media',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  baja: {
    label: 'Baja',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

const STATUS_STYLES: Record<TicketStatus, { label: string; dot: string; className: string }> = {
  abierto: {
    label: 'Abierto',
    dot: 'bg-slate-400',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  en_progreso: {
    label: 'En progreso',
    dot: 'bg-amber-500 animate-pulse',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  resuelto: {
    label: 'Resuelto',
    dot: 'bg-emerald-500',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

export function HeaderBar() {
  const tickets = useSimulatorStore((s) => s.tickets);
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const progressByTicketId = useSimulatorStore((s) => s.progressByTicketId);
  const ticketStartedAt = useSimulatorStore((s) => s.ticketStartedAt);
  const resetActiveTicket = useSimulatorStore((s) => s.resetActiveTicket);
  const verifyAndCloseTicket = useSimulatorStore((s) => s.verifyAndCloseTicket);
  const setMetricsOpen = useSimulatorStore((s) => s.setMetricsOpen);

  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeTicket = tickets.find((t) => t.id === activeTicketId) ?? null;
  const activeStatus: TicketStatus = activeTicket
    ? (progressByTicketId[activeTicket.id]?.status ?? 'abierto')
    : 'abierto';

  useEffect(() => {
    if (!activeTicket || !ticketStartedAt) return;
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeTicket, ticketStartedAt]);

  const resolvedCount = tickets.filter(
    (t) => progressByTicketId[t.id]?.status === 'resuelto',
  ).length;

  const priorityMeta = activeTicket ? PRIORITY_STYLES[activeTicket.priority] : null;
  const statusMeta = STATUS_STYLES[activeStatus];

  const elapsedSeconds =
    activeTicket && ticketStartedAt > 0
      ? Math.max(0, Math.floor((nowMs - ticketStartedAt) / 1000))
      : 0;
  const slaSeconds = activeTicket ? activeTicket.slaMinutes * 60 : 0;
  const slaRatio = slaSeconds > 0 ? elapsedSeconds / slaSeconds : 0;
  const slaTimerClass =
    slaRatio >= 1
      ? 'bg-rose-50 text-rose-700 border-rose-200'
      : slaRatio >= 0.75
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : 'bg-emerald-50 text-emerald-700 border-emerald-200';

  return (
    <header className="h-14 shrink-0 bg-white border-b border-slate-200 shadow-2xs px-4 flex items-center justify-between gap-4 select-none">
      {/* Izquierda: Identidad */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-xs shrink-0">
          <Headphones className="w-4.5 h-4.5" />
        </div>
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="font-semibold text-sm tracking-tight text-slate-900 whitespace-nowrap">
            HelpDesk N1 Sim
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
            <ShieldCheck className="w-3 h-3" />
            Fase 3 · Suite Completa N1
          </span>
        </div>
      </div>

      {/* Centro: Resumen del ticket activo, cronómetro SLA y progreso */}
      <div className="flex items-center gap-2.5 min-w-0">
        {activeTicket ? (
          <div className="hidden md:flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 min-w-0">
            <span className="font-terminal text-xs font-semibold text-blue-700 shrink-0">
              {activeTicket.code}
            </span>
            <span className="text-slate-300">|</span>
            {priorityMeta && (
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${priorityMeta.className}`}
              >
                {priorityMeta.label}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${statusMeta.className}`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
              {statusMeta.label}
            </span>
            <span
              className={`inline-flex items-center gap-1 font-terminal text-[11px] font-medium px-2 py-0.5 rounded border shrink-0 ${slaTimerClass}`}
              title={`Tiempo transcurrido frente al SLA objetivo de ${activeTicket.slaMinutes} min`}
            >
              <Clock className="w-3 h-3" />
              <span>{formatElapsed(elapsedSeconds)}</span>
              <span className="opacity-70">/ {activeTicket.slaMinutes}m</span>
            </span>
          </div>
        ) : (
          <span className="hidden md:inline text-xs text-slate-500">
            Sin ticket seleccionado
          </span>
        )}

        <button
          type="button"
          onClick={() => setMetricsOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-700 hover:text-slate-900 shadow-2xs transition-colors shrink-0 cursor-pointer"
          title="Ver métricas de desempeño del técnico"
        >
          <Trophy className="w-3.5 h-3.5 text-emerald-600" />
          <span className="font-terminal font-semibold text-emerald-700">{resolvedCount}</span>
          <span className="text-slate-400">/</span>
          <span className="font-terminal text-slate-700">{tickets.length}</span>
          <span className="hidden xl:inline text-slate-500 ml-0.5">resueltos</span>
          <span className="text-slate-300 mx-0.5 hidden lg:inline">|</span>
          <BarChart3 className="w-3.5 h-3.5 text-blue-600 hidden lg:inline" />
          <span className="hidden lg:inline text-blue-700 font-medium">Métricas</span>
        </button>
      </div>

      {/* Derecha: Acciones de control */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={resetActiveTicket}
          disabled={!activeTicket}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 shadow-xs transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          title="Restaurar el estado inicial del ticket activo"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reiniciar Ticket</span>
        </button>

        <button
          type="button"
          onClick={() => {
            verifyAndCloseTicket();
          }}
          disabled={!activeTicket}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          title="Evaluar si el incidente fue resuelto correctamente"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Verificar Resolución</span>
        </button>
      </div>
    </header>
  );
}
