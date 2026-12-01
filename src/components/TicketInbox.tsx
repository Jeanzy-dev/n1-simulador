import type { ComponentType } from 'react';
import {
  CheckCircle2,
  Clock,
  Cpu,
  Inbox,
  Layers,
  Monitor,
  Printer,
  Search,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type {
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../types/simulator';

interface CategoryOption {
  id: TicketCategory | 'todas';
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const CATEGORY_OPTIONS: CategoryOption[] = [
  { id: 'todas', label: 'Todas', icon: Layers },
  { id: 'redes', label: 'Redes', icon: Wifi },
  { id: 'hardware', label: 'Hardware', icon: Cpu },
  { id: 'impresoras', label: 'Impresoras', icon: Printer },
  { id: 'sistema_operativo', label: 'S.O.', icon: Monitor },
  { id: 'cuentas_ad_m365', label: 'AD / M365', icon: Users },
];

const CATEGORY_ICON_MAP: Record<TicketCategory, ComponentType<{ className?: string }>> = {
  redes: Wifi,
  hardware: Cpu,
  impresoras: Printer,
  sistema_operativo: Monitor,
  cuentas_ad_m365: Users,
};

const PRIORITY_BADGE: Record<TicketPriority, { label: string; className: string }> = {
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

export function TicketInbox() {
  const tickets = useSimulatorStore((s) => s.tickets);
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const progressByTicketId = useSimulatorStore((s) => s.progressByTicketId);
  const categoryFilter = useSimulatorStore((s) => s.categoryFilter);
  const searchQuery = useSimulatorStore((s) => s.searchQuery);
  const selectTicket = useSimulatorStore((s) => s.selectTicket);
  const setCategoryFilter = useSimulatorStore((s) => s.setCategoryFilter);
  const setSearchQuery = useSimulatorStore((s) => s.setSearchQuery);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredTickets = tickets.filter((ticket) => {
    const matchesCategory =
      categoryFilter === 'todas' || ticket.category === categoryFilter;
    if (!matchesCategory) return false;

    if (!normalizedQuery) return true;

    return (
      ticket.code.toLowerCase().includes(normalizedQuery) ||
      ticket.title.toLowerCase().includes(normalizedQuery) ||
      ticket.requester.name.toLowerCase().includes(normalizedQuery) ||
      ticket.requester.department.toLowerCase().includes(normalizedQuery) ||
      ticket.reportedSymptom.toLowerCase().includes(normalizedQuery)
    );
  });

  const getCategoryCount = (cat: TicketCategory | 'todas') => {
    if (cat === 'todas') return tickets.length;
    return tickets.filter((t) => t.category === cat).length;
  };

  return (
    <aside className="w-80 shrink-0 border-r border-slate-200 bg-white flex flex-col min-h-0">
      {/* Cabecera de bandeja */}
      <div className="p-3.5 border-b border-slate-200 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Inbox className="w-4 h-4 text-blue-600" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
              Bandeja de Tickets
            </h2>
          </div>
          <span className="font-terminal text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
            {filteredTickets.length}/{tickets.length}
          </span>
        </div>

        {/* Buscador */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar código, título o usuario..."
            aria-label="Buscar tickets"
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filtros de categoría */}
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const isSelected = categoryFilter === opt.id;
            const count = getCategoryCount(opt.id);

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setCategoryFilter(opt.id)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{opt.label}</span>
                <span
                  className={`font-terminal text-[10px] ${
                    isSelected ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista de tickets */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2 bg-slate-50/50">
        {filteredTickets.length === 0 ? (
          <div className="py-10 px-4 text-center space-y-2.5">
            <p className="text-xs text-slate-500">
              No se encontraron incidentes con los filtros actuales.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('todas');
              }}
              className="text-xs font-medium text-blue-600 hover:text-blue-700 underline underline-offset-2 cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          filteredTickets.map((ticket) => {
            const isActive = ticket.id === activeTicketId;
            const progress = progressByTicketId[ticket.id];
            const status: TicketStatus = progress?.status ?? 'abierto';
            const CategoryIcon = CATEGORY_ICON_MAP[ticket.category];
            const priorityMeta = PRIORITY_BADGE[ticket.priority];

            return (
              <button
                key={ticket.id}
                type="button"
                onClick={() => selectTicket(ticket.id)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer group ${
                  isActive
                    ? 'bg-blue-50/50 border-blue-500 ring-1 ring-blue-500/20 shadow-xs'
                    : 'bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300 shadow-2xs'
                }`}
              >
                {/* Fila superior: código, prioridad, estado */}
                <div className="flex items-center justify-between gap-1.5 mb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-terminal text-[11px] font-semibold text-blue-700">
                      {ticket.code}
                    </span>
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${priorityMeta.className}`}
                    >
                      {priorityMeta.label}
                    </span>
                  </div>

                  {status === 'resuelto' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                      <CheckCircle2 className="w-2.5 h-2.5" />
                      {progress?.bestScore !== null && progress?.bestScore !== undefined
                        ? `${progress.bestScore} pts`
                        : 'Resuelto'}
                    </span>
                  ) : status === 'en_progreso' ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                      <Clock className="w-2.5 h-2.5" />
                      En progreso
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 shrink-0">
                      Abierto
                    </span>
                  )}
                </div>

                {/* Título con icono de categoría */}
                <div className="flex items-start gap-2 mb-1.5">
                  <div
                    className={`mt-0.5 p-1 rounded-md border shrink-0 ${
                      isActive
                        ? 'bg-blue-100/80 border-blue-200 text-blue-700'
                        : 'bg-slate-50 border-slate-200 text-slate-500 group-hover:text-slate-700'
                    }`}
                  >
                    <CategoryIcon className="w-3.5 h-3.5" />
                  </div>
                  <h3 className="text-[13px] font-semibold text-slate-900 leading-snug line-clamp-2">
                    {ticket.title}
                  </h3>
                </div>

                {/* Solicitante */}
                <div className="text-[11px] text-slate-500 mb-1.5 truncate">
                  <span className="text-slate-700 font-medium">
                    {ticket.requester.name}
                  </span>
                  <span className="text-slate-300 mx-1">·</span>
                  <span>{ticket.requester.department}</span>
                </div>

                {/* Extracto del síntoma reportado (nunca causa raíz) */}
                <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2 italic border-l-2 border-slate-200 pl-2">
                  &ldquo;{ticket.reportedSymptom}&rdquo;
                </p>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
