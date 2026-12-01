import type {
  EfficiencyGrade,
  MachineState,
  ResolutionCondition,
  TicketEvaluation,
  TicketScenario,
} from '../types/simulator';

const MAX_SCORE = 100;
const HINT_PENALTY_POINTS = 5;
const EXTRA_STEP_MARGIN = 2;
const EXTRA_STEP_PENALTY_POINTS = 2;
const SLA_EXCEEDED_PENALTY_POINTS = 10;
const NO_DIAGNOSIS_PENALTY_POINTS = 15;
const MAX_PARTIAL_SCORE = 50;

export interface EvaluationContext {
  elapsedSeconds?: number;
  diagnosticBeforeFix?: boolean;
}

/**
 * Accede de forma segura a una propiedad anidada mediante ruta dot-notation,
 * incluyendo índices numéricos de arrays (por ejemplo: "network.dnsWorking",
 * "os.services.spooler" o "power.biosBootOrder.0").
 */
export function getValueByPath(obj: unknown, path: string): unknown {
  if (!path || obj === null || obj === undefined) {
    return undefined;
  }

  const segments = path.split('.').filter((segment) => segment.length > 0);
  if (segments.length === 0) {
    return undefined;
  }

  let current: unknown = obj;

  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }

    if (Array.isArray(current)) {
      if (!/^\d+$/.test(segment)) {
        return undefined;
      }
      const index = Number(segment);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) {
        return undefined;
      }
      current = current[index];
      continue;
    }

    const record = current as Record<string, unknown>;
    if (!(segment in record)) {
      return undefined;
    }

    current = record[segment];
  }

  return current;
}

/**
 * Evalúa una única condición de resolución contra el estado actual de la máquina.
 */
export function evaluateCondition(
  state: MachineState,
  condition: ResolutionCondition
): boolean {
  const actual = getValueByPath(state, condition.path);

  switch (condition.operator) {
    case 'equals':
      return actual === condition.value;

    case 'not_equals':
      return actual !== condition.value;

    case 'starts_with':
      return (
        typeof actual === 'string' &&
        typeof condition.value === 'string' &&
        actual.startsWith(condition.value)
      );

    case 'not_starts_with':
      return (
        typeof actual === 'string' &&
        typeof condition.value === 'string' &&
        !actual.startsWith(condition.value)
      );

    case 'truthy':
      return Boolean(actual);

    case 'falsy':
      return !Boolean(actual);

    case 'includes':
      if (Array.isArray(actual)) {
        return actual.includes(condition.value);
      }
      if (typeof actual === 'string' && typeof condition.value === 'string') {
        return actual.includes(condition.value);
      }
      return false;

    case 'not_includes':
      if (Array.isArray(actual)) {
        return !actual.includes(condition.value);
      }
      if (typeof actual === 'string' && typeof condition.value === 'string') {
        return !actual.includes(condition.value);
      }
      return false;

    default:
      return false;
  }
}

function computeEfficiencyGrade(
  resolved: boolean,
  score: number,
  withinSla: boolean,
  diagnosticBeforeFix: boolean
): EfficiencyGrade {
  if (resolved && score >= 95 && withinSla && diagnosticBeforeFix) {
    return 'S';
  }
  if (resolved && score >= 85) {
    return 'A';
  }
  if (resolved && score >= 70) {
    return 'B';
  }
  if (resolved && score >= 55) {
    return 'C';
  }
  return 'D';
}

/**
 * Evalúa el estado completo del ticket, calcula la puntuación sobre 100
 * aplicando penalizaciones por acciones destructivas, pistas reveladas,
 * exceso de pasos, SLA excedido y remediación sin diagnóstico previo.
 */
export function evaluateTicket(
  ticket: TicketScenario,
  state: MachineState,
  stepsTaken: number,
  hintsRevealed: number,
  penalties: Array<{ reason: string; points: number }>,
  context?: EvaluationContext
): TicketEvaluation {
  const conditionsStatus = ticket.resolutionConditions.map((condition) => ({
    description: condition.description,
    met: evaluateCondition(state, condition),
  }));

  const metCount = conditionsStatus.filter((item) => item.met).length;
  const totalConditions = conditionsStatus.length;
  const resolved = totalConditions > 0 && metCount === totalConditions;

  const elapsedSeconds = Math.max(0, Math.round(context?.elapsedSeconds ?? 0));
  const slaSeconds = Math.max(60, ticket.slaMinutes * 60);
  const withinSla = elapsedSeconds <= slaSeconds;
  const diagnosticBeforeFix = context?.diagnosticBeforeFix ?? true;

  const appliedPenalties: Array<{ reason: string; points: number }> = penalties.map(
    (penalty) => ({
      reason: penalty.reason,
      points: penalty.points,
    })
  );

  if (
    !diagnosticBeforeFix &&
    !appliedPenalties.some((penalty) => /sin diagn[oó]stico/i.test(penalty.reason))
  ) {
    appliedPenalties.push({
      reason:
        'Solución aplicada sin diagnóstico/descarte previo en chat, terminal o consola',
      points: NO_DIAGNOSIS_PENALTY_POINTS,
    });
  }

  if (hintsRevealed > 0) {
    appliedPenalties.push({
      reason: `Pistas de diagnóstico reveladas (${hintsRevealed} × -${HINT_PENALTY_POINTS} pts)`,
      points: hintsRevealed * HINT_PENALTY_POINTS,
    });
  }

  const allowedSteps = ticket.optimalSteps + EXTRA_STEP_MARGIN;
  if (stepsTaken > allowedSteps) {
    const extraSteps = stepsTaken - allowedSteps;
    appliedPenalties.push({
      reason: `Exceso de pasos sobre el óptimo (${extraSteps} pasos adicionales × -${EXTRA_STEP_PENALTY_POINTS} pts)`,
      points: extraSteps * EXTRA_STEP_PENALTY_POINTS,
    });
  }

  if (!withinSla) {
    appliedPenalties.push({
      reason: `SLA objetivo excedido (${ticket.slaMinutes} min · -${SLA_EXCEEDED_PENALTY_POINTS} pts)`,
      points: SLA_EXCEEDED_PENALTY_POINTS,
    });
  }

  const totalPenaltyPoints = appliedPenalties.reduce(
    (accumulator, item) => accumulator + item.points,
    0
  );

  let score = 0;
  if (resolved) {
    score = Math.max(0, Math.min(MAX_SCORE, MAX_SCORE - totalPenaltyPoints));
  } else if (totalConditions > 0 && metCount > 0) {
    const partialBase = Math.round((metCount / totalConditions) * MAX_PARTIAL_SCORE);
    score = Math.max(0, partialBase - totalPenaltyPoints);
  }

  const stepCompliance =
    stepsTaken <= allowedSteps
      ? 1
      : Math.max(0, allowedSteps / Math.max(1, stepsTaken));
  const processCompliance =
    (diagnosticBeforeFix ? 0.5 : 0) + (withinSla ? 0.5 : 0);
  const rawEfficiency =
    (score / MAX_SCORE) * 70 + stepCompliance * 20 + processCompliance * 10;

  const efficiencyRate = resolved
    ? Math.max(0, Math.min(100, Math.round(rawEfficiency)))
    : totalConditions > 0
      ? Math.max(
          0,
          Math.min(100, Math.round(rawEfficiency * (metCount / totalConditions)))
        )
      : 0;

  const grade = computeEfficiencyGrade(
    resolved,
    score,
    withinSla,
    diagnosticBeforeFix
  );

  return {
    resolved,
    score,
    maxScore: MAX_SCORE,
    stepsTaken,
    optimalSteps: ticket.optimalSteps,
    elapsedSeconds,
    slaSeconds,
    withinSla,
    diagnosticBeforeFix,
    efficiencyRate,
    grade,
    penalties: appliedPenalties,
    conditionsStatus,
    rootCauseTitle: ticket.rootCause.title,
    rootCauseExplanation: ticket.rootCause.explanation,
    recommendedFix: ticket.rootCause.recommendedFix,
  };
}
