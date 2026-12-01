import type {
  MachineState,
  NetworkAdapterConfigInput,
  SystemFeedback,
} from '../types/simulator';
import {
  evaluateBootStage,
  isKnownGoodDns,
  isPrinterOperational,
  isUsableIpv4,
  isValidIpv4,
  recalculateHardwareSignals,
  sameSlash24,
  syncNetworkConnectivity,
} from './hardwareEngine';

export interface WindowsToolResult {
  nextState: MachineState;
  feedback: Omit<SystemFeedback, 'id'>;
  actionLabel: string;
  detail: string;
}

function findServiceKey(
  services: Record<string, 'running' | 'stopped' | 'stuck'>,
  query: string
): string | null {
  const lower = query.toLowerCase();
  for (const key of Object.keys(services)) {
    if (key.toLowerCase() === lower) {
      return key;
    }
  }
  return null;
}

/**
 * Actualiza el orden de arranque en BIOS/UEFI sin reiniciar todavía el equipo.
 */
export function applyBiosBootOrder(
  state: MachineState,
  newOrder: string[]
): WindowsToolResult {
  const next = structuredClone(state);
  next.power.biosBootOrder = [...newOrder];
  const firstDevice = next.power.biosBootOrder[0] ?? '(sin dispositivo)';

  return {
    nextState: next,
    feedback: {
      tone: 'info',
      title: 'Orden de arranque BIOS actualizado',
      message: `Primera prioridad establecida en "${firstDevice}". Pulsa "Guardar cambios y reiniciar (F10)" para aplicar la nueva secuencia de arranque.`,
    },
    actionLabel: 'Modificar orden de arranque BIOS',
    detail: `1ª prioridad de arranque configurada en: ${firstDevice}.`,
  };
}

/**
 * Guarda la configuración de BIOS/UEFI y reinicia el equipo reevaluando POST y el arranque.
 */
export function applyBiosSaveAndReboot(state: MachineState): WindowsToolResult {
  let next = structuredClone(state);

  if (!next.power.isPoweredOn) {
    return {
      nextState: next,
      feedback: {
        tone: 'warning',
        title: 'El equipo está apagado',
        message:
          'No es posible guardar y reiniciar la BIOS con el equipo apagado. Enciéndelo primero desde el Banco Hardware.',
      },
      actionLabel: 'Intentar reiniciar BIOS con equipo apagado',
      detail: 'Reinicio desde BIOS omitido porque el equipo estaba apagado.',
    };
  }

  next = recalculateHardwareSignals(next);
  next = evaluateBootStage(next);

  if (next.hardware.beepCode) {
    return {
      nextState: next,
      feedback: {
        tone: 'error',
        title: 'Error de POST tras reiniciar desde BIOS',
        message: `El equipo emitió: ${next.hardware.beepCode}. Revisa la memoria RAM con el equipo apagado.`,
      },
      actionLabel: 'Guardar BIOS y reiniciar (fallo POST)',
      detail: `Error POST detectado al reiniciar: ${next.hardware.beepCode}.`,
    };
  }

  if (next.power.bootError) {
    return {
      nextState: next,
      feedback: {
        tone: 'warning',
        title: 'Cambios guardados — Persiste error de arranque',
        message: `El equipo se reinició pero continúa detenido en el arranque: ${next.power.bootError}.`,
      },
      actionLabel: 'Guardar BIOS y reiniciar (error de arranque)',
      detail: `Error de arranque persistente: ${next.power.bootError}.`,
    };
  }

  return {
    nextState: next,
    feedback: {
      tone: 'success',
      title: 'Configuración BIOS guardada — Windows iniciado',
      message:
        'Los cambios de BIOS/UEFI se aplicaron correctamente. El equipo reinició y cargó el sistema operativo Windows sin errores.',
    },
    actionLabel: 'Guardar cambios BIOS y reiniciar (F10)',
    detail: 'Secuencia de arranque corregida y Windows iniciado correctamente.',
  };
}

/**
 * Controla el ciclo de vida de un servicio de Windows (iniciar, detener o reiniciar).
 */
export function applyServiceControl(
  state: MachineState,
  serviceName: string,
  action: 'start' | 'stop' | 'restart'
): WindowsToolResult {
  const next = structuredClone(state);
  const key = findServiceKey(next.os.services, serviceName);

  if (!key) {
    return {
      nextState: next,
      feedback: {
        tone: 'error',
        title: 'Servicio no encontrado',
        message: `El servicio "${serviceName}" no está registrado en este equipo.`,
      },
      actionLabel: `Controlar servicio inexistente (${serviceName})`,
      detail: `No existe el servicio "${serviceName}".`,
    };
  }

  const lowerKey = key.toLowerCase();
  let extraMessage = '';

  if (action === 'stop') {
    next.os.services[key] = 'stopped';
    if (lowerKey === 'vpnagent') {
      next.network.vpnConnected = false;
      next.network.vpnError = 'Servicio Agente VPN (vpnagent) detenido';
      extraMessage = ' El túnel VPN activo se ha desconectado.';
    }

    return {
      nextState: next,
      feedback: {
        tone: 'warning',
        title: `Servicio "${key}" detenido`,
        message: `El servicio ${key} se detuvo correctamente.${extraMessage}`,
      },
      actionLabel: `Detener servicio ${key}`,
      detail: `Estado de ${key} cambiado a stopped.`,
    };
  }

  // action === 'start' | 'restart'
  next.os.services[key] = 'running';

  if (lowerKey === 'spooler') {
    if (isPrinterOperational(next) && next.printer.queueCount > 0) {
      next.printer.queueCount = 0;
      extraMessage = ' La cola de impresión atascada se procesó y vació automáticamente.';
    } else if (isPrinterOperational(next)) {
      extraMessage = ' La impresora está operativa y lista para recibir trabajos.';
    }
  }

  if (lowerKey === 'vpnagent') {
    next.network.vpnError = null;
    extraMessage = ' Ya es posible establecer la conexión desde el cliente VPN.';
  }

  const verbLabel = action === 'restart' ? 'reiniciado' : 'iniciado';
  const actionVerb = action === 'restart' ? 'Reiniciar' : 'Iniciar';

  return {
    nextState: next,
    feedback: {
      tone: 'success',
      title: `Servicio "${key}" ${verbLabel}`,
      message: `El servicio ${key} se encuentra en ejecución (running).${extraMessage}`,
    },
    actionLabel: `${actionVerb} servicio ${key}`,
    detail: `Servicio ${key} establecido en estado running${extraMessage ? ` (${extraMessage.trim()})` : ''}.`,
  };
}

/**
 * Aplica configuración TCP/IPv4 (IP y DNS) sobre el adaptador de red del Panel de Control.
 */
export function applyNetworkAdapterConfig(
  state: MachineState,
  config: NetworkAdapterConfigInput
): WindowsToolResult {
  const next = structuredClone(state);
  const net = next.network;

  if (net.adapterStatus !== 'up') {
    const reason =
      net.adapterStatus === 'disabled'
        ? `El adaptador "${net.adapterName}" está deshabilitado. Habilítalo primero en el Administrador de dispositivos o por consola.`
        : `El adaptador "${net.adapterName}" tiene el cable Ethernet desconectado. Revisa la conexión física en Banco Hardware.`;
    return {
      nextState: next,
      feedback: {
        tone: 'warning',
        title: 'Adaptador de red no disponible',
        message: reason,
      },
      actionLabel: 'Intentar configurar adaptador sin enlace activo',
      detail: `No se aplicaron cambios porque ${net.adapterName} está en estado "${net.adapterStatus}".`,
    };
  }

  // Validaciones de entradas estáticas antes de mutar el estado
  if (config.ipMode === 'static') {
    const ip = (config.ipAddress ?? '').trim();
    const mask = (config.subnetMask ?? '').trim();
    const gw = (config.defaultGateway ?? '').trim();

    if (!isValidIpv4(ip) || !isValidIpv4(mask) || (gw !== '' && !isValidIpv4(gw))) {
      return {
        nextState: next,
        feedback: {
          tone: 'error',
          title: 'Parámetros IPv4 inválidos',
          message:
            'Verifica que la dirección IP, la máscara de subred y la puerta de enlace tengan formato IPv4 válido (ej. 192.168.10.45 / 255.255.255.0 / 192.168.10.1).',
        },
        actionLabel: 'Error al guardar IPv4 estática',
        detail: 'Formato IPv4 inválido en propiedades del adaptador.',
      };
    }
  }

  if (config.dnsMode === 'static') {
    const primary = (config.dnsPrimary ?? '').trim();
    const secondary = (config.dnsSecondary ?? '').trim();

    if (!isValidIpv4(primary) || (secondary !== '' && !isValidIpv4(secondary))) {
      return {
        nextState: next,
        feedback: {
          tone: 'error',
          title: 'Dirección DNS inválida',
          message:
            'El servidor DNS preferido (y el alternativo, si se indica) deben ser direcciones IPv4 válidas (ej. 8.8.8.8 o 1.1.1.1).',
        },
        actionLabel: 'Error al guardar DNS estático',
        detail: 'Formato IPv4 inválido en servidores DNS.',
      };
    }
  }

  // 1. Configuración IP
  if (config.ipMode === 'dhcp') {
    net.dhcpEnabled = true;
    if (net.dhcpServerReachable) {
      net.ipAddress = net.dhcpAssignedIp;
      net.subnetMask = net.dhcpAssignedMask;
      net.defaultGateway = net.dhcpAssignedGateway;
      net.gatewayReachable = !net.winsockCorrupted;
      net.internetReachable = !net.winsockCorrupted;
    } else {
      net.gatewayReachable = false;
      net.internetReachable = false;
    }
  } else {
    const ip = (config.ipAddress ?? '').trim();
    const mask = (config.subnetMask ?? '').trim();
    const gw = (config.defaultGateway ?? '').trim();

    net.dhcpEnabled = false;
    net.ipAddress = ip;
    net.subnetMask = mask;
    net.defaultGateway = gw;

    const expectedGw = net.dhcpAssignedGateway || gw;
    const sameSubnet =
      isUsableIpv4(ip) &&
      isUsableIpv4(gw) &&
      sameSlash24(ip, expectedGw) &&
      gw === expectedGw;

    net.gatewayReachable = sameSubnet && !net.winsockCorrupted;
    net.internetReachable = sameSubnet && !net.winsockCorrupted;
  }

  // 2. Configuración DNS
  if (config.dnsMode === 'dhcp') {
    net.dnsPrimary = net.dhcpAssignedDnsPrimary;
    net.dnsSecondary = net.dhcpAssignedDnsSecondary;
    net.dnsWorking = net.gatewayReachable && !net.winsockCorrupted;
  } else {
    const primary = (config.dnsPrimary ?? '').trim();
    const secondary = (config.dnsSecondary ?? '').trim();
    net.dnsPrimary = primary;
    net.dnsSecondary = secondary;
    net.dnsWorking =
      net.gatewayReachable &&
      !net.winsockCorrupted &&
      (isKnownGoodDns(primary, net) || isKnownGoodDns(secondary, net));
  }

  if (!net.internetReachable) {
    net.vpnConnected = false;
  }

  const allOk = net.gatewayReachable && net.internetReachable && net.dnsWorking;

  return {
    nextState: next,
    feedback: {
      tone: allOk ? 'success' : 'warning',
      title: allOk
        ? 'Configuración IPv4 aplicada — Red operativa'
        : 'Propiedades TCP/IPv4 guardadas con advertencias',
      message: allOk
        ? `Adaptador "${net.adapterName}" configurado (${net.ipAddress} · DNS: ${net.dnsPrimary}). Conectividad y resolución de nombres verificadas.`
        : !net.gatewayReachable
          ? `Configuración guardada (${net.ipAddress}), pero no se alcanza la puerta de enlace. Revisa la subred, el servidor DHCP o la pila Winsock.`
          : `Conectividad IP activa (${net.ipAddress}), pero el servidor DNS configurado (${net.dnsPrimary || 'vacío'}) no responde correctamente.`,
    },
    actionLabel: `Configurar IPv4 en ${net.adapterName} (IP: ${config.ipMode.toUpperCase()}, DNS: ${config.dnsMode.toUpperCase()})`,
    detail: `IP: ${net.ipAddress} (${net.dhcpEnabled ? 'DHCP' : 'Estática'}), GW: ${net.defaultGateway || 'N/A'}, DNS: ${net.dnsPrimary || 'N/A'}.`,
  };
}

/**
 * Conecta o desconecta el cliente VPN corporativo verificando conectividad previa y el servicio vpnagent.
 */
export function applyVpnToggle(
  state: MachineState,
  connect: boolean
): WindowsToolResult {
  const next = structuredClone(state);
  const net = next.network;
  const serverLabel = net.vpnServer ?? 'vpn.corp.local';

  if (!connect) {
    net.vpnConnected = false;
    return {
      nextState: next,
      feedback: {
        tone: 'info',
        title: 'Conexión VPN finalizada',
        message: `Se desconectó el túnel seguro hacia ${serverLabel}.`,
      },
      actionLabel: 'Desconectar cliente VPN',
      detail: `Túnel VPN desconectado de ${serverLabel}.`,
    };
  }

  if (!net.internetReachable) {
    net.vpnConnected = false;
    net.vpnError = 'Sin salida a Internet para establecer el túnel VPN';
    return {
      nextState: next,
      feedback: {
        tone: 'error',
        title: 'No se pudo conectar la VPN (sin Internet)',
        message:
          'El cliente VPN no puede alcanzar el servidor remoto porque el equipo no tiene conectividad a Internet operativa.',
      },
      actionLabel: 'Intentar conectar VPN (sin Internet)',
      detail: `Error al conectar con ${serverLabel}: sin acceso a Internet.`,
    };
  }

  const vpnAgentKey = findServiceKey(next.os.services, 'vpnagent');
  if (vpnAgentKey && next.os.services[vpnAgentKey] !== 'running') {
    const status = next.os.services[vpnAgentKey];
    net.vpnConnected = false;
    net.vpnError = `Servicio ${vpnAgentKey} en estado "${status}" — inicie el servicio primero`;
    return {
      nextState: next,
      feedback: {
        tone: 'error',
        title: 'Error de cliente VPN — Servicio vpnagent detenido',
        message: `El servicio del sistema "${vpnAgentKey}" está ${status === 'stuck' ? 'bloqueado' : 'detenido'}. Inícialo primero en Servicios de Windows o desde la consola con "net start vpnagent".`,
      },
      actionLabel: 'Intentar conectar VPN (servicio vpnagent detenido)',
      detail: `Conexión fallida: servicio ${vpnAgentKey} en estado ${status}.`,
    };
  }

  if (
    next.activeDirectory &&
    next.activeDirectory.availableGroups.includes('VPN-Corporativa')
  ) {
    const loggedLower = next.os.loggedUser.toLowerCase();
    const adUser =
      next.activeDirectory.users.find(
        (user) => user.samAccountName.toLowerCase() === loggedLower
      ) ?? next.activeDirectory.users[0];

    if (adUser && !adUser.groups.includes('VPN-Corporativa')) {
      net.vpnConnected = false;
      net.vpnError =
        'Acceso denegado por servidor RADIUS/AD: el usuario no pertenece al grupo VPN-Corporativa';
      return {
        nextState: next,
        feedback: {
          tone: 'error',
          title: 'Acceso VPN denegado — Permiso faltante en Active Directory',
          message: `El servidor RADIUS/AD rechazó a "${adUser.samAccountName}" porque no pertenece al grupo de seguridad "VPN-Corporativa". Revisa y añade el grupo en Active Directory (ADUC) antes de volver a conectar.`,
        },
        actionLabel: 'Intentar conectar VPN (sin grupo AD VPN-Corporativa)',
        detail: `Acceso denegado por RADIUS/AD para ${adUser.samAccountName}: falta grupo VPN-Corporativa.`,
      };
    }
  }

  net.vpnConnected = true;
  net.vpnError = null;

  return {
    nextState: next,
    feedback: {
      tone: 'success',
      title: 'Túnel VPN corporativo conectado',
      message: `Conexión cifrada establecida correctamente con ${serverLabel}. Ya tienes acceso a los servidores internos de la red corporativa.`,
    },
    actionLabel: 'Conectar cliente VPN',
    detail: `Túnel VPN establecido contra ${serverLabel}.`,
  };
}

/**
 * Gestiona la cola de impresión, modo sin conexión y puerto TCP/IP de la impresora en Windows.
 */
export function applyPrinterConfig(
  state: MachineState,
  action: 'clear_queue' | 'toggle_offline' | 'update_port_ip',
  payload?: string
): WindowsToolResult {
  const next = structuredClone(state);
  const { printer } = next;

  if (action === 'clear_queue') {
    const previousCount = printer.queueCount;
    printer.queueCount = 0;
    return {
      nextState: next,
      feedback: {
        tone: 'success',
        title: 'Cola de impresión vaciada',
        message:
          previousCount > 0
            ? `Se cancelaron y limpiaron ${previousCount} documento(s) pendientes en ${printer.name}.`
            : `La cola de ${printer.name} ya se encontraba vacía.`,
      },
      actionLabel: 'Vaciar cola de impresión',
      detail: `Cola de ${printer.name} restablecida a 0 documentos.`,
    };
  }

  if (action === 'toggle_offline') {
    printer.offlineMode = !printer.offlineMode;
    let drainedQueue = false;

    if (!printer.offlineMode && isPrinterOperational(next) && printer.queueCount > 0) {
      printer.queueCount = 0;
      drainedQueue = true;
    }

    return {
      nextState: next,
      feedback: printer.offlineMode
        ? {
            tone: 'warning',
            title: 'Impresora establecida "Sin conexión"',
            message: `${printer.name} fue puesta en modo "Usar impresora sin conexión". Los trabajos quedarán retenidos en cola.`,
          }
        : {
            tone: 'success',
            title: 'Impresora nuevamente en línea',
            message: drainedQueue
              ? `Se desactivó el modo sin conexión en ${printer.name} y se procesaron los trabajos pendientes en cola.`
              : `Se desactivó el modo sin conexión en ${printer.name}.`,
          },
      actionLabel: printer.offlineMode
        ? 'Activar modo sin conexión de impresora'
        : 'Desactivar modo sin conexión de impresora',
      detail: `${printer.name} -> offlineMode: ${printer.offlineMode ? 'true' : 'false'}${drainedQueue ? ' (cola procesada)' : ''}.`,
    };
  }

  // action === 'update_port_ip'
  const newPortIp = (payload ?? '').trim();
  if (!isValidIpv4(newPortIp)) {
    return {
      nextState: next,
      feedback: {
        tone: 'error',
        title: 'IP de puerto TCP/IP inválida',
        message:
          'Introduce una dirección IPv4 válida para el puerto estándar TCP/IP de la impresora (ej. 192.168.10.200).',
      },
      actionLabel: 'Error al actualizar puerto IP de impresora',
      detail: `Dirección inválida proporcionada: "${newPortIp}".`,
    };
  }

  printer.configuredPortIp = newPortIp;
  const matchesRealIp = !printer.ipAddress || printer.configuredPortIp === printer.ipAddress;
  let drainedQueue = false;

  if (isPrinterOperational(next) && printer.queueCount > 0) {
    printer.queueCount = 0;
    drainedQueue = true;
  }

  return {
    nextState: next,
    feedback: matchesRealIp
      ? {
          tone: 'success',
          title: 'Puerto TCP/IP de impresora actualizado',
          message: drainedQueue
            ? `Puerto actualizado a ${newPortIp}. La impresora respondió y la cola pendiente se imprimió correctamente.`
            : `Puerto configurado en ${newPortIp}. Comunicación con ${printer.name} verificada.`,
        }
      : {
          tone: 'warning',
          title: 'Puerto TCP/IP guardado sin respuesta del dispositivo',
          message: `El puerto se apuntó a ${newPortIp}, pero ${printer.name} no responde en esa dirección. Verifica la IP real de la impresora.`,
        },
    actionLabel: `Actualizar puerto IP de impresora (${newPortIp})`,
    detail: `Puerto TCP/IP de ${printer.name} configurado en ${newPortIp}.`,
  };
}

/**
 * Habilita, deshabilita o reinstala el controlador de un dispositivo en el Administrador de dispositivos.
 */
export function applyDeviceManagerAction(
  state: MachineState,
  deviceId: string,
  action: 'enable' | 'disable' | 'reinstall_driver'
): WindowsToolResult {
  const next = structuredClone(state);
  const devices = next.os.devices ?? [];
  const device = devices.find((item) => item.id === deviceId);

  if (!device) {
    return {
      nextState: next,
      feedback: {
        tone: 'error',
        title: 'Dispositivo no encontrado',
        message: `No se encontró el dispositivo con identificador "${deviceId}" en el Administrador de dispositivos.`,
      },
      actionLabel: 'Acción en dispositivo no encontrado',
      detail: `Dispositivo "${deviceId}" no existe en os.devices.`,
    };
  }

  if (action === 'disable') {
    device.status = 'disabled';
  } else {
    device.status = 'ok';
  }

  let networkNote = '';
  if (device.category === 'Red') {
    const net = next.network;
    if (action === 'disable') {
      net.adapterStatus = 'disabled';
      syncNetworkConnectivity(net);
      networkNote = ` El adaptador de red "${net.adapterName}" quedó deshabilitado.`;
    } else {
      net.adapterStatus = net.ethernetConnected ? 'up' : 'disconnected';
      if (
        net.adapterStatus === 'up' &&
        net.dhcpEnabled &&
        net.dhcpServerReachable &&
        !isUsableIpv4(net.ipAddress) &&
        !net.winsockCorrupted
      ) {
        net.ipAddress = net.dhcpAssignedIp;
        net.subnetMask = net.dhcpAssignedMask;
        net.defaultGateway = net.dhcpAssignedGateway;
        if (!net.dnsPrimary) {
          net.dnsPrimary = net.dhcpAssignedDnsPrimary;
          net.dnsSecondary = net.dhcpAssignedDnsSecondary;
        }
      }
      syncNetworkConnectivity(net);
      networkNote =
        net.adapterStatus === 'up'
          ? ` Adaptador "${net.adapterName}" activo (${net.ipAddress}).`
          : ` Adaptador "${net.adapterName}" habilitado, pero el cable Ethernet está desconectado.`;
    }
  }

  const actionTextMap = {
    enable: {
      title: 'Dispositivo habilitado',
      label: `Habilitar dispositivo (${device.name})`,
      verb: 'se habilitó correctamente',
    },
    disable: {
      title: 'Dispositivo deshabilitado',
      label: `Deshabilitar dispositivo (${device.name})`,
      verb: 'se deshabilitó',
    },
    reinstall_driver: {
      title: 'Controlador reinstalado correctamente',
      label: `Reinstalar controlador (${device.name})`,
      verb: `reinstaló su controlador (v${device.driverVersion}) y quedó operativo`,
    },
  } as const;

  const meta = actionTextMap[action];

  return {
    nextState: next,
    feedback: {
      tone: action === 'disable' ? 'warning' : 'success',
      title: meta.title,
      message: `${device.name} ${meta.verb}.${networkNote}`,
    },
    actionLabel: meta.label,
    detail: `Dispositivo "${device.name}" (${device.category}) -> estado: ${device.status}.`,
  };
}
