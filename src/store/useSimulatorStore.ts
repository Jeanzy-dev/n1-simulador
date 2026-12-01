import { create } from 'zustand';
import { initialTickets } from '../data/tickets';
import {
  ensureCloudState,
  executeAdAction,
  executeM365Action,
} from '../engine/cloudAdminEngine';
import {
  interpretCommand,
  isDiagnosticCommand,
} from '../engine/commandInterpreter';
import { evaluateTicket } from '../engine/conditionEvaluator';
import {
  executeHardwareAction,
  recalculateHardwareSignals,
} from '../engine/hardwareEngine';
import {
  applyBiosBootOrder,
  applyBiosSaveAndReboot,
  applyDeviceManagerAction,
  applyNetworkAdapterConfig,
  applyPrinterConfig,
  applyServiceControl,
  applyVpnToggle,
} from '../engine/windowsToolsEngine';
import type {
  ActionLogEntry,
  AdAction,
  ChatMessage,
  EfficiencyGrade,
  HardwareAction,
  M365Action,
  MachineState,
  NetworkAdapterConfigInput,
  SimulatorStore,
  SystemFeedback,
  TerminalEntry,
  TicketEvaluation,
  TicketProgress,
  TicketScenario,
} from '../types/simulator';

const PROGRESS_STORAGE_KEY = 'simulador_soporte_n1_progress_v1';

const NO_DIAGNOSIS_PENALTY = {
  reason:
    'Solución aplicada sin diagnóstico/descarte previo en chat, terminal o consola',
  points: 15,
} as const;

const GRADE_RANK: Record<EfficiencyGrade, number> = {
  S: 5,
  A: 4,
  B: 3,
  C: 2,
  D: 1,
};

function isEfficiencyGrade(value: unknown): value is EfficiencyGrade {
  return value === 'S' || value === 'A' || value === 'B' || value === 'C' || value === 'D';
}

function pickBetterGrade(
  previous: EfficiencyGrade | undefined,
  current: EfficiencyGrade
): EfficiencyGrade {
  if (!previous) {
    return current;
  }
  return GRADE_RANK[current] >= GRADE_RANK[previous] ? current : previous;
}

function nowTimestamp(): string {
  return new Date().toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createDefaultProgress(
  tickets: TicketScenario[]
): Record<string, TicketProgress> {
  const base: Record<string, TicketProgress> = {};
  for (const ticket of tickets) {
    base[ticket.id] = {
      status: 'abierto',
      bestScore: null,
      attempts: 0,
    };
  }
  return base;
}

function loadProgressFromStorage(
  tickets: TicketScenario[]
): Record<string, TicketProgress> {
  const defaults = createDefaultProgress(tickets);
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaults;
    }
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw) as Record<string, Partial<TicketProgress>>;
    if (!parsed || typeof parsed !== 'object') {
      return defaults;
    }

    for (const ticket of tickets) {
      const saved = parsed[ticket.id];
      if (saved && typeof saved === 'object') {
        defaults[ticket.id] = {
          status:
            saved.status === 'resuelto' || saved.status === 'en_progreso'
              ? saved.status
              : 'abierto',
          bestScore: typeof saved.bestScore === 'number' ? saved.bestScore : null,
          attempts: typeof saved.attempts === 'number' ? saved.attempts : 0,
          resolvedAt:
            typeof saved.resolvedAt === 'string' ? saved.resolvedAt : undefined,
          bestTimeSeconds:
            typeof saved.bestTimeSeconds === 'number'
              ? saved.bestTimeSeconds
              : undefined,
          lastEfficiencyRate:
            typeof saved.lastEfficiencyRate === 'number'
              ? saved.lastEfficiencyRate
              : undefined,
          withinSla:
            typeof saved.withinSla === 'boolean' ? saved.withinSla : undefined,
          bestGrade: isEfficiencyGrade(saved.bestGrade)
            ? saved.bestGrade
            : undefined,
        };
      }
    }
    return defaults;
  } catch {
    return defaults;
  }
}

function saveProgressToStorage(progress: Record<string, TicketProgress>): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignorar errores de cuota o modo privado en localStorage
  }
}

function normalizeInitialMachineState(initialState: MachineState): MachineState {
  return ensureCloudState(recalculateHardwareSignals(structuredClone(initialState)));
}

function buildWelcomeEntry(ticket: TicketScenario): TerminalEntry {
  const { os, network } = ticket.initialState;
  return {
    id: createId('term-welcome'),
    timestamp: nowTimestamp(),
    output: [
      `Microsoft Windows [${os.osVersion}]`,
      '(c) Microsoft Corporation. Todos los derechos reservados.',
      '',
      `Sesión remota N1 conectada a ${network.hostname} (${os.domain}\\${os.loggedUser})`,
      `Ticket activo: ${ticket.code} — ${ticket.title}`,
      'Escriba "help" para consultar los comandos de diagnóstico y reparación disponibles.',
    ].join('\n'),
    tone: 'info',
  };
}

function buildInitialChat(ticket: TicketScenario): ChatMessage[] {
  const time = nowTimestamp();
  return [
    {
      id: createId('chat-sys'),
      sender: 'system',
      text: `Ticket ${ticket.code} asignado. Solicitante: ${ticket.requester.name} (${ticket.requester.department} · ${ticket.requester.location}).`,
      timestamp: time,
    },
    {
      id: createId('chat-user'),
      sender: 'user',
      text: ticket.reportedSymptom,
      timestamp: time,
    },
  ];
}

function buildTicketSession(ticket: TicketScenario): {
  activeTicketId: string;
  machineState: MachineState;
  terminalHistory: TerminalEntry[];
  commandHistory: string[];
  chatMessages: ChatMessage[];
  askedQuestionIds: string[];
  discoveredClues: string[];
  actionLog: ActionLogEntry[];
  hintsRevealed: number;
  penalties: Array<{ reason: string; points: number }>;
  evaluation: TicketEvaluation | null;
  lastFeedback: SystemFeedback | null;
  ticketStartedAt: number;
  diagnosedBeforeRemediation: boolean;
  remediatedWithoutDiagnosis: boolean;
} {
  return {
    activeTicketId: ticket.id,
    machineState: normalizeInitialMachineState(ticket.initialState),
    terminalHistory: [buildWelcomeEntry(ticket)],
    commandHistory: [],
    chatMessages: buildInitialChat(ticket),
    askedQuestionIds: [],
    discoveredClues: [],
    actionLog: [
      {
        id: createId('log-open'),
        timestamp: nowTimestamp(),
        module: 'ticket',
        kind: 'system',
        action: 'Sesión iniciada',
        detail: `Inicio de atención para ${ticket.code} (${ticket.title})`,
        scoreDelta: 0,
      },
    ],
    hintsRevealed: 0,
    penalties: [],
    evaluation: null,
    lastFeedback: null,
    ticketStartedAt: Date.now(),
    diagnosedBeforeRemediation: false,
    remediatedWithoutDiagnosis: false,
  };
}

function isNonCountedMetaCommand(rawCommand: string): boolean {
  const cmd = rawCommand.trim().toLowerCase().split(/\s+/)[0] ?? '';
  return cmd === 'help' || cmd === '?' || cmd === 'cls' || cmd === 'clear';
}

function countDiagnosticSteps(actionLog: ActionLogEntry[]): number {
  return actionLog.filter(
    (entry) =>
      (entry.module === 'terminal' && !isNonCountedMetaCommand(entry.action)) ||
      entry.module === 'hardware' ||
      entry.module === 'bios' ||
      entry.module === 'panel' ||
      entry.module === 'ad' ||
      entry.module === 'm365'
  ).length;
}

function markTicketInProgressIfOpen(
  progressByTicketId: Record<string, TicketProgress>,
  ticketId: string
): Record<string, TicketProgress> {
  const currentProgress = progressByTicketId[ticketId];
  if (!currentProgress || currentProgress.status !== 'abierto') {
    return progressByTicketId;
  }
  const updated: Record<string, TicketProgress> = {
    ...progressByTicketId,
    [ticketId]: {
      ...currentProgress,
      status: 'en_progreso',
    },
  };
  saveProgressToStorage(updated);
  return updated;
}

const firstTicket = initialTickets[0] ?? null;
const initialProgress = loadProgressFromStorage(initialTickets);
const initialSession = firstTicket ? buildTicketSession(firstTicket) : null;

export const useSimulatorStore = create<SimulatorStore>((set, get) => {
  const commitToolResult = (
    module: 'hardware' | 'bios' | 'panel' | 'ad' | 'm365',
    result: {
      nextState: MachineState;
      feedback: Omit<SystemFeedback, 'id'>;
      actionLabel: string;
      detail: string;
      kind?: 'diagnostic' | 'remediation' | 'destructive';
      destructivePenalty?: { reason: string; points: number };
    },
    checkNoDiagnosis: boolean
  ): void => {
    const state = get();
    const ticketId = state.activeTicketId;
    if (!ticketId) {
      return;
    }

    const timestamp = nowTimestamp();
    const resolvedKind: ActionLogEntry['kind'] = result.destructivePenalty
      ? 'destructive'
      : result.kind ?? 'remediation';

    let nextDiagnosed = state.diagnosedBeforeRemediation;
    let nextRemediatedWithoutDiag = state.remediatedWithoutDiagnosis;
    let nextPenalties = result.destructivePenalty
      ? [...state.penalties, result.destructivePenalty]
      : [...state.penalties];

    const nextActionLog: ActionLogEntry[] = [
      ...state.actionLog,
      {
        id: createId(`log-${module}`),
        timestamp,
        module,
        kind: resolvedKind,
        action: result.actionLabel,
        detail: result.detail,
        isDestructive: Boolean(result.destructivePenalty),
        scoreDelta: result.destructivePenalty ? -result.destructivePenalty.points : 0,
      },
    ];

    let feedbackPayload: Omit<SystemFeedback, 'id'> = result.feedback;

    if (resolvedKind === 'diagnostic') {
      nextDiagnosed = true;
    } else if (
      checkNoDiagnosis &&
      !state.diagnosedBeforeRemediation &&
      !state.remediatedWithoutDiagnosis
    ) {
      nextRemediatedWithoutDiag = true;
      nextPenalties = [...nextPenalties, { ...NO_DIAGNOSIS_PENALTY }];
      nextActionLog.push({
        id: createId('log-nodiag'),
        timestamp,
        module: 'ticket',
        kind: 'destructive',
        action: 'Remediación sin diagnóstico previo',
        detail: NO_DIAGNOSIS_PENALTY.reason,
        isDestructive: true,
        scoreDelta: -NO_DIAGNOSIS_PENALTY.points,
      });
      feedbackPayload = {
        tone: 'warning',
        title: `${result.feedback.title} · Aviso metodológico (-15 pts)`,
        message: `${result.feedback.message} (Penalización: ${NO_DIAGNOSIS_PENALTY.reason}.)`,
      };
    }

    const nextProgressById = markTicketInProgressIfOpen(
      state.progressByTicketId,
      ticketId
    );

    set({
      machineState: result.nextState,
      penalties: nextPenalties,
      actionLog: nextActionLog,
      progressByTicketId: nextProgressById,
      diagnosedBeforeRemediation: nextDiagnosed,
      remediatedWithoutDiagnosis: nextRemediatedWithoutDiag,
      lastFeedback: {
        id: createId('fb'),
        ...feedbackPayload,
      },
    });
  };

  return {
    tickets: initialTickets,
    activeTicketId: initialSession?.activeTicketId ?? null,
    activeTab: 'terminal',
    machineState: initialSession?.machineState ?? null,
    terminalHistory: initialSession?.terminalHistory ?? [],
    commandHistory: initialSession?.commandHistory ?? [],
    chatMessages: initialSession?.chatMessages ?? [],
    askedQuestionIds: initialSession?.askedQuestionIds ?? [],
    discoveredClues: initialSession?.discoveredClues ?? [],
    actionLog: initialSession?.actionLog ?? [],
    hintsRevealed: initialSession?.hintsRevealed ?? 0,
    penalties: initialSession?.penalties ?? [],
    evaluation: null,
    lastFeedback: null,
    progressByTicketId: initialProgress,
    categoryFilter: 'todas',
    searchQuery: '',
    ticketStartedAt: initialSession?.ticketStartedAt ?? Date.now(),
    diagnosedBeforeRemediation:
      initialSession?.diagnosedBeforeRemediation ?? false,
    remediatedWithoutDiagnosis:
      initialSession?.remediatedWithoutDiagnosis ?? false,
    metricsOpen: false,

    selectTicket: (ticketId: string) => {
      const state = get();
      const ticket = state.tickets.find((item) => item.id === ticketId);
      if (!ticket) {
        return;
      }

      const session = buildTicketSession(ticket);
      const nextProgressById = markTicketInProgressIfOpen(
        state.progressByTicketId,
        ticket.id
      );

      set({
        ...session,
        progressByTicketId: nextProgressById,
      });
    },

    resetActiveTicket: () => {
      const state = get();
      const ticket = state.tickets.find((item) => item.id === state.activeTicketId);
      if (!ticket) {
        return;
      }
      const session = buildTicketSession(ticket);
      set({
        ...session,
      });
    },

    setActiveTab: (tab) => {
      set({ activeTab: tab });
    },

    setCategoryFilter: (category) => {
      set({ categoryFilter: category });
    },

    setSearchQuery: (query) => {
      set({ searchQuery: query });
    },

    executeCommand: (rawCommand: string) => {
      const trimmed = rawCommand.trim();
      if (!trimmed) {
        return;
      }

      const state = get();
      const ticket = state.tickets.find((item) => item.id === state.activeTicketId);
      if (!ticket || !state.machineState) {
        return;
      }

      const prompt = `C:\\Users\\${state.machineState.os.loggedUser}>`;
      const result = interpretCommand(trimmed, state.machineState, ticket);
      const timestamp = nowTimestamp();

      const nextTerminalHistory: TerminalEntry[] = result.clearScreen
        ? []
        : [
            ...state.terminalHistory,
            {
              id: createId('term'),
              timestamp,
              prompt,
              command: trimmed,
              output: result.output,
              tone: result.tone,
            },
          ];

      const isMeta = isNonCountedMetaCommand(trimmed);
      const isDiag = isDiagnosticCommand(trimmed);
      const osUnavailable =
        !state.machineState.power.isPoweredOn ||
        Boolean(state.machineState.hardware.beepCode) ||
        Boolean(state.machineState.power.bootError);
      const isUnknownCommand = result.actionSummary.startsWith(
        'Comando no reconocido:'
      );

      let entryKind: ActionLogEntry['kind'] = 'remediation';
      let nextDiagnosed = state.diagnosedBeforeRemediation;
      let nextRemediatedWithoutDiag = state.remediatedWithoutDiagnosis;
      let nextPenalties = result.destructivePenalty
        ? [...state.penalties, result.destructivePenalty]
        : [...state.penalties];
      let nextFeedback = state.lastFeedback;

      if (isMeta) {
        entryKind = 'system';
      } else if (result.destructivePenalty) {
        entryKind = 'destructive';
      } else if (isDiag) {
        entryKind = 'diagnostic';
        if (!osUnavailable) {
          nextDiagnosed = true;
        }
      } else {
        entryKind = isUnknownCommand ? 'system' : 'remediation';
      }

      const nextActionLog: ActionLogEntry[] = [
        ...state.actionLog,
        {
          id: createId('log-cmd'),
          timestamp,
          module: 'terminal',
          kind: entryKind,
          action: trimmed,
          detail: result.actionSummary,
          isDestructive: Boolean(result.destructivePenalty),
          scoreDelta: result.destructivePenalty
            ? -result.destructivePenalty.points
            : 0,
        },
      ];

      if (
        entryKind === 'remediation' &&
        !osUnavailable &&
        !state.diagnosedBeforeRemediation &&
        !state.remediatedWithoutDiagnosis
      ) {
        nextRemediatedWithoutDiag = true;
        nextPenalties = [...nextPenalties, { ...NO_DIAGNOSIS_PENALTY }];
        nextActionLog.push({
          id: createId('log-nodiag'),
          timestamp,
          module: 'ticket',
          kind: 'destructive',
          action: 'Remediación sin diagnóstico previo',
          detail: NO_DIAGNOSIS_PENALTY.reason,
          isDestructive: true,
          scoreDelta: -NO_DIAGNOSIS_PENALTY.points,
        });
        nextFeedback = {
          id: createId('fb'),
          tone: 'warning',
          title: 'Penalización metodológica (-15 pts)',
          message:
            'Ejecutaste un comando de remediación sin realizar antes un diagnóstico o descarte en el chat, la terminal o las consolas.',
        };
      }

      const nextProgressById = markTicketInProgressIfOpen(
        state.progressByTicketId,
        ticket.id
      );

      set({
        machineState: result.nextState,
        terminalHistory: nextTerminalHistory,
        commandHistory: [...state.commandHistory, trimmed],
        penalties: nextPenalties,
        actionLog: nextActionLog,
        progressByTicketId: nextProgressById,
        diagnosedBeforeRemediation: nextDiagnosed,
        remediatedWithoutDiagnosis: nextRemediatedWithoutDiag,
        lastFeedback: nextFeedback,
      });
    },

    clearTerminal: () => {
      set({ terminalHistory: [] });
    },

    askChatQuestion: (questionId: string) => {
      const state = get();
      const ticket = state.tickets.find((item) => item.id === state.activeTicketId);
      if (!ticket) {
        return;
      }

      if (state.askedQuestionIds.includes(questionId)) {
        return;
      }

      const option = ticket.chatOptions.find((item) => item.id === questionId);
      if (!option) {
        return;
      }

      if (option.requiresAskedIds && option.requiresAskedIds.length > 0) {
        const prerequisitesMet = option.requiresAskedIds.every((reqId) =>
          state.askedQuestionIds.includes(reqId)
        );
        if (!prerequisitesMet) {
          return;
        }
      }

      const timestamp = nowTimestamp();
      const technicianMsg: ChatMessage = {
        id: createId('chat-tech'),
        sender: 'technician',
        text: option.question,
        timestamp,
      };

      const userMsg: ChatMessage = {
        id: createId('chat-ans'),
        sender: 'user',
        text: option.answer,
        timestamp,
        clueTag: option.clueTag,
      };

      const nextClues =
        option.clueTag && !state.discoveredClues.includes(option.clueTag)
          ? [...state.discoveredClues, option.clueTag]
          : state.discoveredClues;

      const nextActionLog: ActionLogEntry[] = [
        ...state.actionLog,
        {
          id: createId('log-chat'),
          timestamp,
          module: 'chat',
          kind: 'diagnostic',
          action: 'Pregunta de descarte',
          detail: option.question,
          scoreDelta: 0,
        },
      ];

      set({
        chatMessages: [...state.chatMessages, technicianMsg, userMsg],
        askedQuestionIds: [...state.askedQuestionIds, questionId],
        discoveredClues: nextClues,
        actionLog: nextActionLog,
        diagnosedBeforeRemediation: true,
      });
    },

    revealNextHint: () => {
      const state = get();
      const ticket = state.tickets.find((item) => item.id === state.activeTicketId);
      if (!ticket) {
        return;
      }

      if (state.hintsRevealed >= ticket.hints.length) {
        return;
      }

      const hintText = ticket.hints[state.hintsRevealed];
      const nextHintsRevealed = state.hintsRevealed + 1;

      set({
        hintsRevealed: nextHintsRevealed,
        actionLog: [
          ...state.actionLog,
          {
            id: createId('log-hint'),
            timestamp: nowTimestamp(),
            module: 'ticket',
            kind: 'system',
            action: `Pista #${nextHintsRevealed} revelada`,
            detail: hintText,
            scoreDelta: -5,
          },
        ],
      });
    },

    verifyAndCloseTicket: () => {
      const state = get();
      const ticket = state.tickets.find((item) => item.id === state.activeTicketId);
      if (!ticket || !state.machineState) {
        return null;
      }

      const stepsTaken = countDiagnosticSteps(state.actionLog);
      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - state.ticketStartedAt) / 1000)
      );

      const evaluation = evaluateTicket(
        ticket,
        state.machineState,
        stepsTaken,
        state.hintsRevealed,
        state.penalties,
        {
          elapsedSeconds,
          diagnosticBeforeFix: !state.remediatedWithoutDiagnosis,
        }
      );

      const prevProgress = state.progressByTicketId[ticket.id] ?? {
        status: 'abierto' as const,
        bestScore: null,
        attempts: 0,
      };

      const updatedProgress: TicketProgress = {
        status: evaluation.resolved
          ? 'resuelto'
          : prevProgress.status === 'resuelto'
            ? 'resuelto'
            : 'en_progreso',
        bestScore: evaluation.resolved
          ? prevProgress.bestScore === null
            ? evaluation.score
            : Math.max(prevProgress.bestScore, evaluation.score)
          : prevProgress.bestScore,
        attempts: prevProgress.attempts + 1,
        resolvedAt: evaluation.resolved
          ? new Date().toISOString()
          : prevProgress.resolvedAt,
        bestTimeSeconds: evaluation.resolved
          ? prevProgress.bestTimeSeconds === undefined
            ? evaluation.elapsedSeconds
            : Math.min(prevProgress.bestTimeSeconds, evaluation.elapsedSeconds)
          : prevProgress.bestTimeSeconds,
        lastEfficiencyRate: evaluation.resolved
          ? evaluation.efficiencyRate
          : prevProgress.lastEfficiencyRate,
        withinSla: evaluation.resolved
          ? evaluation.withinSla
          : prevProgress.withinSla,
        bestGrade: evaluation.resolved
          ? pickBetterGrade(prevProgress.bestGrade, evaluation.grade)
          : prevProgress.bestGrade,
      };

      const nextProgressById: Record<string, TicketProgress> = {
        ...state.progressByTicketId,
        [ticket.id]: updatedProgress,
      };
      saveProgressToStorage(nextProgressById);

      const nextActionLog: ActionLogEntry[] = [
        ...state.actionLog,
        {
          id: createId('log-eval'),
          timestamp: nowTimestamp(),
          module: 'ticket',
          kind: 'system',
          action: evaluation.resolved
            ? 'Ticket resuelto y cerrado'
            : 'Verificación incompleta',
          detail: evaluation.resolved
            ? `Resolución verificada con ${evaluation.score}/${evaluation.maxScore} pts (Grado ${evaluation.grade} · Eficiencia ${evaluation.efficiencyRate}%).`
            : `Faltan condiciones por cumplir (${evaluation.conditionsStatus.filter((c) => c.met).length}/${evaluation.conditionsStatus.length}).`,
          scoreDelta: 0,
        },
      ];

      set({
        evaluation,
        progressByTicketId: nextProgressById,
        actionLog: nextActionLog,
      });

      return evaluation;
    },

    dismissEvaluation: () => {
      set({ evaluation: null });
    },

    // --- Actions — Fase 2 ---
    dismissFeedback: () => {
      set({ lastFeedback: null });
    },

    performHardwareAction: (action: HardwareAction) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = executeHardwareAction(state.machineState, action);
      commitToolResult('hardware', result, true);
    },

    updateBiosBootOrder: (newOrder: string[]) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = applyBiosBootOrder(state.machineState, newOrder);
      commitToolResult('bios', result, false);
    },

    saveBiosAndReboot: () => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = applyBiosSaveAndReboot(state.machineState);
      commitToolResult('bios', result, true);
    },

    controlWindowsService: (
      serviceName: string,
      action: 'start' | 'stop' | 'restart'
    ) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = applyServiceControl(state.machineState, serviceName, action);
      commitToolResult('panel', result, true);
    },

    updateNetworkAdapterConfig: (config: NetworkAdapterConfigInput) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = applyNetworkAdapterConfig(state.machineState, config);
      commitToolResult('panel', result, true);
    },

    toggleVpnConnection: (connect: boolean) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = applyVpnToggle(state.machineState, connect);
      commitToolResult('panel', result, true);
    },

    updatePrinterConfig: (
      action: 'clear_queue' | 'toggle_offline' | 'update_port_ip',
      payload?: string
    ) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = applyPrinterConfig(state.machineState, action, payload);
      commitToolResult('panel', result, true);
    },

    controlDeviceManager: (
      deviceId: string,
      action: 'enable' | 'disable' | 'reinstall_driver'
    ) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = applyDeviceManagerAction(state.machineState, deviceId, action);
      commitToolResult('panel', result, true);
    },

    // --- Actions — Fase 3 ---
    setMetricsOpen: (open: boolean) => {
      set({ metricsOpen: open });
    },

    performAdAction: (action: AdAction) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = executeAdAction(state.machineState, action);
      commitToolResult('ad', result, result.kind !== 'diagnostic');
    },

    performM365Action: (action: M365Action) => {
      const state = get();
      if (!state.machineState) {
        return;
      }
      const result = executeM365Action(state.machineState, action);
      commitToolResult('m365', result, result.kind !== 'diagnostic');
    },
  };
});
