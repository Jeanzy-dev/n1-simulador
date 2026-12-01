import {
  Cpu,
  MessageSquare,
  Server,
  Shield,
  SlidersHorizontal,
  Terminal,
  Wrench,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';

const ADMIN_FEATURES = [
  'Desbloqueo de cuentas de dominio, restablecimiento de contraseñas y revisión de expiración en Active Directory.',
  'Asignación de licencias Microsoft 365, gestión de buzones Exchange y pertenencia a grupos de seguridad.',
  'Diagnóstico de bloqueos por MFA, políticas de acceso condicional y sincronización híbrida Entra ID.',
];

export function PhasePlaceholderView() {
  const machineState = useSimulatorStore((s) => s.machineState);
  const setActiveTab = useSimulatorStore((s) => s.setActiveTab);

  return (
    <section className="flex-1 overflow-y-auto bg-[#f8fafc] text-slate-900 p-6">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-6 space-y-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border bg-blue-50 text-blue-700 border-blue-200">
                <Wrench className="w-3 h-3" />
                Fase 3 · Identidad y Cloud Corporativo
              </span>
              <h2 className="text-lg font-semibold text-slate-900">
                Consola Active Directory y Microsoft 365
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed max-w-xl">
                Herramientas administrativas de identidad corporativa,
                desbloqueo de cuentas de dominio, permisos y licenciamiento en
                la nube.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Capacidades planificadas en Fase 3
            </h3>
            <ul className="space-y-2">
              {ADMIN_FEATURES.map((feat, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex items-center gap-2 flex-wrap pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('terminal')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              Terminal CMD / PS
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('hardware')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
            >
              <Cpu className="w-3.5 h-3.5" />
              Banco Hardware
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('panel')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Panel y Servicios
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Chat de Usuario
            </button>
          </div>
        </div>

        {machineState && (
          <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <Server className="w-4 h-4 text-blue-600" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                  Identidad Local Detectada (Solo lectura)
                </h3>
              </div>
              <span className="text-[11px] font-terminal text-slate-500">
                {machineState.network.hostname}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                <span className="text-[11px] text-slate-500">
                  Dominio Corporativo
                </span>
                <p className="font-terminal text-xs font-semibold text-slate-900">
                  {machineState.os.domain}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                <span className="text-[11px] text-slate-500">
                  Cuenta en sesión local
                </span>
                <p className="font-terminal text-xs font-semibold text-blue-700">
                  {machineState.os.loggedUser}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
