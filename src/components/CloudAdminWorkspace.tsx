import { useMemo, useState } from 'react';
import { Cloud, Server } from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import { ActiveDirectoryView } from './ActiveDirectoryView';
import { M365AdminView } from './M365AdminView';

type AdminSubTab = 'ad' | 'm365';

export function CloudAdminWorkspace() {
  const activeDirectory = useSimulatorStore((s) => s.machineState?.activeDirectory);
  const m365 = useSimulatorStore((s) => s.machineState?.m365);

  const [subTab, setSubTab] = useState<AdminSubTab>('ad');

  const adAlertsCount = useMemo(() => {
    if (!activeDirectory) return 0;
    return activeDirectory.users.filter(
      (u) =>
        u.lockedOut ||
        u.passwordExpired ||
        u.accountExpired ||
        u.status === 'bloqueado' ||
        u.status === 'expirado',
    ).length;
  }, [activeDirectory]);

  const m365AlertsCount = useMemo(() => {
    if (!m365) return 0;
    let count = 0;
    for (const u of m365.users) {
      const quotaPct =
        u.mailboxQuotaGb > 0 ? (u.mailboxUsedGb / u.mailboxQuotaGb) * 100 : 0;
      const hasAlert =
        u.signInBlocked ||
        u.mfaStatus === 'bloqueado' ||
        u.mfaStatus === 'requiere_registro' ||
        Boolean(u.credentialLoopDetected) ||
        quotaPct >= 90;
      if (hasAlert) count += 1;
    }
    return count;
  }, [m365]);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#f8fafc]">
      {/* Sub-navegación corporativa clara */}
      <div className="px-4 pt-1.5 pb-0 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0 select-none">
        <div
          role="tablist"
          aria-label="Consolas de Identidad y Nube"
          className="inline-flex items-center gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'ad'}
            onClick={() => setSubTab('ad')}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-t-md border-b-2 text-xs font-medium transition-colors cursor-pointer ${
              subTab === 'ad'
                ? 'border-blue-600 text-blue-600 bg-blue-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Server
              className={`w-3.5 h-3.5 ${
                subTab === 'ad' ? 'text-blue-600' : 'text-slate-400'
              }`}
            />
            <span>Active Directory (ADUC)</span>
            {adAlertsCount > 0 && (
              <span
                className="font-terminal text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200"
                title="Cuentas con avisos en Active Directory"
              >
                {adAlertsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'm365'}
            onClick={() => setSubTab('m365')}
            className={`inline-flex items-center gap-2 px-3 py-2 rounded-t-md border-b-2 text-xs font-medium transition-colors cursor-pointer ${
              subTab === 'm365'
                ? 'border-blue-600 text-blue-600 bg-blue-50/40'
                : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Cloud
              className={`w-3.5 h-3.5 ${
                subTab === 'm365' ? 'text-blue-600' : 'text-slate-400'
              }`}
            />
            <span>Microsoft 365 Admin Center</span>
            {m365AlertsCount > 0 && (
              <span
                className="font-terminal text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200"
                title="Cuentas con avisos en Microsoft 365"
              >
                {m365AlertsCount}
              </span>
            )}
          </button>
        </div>

        <span className="hidden md:inline font-terminal text-[11px] text-slate-500 pb-1.5">
          {subTab === 'ad'
            ? activeDirectory?.domainName ?? 'ADUC Local'
            : m365?.tenantName ?? 'Entra ID / M365'}
        </span>
      </div>

      {/* Consola activa */}
      {subTab === 'ad' ? <ActiveDirectoryView /> : <M365AdminView />}
    </div>
  );
}
