import { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Inbox,
  Info,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import { BiosUefiView } from './components/BiosUefiView';
import { CloudAdminWorkspace } from './components/CloudAdminWorkspace';
import { EvaluationModal } from './components/EvaluationModal';
import { HardwareBenchView } from './components/HardwareBenchView';
import { HeaderBar } from './components/HeaderBar';
import { InspectorSidebar } from './components/InspectorSidebar';
import { TechnicianMetricsModal } from './components/TechnicianMetricsModal';
import { TerminalView } from './components/TerminalView';
import { TicketInbox } from './components/TicketInbox';
import { UserChatPanel } from './components/UserChatPanel';
import { WindowsToolsView } from './components/WindowsToolsView';
import { WorkspaceTabs } from './components/WorkspaceTabs';
import { useSimulatorStore } from './store/useSimulatorStore';
import type { SystemFeedback } from './types/simulator';

const FEEDBACK_STYLES: Record<
  SystemFeedback['tone'],
  { container: string; title: string; iconColor: string }
> = {
  error: {
    container:
      'bg-white border-rose-200 text-slate-700 shadow-md ring-1 ring-rose-100',
    title: 'text-rose-800',
    iconColor: 'text-rose-600',
  },
  warning: {
    container:
      'bg-white border-amber-200 text-slate-700 shadow-md ring-1 ring-amber-100',
    title: 'text-amber-900',
    iconColor: 'text-amber-600',
  },
  success: {
    container:
      'bg-white border-emerald-200 text-slate-700 shadow-md ring-1 ring-emerald-100',
    title: 'text-emerald-900',
    iconColor: 'text-emerald-600',
  },
  info: {
    container:
      'bg-white border-blue-200 text-slate-700 shadow-md ring-1 ring-blue-100',
    title: 'text-blue-900',
    iconColor: 'text-blue-600',
  },
};

export function App() {
  const tickets = useSimulatorStore((s) => s.tickets);
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const activeTab = useSimulatorStore((s) => s.activeTab);
  const machineState = useSimulatorStore((s) => s.machineState);
  const lastFeedback = useSimulatorStore((s) => s.lastFeedback);
  const selectTicket = useSimulatorStore((s) => s.selectTicket);
  const dismissFeedback = useSimulatorStore((s) => s.dismissFeedback);

  const activeTicket = tickets.find((t) => t.id === activeTicketId) ?? null;

  useEffect(() => {
    if (!lastFeedback) return;
    const durationMs =
      lastFeedback.tone === 'error'
        ? 9000
        : lastFeedback.tone === 'warning'
          ? 6500
          : 4500;
    const timer = window.setTimeout(() => {
      dismissFeedback();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [lastFeedback, dismissFeedback]);

  const renderWorkspaceContent = () => {
    switch (activeTab) {
      case 'terminal':
        return <TerminalView />;
      case 'chat':
        return <UserChatPanel />;
      case 'hardware':
        return <HardwareBenchView />;
      case 'panel':
        return <WindowsToolsView />;
      case 'bios':
        return <BiosUefiView />;
      case 'admin':
        return <CloudAdminWorkspace />;
    }
  };

  const renderFeedbackIcon = (tone: SystemFeedback['tone']) => {
    switch (tone) {
      case 'error':
        return <ShieldAlert className="w-5 h-5 shrink-0" />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 shrink-0" />;
      case 'success':
        return <CheckCircle2 className="w-5 h-5 shrink-0" />;
      case 'info':
        return <Info className="w-5 h-5 shrink-0" />;
    }
  };

  return (
    <div className="h-screen overflow-hidden flex flex-col bg-[#f8fafc] text-slate-900 relative">
      <HeaderBar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <TicketInbox />

        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#f8fafc]">
          {activeTicket && machineState ? (
            <>
              <WorkspaceTabs />
              {renderWorkspaceContent()}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8">
              <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 shadow-sm p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 mx-auto">
                  <Inbox className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-base font-semibold text-slate-900">
                    Mesa de Ayuda N1 lista
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Selecciona un incidente de la bandeja izquierda para iniciar
                    el diagnóstico con la terminal, el chat de usuario, el Banco
                    de Hardware, BIOS/UEFI, Windows y las consolas de AD y M365.
                  </p>
                </div>
                {tickets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => selectTicket(tickets[0].id)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    Abrir primer ticket ({tickets[0].code})
                  </button>
                )}
              </div>
            </div>
          )}
        </main>

        <InspectorSidebar />
      </div>

      {/* Notificación toast discreta / alerta de seguridad para lastFeedback */}
      {lastFeedback && (
        <div
          role="status"
          aria-live={lastFeedback.tone === 'error' ? 'assertive' : 'polite'}
          className="fixed bottom-4 right-4 z-50 max-w-md w-[calc(100vw-2rem)]"
        >
          <div
            className={`rounded-xl border px-4 py-3 flex items-start gap-3 transition-all ${FEEDBACK_STYLES[lastFeedback.tone].container}`}
          >
            <div className={`mt-0.5 ${FEEDBACK_STYLES[lastFeedback.tone].iconColor}`}>
              {renderFeedbackIcon(lastFeedback.tone)}
            </div>
            <div className="flex-1 min-w-0">
              <p
                className={`text-xs font-bold leading-snug ${FEEDBACK_STYLES[lastFeedback.tone].title}`}
              >
                {lastFeedback.title}
              </p>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                {lastFeedback.message}
              </p>
            </div>
            <button
              type="button"
              onClick={dismissFeedback}
              aria-label="Cerrar notificación"
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <EvaluationModal />
      <TechnicianMetricsModal />
    </div>
  );
}

export default App;
