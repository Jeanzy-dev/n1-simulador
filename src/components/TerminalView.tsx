import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import {
  ChevronRight,
  PowerOff,
  Terminal as TerminalIcon,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { TerminalEntry } from '../types/simulator';

const QUICK_COMMANDS: string[] = [
  'help',
  'ipconfig /all',
  'ping 8.8.8.8',
  'ping google.com',
  'netsh winhttp show proxy',
  'netsh interface show interface',
];

const TONE_CLASS: Record<NonNullable<TerminalEntry['tone']>, string> = {
  normal: 'text-zinc-100',
  error: 'text-rose-400',
  success: 'text-emerald-400',
  info: 'text-sky-300',
  warning: 'text-amber-300',
};

export function TerminalView() {
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const machineState = useSimulatorStore((s) => s.machineState);
  const terminalHistory = useSimulatorStore((s) => s.terminalHistory);
  const commandHistory = useSimulatorStore((s) => s.commandHistory);
  const executeCommand = useSimulatorStore((s) => s.executeCommand);
  const clearTerminal = useSimulatorStore((s) => s.clearTerminal);

  const [inputValue, setInputValue] = useState('');
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [draftBeforeHistory, setDraftBeforeHistory] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const hostname = machineState?.network.hostname ?? 'WORKSTATION';
  const loggedUser = machineState?.os.loggedUser ?? 'soporte';
  const promptText = `C:\\Users\\${loggedUser}>`;

  const isPoweredOn = machineState?.power.isPoweredOn ?? true;
  const linkUp =
    isPoweredOn &&
    machineState?.network.adapterStatus === 'up' &&
    machineState?.network.ethernetConnected;

  // Auto-scroll al final cuando llega nueva salida
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [terminalHistory.length]);

  // Reiniciar estado de navegación local al cambiar de ticket
  useEffect(() => {
    setInputValue('');
    setHistoryIndex(-1);
    setDraftBeforeHistory('');
    inputRef.current?.focus();
  }, [activeTicketId]);

  const submitCommand = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    executeCommand(trimmed);
    setInputValue('');
    setHistoryIndex(-1);
    setDraftBeforeHistory('');
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCommand(inputValue);
      return;
    }

    if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      clearTerminal();
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (commandHistory.length === 0) return;

      if (historyIndex === -1) {
        setDraftBeforeHistory(inputValue);
        const nextIdx = commandHistory.length - 1;
        setHistoryIndex(nextIdx);
        setInputValue(commandHistory[nextIdx] ?? '');
      } else if (historyIndex > 0) {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setInputValue(commandHistory[nextIdx] ?? '');
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex === -1) return;

      if (historyIndex < commandHistory.length - 1) {
        const nextIdx = historyIndex + 1;
        setHistoryIndex(nextIdx);
        setInputValue(commandHistory[nextIdx] ?? '');
      } else {
        setHistoryIndex(-1);
        setInputValue(draftBeforeHistory);
      }
    }
  };

  const handleBodyClick = () => {
    const selection = window.getSelection();
    if (selection && selection.toString().length > 0) return;
    inputRef.current?.focus();
  };

  return (
    <section className="flex-1 flex flex-col min-h-0 bg-[#f8fafc] p-4">
      <div className="flex-1 flex flex-col min-h-0 rounded-xl border border-slate-200 shadow-sm overflow-hidden bg-white">
        {/* Barra superior corporativa clara */}
        <div className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between gap-3 shrink-0 select-none">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-6 h-6 rounded-md bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
              <TerminalIcon className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-semibold text-slate-900 truncate">
              Consola de Diagnóstico CMD / PowerShell
            </span>
            <span className="font-terminal text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
              {hostname}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Indicador sutil de enlace físico / energía */}
            {!isPoweredOn ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                <PowerOff className="w-3 h-3" />
                Equipo apagado
              </span>
            ) : linkUp ? (
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200"
                title="Indicador de enlace físico del adaptador"
              >
                <Wifi className="w-3 h-3" />
                Enlace activo
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200"
                title="Indicador de enlace físico del adaptador"
              >
                <WifiOff className="w-3 h-3" />
                Sin enlace
              </span>
            )}

            <button
              type="button"
              onClick={clearTerminal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-300 shadow-2xs transition-colors cursor-pointer"
              title="Limpiar salida de la terminal (Ctrl+L)"
            >
              <Trash2 className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          </div>
        </div>

        {/* Barra de comandos rápidos en claro */}
        <div className="bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
          <span className="text-[11px] text-slate-500 font-medium shrink-0 mr-1">
            Rápidos:
          </span>
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => submitCommand(cmd)}
              className="font-terminal text-[11px] px-2.5 py-1 rounded-md bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 transition-colors whitespace-nowrap cursor-pointer"
              title={`Ejecutar: ${cmd}`}
            >
              {cmd}
            </button>
          ))}
        </div>

        {/* Caja realista de consola CMD oscura (#18181b) */}
        <div className="flex-1 flex flex-col min-h-0 bg-[#18181b] text-zinc-100">
          {/* Barra de título sobria estilo ventana CMD */}
          <div className="bg-zinc-900 border-b border-zinc-800 px-3.5 py-1.5 flex items-center justify-between gap-2 shrink-0 select-none">
            <div className="flex items-center gap-2 min-w-0">
              <TerminalIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="font-terminal text-[11px] text-zinc-300 truncate">
                Administrador: Símbolo del sistema —{' '}
                <span className="text-emerald-400 font-semibold">{hostname}</span>
              </span>
            </div>
            <span className="font-terminal text-[10px] text-zinc-500 shrink-0">
              cmd.exe
            </span>
          </div>

          {/* Historial desplazable */}
          <div
            onClick={handleBodyClick}
            className="flex-1 overflow-y-auto px-4 py-3.5 font-terminal text-[13px] leading-relaxed space-y-2.5 cursor-text terminal-scroll"
          >
            {terminalHistory.length === 0 ? (
              <div className="text-zinc-400 text-xs">
                Consola lista. Escribe <span className="text-emerald-400">help</span> para ver los
                comandos disponibles.
              </div>
            ) : (
              terminalHistory.map((entry) => {
                const toneClass = TONE_CLASS[entry.tone ?? 'normal'];
                return (
                  <div key={entry.id} className="space-y-1">
                    {entry.command && (
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="text-emerald-400 select-none">
                          {entry.prompt ?? promptText}
                        </span>
                        <span className="text-zinc-100 font-medium break-all">
                          {entry.command}
                        </span>
                        <span className="ml-auto text-[10px] text-zinc-500 select-none">
                          {entry.timestamp}
                        </span>
                      </div>
                    )}
                    {entry.output && (
                      <pre
                        className={`whitespace-pre-wrap break-words font-terminal text-[13px] leading-[1.45] ${toneClass}`}
                      >
                        {entry.output}
                      </pre>
                    )}
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input interactivo */}
          <div className="border-t border-zinc-800 bg-zinc-900/95 px-4 py-2.5 flex items-center gap-2 shrink-0">
            <span className="font-terminal text-[13px] text-emerald-400 font-semibold select-none shrink-0">
              {promptText}
            </span>
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                if (historyIndex !== -1) setHistoryIndex(-1);
              }}
              onKeyDown={handleKeyDown}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              aria-label="Comando de terminal"
              placeholder="Escribe un comando de diagnóstico o reparación (ej. ipconfig /all, help)..."
              className="flex-1 min-w-0 bg-transparent border-none text-zinc-100 font-terminal text-[13px] placeholder:text-zinc-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => submitCommand(inputValue)}
              disabled={!inputValue.trim()}
              aria-label="Ejecutar comando"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-700 transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer shrink-0"
            >
              <span>Ejecutar</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
