import type { ComponentType } from 'react';
import {
  Cpu,
  HardDrive,
  MessageSquare,
  Shield,
  SlidersHorizontal,
  Terminal,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { WorkspaceTab } from '../types/simulator';

interface TabDefinition {
  id: WorkspaceTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const TABS: TabDefinition[] = [
  { id: 'terminal', label: 'Terminal CMD / PS', icon: Terminal },
  { id: 'chat', label: 'Chat de Usuario', icon: MessageSquare },
  { id: 'hardware', label: 'Banco Hardware', icon: Cpu },
  { id: 'panel', label: 'Panel y Servicios', icon: SlidersHorizontal },
  { id: 'bios', label: 'BIOS / UEFI', icon: HardDrive },
  { id: 'admin', label: 'AD y M365', icon: Shield },
];

export function WorkspaceTabs() {
  const activeTab = useSimulatorStore((s) => s.activeTab);
  const setActiveTab = useSimulatorStore((s) => s.setActiveTab);
  const tickets = useSimulatorStore((s) => s.tickets);
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const askedQuestionIds = useSimulatorStore((s) => s.askedQuestionIds);
  const chatMessages = useSimulatorStore((s) => s.chatMessages);

  const activeTicket = tickets.find((t) => t.id === activeTicketId) ?? null;

  const pendingChatQuestions = activeTicket
    ? activeTicket.chatOptions.filter((opt) => {
        if (askedQuestionIds.includes(opt.id)) return false;
        if (!opt.requiresAskedIds || opt.requiresAskedIds.length === 0) return true;
        return opt.requiresAskedIds.every((reqId) =>
          askedQuestionIds.includes(reqId),
        );
      }).length
    : 0;

  return (
    <nav
      aria-label="Herramientas del técnico"
      className="bg-white border-b border-slate-200 px-3 flex items-center gap-1 overflow-x-auto shrink-0 select-none"
    >
      {TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`relative inline-flex items-center gap-2 px-3 py-2.5 text-xs border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              isActive
                ? 'border-blue-600 text-blue-600 bg-blue-50/40 font-semibold'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
            }`}
          >
            <Icon
              className={`w-3.5 h-3.5 shrink-0 ${
                isActive ? 'text-blue-600' : 'text-slate-400'
              }`}
            />
            <span>{tab.label}</span>

            {tab.id === 'chat' && (
              <span
                className={`font-terminal text-[10px] px-1.5 py-0.5 rounded-full border ${
                  pendingChatQuestions > 0
                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
                title={
                  pendingChatQuestions > 0
                    ? `${pendingChatQuestions} preguntas de descarte disponibles`
                    : `${chatMessages.length} mensajes en el hilo`
                }
              >
                {pendingChatQuestions > 0 ? pendingChatQuestions : chatMessages.length}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
