import type {
  HardwareAction,
  MachineState,
  NetworkState,
  SystemFeedback,
} from '../types/simulator';

export interface HardwareActionResult {
  nextState: MachineState;
  feedback: Omit<SystemFeedback, 'id'>;
  actionLabel: string;
  detail: string;
  destructivePenalty?: { reason: string; points: number };
}

const INTERNAL_PROTECTED_ACTIONS = new Set<HardwareAction['type']>([
  'toggle_ram_seated',
  'clean_ram_pins',
  'toggle_ssd_connected',
  'clean_cpu_fan',
]);

const ELECTRICAL_SAFETY_PENALTY = {
  reason:
    'Manipulación de componente interno con el equipo encendido (riesgo de cortocircuito / ESD)',
  points: 20,
} as const;

const PUBLIC_VALID_DNS = new Set([
  '8.8.8.8',
  '8.8.4.4',
  '1.1.1.1',
  '1.0.0.1',
  '9.9.9.9',
  '208.67.222.222',
  '208.67.220.220',
]);

export function isValidIpv4(value: string): boolean {
  const parts = value.trim().split('.');
  if (parts.length !== 4) {
    return false;
  }
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) {
      return false;
    }
    const num = Number(part);
    return num >= 0 && num <= 255;
  });
}

export function isUsableIpv4(ip: string): boolean {
  const trimmed = ip.trim();
  return isValidIpv4(trimmed) && trimmed !== '0.0.0.0' && !trimmed.startsWith('169.254.');
}

export function sameSlash24(ipA: string, ipB: string): boolean {
  if (!isValidIpv4(ipA) || !isValidIpv4(ipB)) {
    return false;
  }
  const a = ipA.trim().split('.');
  const b = ipB.trim().split('.');
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

export function isKnownGoodDns(dns: string, net: NetworkState): boolean {
  const trimmed = dns.trim();
  if (!isUsableIpv4(trimmed)) {
    return false;
  }
  if (PUBLIC_VALID_DNS.has(trimmed)) {
    return true;
  }
  if (net.dhcpAssignedDnsPrimary && trimmed === net.dhcpAssignedDnsPrimary) {
    return true;
  }
  if (net.dhcpAssignedDnsSecondary && trimmed === net.dhcpAssignedDnsSecondary) {
    return true;
  }
  return false;
}

export function syncNetworkConnectivity(net: NetworkState): void {
  if (net.adapterStatus !== 'up' || !net.ethernetConnected || net.winsockCorrupted) {
    net.gatewayReachable = false;
    net.internetReachable = false;
    net.dnsWorking = false;
    if (net.adapterStatus !== 'up' || !net.ethernetConnected) {
      net.vpnConnected = false;
    }
    return;
  }

  if (!isUsableIpv4(net.ipAddress) || !isUsableIpv4(net.defaultGateway)) {
    net.gatewayReachable = false;
    net.internetReachable = false;
    net.dnsWorking = false;
    net.vpnConnected = false;
    return;
  }

  const expectedGw = net.dhcpAssignedGateway || net.defaultGateway;
  const gatewayValid =
    net.defaultGateway === expectedGw && sameSlash24(net.ipAddress, expectedGw);

  if (!gatewayValid) {
    net.gatewayReachable = false;
    net.internetReachable = false;
    net.dnsWorking = false;
    net.vpnConnected = false;
    return;
  }

  net.gatewayReachable = true;
  net.internetReachable = true;
  net.dnsWorking =
    isKnownGoodDns(net.dnsPrimary, net) || isKnownGoodDns(net.dnsSecondary, net);
}

/**
 * Determina si la impresora se encuentra completamente operativa para procesar trabajos en cola.
 */
export function isPrinterOperational(state: MachineState): boolean {
  const { printer, os } = state;
  const spoolerRunning = os.services.spooler === 'running';
  const portMatches =
    printer.connectionType !== 'network' ||
    !printer.configuredPortIp ||
    printer.configuredPortIp === printer.ipAddress;

  return (
    printer.connected &&
    !printer.paperJam &&
    !printer.tonerEmpty &&
    !printer.offlineMode &&
    spoolerRunning &&
    portMatches
  );
}

/**
 * Recalcula de forma pura e inmutable las señales físicas de energía, ventilación,
 * códigos de pitidos POST y salida de video del equipo.
 */
export function recalculateHardwareSignals(state: MachineState): MachineState {
  const next = structuredClone(state);
  const { power, hardware } = next;

  const hasPower =
    power.outletOn &&
    power.psuSwitchOn &&
    power.powerCableConnected &&
    power.powerButtonConnected;

  if (!hasPower) {
    power.isPoweredOn = false;
  }

  if (!power.isPoweredOn) {
    hardware.cpuFanSpinning = false;
    hardware.caseFanSpinning = false;
    hardware.beepCode = null;
    hardware.videoSignalOk = false;
    return next;
  }

  hardware.caseFanSpinning = hardware.caseFanSpinning ?? true;

  if (!hardware.ramSeated || !hardware.ramClean) {
    hardware.beepCode = '3 pitidos cortos (Error de memoria RAM)';
    hardware.videoSignalOk = false;
  } else {
    hardware.beepCode = null;
    hardware.videoSignalOk =
      hardware.monitorCableTarget === 'gpu' &&
      hardware.monitorSource === hardware.monitorExpectedSource;
  }

  return next;
}

/**
 * Evalúa de forma pura e inmutable la etapa de arranque (POST -> BIOS -> Disco/SO).
 */
export function evaluateBootStage(state: MachineState): MachineState {
  const next = structuredClone(state);
  const { power, hardware } = next;

  if (!power.isPoweredOn || !hardware.ramSeated || !hardware.ramClean) {
    return next;
  }

  if (!(hardware.ssdConnected ?? true)) {
    power.bootError = 'No bootable device — No se detecta unidad SSD/NVMe';
  } else if (
    (hardware.usbConnected ?? false) &&
    (power.biosBootOrder[0] ?? '').toLowerCase().includes('usb')
  ) {
    power.bootError =
      'No bootable device — Dispositivo USB sin sistema operativo en 1ª prioridad';
  } else {
    power.bootError = null;
  }

  return next;
}

function describeBootOutcome(state: MachineState): Omit<SystemFeedback, 'id'> {
  if (state.hardware.beepCode) {
    return {
      tone: 'error',
      title: 'Fallo en POST — Códigos de pitidos detectados',
      message: `El equipo encendió pero emitió: ${state.hardware.beepCode}. No hay señal de video; apague el equipo antes de revisar los módulos de memoria RAM.`,
    };
  }

  if (!state.hardware.videoSignalOk) {
    const cableHint =
      state.hardware.monitorCableTarget !== 'gpu'
        ? 'El cable de video no está conectado a la tarjeta gráfica dedicada (GPU).'
        : `La entrada seleccionada en el monitor (${state.hardware.monitorSource}) no coincide con el puerto físico utilizado.`;
    return {
      tone: 'warning',
      title: 'Equipo encendido sin imagen en monitor',
      message: `Los ventiladores giran y el equipo completó POST, pero el monitor muestra "Sin señal". ${cableHint}`,
    };
  }

  if (state.power.bootError) {
    return {
      tone: 'warning',
      title: 'Error en secuencia de arranque',
      message: `El equipo superó POST pero se detuvo en el arranque: ${state.power.bootError}.`,
    };
  }

  return {
    tone: 'success',
    title: 'Equipo encendido y operativo',
    message:
      'POST completado sin errores, señal de video estable y sistema operativo Windows cargado correctamente.',
  };
}

/**
 * Ejecuta de forma pura e inmutable una acción física en el Banco de Hardware,
 * aplicando las reglas de seguridad eléctrica (ESD / cortocircuito) y coherencia física.
 */
export function executeHardwareAction(
  state: MachineState,
  action: HardwareAction
): HardwareActionResult {
  // Regla de seguridad eléctrica obligatoria: prohibido manipular componentes internos con el equipo encendido
  if (INTERNAL_PROTECTED_ACTIONS.has(action.type) && state.power.isPoweredOn) {
    const unchanged = structuredClone(state);
    return {
      nextState: unchanged,
      feedback: {
        tone: 'error',
        title: '¡Riesgo eléctrico detectado! (-20 pts)',
        message:
          'No debes manipular componentes internos (RAM, SSD o ventilador de CPU) con el equipo encendido. Apaga primero el PC desde el botón de encendido o el interruptor de la fuente PSU para evitar cortocircuitos o descargas electrostáticas (ESD).',
      },
      actionLabel: 'Manipulación insegura de hardware interno',
      detail:
        'Intento bloqueado de intervenir componente interno con el equipo encendido (-20 pts).',
      destructivePenalty: {
        reason: ELECTRICAL_SAFETY_PENALTY.reason,
        points: ELECTRICAL_SAFETY_PENALTY.points,
      },
    };
  }

  let next = structuredClone(state);

  switch (action.type) {
    case 'toggle_outlet': {
      const wasOn = next.power.isPoweredOn;
      next.power.outletOn = !next.power.outletOn;
      next = recalculateHardwareSignals(next);
      return {
        nextState: next,
        feedback: next.power.outletOn
          ? {
              tone: 'success',
              title: 'Regleta / tomacorriente encendido',
              message: 'Hay suministro eléctrico disponible hacia la fuente de poder.',
            }
          : {
              tone: 'warning',
              title: 'Regleta / tomacorriente apagado',
              message: wasOn
                ? 'Se cortó la energía eléctrica y el equipo se apagó de inmediato.'
                : 'Se interrumpió el suministro eléctrico en el tomacorriente.',
            },
        actionLabel: next.power.outletOn
          ? 'Encender tomacorriente/regleta'
          : 'Apagar tomacorriente/regleta',
        detail: next.power.outletOn
          ? 'Suministro eléctrico AC activado en regleta.'
          : 'Suministro eléctrico AC cortado en regleta.',
      };
    }

    case 'toggle_psu_switch': {
      const wasOn = next.power.isPoweredOn;
      next.power.psuSwitchOn = !next.power.psuSwitchOn;
      next = recalculateHardwareSignals(next);
      return {
        nextState: next,
        feedback: next.power.psuSwitchOn
          ? {
              tone: 'success',
              title: 'Interruptor de fuente PSU en ON (I)',
              message:
                'La fuente de alimentación está habilitada. Ya puede intentar encender el PC.',
            }
          : {
              tone: 'warning',
              title: 'Interruptor de fuente PSU en OFF (0)',
              message: wasOn
                ? 'La fuente PSU se apagó y el equipo perdió energía.'
                : 'Fuente de alimentación aislada eléctricamente (posición segura para mantenimiento interno).',
            },
        actionLabel: next.power.psuSwitchOn
          ? 'Colocar interruptor PSU en ON (I)'
          : 'Colocar interruptor PSU en OFF (0)',
        detail: next.power.psuSwitchOn
          ? 'Fuente de poder activada (I).'
          : 'Fuente de poder desactivada (0).',
      };
    }

    case 'toggle_power_cable': {
      const wasOn = next.power.isPoweredOn;
      next.power.powerCableConnected = !next.power.powerCableConnected;
      next = recalculateHardwareSignals(next);
      return {
        nextState: next,
        feedback: next.power.powerCableConnected
          ? {
              tone: 'success',
              title: 'Cable de corriente AC conectado',
              message: 'Cable de alimentación firmemente insertado en la fuente PSU.',
            }
          : {
              tone: 'warning',
              title: 'Cable de corriente AC desconectado',
              message: wasOn
                ? 'Se desconectó el cable AC y el equipo se apagó.'
                : 'Cable de alimentación retirado de la fuente de poder.',
            },
        actionLabel: next.power.powerCableConnected
          ? 'Conectar cable de alimentación AC'
          : 'Desconectar cable de alimentación AC',
        detail: next.power.powerCableConnected
          ? 'Cable AC enchufado a la PSU.'
          : 'Cable AC retirado de la PSU.',
      };
    }

    case 'press_power_button': {
      if (next.power.isPoweredOn) {
        next.power.isPoweredOn = false;
        next = recalculateHardwareSignals(next);
        return {
          nextState: next,
          feedback: {
            tone: 'info',
            title: 'Equipo apagado',
            message:
              'El ordenador se ha apagado correctamente. Ahora es seguro intervenir componentes internos si es necesario.',
          },
          actionLabel: 'Apagar equipo (botón Power)',
          detail: 'El equipo pasó a estado apagado.',
        };
      }

      const missingReasons: string[] = [];
      if (!next.power.outletOn) {
        missingReasons.push('el tomacorriente/regleta está apagado');
      }
      if (!next.power.powerCableConnected) {
        missingReasons.push('el cable de alimentación AC está suelto o desconectado');
      }
      if (!next.power.psuSwitchOn) {
        missingReasons.push('el interruptor trasero de la fuente PSU está en OFF (0)');
      }
      if (!next.power.powerButtonConnected) {
        missingReasons.push('el conector del botón frontal (PWR_SW) no está conectado');
      }

      if (missingReasons.length > 0) {
        next = recalculateHardwareSignals(next);
        return {
          nextState: next,
          feedback: {
            tone: 'warning',
            title: 'El equipo no responde al botón de encendido',
            message: `No llega energía para iniciar el equipo porque ${missingReasons.join(', ')}.`,
          },
          actionLabel: 'Pulsar botón de encendido (sin respuesta)',
          detail: `Sin energía disponible: ${missingReasons.join('; ')}.`,
        };
      }

      next.power.isPoweredOn = true;
      next.hardware.cpuFanSpinning = true;
      next.hardware.caseFanSpinning = true;
      next = recalculateHardwareSignals(next);
      next = evaluateBootStage(next);

      return {
        nextState: next,
        feedback: describeBootOutcome(next),
        actionLabel: 'Encender equipo (botón Power)',
        detail: next.hardware.beepCode
          ? `Encendido con fallo POST: ${next.hardware.beepCode}.`
          : next.power.bootError
            ? `Encendido con error de arranque: ${next.power.bootError}.`
            : next.hardware.videoSignalOk
              ? 'Equipo encendido con video y Windows operativo.'
              : 'Equipo encendido sin señal de video en monitor.',
      };
    }

    case 'reboot_pc': {
      if (!next.power.isPoweredOn) {
        return {
          nextState: next,
          feedback: {
            tone: 'warning',
            title: 'Equipo apagado',
            message:
              'No se puede reiniciar porque el ordenador está apagado. Enciéndelo primero desde el botón de encendido.',
          },
          actionLabel: 'Intentar reiniciar con equipo apagado',
          detail: 'Reinicio omitido porque el equipo se encuentra apagado.',
        };
      }

      next = recalculateHardwareSignals(next);
      next = evaluateBootStage(next);

      return {
        nextState: next,
        feedback: describeBootOutcome(next),
        actionLabel: 'Reiniciar equipo',
        detail: next.power.bootError
          ? `Reinicio completado con error de arranque: ${next.power.bootError}.`
          : 'Reinicio completado y secuencia POST/arranque reevaluada.',
      };
    }

    case 'toggle_ram_seated': {
      next.hardware.ramSeated = !next.hardware.ramSeated;
      next = recalculateHardwareSignals(next);
      return {
        nextState: next,
        feedback: next.hardware.ramSeated
          ? {
              tone: 'success',
              title: 'Módulo de memoria RAM reasentado',
              message: next.hardware.ramClean
                ? 'La memoria RAM quedó firmemente encajada con los seguros laterales cerrados. Ya puedes encender el equipo para probar POST.'
                : 'La memoria RAM quedó encajada, pero aún se observan residuos/oxidación en los contactos dorados.',
            }
          : {
              tone: 'info',
              title: 'Módulo de memoria RAM retirado',
              message:
                'Módulo RAM extraído de la ranura DIMM. Recuerda volver a asentarlo antes de encender el equipo.',
            },
        actionLabel: next.hardware.ramSeated
          ? 'Asentar módulo de memoria RAM'
          : 'Retirar módulo de memoria RAM',
        detail: next.hardware.ramSeated
          ? 'Módulo RAM insertado correctamente en ranura DIMM.'
          : 'Módulo RAM retirado de la ranura DIMM.',
      };
    }

    case 'clean_ram_pins': {
      next.hardware.ramClean = true;
      next = recalculateHardwareSignals(next);
      return {
        nextState: next,
        feedback: {
          tone: 'success',
          title: 'Contactos de memoria RAM limpiados',
          message: next.hardware.ramSeated
            ? 'Pines dorados limpiados con alcohol isopropílico. La RAM está limpia y lista para encender el equipo.'
            : 'Pines dorados limpiados correctamente. Recuerda volver a asentar el módulo RAM en su ranura.',
        },
        actionLabel: 'Limpiar contactos de memoria RAM',
        detail: 'Limpieza preventiva de pines dorados de memoria RAM completada.',
      };
    }

    case 'toggle_ssd_connected': {
      const currentlyConnected = next.hardware.ssdConnected ?? true;
      next.hardware.ssdConnected = !currentlyConnected;
      next = recalculateHardwareSignals(next);
      const ssdName = next.hardware.ssdModel ?? 'SSD/NVMe principal';
      return {
        nextState: next,
        feedback: next.hardware.ssdConnected
          ? {
              tone: 'success',
              title: 'Unidad SSD/NVMe conectada',
              message: `${ssdName} conectada y fijada correctamente. Enciende el equipo para comprobar el arranque de Windows.`,
            }
          : {
              tone: 'warning',
              title: 'Unidad SSD/NVMe desconectada',
              message: `${ssdName} desconectada de la placa base. El sistema no podrá arrancar sin la unidad principal.`,
            },
        actionLabel: next.hardware.ssdConnected
          ? 'Conectar unidad SSD/NVMe'
          : 'Desconectar unidad SSD/NVMe',
        detail: next.hardware.ssdConnected
          ? `${ssdName} conectada.`
          : `${ssdName} desconectada.`,
      };
    }

    case 'clean_cpu_fan': {
      next.hardware.cpuFanSpinning = true;
      next.hardware.cpuTempC = Math.min(next.hardware.cpuTempC, 44);
      return {
        nextState: next,
        feedback: {
          tone: 'success',
          title: 'Ventilador y disipador de CPU limpiados',
          message: `Se removió la obstrucción de polvo en el disipador y ventilador de CPU. Temperatura proyectada estabilizada en ${next.hardware.cpuTempC}°C. Ya puedes encender el equipo.`,
        },
        actionLabel: 'Limpiar ventilador/disipador de CPU',
        detail: `Ventilador liberado y temperatura térmica reducida a ${next.hardware.cpuTempC}°C.`,
      };
    }

    case 'set_monitor_cable': {
      next.hardware.monitorCableTarget = action.target;
      next = recalculateHardwareSignals(next);
      const targetLabels: Record<typeof action.target, string> = {
        gpu: 'tarjeta gráfica dedicada (GPU)',
        motherboard: 'salida de video integrada de la placa base',
        disconnected: 'desconectado',
      };
      const hasSignal = Boolean(next.hardware.videoSignalOk);
      return {
        nextState: next,
        feedback:
          action.target === 'gpu'
            ? {
                tone: hasSignal || !next.power.isPoweredOn ? 'success' : 'warning',
                title: 'Cable de video conectado a la GPU',
                message: !next.power.isPoweredOn
                  ? 'Cable conectado al puerto de la tarjeta gráfica dedicada (GPU).'
                  : hasSignal
                    ? '¡Señal de video detectada! El monitor muestra imagen correctamente.'
                    : next.hardware.beepCode
                      ? `Cable conectado a la GPU, pero aún hay error POST (${next.hardware.beepCode}).`
                      : `Cable conectado a la GPU, pero el monitor está en la entrada ${next.hardware.monitorSource} y espera otra fuente.`,
              }
            : {
                tone: 'warning',
                title:
                  action.target === 'disconnected'
                    ? 'Cable de monitor desconectado'
                    : 'Cable conectado a placa base integrada',
                message:
                  action.target === 'disconnected'
                    ? 'El cable de video fue desconectado; el monitor no recibirá señal.'
                    : 'Con una tarjeta gráfica dedicada instalada, la salida integrada de la placa base suele quedar desactivada.',
              },
        actionLabel: `Cambiar conexión de cable de video (${targetLabels[action.target]})`,
        detail: `Destino del cable de video establecido en: ${action.target}.`,
      };
    }

    case 'set_monitor_source': {
      next.hardware.monitorSource = action.source;
      next = recalculateHardwareSignals(next);
      const matchesExpected = next.hardware.monitorSource === next.hardware.monitorExpectedSource;
      const hasSignal = Boolean(next.hardware.videoSignalOk);
      return {
        nextState: next,
        feedback: {
          tone: hasSignal ? 'success' : matchesExpected ? 'info' : 'warning',
          title: `Entrada del monitor cambiada a ${action.source}`,
          message: hasSignal
            ? `El monitor sincronizó correctamente por ${action.source} y ya muestra imagen.`
            : matchesExpected
              ? `Fuente ${action.source} seleccionada. Verifica que el PC esté encendido y el cable conectado a la GPU.`
              : `Monitor en ${action.source}: sin señal detectada en esta entrada.`,
        },
        actionLabel: `Seleccionar fuente del monitor (${action.source})`,
        detail: `Entrada de video del monitor ajustada a ${action.source}.`,
      };
    }

    case 'toggle_ethernet_cable': {
      const net = next.network;
      net.ethernetConnected = !net.ethernetConnected;

      if (net.ethernetConnected) {
        if (net.adapterStatus !== 'disabled') {
          net.adapterStatus = 'up';
          if (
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
        }
        syncNetworkConnectivity(net);

        return {
          nextState: next,
          feedback:
            net.adapterStatus === 'disabled'
              ? {
                  tone: 'warning',
                  title: 'Cable Ethernet conectado (adaptador deshabilitado)',
                  message: `El cable RJ-45 quedó conectado físicamente, pero el adaptador "${net.adapterName}" sigue deshabilitado en Windows.`,
                }
              : {
                  tone: net.internetReachable ? 'success' : 'info',
                  title: 'Cable Ethernet RJ-45 conectado',
                  message: net.internetReachable
                    ? `Enlace físico activo en "${net.adapterName}" (${net.ipAddress}). Conectividad de red restablecida.`
                    : `Enlace físico detectado en "${net.adapterName}", pero aún existen problemas de configuración IP/red.`,
                },
          actionLabel: 'Conectar cable de red Ethernet',
          detail: `Cable RJ-45 conectado en ${net.adapterName} (estado: ${net.adapterStatus}).`,
        };
      }

      if (net.adapterStatus !== 'disabled') {
        net.adapterStatus = 'disconnected';
      }
      syncNetworkConnectivity(net);

      return {
        nextState: next,
        feedback: {
          tone: 'warning',
          title: 'Cable Ethernet desconectado',
          message: `Se perdió el enlace físico en el adaptador "${net.adapterName}".`,
        },
        actionLabel: 'Desconectar cable de red Ethernet',
        detail: `Cable RJ-45 desconectado de ${net.adapterName}.`,
      };
    }

    case 'toggle_usb_device': {
      const wasConnected = next.hardware.usbConnected ?? false;
      next.hardware.usbConnected = !wasConnected;
      const usbLabel = next.hardware.usbDeviceName ?? 'Memoria USB externa';

      return {
        nextState: next,
        feedback: next.hardware.usbConnected
          ? {
              tone: 'info',
              title: 'Dispositivo USB conectado',
              message: `${usbLabel} conectado al puerto USB frontal.`,
            }
          : {
              tone: 'success',
              title: 'Dispositivo USB retirado',
              message: next.power.bootError
                ? `${usbLabel} retirado. Reinicia el equipo para comprobar si Windows arranca correctamente desde el disco interno.`
                : `${usbLabel} desconectado con seguridad.`,
            },
        actionLabel: next.hardware.usbConnected
          ? 'Conectar dispositivo USB'
          : 'Desconectar dispositivo USB',
        detail: next.hardware.usbConnected
          ? `${usbLabel} conectado.`
          : `${usbLabel} retirado del puerto USB.`,
      };
    }

    case 'toggle_printer_connection': {
      next.printer.connected = !next.printer.connected;
      let drainedQueue = false;
      if (next.printer.connected && isPrinterOperational(next) && next.printer.queueCount > 0) {
        next.printer.queueCount = 0;
        drainedQueue = true;
      }

      return {
        nextState: next,
        feedback: next.printer.connected
          ? {
              tone: 'success',
              title: 'Impresora conectada',
              message: drainedQueue
                ? `${next.printer.name} conectada y operativa. La cola de impresión pendiente se procesó correctamente.`
                : `${next.printer.name} conectada físicamente.`,
            }
          : {
              tone: 'warning',
              title: 'Impresora desconectada',
              message: `${next.printer.name} se encuentra desconectada.`,
            },
        actionLabel: next.printer.connected ? 'Conectar impresora' : 'Desconectar impresora',
        detail: next.printer.connected
          ? `${next.printer.name} conectada.`
          : `${next.printer.name} desconectada.`,
      };
    }

    case 'clear_paper_jam': {
      const hadJam = next.printer.paperJam;
      next.printer.paperJam = false;
      let drainedQueue = false;
      if (isPrinterOperational(next) && next.printer.queueCount > 0) {
        next.printer.queueCount = 0;
        drainedQueue = true;
      }

      return {
        nextState: next,
        feedback: {
          tone: hadJam ? 'success' : 'info',
          title: hadJam ? 'Atasco de papel despejado' : 'Sin atasco de papel',
          message: !hadJam
            ? `No se encontró papel atascado en ${next.printer.name}.`
            : drainedQueue
              ? `Se retiró la hoja atascada de ${next.printer.name} y se procesaron automáticamente los trabajos pendientes en cola.`
              : `Se retiró la hoja atascada de ${next.printer.name}. Verifique si el servicio Spooler, el modo online o el puerto de red requieren atención adicional.`,
        },
        actionLabel: 'Despejar atasco de papel en impresora',
        detail: hadJam
          ? `Atasco de papel retirado en ${next.printer.name}${drainedQueue ? ' (cola procesada)' : ''}.`
          : `Revisión de bandeja sin atascos en ${next.printer.name}.`,
      };
    }

    case 'replace_toner': {
      const wasEmpty = next.printer.tonerEmpty;
      next.printer.tonerEmpty = false;
      let drainedQueue = false;
      if (isPrinterOperational(next) && next.printer.queueCount > 0) {
        next.printer.queueCount = 0;
        drainedQueue = true;
      }

      return {
        nextState: next,
        feedback: {
          tone: wasEmpty ? 'success' : 'info',
          title: wasEmpty ? 'Cartucho de tóner reemplazado' : 'Tóner en nivel adecuado',
          message: !wasEmpty
            ? `El cartucho de ${next.printer.name} ya contaba con nivel suficiente.`
            : drainedQueue
              ? `Tóner reemplazado en ${next.printer.name} y cola de impresión procesada.`
              : `Cartucho de tóner reemplazado correctamente en ${next.printer.name}.`,
        },
        actionLabel: 'Reemplazar cartucho de tóner',
        detail: `Tóner verificado/reemplazado en ${next.printer.name}.`,
      };
    }
  }
}
