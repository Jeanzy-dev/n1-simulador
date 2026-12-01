import { useEffect, useRef } from 'react';
import {
  Building2,
  CheckCircle2,
  HelpCircle,
  Lock,
  MapPin,
  Phone,
  Send,
  Sparkles,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { ChatQuestionOption } from '../types/simulator';

type QuestionCategory = NonNullable<ChatQuestionOption['category']>;

const QUESTION_CATEGORY_META: Record<
  QuestionCategory,
  { label: string; className: string }
> = {
  alcance: {
    label: 'Alcance',
    className: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  entorno: {
    label: 'Entorno',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  cambios: {
    label: 'Cambios',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  sintoma: {
    label: 'Síntoma',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export function UserChatPanel() {
  const tickets = useSimulatorStore((s) => s.tickets);
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const chatMessages = useSimulatorStore((s) => s.chatMessages);
  const askedQuestionIds = useSimulatorStore((s) => s.askedQuestionIds);
  const askChatQuestion = useSimulatorStore((s) => s.askChatQuestion);

  const bottomRef = useRef<HTMLDivElement>(null);

  const activeTicket = tickets.find((t) => t.id === activeTicketId) ?? null;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [chatMessages.length]);

  if (!activeTicket) return null;

  const { requester, chatOptions } = activeTicket;

  const isUnlocked = (opt: ChatQuestionOption) => {
    if (!opt.requiresAskedIds || opt.requiresAskedIds.length === 0) return true;
    return opt.requiresAskedIds.every((id) => askedQuestionIds.includes(id));
  };

  const pendingOptions = chatOptions.filter(
    (opt) => !askedQuestionIds.includes(opt.id) && isUnlocked(opt),
  );
  const lockedCount = chatOptions.filter(
    (opt) => !askedQuestionIds.includes(opt.id) && !isUnlocked(opt),
  ).length;
  const askedCount = chatOptions.filter((opt) =>
    askedQuestionIds.includes(opt.id),
  ).length;

  return (
    <section className="flex-1 flex flex-col min-h-0 bg-slate-50">
      {/* Cabecera del solicitante */}
      <div className="bg-white border-b border-slate-200 px-5 py-3 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="relative shrink-0">
            <div className="w-10 h-10 rounded-full bg-blue-100 border border-blue-200 flex items-center justify-center text-sm font-semibold text-blue-700">
              {requester.avatarInitials}
            </div>
            <span
              className="w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white absolute bottom-0 right-0"
              title="Usuario en línea"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                {requester.name}
              </h2>
              <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 truncate">
                {requester.role}
              </span>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600 mt-0.5 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <Building2 className="w-3 h-3 text-slate-400" />
                {requester.department}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-slate-400" />
                {requester.location}
              </span>
              {requester.extension && (
                <span className="inline-flex items-center gap-1 font-terminal text-[11px]">
                  <Phone className="w-3 h-3 text-slate-400" />
                  Ext. {requester.extension}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Banner guía de entrevista N1 si aún no se han hecho preguntas */}
      {askedQuestionIds.length === 0 && (
        <div className="bg-blue-50/70 border-b border-blue-200 px-5 py-2.5 flex items-start gap-2.5 shrink-0">
          <Sparkles className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-700 leading-relaxed">
            <strong className="text-blue-800">Buena práctica N1:</strong>{' '}
            Entrevista primero al usuario con preguntas de alcance, cambios
            recientes y síntomas antes de intervenir el equipo. Sus respuestas
            acotan el diagnóstico y desbloquean pistas clave.
          </p>
        </div>
      )}

      {/* Hilo de conversación */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5 bg-slate-50">
        {chatMessages.map((msg) => {
          if (msg.sender === 'system') {
            return (
              <div key={msg.id} className="flex justify-center">
                <div className="text-[11px] text-slate-600 bg-slate-100 border border-slate-200 rounded-full px-3 py-1">
                  {msg.text}
                </div>
              </div>
            );
          }

          const isTech = msg.sender === 'technician';

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isTech ? 'items-end' : 'items-start'}`}
            >
              <div className="flex items-center gap-2 mb-1 px-1">
                <span className="text-[11px] font-medium text-slate-600">
                  {isTech ? 'Tú (Soporte N1)' : requester.name}
                </span>
                <span className="text-[10px] font-terminal text-slate-400">
                  {msg.timestamp}
                </span>
              </div>

              <div
                className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed border shadow-xs ${
                  isTech
                    ? 'bg-blue-600 border-blue-600 text-white rounded-tr-sm'
                    : 'bg-white border-slate-200 text-slate-900 rounded-tl-sm'
                }`}
              >
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.clueTag && (
                  <div
                    className={`mt-2 pt-2 border-t flex items-center gap-1.5 ${
                      isTech ? 'border-blue-500/50' : 'border-slate-200'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                      <Sparkles className="w-3 h-3" />
                      Pista descubierta: {msg.clueTag}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Panel inferior: Preguntas de descarte sugeridas */}
      <div className="border-t border-slate-200 bg-white p-4 shrink-0 max-h-[44%] overflow-y-auto">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-blue-600" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
              Preguntas de descarte sugeridas
            </h3>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <span className="font-terminal font-medium text-blue-700">
              {pendingOptions.length} disponibles
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-terminal text-slate-500">
              {askedCount}/{chatOptions.length} realizadas
            </span>
          </div>
        </div>

        {pendingOptions.length > 0 ? (
          <div className="grid grid-cols-1 gap-2">
            {pendingOptions.map((opt) => {
              const catMeta = opt.category
                ? QUESTION_CATEGORY_META[opt.category]
                : null;

              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => askChatQuestion(opt.id)}
                  className="group w-full text-left flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-white hover:bg-blue-50/60 border border-slate-200 hover:border-blue-300 shadow-2xs transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {catMeta && (
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded border shrink-0 ${catMeta.className}`}
                      >
                        {catMeta.label}
                      </span>
                    )}
                    <span className="text-xs text-slate-800 group-hover:text-slate-900 leading-snug">
                      {opt.question}
                    </span>
                  </div>
                  <Send className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 shrink-0 transition-colors" />
                </button>
              );
            })}
          </div>
        ) : (
          <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Has realizado todas las preguntas de descarte disponibles para este
              incidente. Revisa las pistas descubiertas en la bitácora o continúa
              el diagnóstico en la terminal.
            </span>
          </div>
        )}

        {lockedCount > 0 && (
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Lock className="w-3 h-3" />
            <span>
              {lockedCount}{' '}
              {lockedCount === 1
                ? 'pregunta de seguimiento se desbloqueará'
                : 'preguntas de seguimiento se desbloquearán'}{' '}
              al investigar más con el usuario.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
