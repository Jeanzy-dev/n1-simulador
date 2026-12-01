import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  AtSign,
  CheckCircle2,
  Cloud,
  KeyRound,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { M365UserRecord } from '../types/simulator';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'M3';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const MFA_STATUS_META: Record<
  M365UserRecord['mfaStatus'],
  { label: string; className: string }
> = {
  activo: {
    label: 'Activo',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  requiere_registro: {
    label: 'Requiere registro',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  bloqueado: {
    label: 'Bloqueado',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  deshabilitado: {
    label: 'Deshabilitado',
    className: 'bg-slate-100 text-slate-600 border-slate-300',
  },
};

export function M365AdminView() {
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const m365 = useSimulatorStore((s) => s.machineState?.m365);
  const performM365Action = useSimulatorStore((s) => s.performM365Action);

  const [search, setSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [inspectedUserKeys, setInspectedUserKeys] = useState<Record<string, boolean>>({});
  const [aliasInput, setAliasInput] = useState('');

  useEffect(() => {
    setSearch('');
    setSelectedUserId(null);
    setAliasInput('');
  }, [activeTicketId]);

  const users = m365?.users ?? [];

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.upn.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q),
    );
  }, [users, search]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  const handleSelectUser = (user: M365UserRecord) => {
    setSelectedUserId(user.id);
    setAliasInput('');
    const inspectionKey = `${activeTicketId ?? 'none'}:${user.id}`;
    if (!inspectedUserKeys[inspectionKey]) {
      setInspectedUserKeys((prev) => ({ ...prev, [inspectionKey]: true }));
      performM365Action({ type: 'inspect_user', userId: user.id });
    }
  };

  const handleAddAlias = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    const cleaned = aliasInput.trim().toLowerCase();
    if (!cleaned) return;
    performM365Action({ type: 'add_alias', userId: selectedUser.id, alias: cleaned });
    setAliasInput('');
  };

  if (!m365) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-[#f8fafc]">
        <div className="max-w-md w-full rounded-xl bg-white border border-slate-200 shadow-sm p-6 text-center space-y-2.5">
          <Cloud className="w-7 h-7 text-slate-400 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-900">
            Tenant Microsoft 365 no disponible
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Este escenario no tiene configurado un tenant de Microsoft 365 / Entra ID.
          </p>
        </div>
      </div>
    );
  }

  const mailboxPercent = selectedUser
    ? Math.min(
        100,
        selectedUser.mailboxQuotaGb > 0
          ? Math.round((selectedUser.mailboxUsedGb / selectedUser.mailboxQuotaGb) * 100)
          : 0,
      )
    : 0;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#f8fafc] text-slate-900">
      {/* Barra superior: Tenant y Estado de Licencias */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white shadow-sm space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Microsoft 365 &amp; Entra ID Admin Center
                </h2>
                <span className="font-terminal text-[11px] px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 truncate">
                  {m365.tenantName}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Estado de licencias del tenant, identidad Entra ID, MFA y Exchange Online
              </p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-slate-700">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-terminal font-medium">{m365.users.length}</span>
            <span className="text-slate-500">usuarios cloud</span>
          </span>
        </div>

        {/* Estado de Licencias del Tenant */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
          {m365.availableLicenses.map((sku) => {
            const available = Math.max(0, sku.total - sku.assigned);
            const usagePct =
              sku.total > 0 ? Math.min(100, Math.round((sku.assigned / sku.total) * 100)) : 0;
            const barClass =
              available === 0
                ? 'bg-rose-500'
                : usagePct >= 85
                  ? 'bg-amber-500'
                  : 'bg-blue-600';

            return (
              <div
                key={sku.sku}
                className="rounded-lg bg-white border border-slate-200 shadow-xs px-3 py-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-900 truncate">
                    {sku.name}
                  </span>
                  <span className="font-terminal text-[11px] text-slate-700 shrink-0">
                    {sku.assigned} / {sku.total}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${barClass}`}
                    style={{ width: `${usagePct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-terminal text-slate-500">{sku.sku}</span>
                  <span
                    className={
                      available === 0
                        ? 'text-rose-600 font-medium'
                        : 'text-emerald-700 font-medium'
                    }
                  >
                    {available === 0 ? 'Sin cupos' : `${available} disponibles`}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Layout de 2 paneles */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Panel izquierdo: buscador + lista de usuarios */}
        <div className="w-full lg:w-80 xl:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col min-h-0 max-h-60 lg:max-h-none shrink-0">
          <div className="p-3 border-b border-slate-200 bg-slate-50/50">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar usuario, UPN o área..."
                className="w-full pl-8 pr-8 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none transition-colors"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80">
            {filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No se encontraron usuarios en el tenant.
              </div>
            ) : (
              filteredUsers.map((user) => {
                const isSelected = user.id === selectedUserId;
                const quotaPct =
                  user.mailboxQuotaGb > 0
                    ? Math.round((user.mailboxUsedGb / user.mailboxQuotaGb) * 100)
                    : 0;
                const hasAlert =
                  user.signInBlocked ||
                  user.mfaStatus === 'bloqueado' ||
                  user.mfaStatus === 'requiere_registro' ||
                  user.credentialLoopDetected ||
                  quotaPct >= 90;

                return (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => handleSelectUser(user)}
                    className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer flex items-start gap-3 ${
                      isSelected
                        ? 'bg-blue-50/70 border-l-2 border-l-blue-600 ring-1 ring-inset ring-blue-300'
                        : 'hover:bg-slate-50 border-l-2 border-l-transparent'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-semibold border shrink-0 ${
                        hasAlert
                          ? 'bg-amber-50 border-amber-200 text-amber-700'
                          : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {getInitials(user.displayName)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {user.displayName}
                        </span>
                        <span className="font-terminal text-[10px] text-slate-500 shrink-0">
                          {user.licenses.length} lic.
                        </span>
                      </div>
                      <p className="font-terminal text-[11px] text-slate-500 truncate">
                        {user.upn}
                      </p>
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {user.signInBlocked && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                            Bloqueado
                          </span>
                        )}
                        {(user.mfaStatus === 'bloqueado' ||
                          user.mfaStatus === 'requiere_registro') && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            MFA: {MFA_STATUS_META[user.mfaStatus].label}
                          </span>
                        )}
                        {user.credentialLoopDetected && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                            Bucle sesión
                          </span>
                        )}
                        {quotaPct >= 90 && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                            Buzón {quotaPct}%
                          </span>
                        )}
                        {!hasAlert && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Operativo
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Panel derecho: 3 tarjetas de administración */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-5 bg-[#f8fafc]">
          {!selectedUser ? (
            <div className="h-full min-h-[260px] flex items-center justify-center">
              <div className="max-w-sm text-center space-y-2.5 p-6 rounded-xl bg-white border border-slate-200 shadow-sm">
                <Cloud className="w-7 h-7 text-slate-400 mx-auto" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                  Inspector de Usuario Cloud
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Selecciona un usuario en el panel izquierdo para gestionar su identidad Entra ID, MFA, licencias M365 y buzón de Exchange Online.
                </p>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl space-y-4">
              {/* Cabecera del usuario seleccionado */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-sm font-bold text-blue-700 shrink-0">
                    {getInitials(selectedUser.displayName)}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">
                      {selectedUser.displayName}
                    </h3>
                    <p className="font-terminal text-xs text-slate-500 truncate">
                      {selectedUser.upn} · {selectedUser.department}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tarjeta 1: Identidad, Inicio de Sesión y MFA (Entra ID) */}
              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3.5">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-blue-600" />
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                    Identidad, Inicio de Sesión y MFA (Entra ID)
                  </h4>
                </div>

                {/* Estado de inicio de sesión */}
                <div
                  className={`rounded-lg border p-3 flex flex-wrap items-center justify-between gap-3 ${
                    selectedUser.signInBlocked
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="space-y-0.5">
                    <span
                      className={`text-[11px] block ${
                        selectedUser.signInBlocked ? 'text-rose-700' : 'text-slate-500'
                      }`}
                    >
                      Estado de inicio de sesión
                    </span>
                    <div className="flex items-center gap-2">
                      {selectedUser.signInBlocked ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-800">
                          <ShieldBan className="w-3.5 h-3.5 text-rose-600" />
                          Bloqueado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          Permitido
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      performM365Action({
                        type: 'toggle_signin_block',
                        userId: selectedUser.id,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedUser.signInBlocked
                        ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-xs'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-xs'
                    }`}
                  >
                    {selectedUser.signInBlocked
                      ? 'Permitir inicio de sesión'
                      : 'Bloquear inicio de sesión'}
                  </button>
                </div>

                {/* Bloque MFA */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-slate-900">
                        Autenticación Multifactor (MFA)
                      </span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded border ${MFA_STATUS_META[selectedUser.mfaStatus].className}`}
                      >
                        {MFA_STATUS_META[selectedUser.mfaStatus].label}
                      </span>
                      {selectedUser.mfaResetDone && (
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                          Re-registro solicitado
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <Smartphone className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        Dispositivo registrado:{' '}
                        <span className="text-slate-900 font-terminal">
                          {selectedUser.mfaDevice ?? 'Ninguno'}
                        </span>
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      performM365Action({
                        type: 'reset_mfa',
                        userId: selectedUser.id,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white border border-blue-600 shadow-xs transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Restablecer MFA (Exigir nuevo registro)</span>
                  </button>
                </div>

                {/* Alerta de bucle de credenciales y revocación de sesiones */}
                {selectedUser.credentialLoopDetected && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-800">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="font-semibold text-amber-900">
                        Bucle de credenciales / tokens obsoletos detectado
                      </p>
                      <p className="text-[11px] text-amber-800/90">
                        El usuario presenta fallos repetitivos de renovación de token OAuth en sus aplicaciones de Microsoft 365.
                      </p>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2 text-[11px] text-slate-600">
                    {selectedUser.tokenRevoked ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700 font-medium">
                          Sesiones y tokens de actualización revocados recientemente.
                        </span>
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-3.5 h-3.5 text-slate-400" />
                        <span>Sesiones activas en caché de Entra ID.</span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      performM365Action({
                        type: 'revoke_sessions',
                        userId: selectedUser.id,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedUser.credentialLoopDetected
                        ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-xs'
                        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-xs'
                    }`}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Revocar sesiones y tokens activos</span>
                  </button>
                </div>
              </section>

              {/* Tarjeta 2: Licencias y Aplicaciones */}
              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                      Licencias y Aplicaciones
                    </h4>
                  </div>
                  <span className="font-terminal text-[11px] text-slate-500">
                    {selectedUser.licenses.length} asignadas
                  </span>
                </div>

                <div className="space-y-2">
                  {m365.availableLicenses.map((sku) => {
                    const isAssigned = selectedUser.licenses.includes(sku.sku);
                    const availableSeats = Math.max(0, sku.total - sku.assigned);
                    const canAssign = !isAssigned && availableSeats > 0;

                    return (
                      <div
                        key={sku.sku}
                        className={`rounded-lg border px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                          isAssigned
                            ? 'bg-blue-50/40 border-blue-200'
                            : 'bg-slate-50/70 border-slate-200'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-medium text-slate-900">
                              {sku.name}
                            </span>
                            {isAssigned && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                Asignada
                              </span>
                            )}
                          </div>
                          <p className="font-terminal text-[10px] text-slate-500 mt-0.5">
                            {sku.sku} · Cupos disponibles: {availableSeats} de {sku.total}
                          </p>
                        </div>

                        {isAssigned ? (
                          <button
                            type="button"
                            onClick={() =>
                              performM365Action({
                                type: 'remove_license',
                                userId: selectedUser.id,
                                sku: sku.sku,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
                          >
                            Quitar
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAssign}
                            onClick={() =>
                              performM365Action({
                                type: 'assign_license',
                                userId: selectedUser.id,
                                sku: sku.sku,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            {availableSeats > 0 ? 'Asignar' : 'Sin cupos'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Tarjeta 3: Correo Exchange, Cuota y Buzones Compartidos */}
              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-blue-600" />
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                    Correo Exchange, Cuota y Buzones Compartidos
                  </h4>
                </div>

                {/* Cuota de buzón y archivo en línea */}
                <div className="rounded-lg bg-white border border-slate-200 p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-900">
                      Uso de almacenamiento del buzón
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`font-terminal text-xs font-semibold ${
                          mailboxPercent >= 90
                            ? 'text-rose-700'
                            : mailboxPercent >= 75
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {selectedUser.mailboxUsedGb} / {selectedUser.mailboxQuotaGb} GB ({mailboxPercent}%)
                      </span>
                      <span
                        className={`text-[10px] font-medium px-2 py-0.5 rounded border ${
                          selectedUser.archiveEnabled
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {selectedUser.archiveEnabled
                          ? 'Archivo en línea activo'
                          : 'Archivo inactivo'}
                      </span>
                    </div>
                  </div>

                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        mailboxPercent >= 90
                          ? 'bg-rose-500'
                          : mailboxPercent >= 75
                            ? 'bg-amber-500'
                            : 'bg-blue-600'
                      }`}
                      style={{ width: `${mailboxPercent}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span
                      className={`text-[11px] ${
                        mailboxPercent >= 90 ? 'text-rose-700 font-medium' : 'text-slate-600'
                      }`}
                    >
                      {mailboxPercent >= 90
                        ? 'Alerta: el buzón alcanzó el umbral crítico y puede rechazar correos.'
                        : 'Espacio operativo dentro de los límites configurados.'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        performM365Action({
                          type: 'enable_archive_cleanup',
                          userId: selectedUser.id,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        mailboxPercent >= 90 || !selectedUser.archiveEnabled
                          ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-xs'
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-xs'
                      }`}
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Habilitar Archivo en Línea y Liberar Cuota</span>
                    </button>
                  </div>
                </div>

                {/* Alias de correo */}
                <div className="space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-900">
                    <AtSign className="w-3.5 h-3.5 text-slate-500" />
                    <span>Alias de correo electrónico</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {selectedUser.aliases.length === 0 ? (
                      <span className="text-[11px] text-slate-500">
                        Sin alias secundarios configurados.
                      </span>
                    ) : (
                      selectedUser.aliases.map((alias) => (
                        <span
                          key={alias}
                          className="font-terminal text-[11px] px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800"
                        >
                          {alias}
                        </span>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleAddAlias} className="flex flex-wrap items-center gap-2">
                    <input
                      type="email"
                      value={aliasInput}
                      onChange={(e) => setAliasInput(e.target.value)}
                      placeholder="nuevo.alias@empresa.com"
                      className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-terminal text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!aliasInput.trim()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar alias</span>
                    </button>
                  </form>
                </div>

                {/* Buzones compartidos */}
                <div className="pt-3 border-t border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-900">
                      Buzones Compartidos del Tenant
                    </span>
                    <span className="font-terminal text-[11px] text-slate-500">
                      {m365.sharedMailboxes.length} disponibles
                    </span>
                  </div>

                  {m365.sharedMailboxes.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      No existen buzones compartidos configurados en este tenant.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {m365.sharedMailboxes.map((mailbox) => {
                        const hasAccess =
                          selectedUser.sharedMailboxes.includes(mailbox.address) ||
                          mailbox.members.includes(selectedUser.upn);

                        return (
                          <div
                            key={mailbox.address}
                            className={`rounded-lg border px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                              hasAccess
                                ? 'bg-emerald-50/40 border-emerald-200'
                                : 'bg-slate-50/70 border-slate-200'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-medium text-slate-900">
                                  {mailbox.displayName}
                                </span>
                                {hasAccess && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Con acceso
                                  </span>
                                )}
                              </div>
                              <p className="font-terminal text-[10px] text-slate-500 mt-0.5">
                                {mailbox.address} · {mailbox.members.length} miembros
                              </p>
                            </div>

                            {hasAccess ? (
                              <button
                                type="button"
                                onClick={() =>
                                  performM365Action({
                                    type: 'revoke_shared_mailbox',
                                    userId: selectedUser.id,
                                    mailboxAddress: mailbox.address,
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
                              >
                                Revocar acceso
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  performM365Action({
                                    type: 'grant_shared_mailbox',
                                    userId: selectedUser.id,
                                    mailboxAddress: mailbox.address,
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                              >
                                Conceder acceso
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
