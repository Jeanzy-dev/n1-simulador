import type {
  ActiveDirectoryState,
  AdAction,
  AdUserRecord,
  M365Action,
  M365TenantState,
  MachineState,
  SystemFeedback,
} from '../types/simulator';

export interface CloudActionResult {
  nextState: MachineState;
  feedback: Omit<SystemFeedback, 'id'>;
  actionLabel: string;
  detail: string;
  kind: 'diagnostic' | 'remediation' | 'destructive';
  destructivePenalty?: { reason: string; points: number };
}

const DEFAULT_AD_GROUPS = [
  'Usuarios del dominio',
  'VPN-Corporativa',
  'Carpeta-Finanzas-RW',
  'Impresion-Color-Corporativa',
  'Acceso-ERP-SAP',
  'Mesa-Ayuda-N1',
];

function formatDisplayNameFromSam(samAccountName: string): string {
  const cleaned = samAccountName.trim();
  if (!cleaned) {
    return 'Usuario Corporativo';
  }

  const parts = cleaned.split(/[._-]+/).filter((part) => part.length > 0);
  if (parts.length >= 2) {
    return parts
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
      .join(' ');
  }

  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function buildDomainFqdn(domain: string): string {
  const trimmed = domain.trim().toLowerCase();
  if (!trimmed) {
    return 'corp.local';
  }
  return trimmed.includes('.') ? trimmed : `${trimmed}.local`;
}

function buildDomainDn(fqdn: string): string {
  return fqdn
    .split('.')
    .filter((part) => part.length > 0)
    .map((part) => `DC=${part}`)
    .join(',');
}

function createDefaultActiveDirectory(state: MachineState): ActiveDirectoryState {
  const fqdn = buildDomainFqdn(state.os.domain);
  const dn = buildDomainDn(fqdn);
  const primarySam = state.os.loggedUser.trim() || 'usuario';
  const primaryDisplay = formatDisplayNameFromSam(primarySam);
  const primaryEmail = `${primarySam.toLowerCase()}@corporativo.local`;

  const users: AdUserRecord[] = [
    {
      id: 'ad-usr-1',
      samAccountName: primarySam,
      displayName: primaryDisplay,
      email: primaryEmail,
      department: 'Operaciones',
      ou: `OU=Usuarios,OU=Corporativo,${dn}`,
      status: 'activo',
      lockedOut: false,
      badPasswordCount: 0,
      passwordExpired: false,
      mustChangePasswordAtNextLogon: false,
      accountExpired: false,
      groups: ['Usuarios del dominio', 'VPN-Corporativa'],
      lastLogon: '2026-12-01 08:15',
    },
    {
      id: 'ad-usr-2',
      samAccountName: 'mfernandez',
      displayName: 'Marta Fernández',
      email: 'mfernandez@corporativo.local',
      department: 'Finanzas',
      ou: `OU=Finanzas,OU=Corporativo,${dn}`,
      status: 'activo',
      lockedOut: false,
      badPasswordCount: 0,
      passwordExpired: false,
      mustChangePasswordAtNextLogon: false,
      accountExpired: false,
      groups: ['Usuarios del dominio', 'Carpeta-Finanzas-RW', 'VPN-Corporativa'],
      lastLogon: '2026-12-01 08:42',
    },
    {
      id: 'ad-usr-3',
      samAccountName: 'jrodriguez',
      displayName: 'Javier Rodríguez',
      email: 'jrodriguez@corporativo.local',
      department: 'Sistemas TI',
      ou: `OU=TI,OU=Corporativo,${dn}`,
      status: 'activo',
      lockedOut: false,
      badPasswordCount: 0,
      passwordExpired: false,
      mustChangePasswordAtNextLogon: false,
      accountExpired: false,
      groups: [
        'Usuarios del dominio',
        'VPN-Corporativa',
        'Mesa-Ayuda-N1',
        'Acceso-ERP-SAP',
      ],
      lastLogon: '2026-12-01 07:55',
    },
  ];

  return {
    domainName: fqdn,
    availableGroups: [...DEFAULT_AD_GROUPS],
    users,
  };
}

function createDefaultM365Tenant(state: MachineState): M365TenantState {
  const primarySam = state.os.loggedUser.trim() || 'usuario';
  const primaryDisplay = formatDisplayNameFromSam(primarySam);
  const primaryUpn = `${primarySam.toLowerCase()}@corporativo.local`;

  return {
    tenantName: 'Corporativo N1 (corporativo.local)',
    availableLicenses: [
      {
        sku: 'M365_BUS_PREMIUM',
        name: 'Microsoft 365 Empresa Premium',
        total: 25,
        assigned: 21,
      },
      {
        sku: 'M365_BUS_BASIC',
        name: 'Microsoft 365 Empresa Básico',
        total: 40,
        assigned: 34,
      },
      {
        sku: 'EXCHANGE_ONLINE_P1',
        name: 'Exchange Online (Plan 1)',
        total: 50,
        assigned: 42,
      },
      {
        sku: 'TEAMS_ESSENTIALS',
        name: 'Microsoft Teams Essentials',
        total: 30,
        assigned: 24,
      },
    ],
    users: [
      {
        id: 'm365-usr-1',
        upn: primaryUpn,
        displayName: primaryDisplay,
        department: 'Operaciones',
        signInBlocked: false,
        licenses: ['M365_BUS_PREMIUM'],
        mfaStatus: 'activo',
        mfaDevice: 'Microsoft Authenticator (Android)',
        mfaResetDone: false,
        mailboxUsedGb: 14.2,
        mailboxQuotaGb: 50,
        archiveEnabled: false,
        credentialLoopDetected: false,
        tokenRevoked: false,
        aliases: [],
        sharedMailboxes: [],
      },
      {
        id: 'm365-usr-2',
        upn: 'mfernandez@corporativo.local',
        displayName: 'Marta Fernández',
        department: 'Finanzas',
        signInBlocked: false,
        licenses: ['M365_BUS_PREMIUM'],
        mfaStatus: 'activo',
        mfaDevice: 'Microsoft Authenticator (iOS)',
        mfaResetDone: false,
        mailboxUsedGb: 22.8,
        mailboxQuotaGb: 50,
        archiveEnabled: true,
        credentialLoopDetected: false,
        tokenRevoked: false,
        aliases: ['facturacion@corporativo.local'],
        sharedMailboxes: ['finanzas@corporativo.local'],
      },
      {
        id: 'm365-usr-3',
        upn: 'jrodriguez@corporativo.local',
        displayName: 'Javier Rodríguez',
        department: 'Sistemas TI',
        signInBlocked: false,
        licenses: ['M365_BUS_PREMIUM'],
        mfaStatus: 'activo',
        mfaDevice: 'Microsoft Authenticator (iOS)',
        mfaResetDone: false,
        mailboxUsedGb: 18.5,
        mailboxQuotaGb: 50,
        archiveEnabled: true,
        credentialLoopDetected: false,
        tokenRevoked: false,
        aliases: ['soporte.ti@corporativo.local'],
        sharedMailboxes: ['soporte@corporativo.local'],
      },
    ],
    sharedMailboxes: [
      {
        address: 'soporte@corporativo.local',
        displayName: 'Mesa de Ayuda TI',
        members: ['jrodriguez@corporativo.local'],
      },
      {
        address: 'finanzas@corporativo.local',
        displayName: 'Contabilidad y Finanzas',
        members: ['mfernandez@corporativo.local'],
      },
    ],
  };
}

/**
 * Garantiza que un MachineState siempre disponga de datos coherentes de Active Directory
 * y Microsoft 365 sin alterar los escenarios que ya los definen en su JSON.
 */
export function ensureCloudState(state: MachineState): MachineState {
  const next = structuredClone(state);

  if (!next.activeDirectory) {
    next.activeDirectory = createDefaultActiveDirectory(next);
  }

  if (!next.m365) {
    next.m365 = createDefaultM365Tenant(next);
  }

  return next;
}

function recalculateEnabledAdStatus(user: AdUserRecord): AdUserRecord['status'] {
  if (user.lockedOut) {
    return 'bloqueado';
  }
  if (user.accountExpired || user.passwordExpired) {
    return 'expirado';
  }
  return 'activo';
}

/**
 * Ejecuta una acción administrativa o de inspección en Active Directory (ADUC).
 */
export function executeAdAction(
  state: MachineState,
  action: AdAction
): CloudActionResult {
  const next = ensureCloudState(state);
  const ad = next.activeDirectory!;
  const user = ad.users.find((item) => item.id === action.userId);

  if (!user) {
    return {
      nextState: next,
      feedback: {
        tone: 'error',
        title: 'Objeto de usuario no encontrado en AD',
        message: `No se encontró el usuario con identificador "${action.userId}" en el dominio ${ad.domainName}.`,
      },
      actionLabel: 'Inspeccionar usuario AD inexistente',
      detail: `Usuario AD "${action.userId}" no existe en ${ad.domainName}.`,
      kind: 'diagnostic',
    };
  }

  switch (action.type) {
    case 'inspect_user': {
      const issues: string[] = [];
      if (user.status === 'deshabilitado') {
        issues.push('cuenta deshabilitada');
      }
      if (user.lockedOut) {
        issues.push(`bloqueada por ${user.badPasswordCount} intentos fallidos`);
      }
      if (user.passwordExpired) {
        issues.push('contraseña expirada');
      }
      if (user.accountExpired) {
        issues.push('cuenta expirada');
      }
      if (user.mustChangePasswordAtNextLogon) {
        issues.push('requiere cambio de contraseña al iniciar sesión');
      }

      const issueSummary =
        issues.length > 0
          ? `Hallazgos: ${issues.join(', ')}.`
          : 'Sin anomalías de bloqueo ni expiración.';

      return {
        nextState: next,
        feedback: {
          tone: issues.length > 0 ? 'warning' : 'info',
          title: `Auditoría AD: ${user.displayName} (${user.samAccountName})`,
          message: `Estado: ${user.status.toUpperCase()} · Intentos fallidos: ${user.badPasswordCount} · Grupos (${user.groups.length}): ${user.groups.join(', ')}. ${issueSummary}`,
        },
        actionLabel: `Inspeccionar usuario AD (${user.samAccountName})`,
        detail: `Diagnóstico AD de ${user.samAccountName}: estado=${user.status}, lockedOut=${user.lockedOut}, passwordExpired=${user.passwordExpired}, accountExpired=${user.accountExpired}.`,
        kind: 'diagnostic',
      };
    }

    case 'unlock_account': {
      const wasLocked = user.lockedOut;
      user.lockedOut = false;
      user.badPasswordCount = 0;

      if (user.status === 'deshabilitado') {
        user.status = 'deshabilitado';
      } else if (user.accountExpired || user.passwordExpired) {
        user.status = 'expirado';
      } else {
        user.status = 'activo';
      }

      return {
        nextState: next,
        feedback: {
          tone: user.status === 'activo' ? 'success' : 'warning',
          title: wasLocked
            ? `Cuenta desbloqueada (${user.samAccountName})`
            : `Verificación de bloqueo (${user.samAccountName})`,
          message:
            user.status === 'activo'
              ? `Se desbloqueó la cuenta de ${user.displayName} y se reinició el contador de intentos fallidos a 0. Estado actual: ACTIVO.`
              : `Se eliminó el bloqueo y el contador de intentos fallidos se reinició a 0, pero la cuenta continúa en estado ${user.status.toUpperCase()}.`,
        },
        actionLabel: `Desbloquear cuenta AD (${user.samAccountName})`,
        detail: `${user.samAccountName}: lockedOut=false, badPasswordCount=0, status=${user.status}.`,
        kind: 'remediation',
      };
    }

    case 'reset_password': {
      user.passwordExpired = false;
      user.mustChangePasswordAtNextLogon = action.mustChangeAtNextLogon;
      user.badPasswordCount = 0;

      if (user.status !== 'deshabilitado') {
        if (user.lockedOut) {
          user.status = 'bloqueado';
        } else if (user.accountExpired) {
          user.status = 'expirado';
        } else {
          user.status = 'activo';
        }
      }

      const policyNote = action.mustChangeAtNextLogon
        ? 'El usuario deberá definir una contraseña nueva en su próximo inicio de sesión.'
        : 'No se exigirá cambio inmediato en el próximo inicio de sesión.';

      return {
        nextState: next,
        feedback: {
          tone: user.status === 'activo' ? 'success' : 'warning',
          title: `Contraseña restablecida (${user.samAccountName})`,
          message: `Contraseña temporal generada para ${user.displayName}. ${policyNote} Estado actual de la cuenta: ${user.status.toUpperCase()}.`,
        },
        actionLabel: `Restablecer contraseña AD (${user.samAccountName})`,
        detail: `${user.samAccountName}: passwordExpired=false, mustChangePasswordAtNextLogon=${action.mustChangeAtNextLogon}, status=${user.status}.`,
        kind: 'remediation',
      };
    }

    case 'toggle_must_change_password': {
      user.mustChangePasswordAtNextLogon = !user.mustChangePasswordAtNextLogon;

      return {
        nextState: next,
        feedback: {
          tone: 'info',
          title: `Política de contraseña actualizada (${user.samAccountName})`,
          message: user.mustChangePasswordAtNextLogon
            ? `Se activó la opción "El usuario debe cambiar la contraseña en el siguiente inicio de sesión" para ${user.displayName}.`
            : `Se desactivó el requisito de cambio obligatorio de contraseña en el siguiente inicio de sesión para ${user.displayName}.`,
        },
        actionLabel: `Alternar cambio obligatorio de contraseña (${user.samAccountName})`,
        detail: `${user.samAccountName}: mustChangePasswordAtNextLogon=${user.mustChangePasswordAtNextLogon}.`,
        kind: 'remediation',
      };
    }

    case 'extend_account_expiration': {
      user.accountExpired = false;
      if (user.status !== 'deshabilitado') {
        user.status = recalculateEnabledAdStatus(user);
      }

      return {
        nextState: next,
        feedback: {
          tone: user.status === 'activo' ? 'success' : 'warning',
          title: `Vigencia de cuenta extendida (${user.samAccountName})`,
          message: `Se renovó la fecha de expiración de la cuenta de ${user.displayName}. Estado actual: ${user.status.toUpperCase()}.`,
        },
        actionLabel: `Extender expiración de cuenta AD (${user.samAccountName})`,
        detail: `${user.samAccountName}: accountExpired=false, status=${user.status}.`,
        kind: 'remediation',
      };
    }

    case 'enable_account': {
      user.status = recalculateEnabledAdStatus(user);

      return {
        nextState: next,
        feedback: {
          tone: user.status === 'activo' ? 'success' : 'warning',
          title: `Cuenta habilitada (${user.samAccountName})`,
          message:
            user.status === 'activo'
              ? `La cuenta de ${user.displayName} se habilitó correctamente y se encuentra ACTIVA en ${ad.domainName}.`
              : `La cuenta fue habilitada, pero presenta otra restricción pendiente (estado: ${user.status.toUpperCase()}).`,
        },
        actionLabel: `Habilitar cuenta AD (${user.samAccountName})`,
        detail: `${user.samAccountName}: cuenta habilitada -> status=${user.status}.`,
        kind: 'remediation',
      };
    }

    case 'disable_account': {
      user.status = 'deshabilitado';

      return {
        nextState: next,
        feedback: {
          tone: 'warning',
          title: `Cuenta deshabilitada (${user.samAccountName})`,
          message: `Advertencia operativa: la cuenta de ${user.displayName} quedó DESHABILITADA en ${ad.domainName}. Confirma que exista una orden de baja o suspensión antes de mantenerla desactivada.`,
        },
        actionLabel: `Deshabilitar cuenta AD (${user.samAccountName})`,
        detail: `${user.samAccountName}: status=deshabilitado.`,
        kind: 'remediation',
      };
    }

    case 'add_to_group': {
      const group = action.group.trim();
      if (!group) {
        return {
          nextState: next,
          feedback: {
            tone: 'error',
            title: 'Grupo de seguridad inválido',
            message: 'Seleccione un grupo de seguridad válido de Active Directory para asignar.',
          },
          actionLabel: `Error al añadir grupo AD (${user.samAccountName})`,
          detail: 'Nombre de grupo vacío.',
          kind: 'remediation',
        };
      }

      const alreadyMember = user.groups.includes(group);
      if (!alreadyMember) {
        user.groups.push(group);
      }

      let vpnNote = '';
      if (
        group === 'VPN-Corporativa' &&
        next.network.vpnError &&
        /permiso|grupo|radius|\bad\b|vpn-corporativa/i.test(next.network.vpnError)
      ) {
        next.network.vpnError = null;
        vpnNote =
          ' El error de acceso RADIUS/VPN fue limpiado; el usuario ya puede conectar la VPN.';
      }

      return {
        nextState: next,
        feedback: {
          tone: alreadyMember ? 'info' : 'success',
          title: alreadyMember
            ? `Membresía ya existente (${group})`
            : `Usuario añadido al grupo "${group}"`,
          message: alreadyMember
            ? `${user.displayName} ya formaba parte del grupo "${group}".${vpnNote}`
            : `Se agregó a ${user.displayName} (${user.samAccountName}) al grupo de seguridad "${group}".${vpnNote}`,
        },
        actionLabel: `Añadir ${user.samAccountName} al grupo AD "${group}"`,
        detail: `${user.samAccountName}: grupos actuales = [${user.groups.join(', ')}].`,
        kind: 'remediation',
      };
    }

    case 'remove_from_group': {
      const group = action.group.trim();
      if (group.toLowerCase() === 'usuarios del dominio') {
        return {
          nextState: next,
          feedback: {
            tone: 'warning',
            title: 'Grupo principal protegido',
            message:
              'No se puede quitar "Usuarios del dominio" porque es el grupo principal obligatorio del objeto en Active Directory.',
          },
          actionLabel: `Intento bloqueado de quitar grupo principal (${user.samAccountName})`,
          detail: 'Se protegió el grupo "Usuarios del dominio".',
          kind: 'remediation',
        };
      }

      const existed = user.groups.includes(group);
      user.groups = user.groups.filter((item) => item !== group);

      return {
        nextState: next,
        feedback: {
          tone: existed ? 'info' : 'warning',
          title: existed
            ? `Usuario retirado del grupo "${group}"`
            : `Grupo no asignado ("${group}")`,
          message: existed
            ? `Se retiró a ${user.displayName} (${user.samAccountName}) del grupo de seguridad "${group}".`
            : `${user.displayName} no era miembro del grupo "${group}".`,
        },
        actionLabel: `Quitar ${user.samAccountName} del grupo AD "${group}"`,
        detail: `${user.samAccountName}: grupos actuales = [${user.groups.join(', ')}].`,
        kind: 'remediation',
      };
    }
  }
}

/**
 * Ejecuta una acción administrativa o de inspección en Microsoft 365 / Entra ID / Exchange Online.
 */
export function executeM365Action(
  state: MachineState,
  action: M365Action
): CloudActionResult {
  const next = ensureCloudState(state);
  const m365 = next.m365!;
  const user = m365.users.find((item) => item.id === action.userId);

  if (!user) {
    return {
      nextState: next,
      feedback: {
        tone: 'error',
        title: 'Usuario no encontrado en Microsoft 365',
        message: `No se encontró la identidad "${action.userId}" en el tenant ${m365.tenantName}.`,
      },
      actionLabel: 'Inspeccionar usuario M365 inexistente',
      detail: `Usuario M365 "${action.userId}" no existe en ${m365.tenantName}.`,
      kind: 'diagnostic',
    };
  }

  switch (action.type) {
    case 'inspect_user': {
      const mailboxPercent = Math.round(
        (user.mailboxUsedGb / Math.max(1, user.mailboxQuotaGb)) * 100
      );
      const findings: string[] = [];

      if (user.signInBlocked) {
        findings.push('inicio de sesión bloqueado');
      }
      if (user.licenses.length === 0) {
        findings.push('sin licencias asignadas');
      }
      if (user.mfaStatus !== 'activo') {
        findings.push(`MFA en estado "${user.mfaStatus}"`);
      }
      if (mailboxPercent >= 90) {
        findings.push(`buzón crítico (${user.mailboxUsedGb}/${user.mailboxQuotaGb} GB)`);
      }
      if (user.credentialLoopDetected) {
        findings.push('bucle de credenciales/tokens detectado en Outlook');
      }

      const licenseLabel =
        user.licenses.length > 0 ? user.licenses.join(', ') : 'Ninguna';

      return {
        nextState: next,
        feedback: {
          tone: findings.length > 0 ? 'warning' : 'info',
          title: `Auditoría M365: ${user.displayName} (${user.upn})`,
          message: `Licencias: ${licenseLabel} · MFA: ${user.mfaStatus} (${user.mfaDevice ?? 'sin dispositivo'}) · Buzón: ${user.mailboxUsedGb}/${user.mailboxQuotaGb} GB (${mailboxPercent}%)${user.archiveEnabled ? ' · Archivo en línea activo' : ''}. ${findings.length > 0 ? `Alertas: ${findings.join(', ')}.` : 'Sin alertas críticas.'}`,
        },
        actionLabel: `Inspeccionar identidad M365 (${user.upn})`,
        detail: `Diagnóstico M365 de ${user.upn}: licencias=[${licenseLabel}], mfa=${user.mfaStatus}, signInBlocked=${user.signInBlocked}, buzón=${user.mailboxUsedGb}/${user.mailboxQuotaGb}GB.`,
        kind: 'diagnostic',
      };
    }

    case 'assign_license': {
      const skuRecord = m365.availableLicenses.find((item) => item.sku === action.sku);
      if (!skuRecord) {
        return {
          nextState: next,
          feedback: {
            tone: 'error',
            title: 'SKU de licencia no encontrado',
            message: `La licencia "${action.sku}" no está disponible en el tenant ${m365.tenantName}.`,
          },
          actionLabel: `Error al asignar licencia (${action.sku})`,
          detail: `SKU "${action.sku}" inexistente.`,
          kind: 'remediation',
        };
      }

      if (user.licenses.includes(skuRecord.sku)) {
        return {
          nextState: next,
          feedback: {
            tone: 'info',
            title: 'Licencia ya asignada',
            message: `${user.displayName} ya cuenta con la licencia "${skuRecord.name}" (${skuRecord.sku}).`,
          },
          actionLabel: `Verificar licencia ${skuRecord.sku} en ${user.upn}`,
          detail: `${user.upn} ya tenía ${skuRecord.sku}.`,
          kind: 'remediation',
        };
      }

      if (skuRecord.assigned >= skuRecord.total) {
        return {
          nextState: next,
          feedback: {
            tone: 'error',
            title: 'Sin cupo de licencias disponible',
            message: `No quedan unidades libres de "${skuRecord.name}" (${skuRecord.assigned}/${skuRecord.total} en uso). Libera una licencia o selecciona un plan con cupo disponible.`,
          },
          actionLabel: `Sin cupo para asignar ${skuRecord.sku} a ${user.upn}`,
          detail: `SKU ${skuRecord.sku} agotado (${skuRecord.assigned}/${skuRecord.total}).`,
          kind: 'remediation',
        };
      }

      user.licenses.push(skuRecord.sku);
      skuRecord.assigned += 1;

      return {
        nextState: next,
        feedback: {
          tone: 'success',
          title: `Licencia asignada (${skuRecord.name})`,
          message: `Se asignó "${skuRecord.name}" a ${user.displayName} (${user.upn}). Cupo actualizado: ${skuRecord.assigned}/${skuRecord.total}.`,
        },
        actionLabel: `Asignar licencia ${skuRecord.sku} a ${user.upn}`,
        detail: `${user.upn}: licencias=[${user.licenses.join(', ')}] (cupo ${skuRecord.sku}: ${skuRecord.assigned}/${skuRecord.total}).`,
        kind: 'remediation',
      };
    }

    case 'remove_license': {
      if (!user.licenses.includes(action.sku)) {
        return {
          nextState: next,
          feedback: {
            tone: 'warning',
            title: 'Licencia no presente en el usuario',
            message: `${user.displayName} no tiene asignado el SKU "${action.sku}".`,
          },
          actionLabel: `Intentar quitar licencia no asignada (${action.sku})`,
          detail: `${user.upn} no poseía ${action.sku}.`,
          kind: 'remediation',
        };
      }

      user.licenses = user.licenses.filter((item) => item !== action.sku);
      const skuRecord = m365.availableLicenses.find((item) => item.sku === action.sku);
      if (skuRecord) {
        skuRecord.assigned = Math.max(0, skuRecord.assigned - 1);
      }

      return {
        nextState: next,
        feedback: {
          tone: 'warning',
          title: `Licencia removida (${skuRecord?.name ?? action.sku})`,
          message: `Se retiró la licencia "${skuRecord?.name ?? action.sku}" de ${user.displayName} (${user.upn}).${skuRecord ? ` Cupo disponible actualizado: ${skuRecord.assigned}/${skuRecord.total}.` : ''}`,
        },
        actionLabel: `Quitar licencia ${action.sku} a ${user.upn}`,
        detail: `${user.upn}: licencias restantes=[${user.licenses.join(', ')}].`,
        kind: 'remediation',
      };
    }

    case 'reset_mfa': {
      user.mfaStatus = 'requiere_registro';
      user.mfaResetDone = true;
      user.mfaDevice = 'Pendiente nuevo registro Authenticator';

      return {
        nextState: next,
        feedback: {
          tone: 'success',
          title: `MFA restablecido (${user.upn})`,
          message: `Se exigió el nuevo registro de métodos MFA para ${user.displayName}. Al iniciar sesión podrá vincular su nuevo dispositivo con Microsoft Authenticator.`,
        },
        actionLabel: `Restablecer registro MFA (${user.upn})`,
        detail: `${user.upn}: mfaStatus=requiere_registro, mfaResetDone=true.`,
        kind: 'remediation',
      };
    }

    case 'toggle_signin_block': {
      user.signInBlocked = !user.signInBlocked;
      let loopClearedNote = '';
      if (!user.signInBlocked && user.tokenRevoked && user.credentialLoopDetected) {
        user.credentialLoopDetected = false;
        loopClearedNote = ' El bucle de credenciales de Outlook quedó resuelto.';
      }

      return {
        nextState: next,
        feedback: {
          tone: user.signInBlocked ? 'warning' : 'success',
          title: user.signInBlocked
            ? `Inicio de sesión bloqueado (${user.upn})`
            : `Inicio de sesión permitido (${user.upn})`,
          message: user.signInBlocked
            ? `Se bloqueó el inicio de sesión en Entra ID / Microsoft 365 para ${user.displayName}.`
            : `Se rehabilitó el inicio de sesión en Microsoft 365 para ${user.displayName}.${loopClearedNote}`,
        },
        actionLabel: user.signInBlocked
          ? `Bloquear inicio de sesión M365 (${user.upn})`
          : `Permitir inicio de sesión M365 (${user.upn})`,
        detail: `${user.upn}: signInBlocked=${user.signInBlocked}.`,
        kind: 'remediation',
      };
    }

    case 'enable_archive_cleanup': {
      const previousUsed = user.mailboxUsedGb;
      user.archiveEnabled = true;
      user.mailboxUsedGb = Number(
        Math.max(12.4, user.mailboxUsedGb * 0.42).toFixed(1)
      );

      return {
        nextState: next,
        feedback: {
          tone: 'success',
          title: `Archivo en línea habilitado y cuota liberada (${user.upn})`,
          message: `Se habilitó Exchange Online Archiving y se migraron correos históricos. Uso del buzón reducido de ${previousUsed} GB a ${user.mailboxUsedGb} GB (cuota: ${user.mailboxQuotaGb} GB).`,
        },
        actionLabel: `Habilitar archivo en línea y depurar buzón (${user.upn})`,
        detail: `${user.upn}: archiveEnabled=true, mailboxUsedGb=${previousUsed}GB -> ${user.mailboxUsedGb}GB.`,
        kind: 'remediation',
      };
    }

    case 'revoke_sessions': {
      user.tokenRevoked = true;

      if (!user.signInBlocked) {
        user.credentialLoopDetected = false;
        return {
          nextState: next,
          feedback: {
            tone: 'success',
            title: `Sesiones y tokens revocados (${user.upn})`,
            message: `Se revocaron todos los tokens de actualización (Refresh Tokens) de ${user.displayName} en Entra ID. El bucle de credenciales de Outlook/Teams fue eliminado.`,
          },
          actionLabel: `Revocar sesiones y tokens M365 (${user.upn})`,
          detail: `${user.upn}: tokenRevoked=true, credentialLoopDetected=false.`,
          kind: 'remediation',
        };
      }

      return {
        nextState: next,
        feedback: {
          tone: 'warning',
          title: `Sesiones revocadas — Inicio de sesión aún bloqueado (${user.upn})`,
          message: `Los tokens de sesión de ${user.displayName} fueron revocados, pero el inicio de sesión continúa bloqueado en Entra ID. Desbloquéalo para completar la recuperación.`,
        },
        actionLabel: `Revocar sesiones M365 con inicio bloqueado (${user.upn})`,
        detail: `${user.upn}: tokenRevoked=true (signInBlocked sigue activo).`,
        kind: 'remediation',
      };
    }

    case 'add_alias': {
      const raw = action.alias.trim().toLowerCase();
      if (!raw) {
        return {
          nextState: next,
          feedback: {
            tone: 'error',
            title: 'Alias de correo vacío',
            message: 'Introduce un alias válido (por ejemplo: ventas o ventas@corporativo.local).',
          },
          actionLabel: `Error al añadir alias (${user.upn})`,
          detail: 'Alias vacío.',
          kind: 'remediation',
        };
      }

      const normalizedAlias = raw.includes('@') ? raw : `${raw}@corporativo.local`;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedAlias)) {
        return {
          nextState: next,
          feedback: {
            tone: 'error',
            title: 'Formato de alias inválido',
            message: `La dirección "${normalizedAlias}" no tiene un formato SMTP válido.`,
          },
          actionLabel: `Alias SMTP inválido (${normalizedAlias})`,
          detail: `Formato de alias inválido: "${normalizedAlias}".`,
          kind: 'remediation',
        };
      }

      const alreadyExists =
        user.upn.toLowerCase() === normalizedAlias ||
        user.aliases.some((item) => item.toLowerCase() === normalizedAlias);

      if (alreadyExists) {
        return {
          nextState: next,
          feedback: {
            tone: 'info',
            title: 'Alias ya registrado',
            message: `La dirección "${normalizedAlias}" ya está asociada a ${user.displayName}.`,
          },
          actionLabel: `Verificar alias existente (${normalizedAlias})`,
          detail: `${user.upn} ya posee el alias ${normalizedAlias}.`,
          kind: 'remediation',
        };
      }

      user.aliases.push(normalizedAlias);

      return {
        nextState: next,
        feedback: {
          tone: 'success',
          title: `Alias SMTP añadido (${normalizedAlias})`,
          message: `Se agregó el alias "${normalizedAlias}" al buzón de ${user.displayName} (${user.upn}).`,
        },
        actionLabel: `Añadir alias ${normalizedAlias} a ${user.upn}`,
        detail: `${user.upn}: aliases=[${user.aliases.join(', ')}].`,
        kind: 'remediation',
      };
    }

    case 'grant_shared_mailbox': {
      const targetMailbox = m365.sharedMailboxes.find(
        (mb) => mb.address.toLowerCase() === action.mailboxAddress.trim().toLowerCase()
      );

      if (!targetMailbox) {
        return {
          nextState: next,
          feedback: {
            tone: 'error',
            title: 'Buzón compartido no encontrado',
            message: `No existe el buzón compartido "${action.mailboxAddress}" en Exchange Online.`,
          },
          actionLabel: `Error al delegar buzón compartido (${action.mailboxAddress})`,
          detail: `Buzón compartido "${action.mailboxAddress}" no encontrado.`,
          kind: 'remediation',
        };
      }

      const alreadyGranted = user.sharedMailboxes.some(
        (addr) => addr.toLowerCase() === targetMailbox.address.toLowerCase()
      );
      if (!alreadyGranted) {
        user.sharedMailboxes.push(targetMailbox.address);
      }

      const alreadyMember = targetMailbox.members.some(
        (member) => member.toLowerCase() === user.upn.toLowerCase()
      );
      if (!alreadyMember) {
        targetMailbox.members.push(user.upn);
      }

      return {
        nextState: next,
        feedback: {
          tone: alreadyGranted && alreadyMember ? 'info' : 'success',
          title: `Acceso concedido a "${targetMailbox.displayName}"`,
          message: `${user.displayName} (${user.upn}) ahora tiene permisos de acceso completo y envío como miembro en ${targetMailbox.address}.`,
        },
        actionLabel: `Conceder buzón compartido ${targetMailbox.address} a ${user.upn}`,
        detail: `${user.upn}: sharedMailboxes=[${user.sharedMailboxes.join(', ')}].`,
        kind: 'remediation',
      };
    }

    case 'revoke_shared_mailbox': {
      const normalizedAddress = action.mailboxAddress.trim().toLowerCase();
      const targetMailbox = m365.sharedMailboxes.find(
        (mb) => mb.address.toLowerCase() === normalizedAddress
      );

      user.sharedMailboxes = user.sharedMailboxes.filter(
        (addr) => addr.toLowerCase() !== normalizedAddress
      );

      if (targetMailbox) {
        targetMailbox.members = targetMailbox.members.filter(
          (member) => member.toLowerCase() !== user.upn.toLowerCase()
        );
      }

      return {
        nextState: next,
        feedback: {
          tone: 'info',
          title: `Permiso revocado en buzón compartido`,
          message: `Se retiró el acceso de ${user.displayName} (${user.upn}) al buzón compartido "${targetMailbox?.address ?? action.mailboxAddress}".`,
        },
        actionLabel: `Revocar buzón compartido ${action.mailboxAddress} a ${user.upn}`,
        detail: `${user.upn}: sharedMailboxes=[${user.sharedMailboxes.join(', ')}].`,
        kind: 'remediation',
      };
    }
  }
}
