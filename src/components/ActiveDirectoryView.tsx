import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  KeyRound,
  Lock,
  Plus,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCheck,
  UserMinus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { AdUserRecord } from '../types/simulator';

type AdStatusFilter = 'todos' | 'bloqueado' | 'expirado' | 'activo';

const PROTECTED_GROUP = 'Usuarios del dominio';

function getUserInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getUserStatusBadges(user: AdUserRecord): Array<{ label: string; className: string }> {
  const badges: Array<{ label: string; className: string }> = [];

  if (user.status === 'deshabilitado') {
    badges.push({
      label: 'Deshabilitado',
      className: 'bg-slate-100 text-slate-600 border-slate-300',
    });
  }
  if (user.lockedOut || user.status === 'bloqueado') {
    badges.push({
      label: 'Bloqueado',
      className: 'bg-rose-50 text-rose-700 border-rose-200',
    });
  }
  if (user.passwordExpired) {
    badges.push({
      label: 'Clave expirada',
      className: 'bg-amber-50 text-amber-700 border-amber-200',
    });
  }
  if (user.accountExpired) {
    badges.push({
      label: 'Cuenta expirada',
      className: 'bg-amber-50 text-amber-700 border-amber-200',
    });
  }
  if (badges.length === 0) {
    badges.push({
      label: 'Activo',
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    });
  }

  return badges;
}

export function ActiveDirectoryView() {
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const activeDirectory = useSimulatorStore((s) => s.machineState?.activeDirectory);
  const performAdAction = useSimulatorStore((s) => s.performAdAction);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AdStatusFilter>('todos');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [inspectedUserKeys, setInspectedUserKeys] = useState<Record<string, boolean>>({});
  const [forceChangeOnReset, setForceChangeOnReset] = useState(true);
  const [groupToAdd, setGroupToAdd] = useState('');

  // Reiniciar selección y filtros al cambiar de ticket
  useEffect(() => {
    setSearch('');
    setStatusFilter('todos');
    setSelectedUserId(null);
    setForceChangeOnReset(true);
    setGroupToAdd('');
  }, [activeTicketId]);

  const users = activeDirectory?.users ?? [];

  const summary = useMemo(() => {
    let lockedCount = 0;
    let expiredCount = 0;
    let disabledCount = 0;
    for (const user of users) {
      if (user.lockedOut || user.status === 'bloqueado') lockedCount += 1;
      if (user.passwordExpired || user.accountExpired || user.status === 'expirado') {
        expiredCount += 1;
      }
      if (user.status === 'deshabilitado') disabledCount += 1;
    }
    return { lockedCount, expiredCount, disabledCount };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'bloqueado' && !(u.lockedOut || u.status === 'bloqueado')) {
        return false;
      }
      if (
        statusFilter === 'expirado' &&
        !(u.passwordExpired || u.accountExpired || u.status === 'expirado')
      ) {
        return false;
      }
      if (
        statusFilter === 'activo' &&
        !(
          u.status === 'activo' &&
          !u.lockedOut &&
          !u.passwordExpired &&
          !u.accountExpired
        )
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.samAccountName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.ou.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  const availableGroupsForUser = useMemo(() => {
    if (!activeDirectory || !selectedUser) return [];
    return activeDirectory.availableGroups.filter(
      (g) => !selectedUser.groups.includes(g),
    );
  }, [activeDirectory, selectedUser]);

  useEffect(() => {
    if (availableGroupsForUser.length === 0) {
      setGroupToAdd('');
    } else if (!availableGroupsForUser.includes(groupToAdd)) {
      setGroupToAdd(availableGroupsForUser[0]);
    }
  }, [availableGroupsForUser, groupToAdd]);

  const handleSelectUser = (user: AdUserRecord) => {
    setSelectedUserId(user.id);
    const inspectionKey = `${activeTicketId ?? 'none'}:${user.id}`;
    if (!inspectedUserKeys[inspectionKey]) {
      setInspectedUserKeys((prev) => ({ ...prev, [inspectionKey]: true }));
      performAdAction({ type: 'inspect_user', userId: user.id });
    }
  };

  if (!activeDirectory) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 bg-[#f8fafc]">
        <div className="max-w-md w-full rounded-xl bg-white border border-slate-200 shadow-sm p-6 text-center space-y-2.5">
          <Server className="w-7 h-7 text-slate-400 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-900">
            Directorio Active Directory no disponible
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Este escenario no cuenta con un controlador de dominio ADUC enlazado.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#f8fafc] text-slate-900">
      {/* Cabecera de dominio + filtros */}
      <div className="px-4 py-3 border-b border-slate-200 bg-white space-y-3 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
              <Server className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                  Active Directory Users and Computers (ADUC)
                </h2>
                <span className="font-terminal text-[11px] px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 truncate">
                  {activeDirectory.domainName}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Administración de cuentas de dominio, desbloqueos, credenciales y pertenencia a grupos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-slate-700">
              <Users className="w-3.5 h-3.5 text-slate-400" />
              <span className="font-terminal font-medium">{users.length}</span>
              <span className="text-slate-500">cuentas</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border ${
                summary.lockedCount > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              <Lock className="w-3 h-3" />
              <span className="font-terminal font-medium">{summary.lockedCount}</span>
              <span>bloqueadas</span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border ${
                summary.expiredCount > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-700'
                  : 'bg-slate-50 border-slate-200 text-slate-500'
              }`}
            >
              <CalendarClock className="w-3 h-3" />
              <span className="font-terminal font-medium">{summary.expiredCount}</span>
              <span>expiradas</span>
            </span>
          </div>
        </div>

        {/* Buscador y filtros */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nombre, samAccountName, correo u OU..."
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

          <div className="inline-flex items-center gap-1.5">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'bloqueado', label: 'Bloqueado' },
                { id: 'expirado', label: 'Expirado' },
                { id: 'activo', label: 'Activo' },
              ] as const
            ).map((f) => {
              const active = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Layout de 2 paneles */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
        {/* Panel izquierdo: Lista de usuarios */}
        <div className="w-full lg:w-80 xl:w-96 border-b lg:border-b-0 lg:border-r border-slate-200 bg-white flex flex-col min-h-0 max-h-60 lg:max-h-none shrink-0">
          <div className="px-3.5 py-2 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between text-[11px] text-slate-500">
            <span>Objetos de usuario</span>
            <span className="font-terminal">{filteredUsers.length} visibles</span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80">
            {filteredUsers.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hay cuentas que coincidan con el filtro actual.
              </div>
            ) : (
              filteredUsers.map((user) => {
                const isSelected = user.id === selectedUserId;
                const badges = getUserStatusBadges(user);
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
                        user.lockedOut
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : user.passwordExpired || user.accountExpired
                            ? 'bg-amber-50 border-amber-200 text-amber-700'
                            : user.status === 'deshabilitado'
                              ? 'bg-slate-100 border-slate-300 text-slate-500'
                              : 'bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {getUserInitials(user.displayName)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate">
                          {user.displayName}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="font-terminal text-slate-700 truncate">
                          {user.samAccountName}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="truncate">{user.department}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {badges.map((b) => (
                          <span
                            key={b.label}
                            className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${b.className}`}
                          >
                            {b.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Panel derecho: Inspector y acciones */}
        <div className="flex-1 overflow-y-auto p-4 lg:p-5 bg-[#f8fafc]">
          {!selectedUser ? (
            <div className="h-full min-h-[260px] flex items-center justify-center">
              <div className="max-w-sm text-center space-y-2.5 p-6 rounded-xl bg-white border border-slate-200 shadow-sm">
                <Shield className="w-7 h-7 text-slate-400 mx-auto" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                  Inspector de objeto AD
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Selecciona un usuario en el panel izquierdo para consultar sus atributos de dominio, estado de bloqueo, credenciales y grupos de seguridad.
                </p>
              </div>
            </div>
          ) : (
            <div className="max-w-3xl space-y-4">
              {/* Tarjeta resumen del usuario */}
              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-sm font-bold text-blue-700 shrink-0">
                      {getUserInitials(selectedUser.displayName)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {selectedUser.displayName}
                      </h3>
                      <p className="font-terminal text-xs text-slate-500 truncate">
                        {selectedUser.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {getUserStatusBadges(selectedUser).map((b) => (
                      <span
                        key={b.label}
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${b.className}`}
                      >
                        {b.label}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Atributos técnicos */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-slate-200">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                      samAccountName
                    </span>
                    <span className="font-terminal text-xs text-slate-900">
                      {selectedUser.samAccountName}
                    </span>
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                      Unidad Organizativa (OU)
                    </span>
                    <span className="font-terminal text-xs text-slate-900 break-all">
                      {selectedUser.ou}
                    </span>
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                        Intentos fallidos (badPasswordCount)
                      </span>
                      <span
                        className={`font-terminal text-xs font-semibold ${
                          selectedUser.badPasswordCount >= 5
                            ? 'text-rose-700'
                            : selectedUser.badPasswordCount > 0
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {selectedUser.badPasswordCount} intentos
                      </span>
                    </div>
                    {selectedUser.badPasswordCount >= 5 && (
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                      Último inicio de sesión
                    </span>
                    <span className="font-terminal text-xs text-slate-900">
                      {selectedUser.lastLogon ?? 'Sin registro reciente'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Acciones de cuenta */}
              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                      Acciones de Cuenta
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Departamento: <span className="text-slate-800 font-medium">{selectedUser.department}</span>
                  </span>
                </div>

                {/* Alerta / Botón de desbloqueo y caducidad */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      performAdAction({ type: 'unlock_account', userId: selectedUser.id })
                    }
                    disabled={!selectedUser.lockedOut}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      selectedUser.lockedOut
                        ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-xs cursor-pointer'
                        : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>
                      {selectedUser.lockedOut ? 'Desbloquear cuenta' : 'Cuenta no bloqueada'}
                    </span>
                  </button>

                  {selectedUser.accountExpired && (
                    <button
                      type="button"
                      onClick={() =>
                        performAdAction({
                          type: 'extend_account_expiration',
                          userId: selectedUser.id,
                        })
                      }
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white border border-blue-600 shadow-xs transition-colors cursor-pointer"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      <span>Renovar caducidad de cuenta</span>
                    </button>
                  )}

                  {selectedUser.status === 'deshabilitado' ? (
                    <button
                      type="button"
                      onClick={() =>
                        performAdAction({ type: 'enable_account', userId: selectedUser.id })
                      }
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white border border-blue-600 shadow-xs transition-colors cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Habilitar cuenta</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        performAdAction({ type: 'disable_account', userId: selectedUser.id })
                      }
                      className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Deshabilitar cuenta</span>
                    </button>
                  )}
                </div>

                {/* Bloque de Restablecer contraseña */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                      <span className="text-xs font-semibold text-slate-900">
                        Restablecer contraseña
                      </span>
                    </div>
                    {selectedUser.passwordExpired ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                        <ShieldAlert className="w-3 h-3" />
                        Contraseña expirada
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        Contraseña vigente
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={forceChangeOnReset}
                        onChange={(e) => setForceChangeOnReset(e.target.checked)}
                        className="rounded border-slate-300 bg-white text-blue-600 focus:ring-blue-500/40 accent-blue-600 cursor-pointer"
                      />
                      <span>Forzar cambio de contraseña en el próximo inicio de sesión</span>
                    </label>

                    <button
                      type="button"
                      onClick={() =>
                        performAdAction({
                          type: 'reset_password',
                          userId: selectedUser.id,
                          mustChangeAtNextLogon: forceChangeOnReset,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Aplicar restablecimiento</span>
                    </button>
                  </div>

                  {/* Toggle directo del atributo mustChangePasswordAtNextLogon */}
                  <div className="pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-600">
                      Atributo actual <span className="font-terminal text-slate-900">mustChangePasswordAtNextLogon</span>:{' '}
                      <span
                        className={`font-terminal font-semibold ${
                          selectedUser.mustChangePasswordAtNextLogon
                            ? 'text-blue-600'
                            : 'text-slate-500'
                        }`}
                      >
                        {selectedUser.mustChangePasswordAtNextLogon ? 'Activado' : 'Desactivado'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        performAdAction({
                          type: 'toggle_must_change_password',
                          userId: selectedUser.id,
                        })
                      }
                      className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
                    >
                      {selectedUser.mustChangePasswordAtNextLogon
                        ? 'Desactivar requisito'
                        : 'Activar requisito'}
                    </button>
                  </div>
                </div>
              </section>

              {/* Pertenencia a grupos (Member Of) */}
              <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-blue-600" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900">
                      Pertenencia a Grupos (Member Of)
                    </h4>
                  </div>
                  <span className="font-terminal text-[11px] text-slate-500">
                    {selectedUser.groups.length} grupos
                  </span>
                </div>

                {/* Chips de grupos actuales */}
                <div className="flex flex-wrap gap-2">
                  {selectedUser.groups.map((group) => {
                    const isProtected = group === PROTECTED_GROUP;
                    return (
                      <span
                        key={group}
                        className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg text-xs bg-slate-100 border border-slate-200 text-slate-800"
                      >
                        <span className="font-terminal text-[11px]">{group}</span>
                        {isProtected ? (
                          <span
                            title="Grupo primario protegido"
                            className="p-0.5 text-slate-400"
                          >
                            <Lock className="w-3 h-3" />
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              performAdAction({
                                type: 'remove_from_group',
                                userId: selectedUser.id,
                                group,
                              })
                            }
                            aria-label={`Quitar del grupo ${group}`}
                            title={`Quitar del grupo ${group}`}
                            className="p-0.5 rounded hover:bg-rose-100 text-slate-500 hover:text-rose-700 transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-3 h-3" />
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>

                {/* Añadir a grupo */}
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-2">
                  <select
                    value={groupToAdd}
                    onChange={(e) => setGroupToAdd(e.target.value)}
                    disabled={availableGroupsForUser.length === 0}
                    aria-label="Seleccionar grupo disponible"
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 focus:border-blue-500 focus:outline-none disabled:opacity-50"
                  >
                    {availableGroupsForUser.length === 0 ? (
                      <option value="">El usuario pertenece a todos los grupos disponibles</option>
                    ) : (
                      availableGroupsForUser.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))
                    )}
                  </select>

                  <button
                    type="button"
                    disabled={!groupToAdd || availableGroupsForUser.length === 0}
                    onClick={() => {
                      if (!groupToAdd) return;
                      performAdAction({
                        type: 'add_to_group',
                        userId: selectedUser.id,
                        group: groupToAdd,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir a grupo</span>
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
