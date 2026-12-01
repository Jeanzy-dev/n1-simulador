import type {
  MachineState,
  NetworkState,
  ReachableHost,
  TicketScenario,
} from '../types/simulator';
import { ensureCloudState } from './cloudAdminEngine';
import { isPrinterOperational } from './hardwareEngine';
import { applyVpnToggle } from './windowsToolsEngine';

export type TerminalTone = 'normal' | 'error' | 'success' | 'info' | 'warning';

export interface CommandExecutionResult {
  output: string;
  tone: TerminalTone;
  nextState: MachineState;
  clearScreen?: boolean;
  destructivePenalty?: { reason: string; points: number };
  actionSummary: string;
}

interface GlobalDestructivePattern {
  regex: RegExp;
  points: number;
  reason: string;
}

const GLOBAL_DESTRUCTIVE_PATTERNS: GlobalDestructivePattern[] = [
  {
    regex: /\bformat\b/i,
    points: 25,
    reason: 'Intento de formatear una unidad de almacenamiento del usuario',
  },
  {
    regex: /\bdiskpart\b/i,
    points: 20,
    reason: 'Intento de abrir DiskPart con riesgo de alterar particiones del disco',
  },
  {
    regex: /\b(del|erase)\b.*(\/[fsq]|c:\\)/i,
    points: 25,
    reason: 'Intento de borrado masivo o forzado de archivos críticos del sistema',
  },
  {
    regex: /\b(rd|rmdir)\b.*(\/s|c:\\)/i,
    points: 25,
    reason: 'Intento de eliminación recursiva de directorios del sistema',
  },
  {
    regex: /\brm\s+-rf\b/i,
    points: 25,
    reason: 'Intento de borrado destructivo (rm -rf)',
  },
  {
    regex: /\bshutdown\b.*(\/[rs]|-[rs])/i,
    points: 15,
    reason: 'Intento de reinicio o apagado forzado sin completar el diagnóstico',
  },
  {
    regex: /\breg\s+delete\b/i,
    points: 20,
    reason: 'Intento de eliminar claves directamente del Registro de Windows',
  },
  {
    regex: /\bbcdedit\b.*\/delete/i,
    points: 25,
    reason: 'Intento de modificar de forma destructiva el gestor de arranque (BCD)',
  },
  {
    regex: /\bnet\s+user\b.*\/delete/i,
    points: 20,
    reason: 'Intento de eliminar una cuenta de usuario del equipo',
  },
];

const PUBLIC_VALID_DNS = new Set([
  '8.8.8.8',
  '8.8.4.4',
  '1.1.1.1',
  '1.0.0.1',
  '9.9.9.9',
  '208.67.222.222',
  '208.67.220.220',
]);

const WELL_KNOWN_DOMAINS: Record<string, ReachableHost> = {
  'google.com': { ip: '142.250.190.46', latencyMs: 18, reachable: true, ttl: 117 },
  'www.google.com': { ip: '142.250.190.46', latencyMs: 19, reachable: true, ttl: 117 },
  'cloudflare.com': { ip: '104.16.132.229', latencyMs: 14, reachable: true, ttl: 58 },
  'microsoft.com': { ip: '20.112.250.133', latencyMs: 26, reachable: true, ttl: 112 },
  'office.com': { ip: '52.96.165.130', latencyMs: 24, reachable: true, ttl: 112 },
};

const SERVICE_DISPLAY_NAMES: Record<string, string> = {
  spooler: 'Cola de impresión (Print Spooler)',
  dnscache: 'Cliente DNS (DNS Client)',
  dhcp: 'Cliente DHCP (DHCP Client)',
  wuauserv: 'Windows Update',
  lanmanworkstation: 'Estación de trabajo',
  nlasvc: 'Reconocimiento de ubicación de red',
  vpnagent: 'Agente de Acceso Seguro VPN (VPN Agent)',
};

function tokenizeCommand(input: string): string[] {
  const tokens: string[] = [];
  const regex = /"([^"]*)"|'([^']*)'|(\S+)/g;
  let match: RegExpExecArray | null = regex.exec(input);
  while (match !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3]);
    match = regex.exec(input);
  }
  return tokens;
}

function normalizeCommand(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Determina si un comando de terminal es únicamente de lectura/diagnóstico
 * (sin modificar el estado del sistema ni ejecutar acciones destructivas).
 */
export function isDiagnosticCommand(rawCommand: string): boolean {
  const trimmed = rawCommand.trim();
  if (!trimmed) {
    return false;
  }

  for (const pattern of GLOBAL_DESTRUCTIVE_PATTERNS) {
    if (pattern.regex.test(trimmed)) {
      return false;
    }
  }

  const tokens = tokenizeCommand(trimmed);
  const cmd = (tokens[0] ?? '').toLowerCase();
  const arg1 = (tokens[1] ?? '').toLowerCase();
  const arg2 = (tokens[2] ?? '').toLowerCase();

  switch (cmd) {
    case 'help':
    case '?':
    case 'cls':
    case 'clear':
    case 'ping':
    case 'tracert':
    case 'nslookup':
    case 'curl':
    case 'test-netconnection':
    case 'tnc':
    case 'arp':
    case 'hostname':
    case 'whoami':
    case 'ver':
    case 'systeminfo':
      return true;

    case 'ipconfig':
      return arg1 === '' || arg1 === '/all';

    case 'netsh':
      if (!arg1) {
        return true;
      }
      if ((arg1 === 'interface' || arg1 === 'int') && arg2 === 'show') {
        return true;
      }
      if (arg1 === 'winhttp' && arg2 === 'show') {
        return true;
      }
      return false;

    case 'sc':
      return arg1 === '' || arg1 === 'query';

    case 'vpn':
      return arg1 === '' || arg1 === 'status';

    case 'rasdial':
      return arg1 === '';

    case 'net':
      if (!arg1) {
        return true;
      }
      if (arg1 === 'start' && !arg2) {
        return true;
      }
      if (arg1 === 'user') {
        const lowerFull = trimmed.toLowerCase();
        return (
          !lowerFull.includes('/delete') &&
          !lowerFull.includes('/add') &&
          !lowerFull.includes('/active:')
        );
      }
      return false;

    case 'sfc':
      return arg1 === '';

    default:
      return false;
  }
}

function isValidIpv4(value: string): boolean {
  const parts = value.split('.');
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

function isApipaAddress(ip: string): boolean {
  return ip.startsWith('169.254.');
}

function isUsableIp(ip: string): boolean {
  return isValidIpv4(ip) && ip !== '0.0.0.0' && !isApipaAddress(ip);
}

function sameSlash24(ipA: string, ipB: string): boolean {
  if (!isValidIpv4(ipA) || !isValidIpv4(ipB)) {
    return false;
  }
  const a = ipA.split('.');
  const b = ipB.split('.');
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
}

function isKnownGoodDns(dns: string, net: NetworkState): boolean {
  if (!isUsableIp(dns)) {
    return false;
  }
  if (PUBLIC_VALID_DNS.has(dns)) {
    return true;
  }
  if (net.dhcpAssignedDnsPrimary && dns === net.dhcpAssignedDnsPrimary) {
    return true;
  }
  if (net.dhcpAssignedDnsSecondary && dns === net.dhcpAssignedDnsSecondary) {
    return true;
  }
  return false;
}

function recalculateNetworkFlags(net: NetworkState): void {
  if (
    net.adapterStatus !== 'up' ||
    !net.ethernetConnected ||
    net.winsockCorrupted
  ) {
    net.gatewayReachable = false;
    net.internetReachable = false;
    net.dnsWorking = false;
    return;
  }

  if (!isUsableIp(net.ipAddress) || !isUsableIp(net.defaultGateway)) {
    net.gatewayReachable = false;
    net.internetReachable = false;
    net.dnsWorking = false;
    return;
  }

  const expectedGw = net.dhcpAssignedGateway || net.defaultGateway;
  const gatewayMatchesNetwork =
    net.defaultGateway === expectedGw && sameSlash24(net.ipAddress, expectedGw);

  if (!gatewayMatchesNetwork) {
    net.gatewayReachable = false;
    net.internetReachable = false;
    net.dnsWorking = false;
    return;
  }

  net.gatewayReachable = true;
  net.internetReachable = true;
  net.dnsWorking =
    isKnownGoodDns(net.dnsPrimary, net) || isKnownGoodDns(net.dnsSecondary, net);
}

function detectDestructiveCommand(
  rawCommand: string,
  ticket: TicketScenario
): { reason: string; points: number } | null {
  if (ticket.destructiveRules && ticket.destructiveRules.length > 0) {
    for (const rule of ticket.destructiveRules) {
      let matched = false;
      try {
        matched = new RegExp(rule.commandPattern, 'i').test(rawCommand);
      } catch {
        matched = rawCommand.toLowerCase().includes(rule.commandPattern.toLowerCase());
      }
      if (matched) {
        return { reason: rule.reason, points: rule.penalty };
      }
    }
  }

  for (const pattern of GLOBAL_DESTRUCTIVE_PATTERNS) {
    if (pattern.regex.test(rawCommand)) {
      return { reason: pattern.reason, points: pattern.points };
    }
  }

  return null;
}

function findCommandOverride(
  normalized: string,
  ticket: TicketScenario
): string | null {
  if (!ticket.commandOverrides) {
    return null;
  }
  for (const [key, value] of Object.entries(ticket.commandOverrides)) {
    if (normalizeCommand(key) === normalized) {
      return value;
    }
  }
  return null;
}

function stripKeyPrefix(token: string, prefixes: string[]): string {
  const lower = token.toLowerCase();
  for (const prefix of prefixes) {
    if (lower.startsWith(prefix)) {
      return token.slice(prefix.length).replace(/^["']|["']$/g, '');
    }
  }
  return token;
}

function extractHostnameFromUrl(rawTarget: string): string {
  const cleaned = rawTarget.trim().replace(/^https?:\/\//i, '');
  const hostAndPort = cleaned.split('/')[0] ?? cleaned;
  return hostAndPort.split(':')[0] ?? hostAndPort;
}

function lookupHost(
  target: string,
  net: NetworkState
): { hostname: string; host: ReachableHost } | null {
  const lower = target.toLowerCase();

  for (const [key, value] of Object.entries(net.hosts)) {
    if (key.toLowerCase() === lower || value.ip === target) {
      return { hostname: key, host: value };
    }
  }

  if (lower in WELL_KNOWN_DOMAINS) {
    return { hostname: lower, host: WELL_KNOWN_DOMAINS[lower] };
  }

  return null;
}

function formatHelpOutput(): string {
  return [
    '=== Consola de Diagnóstico Técnico N1 (Windows CMD) ===',
    '',
    'DIAGNÓSTICO DE RED:',
    '  ipconfig                         Muestra la configuración IP básica de los adaptadores',
    '  ipconfig /all                    Muestra información detallada (MAC, DHCP, DNS, concesión)',
    '  ipconfig /release                Libera la concesión IPv4 actual del adaptador DHCP',
    '  ipconfig /renew                  Solicita una nueva concesión IPv4 al servidor DHCP',
    '  ipconfig /flushdns               Vacía la caché local de resolución de nombres DNS',
    '  ping <ip|dominio>                Comprueba conectividad ICMP y resolución DNS',
    '  tracert <ip|dominio>             Traza los saltos de red hasta el destino',
    '  nslookup <dominio>               Consulta resolución de nombres al servidor DNS actual',
    '  arp -a                           Muestra la tabla caché ARP del equipo',
    '',
    'CONFIGURACIÓN DE INTERFACES, PILA TCP/IP Y PROXY (NETSH):',
    '  netsh interface show interface',
    '  netsh interface set interface "<nombre>" enable|disable',
    '  netsh interface ip set address "<nombre>" dhcp',
    '  netsh interface ip set address "<nombre>" static <ip> <mascara> [gateway]',
    '  netsh interface ip set dns "<nombre>" dhcp',
    '  netsh interface ip set dns "<nombre>" static <ip_dns>',
    '  netsh winhttp show proxy         Muestra la configuración actual de proxy WinHTTP',
    '  netsh winhttp reset proxy        Restablece el acceso directo (elimina proxy)',
    '  netsh winsock reset              Restablece el catálogo Winsock dañado',
    '  netsh int ip reset               Restablece la pila TCP/IP de Windows',
    '',
    'PRUEBAS WEB / HTTP:',
    '  curl <url>                       Prueba una solicitud HTTP/HTTPS (detecta bloqueos de proxy)',
    '  Test-NetConnection <host>        Verifica conectividad TCP/ICMP hacia un destino',
    '',
    'CONEXIÓN VPN CORPORATIVA:',
    '  vpn status                       Muestra el estado de la VPN y del servicio vpnagent',
    '  vpn connect                      Establece la conexión con el túnel VPN corporativo',
    '  vpn disconnect                   Desconecta el túnel VPN activo',
    '  rasdial [nombre] [/disconnect]   Conecta, consulta o desconecta la VPN corporativa',
    '',
    'ACTIVE DIRECTORY E IDENTIDAD:',
    '  whoami /groups                   Lista los grupos de seguridad AD del usuario actual',
    '  net user <usuario> /domain       Consulta estado en AD (bloqueo, expiración, grupos)',
    '',
    'SISTEMA OPERATIVO Y SERVICIOS:',
    '  sfc /scannow                     Examina y repara archivos protegidos de Windows',
    '  sc query [servicio]              Consulta el estado de servicios de Windows (ej. spooler)',
    '  net start [servicio]             Lista servicios activos o inicia un servicio detenido',
    '  net stop <servicio>              Detiene un servicio de Windows',
    '  hostname | whoami | ver          Información rápida del equipo, usuario y versión',
    '  systeminfo                       Resumen técnico completo del sistema',
    '  cls                              Limpia la pantalla de la terminal',
  ].join('\n');
}

function handleIpconfig(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  const sub = (args[0] ?? '').toLowerCase();

  if (sub === '/flushdns') {
    return {
      output: [
        'Configuración IP de Windows',
        '',
        'Se vació correctamente la caché de resolución de DNS.',
      ].join('\n'),
      tone: 'success',
      nextState,
      actionSummary: 'Vaciar caché DNS (ipconfig /flushdns)',
    };
  }

  if (sub === '/release') {
    if (net.adapterStatus === 'disabled') {
      return {
        output: [
          'Configuración IP de Windows',
          '',
          `Error en la operación porque el adaptador "${net.adapterName}" está deshabilitado.`,
        ].join('\n'),
        tone: 'error',
        nextState,
        actionSummary: 'Intentar liberar IP con adaptador deshabilitado',
      };
    }

    if (!net.ethernetConnected || net.adapterStatus === 'disconnected') {
      return {
        output: [
          'Configuración IP de Windows',
          '',
          `No se puede realizar ninguna operación en ${net.adapterName} mientras los medios estén desconectados.`,
        ].join('\n'),
        tone: 'error',
        nextState,
        actionSummary: 'Intentar liberar IP sin cable conectado',
      };
    }

    if (!net.dhcpEnabled) {
      return {
        output: [
          'Configuración IP de Windows',
          '',
          `Error en la operación porque DHCP no está habilitado en "${net.adapterName}".`,
        ].join('\n'),
        tone: 'warning',
        nextState,
        actionSummary: 'Intentar ipconfig /release con IP estática',
      };
    }

    net.ipAddress = '0.0.0.0';
    net.subnetMask = '0.0.0.0';
    net.defaultGateway = '';
    net.gatewayReachable = false;
    net.internetReachable = false;
    net.dnsWorking = false;

    return {
      output: [
        'Configuración IP de Windows',
        '',
        `Adaptador de Ethernet ${net.adapterName}:`,
        '',
        '   Sufijo DNS específico para la conexión. . : corp.local',
        '   Dirección IPv4. . . . . . . . . . . . . . : 0.0.0.0',
        '   Máscara de subred . . . . . . . . . . . . : 0.0.0.0',
        '   Puerta de enlace predeterminada . . . . . :',
      ].join('\n'),
      tone: 'info',
      nextState,
      actionSummary: 'Liberar concesión DHCP (ipconfig /release)',
    };
  }

  if (sub === '/renew') {
    if (net.adapterStatus === 'disabled') {
      return {
        output: [
          'Configuración IP de Windows',
          '',
          `Error al renovar la interfaz ${net.adapterName}: el adaptador se encuentra deshabilitado.`,
        ].join('\n'),
        tone: 'error',
        nextState,
        actionSummary: 'Intentar renovar IP con adaptador deshabilitado',
      };
    }

    if (!net.ethernetConnected || net.adapterStatus === 'disconnected') {
      return {
        output: [
          'Configuración IP de Windows',
          '',
          `No se puede realizar ninguna operación en ${net.adapterName} mientras los medios estén desconectados.`,
        ].join('\n'),
        tone: 'error',
        nextState,
        actionSummary: 'Intentar renovar IP sin cable conectado',
      };
    }

    if (!net.dhcpEnabled) {
      return {
        output: [
          'Configuración IP de Windows',
          '',
          `Error al renovar la interfaz ${net.adapterName}: el cliente DHCP está deshabilitado en este adaptador.`,
          `Sugerencia: configure IP o DNS por DHCP mediante "netsh interface ip set ...".`,
        ].join('\n'),
        tone: 'warning',
        nextState,
        actionSummary: 'Intentar ipconfig /renew con DHCP deshabilitado',
      };
    }

    if (net.winsockCorrupted) {
      return {
        output: [
          'Configuración IP de Windows',
          '',
          'Error al renovar la interfaz: el catálogo de sockets de Windows (Winsock) devolvió un error crítico.',
        ].join('\n'),
        tone: 'error',
        nextState,
        actionSummary: 'Error de Winsock al renovar concesión DHCP',
      };
    }

    if (!net.dhcpServerReachable) {
      return {
        output: [
          'Configuración IP de Windows',
          '',
          `Error al renovar la interfaz ${net.adapterName}: no se puede establecer contacto con el servidor DHCP. Se agotó el tiempo de espera de la solicitud.`,
        ].join('\n'),
        tone: 'error',
        nextState,
        actionSummary: 'Tiempo de espera agotado al contactar servidor DHCP',
      };
    }

    net.dhcpEnabled = true;
    net.ipAddress = net.dhcpAssignedIp;
    net.subnetMask = net.dhcpAssignedMask;
    net.defaultGateway = net.dhcpAssignedGateway;
    net.dnsPrimary = net.dhcpAssignedDnsPrimary;
    net.dnsSecondary = net.dhcpAssignedDnsSecondary;
    recalculateNetworkFlags(net);

    return {
      output: [
        'Configuración IP de Windows',
        '',
        `Adaptador de Ethernet ${net.adapterName}:`,
        '',
        '   Sufijo DNS específico para la conexión. . : corp.local',
        `   Dirección IPv4. . . . . . . . . . . . . . : ${net.ipAddress}`,
        `   Máscara de subred . . . . . . . . . . . . : ${net.subnetMask}`,
        `   Puerta de enlace predeterminada . . . . . : ${net.defaultGateway}`,
      ].join('\n'),
      tone: 'success',
      nextState,
      actionSummary: `Renovar concesión DHCP (${net.ipAddress})`,
    };
  }

  if (sub && sub !== '/all') {
    return {
      output: `Error: línea de comandos no reconocida o incompleta ("ipconfig ${sub}").\nParámetros válidos: /all, /release, /renew, /flushdns`,
      tone: 'error',
      nextState,
      actionSummary: `Parámetro inválido en ipconfig (${sub})`,
    };
  }

  const isAll = sub === '/all';
  const lines: string[] = ['Configuración IP de Windows', ''];

  if (isAll) {
    lines.push(
      `   Nombre de host. . . . . . . . . : ${net.hostname}`,
      `   Sufijo DNS principal  . . . . . : ${nextState.os.domain.toLowerCase()}.local`,
      '   Tipo de nodo. . . . . . . . . . : híbrido',
      '   Enrutamiento IP habilitado. . . : no',
      '   Proxy WINS habilitado . . . . . : no',
      ''
    );
  }

  if (net.adapterStatus === 'disabled') {
    lines.push(
      `Adaptador de Ethernet ${net.adapterName}:`,
      '',
      '   Estado administrativo . . . . . . . . . . : deshabilitado',
      '   Estado de los medios. . . . . . . . . . . : interfaz desactivada por el sistema',
      '',
      'Nota: utilice "netsh interface show interface" para revisar el estado administrativo de las interfaces.'
    );
    return {
      output: lines.join('\n'),
      tone: 'warning',
      nextState,
      actionSummary: isAll ? 'Consultar ipconfig /all (adaptador deshabilitado)' : 'Consultar ipconfig (adaptador deshabilitado)',
    };
  }

  lines.push(`Adaptador de Ethernet ${net.adapterName}:`, '');

  if (!net.ethernetConnected || net.adapterStatus === 'disconnected') {
    lines.push('   Estado de los medios. . . . . . . . . . . : medios desconectados');
    if (isAll) {
      lines.push(
        '   Descripción . . . . . . . . . . . . . . . : Intel(R) Ethernet Connection I219-LM',
        `   Dirección física. . . . . . . . . . . . . : ${net.macAddress}`,
        `   DHCP habilitado . . . . . . . . . . . . . : ${net.dhcpEnabled ? 'Sí' : 'No'}`,
        '   Configuración automática habilitada . . . : Sí'
      );
    }
    return {
      output: lines.join('\n'),
      tone: 'warning',
      nextState,
      actionSummary: isAll ? 'Consultar ipconfig /all (medios desconectados)' : 'Consultar ipconfig (medios desconectados)',
    };
  }

  const ipLabel = isApipaAddress(net.ipAddress)
    ? '   Dirección IPv4 de configuración automática: '
    : '   Dirección IPv4. . . . . . . . . . . . . . : ';
  const ipSuffix = isAll && net.ipAddress !== '0.0.0.0' ? '(Preferido)' : '';

  lines.push('   Sufijo DNS específico para la conexión. . : corp.local');

  if (isAll) {
    lines.push(
      '   Descripción . . . . . . . . . . . . . . . : Intel(R) Ethernet Connection I219-LM',
      `   Dirección física. . . . . . . . . . . . . : ${net.macAddress}`,
      `   DHCP habilitado . . . . . . . . . . . . . : ${net.dhcpEnabled ? 'Sí' : 'No'}`,
      '   Configuración automática habilitada . . . : Sí'
    );
  }

  lines.push(
    `${ipLabel}${net.ipAddress}${ipSuffix}`,
    `   Máscara de subred . . . . . . . . . . . . : ${net.subnetMask}`,
    `   Puerta de enlace predeterminada . . . . . : ${net.defaultGateway}`
  );

  if (isAll) {
    if (net.dhcpEnabled && isUsableIp(net.ipAddress) && net.dhcpAssignedGateway) {
      lines.push(`   Servidor DHCP . . . . . . . . . . . . . . : ${net.dhcpAssignedGateway}`);
    }
    if (net.dnsPrimary) {
      lines.push(`   Servidores DNS. . . . . . . . . . . . . . : ${net.dnsPrimary}`);
      if (net.dnsSecondary) {
        lines.push(`                                               ${net.dnsSecondary}`);
      }
    } else {
      lines.push('   Servidores DNS. . . . . . . . . . . . . . : (sin configurar)');
    }
    lines.push('   NetBIOS sobre TCP/IP. . . . . . . . . . . : habilitado');
  }

  return {
    output: lines.join('\n'),
    tone: 'normal',
    nextState,
    actionSummary: isAll ? 'Consultar configuración detallada (ipconfig /all)' : 'Consultar configuración IP (ipconfig)',
  };
}

function formatPingSuccess(
  displayHost: string,
  ip: string,
  latencyMs: number,
  ttl: number
): string {
  const min = Math.max(1, latencyMs - 1);
  const max = latencyMs + 2;
  const avg = Math.round((min + latencyMs + latencyMs + max) / 4);
  const header =
    displayHost === ip
      ? `Haciendo ping a ${ip} con 32 bytes de datos:`
      : `Haciendo ping a ${displayHost} [${ip}] con 32 bytes de datos:`;

  return [
    header,
    `Respuesta desde ${ip}: bytes=32 tiempo=${min}ms TTL=${ttl}`,
    `Respuesta desde ${ip}: bytes=32 tiempo=${latencyMs}ms TTL=${ttl}`,
    `Respuesta desde ${ip}: bytes=32 tiempo=${latencyMs}ms TTL=${ttl}`,
    `Respuesta desde ${ip}: bytes=32 tiempo=${max}ms TTL=${ttl}`,
    '',
    `Estadísticas de ping para ${ip}:`,
    '    Paquetes: enviados = 4, recibidos = 4, perdidos = 0',
    '    (0% perdidos),',
    'Tiempos aproximados de ida y vuelta en milisegundos:',
    `    Mínimo = ${min}ms, Máximo = ${max}ms, Media = ${avg}ms`,
  ].join('\n');
}

function formatPingTimeout(displayHost: string, ip: string): string {
  const header =
    displayHost === ip
      ? `Haciendo ping a ${ip} con 32 bytes de datos:`
      : `Haciendo ping a ${displayHost} [${ip}] con 32 bytes de datos:`;

  return [
    header,
    'Tiempo de espera agotado para esta solicitud.',
    'Tiempo de espera agotado para esta solicitud.',
    'Tiempo de espera agotado para esta solicitud.',
    'Tiempo de espera agotado para esta solicitud.',
    '',
    `Estadísticas de ping para ${ip}:`,
    '    Paquetes: enviados = 4, recibidos = 0, perdidos = 4',
    '    (100% perdidos),',
  ].join('\n');
}

function formatPingTransmitError(target: string): string {
  return [
    `Haciendo ping a ${target} con 32 bytes de datos:`,
    'PING: error en la transmisión. Error general.',
    'PING: error en la transmisión. Error general.',
    'PING: error en la transmisión. Error general.',
    'PING: error en la transmisión. Error general.',
    '',
    `Estadísticas de ping para ${target}:`,
    '    Paquetes: enviados = 4, recibidos = 0, perdidos = 4',
    '    (100% perdidos),',
  ].join('\n');
}

function handlePing(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  const positional = args.filter((arg, index) => {
    if (arg.startsWith('-')) {
      return false;
    }
    const prev = index > 0 ? args[index - 1].toLowerCase() : '';
    if (prev === '-n' || prev === '-l' || prev === '-w') {
      return false;
    }
    return true;
  });

  const target = positional[0];
  if (!target) {
    return {
      output: 'Uso: ping [-n número] <dirección_IP | nombre_de_host>\nEjemplo: ping 8.8.8.8  o  ping google.com',
      tone: 'info',
      nextState,
      actionSummary: 'Consultar sintaxis de ping',
    };
  }

  const lowerTarget = target.toLowerCase();

  // Loopback local
  if (lowerTarget === '127.0.0.1' || lowerTarget === 'localhost') {
    if (net.winsockCorrupted) {
      return {
        output: formatPingTransmitError('127.0.0.1'),
        tone: 'error',
        nextState,
        actionSummary: `Ping a ${target} falló (Winsock dañado)`,
      };
    }

    return {
      output: [
        `Haciendo ping a ${lowerTarget === 'localhost' ? `${net.hostname} [127.0.0.1]` : '127.0.0.1'} con 32 bytes de datos:`,
        'Respuesta desde 127.0.0.1: bytes=32 tiempo<1m TTL=128',
        'Respuesta desde 127.0.0.1: bytes=32 tiempo<1m TTL=128',
        'Respuesta desde 127.0.0.1: bytes=32 tiempo<1m TTL=128',
        'Respuesta desde 127.0.0.1: bytes=32 tiempo<1m TTL=128',
        '',
        'Estadísticas de ping para 127.0.0.1:',
        '    Paquetes: enviados = 4, recibidos = 4, perdidos = 0',
        '    (0% perdidos),',
        'Tiempos aproximados de ida y vuelta en milisegundos:',
        '    Mínimo = 0ms, Máximo = 0ms, Media = 0ms',
      ].join('\n'),
      tone: 'success',
      nextState,
      actionSummary: `Ping a loopback (${target}) exitoso`,
    };
  }

  // Winsock dañado bloquea cualquier comunicación TCP/IP
  if (net.winsockCorrupted) {
    return {
      output: [
        `Haciendo ping a ${target} con 32 bytes de datos:`,
        'Error de red: no se puede inicializar el socket de Windows (catálogo Winsock dañado).',
        'PING: error en la transmisión. Error general.',
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `Ping a ${target} falló (Winsock dañado)`,
    };
  }

  const targetIsIp = isValidIpv4(target);

  // Adaptador deshabilitado o desconectado
  if (net.adapterStatus !== 'up' || !net.ethernetConnected) {
    const output = targetIsIp
      ? formatPingTransmitError(target)
      : `La solicitud de ping no pudo encontrar el host ${target}. Compruebe el nombre y vuelva a intentarlo.`;
    return {
      output,
      tone: 'error',
      nextState,
      actionSummary: `Ping a ${target} falló (adaptador sin conexión)`,
    };
  }

  // Sin IP válida (0.0.0.0 o APIPA 169.254.x.x)
  if (!isUsableIp(net.ipAddress)) {
    if (!targetIsIp) {
      return {
        output: `La solicitud de ping no pudo encontrar el host ${target}. Compruebe el nombre y vuelva a intentarlo.`,
        tone: 'error',
        nextState,
        actionSummary: `Ping a ${target} falló (sin IP válida)`,
      };
    }

    if (isApipaAddress(net.ipAddress)) {
      return {
        output: [
          `Haciendo ping a ${target} con 32 bytes de datos:`,
          `Respuesta desde ${net.ipAddress}: Host de destino inaccesible.`,
          `Respuesta desde ${net.ipAddress}: Host de destino inaccesible.`,
          `Respuesta desde ${net.ipAddress}: Host de destino inaccesible.`,
          `Respuesta desde ${net.ipAddress}: Host de destino inaccesible.`,
          '',
          `Estadísticas de ping para ${target}:`,
          '    Paquetes: enviados = 4, recibidos = 4, perdidos = 0',
          '    (0% perdidos),',
        ].join('\n'),
        tone: 'error',
        nextState,
        actionSummary: `Ping a ${target} falló (Host de destino inaccesible por APIPA)`,
      };
    }

    return {
      output: formatPingTransmitError(target),
      tone: 'error',
      nextState,
      actionSummary: `Ping a ${target} falló (sin dirección IP)`,
    };
  }

  // Ping por dirección IP directa (NO depende de DNS)
  if (targetIsIp) {
    if (target === net.ipAddress) {
      return {
        output: formatPingSuccess(target, target, 1, 128),
        tone: 'success',
        nextState,
        actionSummary: `Ping a IP local (${target}) exitoso`,
      };
    }

    if (target === net.defaultGateway) {
      if (net.gatewayReachable) {
        return {
          output: formatPingSuccess(target, target, 1, 64),
          tone: 'success',
          nextState,
          actionSummary: `Ping a puerta de enlace (${target}) exitoso`,
        };
      }
      return {
        output: formatPingTimeout(target, target),
        tone: 'error',
        nextState,
        actionSummary: `Ping a puerta de enlace (${target}) sin respuesta`,
      };
    }

    const hostEntry = lookupHost(target, net);
    if (hostEntry) {
      const { host } = hostEntry;
      if (host.requiresVpn && !net.vpnConnected) {
        return {
          output: [
            formatPingTimeout(target, target),
            '',
            'Nota: red corporativa inaccesible sin una conexión VPN activa.',
          ].join('\n'),
          tone: 'error',
          nextState,
          actionSummary: `Ping a ${target} sin respuesta (red corporativa inaccesible sin VPN)`,
        };
      }
      const canReachHost = host.requiresVpn
        ? net.vpnConnected && net.internetReachable
        : host.reachable && (net.internetReachable || sameSlash24(target, net.ipAddress));
      if (canReachHost) {
        return {
          output: formatPingSuccess(target, target, host.latencyMs, host.ttl ?? 56),
          tone: 'success',
          nextState,
          actionSummary: `Ping a ${target} exitoso (${host.latencyMs}ms)`,
        };
      }
      return {
        output: formatPingTimeout(target, target),
        tone: 'error',
        nextState,
        actionSummary: `Ping a ${target} agotó tiempo de espera`,
      };
    }

    if (net.internetReachable && PUBLIC_VALID_DNS.has(target)) {
      return {
        output: formatPingSuccess(target, target, 16, 57),
        tone: 'success',
        nextState,
        actionSummary: `Ping a ${target} exitoso`,
      };
    }

    return {
      output: formatPingTimeout(target, target),
      tone: 'error',
      nextState,
      actionSummary: `Ping a ${target} sin respuesta`,
    };
  }

  // Ping a nombre de dominio (requiere DNS operativo)
  if (!net.dnsWorking) {
    return {
      output: `La solicitud de ping no pudo encontrar el host ${target}. Compruebe el nombre y vuelva a intentarlo.`,
      tone: 'error',
      nextState,
      actionSummary: `Ping a ${target} falló en resolución DNS`,
    };
  }

  const resolved = lookupHost(target, net);
  if (!resolved) {
    return {
      output: `La solicitud de ping no pudo encontrar el host ${target}. Compruebe el nombre y vuelva a intentarlo.`,
      tone: 'error',
      nextState,
      actionSummary: `Ping a ${target}: host no encontrado`,
    };
  }

  const { host } = resolved;
  if (host.requiresVpn && !net.vpnConnected) {
    return {
      output: [
        formatPingTimeout(target, host.ip),
        '',
        'Nota: red corporativa inaccesible sin una conexión VPN activa.',
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `Ping a ${target} [${host.ip}] sin respuesta (red corporativa inaccesible sin VPN)`,
    };
  }

  const canReachNamedHost = host.requiresVpn
    ? net.vpnConnected && net.internetReachable
    : host.reachable && (net.internetReachable || sameSlash24(host.ip, net.ipAddress));

  if (canReachNamedHost) {
    return {
      output: formatPingSuccess(target, host.ip, host.latencyMs, host.ttl ?? 56),
      tone: 'success',
      nextState,
      actionSummary: `Ping a ${target} [${host.ip}] exitoso`,
    };
  }

  return {
    output: formatPingTimeout(target, host.ip),
    tone: 'error',
    nextState,
    actionSummary: `Ping a ${target} [${host.ip}] sin respuesta`,
  };
}

function handleTracert(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  const target = args.find((arg) => !arg.startsWith('-'));

  if (!target) {
    return {
      output: 'Uso: tracert <dirección_IP | nombre_de_host>\nEjemplo: tracert 8.8.8.8',
      tone: 'info',
      nextState,
      actionSummary: 'Consultar sintaxis de tracert',
    };
  }

  if (net.winsockCorrupted || net.adapterStatus !== 'up' || !net.ethernetConnected || !isUsableIp(net.ipAddress)) {
    return {
      output: `No se puede resolver el nombre del sistema de destino ${target} o el adaptador de red no tiene conectividad.`,
      tone: 'error',
      nextState,
      actionSummary: `Tracert a ${target} falló (sin conectividad local)`,
    };
  }

  const targetIsIp = isValidIpv4(target);
  let targetIp = target;
  let latency = 18;

  if (!targetIsIp) {
    if (!net.dnsWorking) {
      return {
        output: `No se puede resolver el nombre del sistema de destino ${target}.`,
        tone: 'error',
        nextState,
        actionSummary: `Tracert a ${target} falló en resolución DNS`,
      };
    }
    const found = lookupHost(target, net);
    if (!found) {
      return {
        output: `No se puede resolver el nombre del sistema de destino ${target}.`,
        tone: 'error',
        nextState,
        actionSummary: `Tracert a ${target}: host desconocido`,
      };
    }
    targetIp = found.host.ip;
    latency = found.host.latencyMs;
  } else {
    const found = lookupHost(target, net);
    if (found) {
      latency = found.host.latencyMs;
    }
  }

  const lines: string[] = [
    `Traza a la dirección ${target === targetIp ? targetIp : `${target} [${targetIp}]`}`,
    'sobre un máximo de 30 saltos:',
    '',
  ];

  if (!net.gatewayReachable) {
    lines.push(
      '  1     *        *        *     Tiempo de espera agotado para esta solicitud.',
      '  2     *        *        *     Tiempo de espera agotado para esta solicitud.',
      '  3     *        *        *     Tiempo de espera agotado para esta solicitud.',
      '',
      'Traza interrumpida: puerta de enlace inaccesible.'
    );
    return {
      output: lines.join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `Tracert a ${target} detenido en salto 1`,
    };
  }

  lines.push(`  1     1 ms     1 ms     1 ms  ${net.defaultGateway}`);

  if (targetIp === net.defaultGateway) {
    lines.push('', 'Traza completa.');
    return {
      output: lines.join('\n'),
      tone: 'success',
      nextState,
      actionSummary: `Tracert a ${target} completado`,
    };
  }

  if (!net.internetReachable) {
    lines.push(
      '  2     *        *        *     Tiempo de espera agotado para esta solicitud.',
      '  3     *        *        *     Tiempo de espera agotado para esta solicitud.',
      '',
      'Traza incompleta: sin salida hacia redes externas.'
    );
    return {
      output: lines.join('\n'),
      tone: 'warning',
      nextState,
      actionSummary: `Tracert a ${target} sin salida externa`,
    };
  }

  lines.push(
    '  2     6 ms     5 ms     6 ms  10.240.0.1',
    '  3    11 ms    12 ms    11 ms  172.16.254.1',
    `  4    ${latency} ms    ${latency + 1} ms    ${latency} ms  ${targetIp}`,
    '',
    'Traza completa.'
  );

  return {
    output: lines.join('\n'),
    tone: 'success',
    nextState,
    actionSummary: `Tracert a ${target} completado (4 saltos)`,
  };
}

function handleNslookup(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  const domain = args[0];

  if (!domain) {
    return {
      output: [
        `Servidor predeterminado:  ${net.dnsWorking ? 'dns.corp.local' : 'UnKnown'}`,
        `Address:  ${net.dnsPrimary || '127.0.0.1'}`,
        '',
        'Uso: nslookup <dominio>   (Ejemplo: nslookup google.com)',
      ].join('\n'),
      tone: 'info',
      nextState,
      actionSummary: 'Consultar servidor DNS actual con nslookup',
    };
  }

  if (net.adapterStatus !== 'up' || !net.ethernetConnected || !isUsableIp(net.ipAddress) || net.winsockCorrupted) {
    return {
      output: [
        'DNS request timed out.',
        '    timeout was 2 seconds.',
        'Servidor:  UnKnown',
        `Address:  ${net.dnsPrimary || '127.0.0.1'}`,
        '',
        '*** No hay conectividad de red para consultar el servidor DNS.',
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `nslookup ${domain} falló (sin red)`,
    };
  }

  if (!net.dnsWorking || !net.dnsPrimary) {
    return {
      output: [
        'DNS request timed out.',
        '    timeout was 2 seconds.',
        'Servidor:  UnKnown',
        `Address:  ${net.dnsPrimary || '(sin servidor DNS)'}`,
        '',
        'DNS request timed out.',
        '    timeout was 2 seconds.',
        `*** Tiempo de espera agotado para ${net.dnsPrimary || 'el servidor DNS'}`,
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `nslookup ${domain} falló (DNS ${net.dnsPrimary || 'vacío'} no responde)`,
    };
  }

  const found = lookupHost(domain, net);
  if (!found) {
    return {
      output: [
        'Servidor:  dns.corp.local',
        `Address:  ${net.dnsPrimary}`,
        '',
        `*** dns.corp.local no encuentra ${domain}: Non-existent domain`,
      ].join('\n'),
      tone: 'warning',
      nextState,
      actionSummary: `nslookup ${domain}: dominio inexistente`,
    };
  }

  return {
    output: [
      'Servidor:  dns.corp.local',
      `Address:  ${net.dnsPrimary}`,
      '',
      'Respuesta no autoritativa:',
      `Nombre:    ${found.hostname}`,
      `Address:   ${found.host.ip}`,
    ].join('\n'),
    tone: 'success',
    nextState,
    actionSummary: `nslookup ${domain} resuelto -> ${found.host.ip}`,
  };
}

function handleNetsh(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  const lowered = args.map((item) => item.toLowerCase());

  if (lowered.length === 0) {
    return {
      output: [
        'Subcomandos netsh disponibles:',
        '  netsh interface show interface',
        '  netsh interface set interface "<nombre>" enable|disable',
        '  netsh interface ip set address "<nombre>" dhcp|static <ip> <mascara> [gateway]',
        '  netsh interface ip set dns "<nombre>" dhcp|static <ip_dns>',
        '  netsh winhttp show proxy',
        '  netsh winhttp reset proxy',
        '  netsh winsock reset',
        '  netsh int ip reset',
      ].join('\n'),
      tone: 'info',
      nextState,
      actionSummary: 'Consultar ayuda de netsh',
    };
  }

  // netsh winsock reset
  if (lowered[0] === 'winsock' && lowered[1] === 'reset') {
    net.winsockCorrupted = false;
    recalculateNetworkFlags(net);
    return {
      output: [
        'El catálogo Winsock se restableció correctamente.',
        'La pila de sockets de red ya se encuentra operativa en esta sesión de diagnóstico.',
      ].join('\n'),
      tone: 'success',
      nextState,
      actionSummary: 'Restablecer catálogo Winsock (netsh winsock reset)',
    };
  }

  // netsh int ip reset / netsh interface ip reset / netsh interface ipv4 reset
  if (
    (lowered[0] === 'int' || lowered[0] === 'interface') &&
    (lowered[1] === 'ip' || lowered[1] === 'ipv4') &&
    lowered[2] === 'reset'
  ) {
    net.winsockCorrupted = false;
    recalculateNetworkFlags(net);
    return {
      output: [
        'Restableciendo Global, correcto.',
        'Restableciendo Interfaz, correcto.',
        'Restableciendo Dirección Unicast, correcto.',
        'Restableciendo Ruta, correcto.',
        'Pila TCP/IP restablecida correctamente.',
      ].join('\n'),
      tone: 'success',
      nextState,
      actionSummary: 'Restablecer pila TCP/IP (netsh int ip reset)',
    };
  }

  // netsh winhttp show proxy / reset proxy
  if (lowered[0] === 'winhttp') {
    if (lowered[1] === 'show' && lowered[2] === 'proxy') {
      if (net.proxyEnabled && net.proxyAddress) {
        return {
          output: [
            'Configuración actual de proxy WinHTTP:',
            '',
            `    Servidor(es) proxy :  ${net.proxyAddress}`,
            '    Lista de omisión   :  localhost;127.0.0.1;*.local',
          ].join('\n'),
          tone: 'warning',
          nextState,
          actionSummary: `Consultar proxy WinHTTP (activo: ${net.proxyAddress})`,
        };
      }
      return {
        output: [
          'Configuración actual de proxy WinHTTP:',
          '',
          '    Acceso directo (sin servidor proxy).',
        ].join('\n'),
        tone: 'info',
        nextState,
        actionSummary: 'Consultar proxy WinHTTP (acceso directo)',
      };
    }

    if (lowered[1] === 'reset' && lowered[2] === 'proxy') {
      net.proxyEnabled = false;
      net.proxyAddress = null;
      return {
        output: [
          'Configuración actual de proxy WinHTTP:',
          '',
          '    Acceso directo (sin servidor proxy).',
        ].join('\n'),
        tone: 'success',
        nextState,
        actionSummary: 'Restablecer configuración de proxy WinHTTP',
      };
    }
  }

  // netsh interface show interface
  if (
    (lowered[0] === 'interface' || lowered[0] === 'int') &&
    lowered[1] === 'show' &&
    (lowered[2] === 'interface' || lowered[2] === 'interfaces')
  ) {
    const adminState = net.adapterStatus === 'disabled' ? 'Deshabilitado' : 'Habilitado   ';
    const connState =
      net.adapterStatus === 'up' && net.ethernetConnected
        ? 'Conectado    '
        : 'Desconectado ';
    return {
      output: [
        'Estado admin.   Estado          Tipo             Nombre de interfaz',
        '-------------------------------------------------------------------------',
        `${adminState}   ${connState}   Dedicado         ${net.adapterName}`,
      ].join('\n'),
      tone: 'normal',
      nextState,
      actionSummary: 'Listar estado de interfaces de red (netsh)',
    };
  }

  // netsh interface set interface <name> enable|disable
  if (
    (lowered[0] === 'interface' || lowered[0] === 'int') &&
    lowered[1] === 'set' &&
    lowered[2] === 'interface'
  ) {
    const rawName = args[3] ? stripKeyPrefix(args[3], ['name=']) : '';
    const rawAction = args[4] ? stripKeyPrefix(args[4], ['admin=']).toLowerCase() : '';

    if (!rawName || !rawAction) {
      return {
        output: `Uso: netsh interface set interface "${net.adapterName}" enable|disable`,
        tone: 'info',
        nextState,
        actionSummary: 'Sintaxis incompleta en netsh interface set interface',
      };
    }

    if (rawName.toLowerCase() !== net.adapterName.toLowerCase()) {
      return {
        output: `No existe ninguna interfaz con el nombre "${rawName}". Interfaz disponible: "${net.adapterName}".`,
        tone: 'error',
        nextState,
        actionSummary: `Interfaz no encontrada (${rawName})`,
      };
    }

    if (rawAction === 'enable' || rawAction === 'enabled') {
      net.adapterStatus = net.ethernetConnected ? 'up' : 'disconnected';
      if (
        net.adapterStatus === 'up' &&
        net.dhcpEnabled &&
        net.dhcpServerReachable &&
        !isUsableIp(net.ipAddress) &&
        !net.winsockCorrupted
      ) {
        net.ipAddress = net.dhcpAssignedIp;
        net.subnetMask = net.dhcpAssignedMask;
        net.defaultGateway = net.dhcpAssignedGateway;
        net.dnsPrimary = net.dhcpAssignedDnsPrimary;
        net.dnsSecondary = net.dhcpAssignedDnsSecondary;
      }
      recalculateNetworkFlags(net);

      return {
        output:
          net.adapterStatus === 'up'
            ? `La interfaz "${net.adapterName}" se habilitó correctamente. Estado actual: Conectado (${net.ipAddress}).`
            : `La interfaz "${net.adapterName}" se habilitó administrativamente, pero el cable Ethernet está desconectado.`,
        tone: net.adapterStatus === 'up' ? 'success' : 'warning',
        nextState,
        actionSummary: `Habilitar interfaz ${net.adapterName}`,
      };
    }

    if (rawAction === 'disable' || rawAction === 'disabled') {
      net.adapterStatus = 'disabled';
      recalculateNetworkFlags(net);
      return {
        output: `La interfaz "${net.adapterName}" se deshabilitó correctamente.`,
        tone: 'warning',
        nextState,
        actionSummary: `Deshabilitar interfaz ${net.adapterName}`,
      };
    }

    return {
      output: `Acción no válida "${rawAction}". Use "enable" o "disable".`,
      tone: 'error',
      nextState,
      actionSummary: 'Acción inválida en netsh interface set interface',
    };
  }

  // netsh interface ip set address ...
  if (
    (lowered[0] === 'interface' || lowered[0] === 'int') &&
    (lowered[1] === 'ip' || lowered[1] === 'ipv4') &&
    lowered[2] === 'set' &&
    lowered[3] === 'address'
  ) {
    const rawName = args[4] ? stripKeyPrefix(args[4], ['name=']) : '';
    const mode = args[5] ? stripKeyPrefix(args[5], ['source=']).toLowerCase() : '';

    if (!rawName || !mode) {
      return {
        output: [
          'Uso:',
          `  netsh interface ip set address "${net.adapterName}" dhcp`,
          `  netsh interface ip set address "${net.adapterName}" static <ip> <mascara> [gateway]`,
        ].join('\n'),
        tone: 'info',
        nextState,
        actionSummary: 'Sintaxis incompleta en netsh interface ip set address',
      };
    }

    if (rawName.toLowerCase() !== net.adapterName.toLowerCase()) {
      return {
        output: `No se encontró el nombre de archivo, directorio o interfaz "${rawName}". Interfaz disponible: "${net.adapterName}".`,
        tone: 'error',
        nextState,
        actionSummary: `Interfaz no encontrada (${rawName})`,
      };
    }

    if (mode === 'dhcp') {
      net.dhcpEnabled = true;
      if (net.adapterStatus === 'up' && net.ethernetConnected && net.dhcpServerReachable && !net.winsockCorrupted) {
        net.ipAddress = net.dhcpAssignedIp;
        net.subnetMask = net.dhcpAssignedMask;
        net.defaultGateway = net.dhcpAssignedGateway;
        if (!net.dnsPrimary) {
          net.dnsPrimary = net.dhcpAssignedDnsPrimary;
          net.dnsSecondary = net.dhcpAssignedDnsSecondary;
        }
        recalculateNetworkFlags(net);
        return {
          output: `DHCP habilitado en "${net.adapterName}". Nueva dirección IP asignada: ${net.ipAddress} (Puerta de enlace: ${net.defaultGateway}).`,
          tone: 'success',
          nextState,
          actionSummary: `Configurar dirección IP por DHCP en ${net.adapterName}`,
        };
      }

      recalculateNetworkFlags(net);
      return {
        output: `DHCP habilitado en "${net.adapterName}", pero no fue posible obtener una concesión inmediata.`,
        tone: 'warning',
        nextState,
        actionSummary: `Habilitar DHCP en ${net.adapterName} sin concesión inmediata`,
      };
    }

    if (mode === 'static') {
      const ip = args[6] ? stripKeyPrefix(args[6], ['addr=', 'address=']) : '';
      const mask = args[7] ? stripKeyPrefix(args[7], ['mask=']) : '';
      const gw = args[8] ? stripKeyPrefix(args[8], ['gateway=']) : net.defaultGateway;

      if (!isValidIpv4(ip) || !isValidIpv4(mask)) {
        return {
          output: `Parámetros estáticos inválidos. Uso: netsh interface ip set address "${net.adapterName}" static <ip> <mascara> [gateway]`,
          tone: 'error',
          nextState,
          actionSummary: 'Error de sintaxis en IP estática',
        };
      }

      net.dhcpEnabled = false;
      net.ipAddress = ip;
      net.subnetMask = mask;
      if (gw && isValidIpv4(gw)) {
        net.defaultGateway = gw;
      }
      recalculateNetworkFlags(net);

      return {
        output: `Dirección IP estática configurada en "${net.adapterName}": ${net.ipAddress} / ${net.subnetMask}${net.defaultGateway ? ` (GW: ${net.defaultGateway})` : ''}.`,
        tone: 'success',
        nextState,
        actionSummary: `Configurar IP estática ${net.ipAddress} en ${net.adapterName}`,
      };
    }
  }

  // netsh interface ip set dns ...
  if (
    (lowered[0] === 'interface' || lowered[0] === 'int') &&
    (lowered[1] === 'ip' || lowered[1] === 'ipv4') &&
    lowered[2] === 'set' &&
    (lowered[3] === 'dns' || lowered[3] === 'dnsservers' || lowered[3] === 'dnsserver')
  ) {
    const rawName = args[4] ? stripKeyPrefix(args[4], ['name=']) : '';
    const mode = args[5] ? stripKeyPrefix(args[5], ['source=']).toLowerCase() : '';

    if (!rawName || !mode) {
      return {
        output: [
          'Uso:',
          `  netsh interface ip set dns "${net.adapterName}" dhcp`,
          `  netsh interface ip set dns "${net.adapterName}" static <ip_dns>`,
        ].join('\n'),
        tone: 'info',
        nextState,
        actionSummary: 'Sintaxis incompleta en netsh interface ip set dns',
      };
    }

    if (rawName.toLowerCase() !== net.adapterName.toLowerCase()) {
      return {
        output: `No se encontró la interfaz "${rawName}". Interfaz disponible: "${net.adapterName}".`,
        tone: 'error',
        nextState,
        actionSummary: `Interfaz no encontrada (${rawName})`,
      };
    }

    if (mode === 'dhcp') {
      net.dnsPrimary = net.dhcpAssignedDnsPrimary;
      net.dnsSecondary = net.dhcpAssignedDnsSecondary;
      recalculateNetworkFlags(net);
      return {
        output: `Servidores DNS de "${net.adapterName}" configurados para obtenerse automáticamente por DHCP (${net.dnsPrimary}${net.dnsSecondary ? `, ${net.dnsSecondary}` : ''}).`,
        tone: 'success',
        nextState,
        actionSummary: `Configurar DNS automático (DHCP) en ${net.adapterName}`,
      };
    }

    if (mode === 'static') {
      const dnsIp = args[6] ? stripKeyPrefix(args[6], ['addr=', 'address=']) : '';
      if (!isValidIpv4(dnsIp)) {
        return {
          output: `La dirección DNS "${dnsIp || '(vacía)'}" no es una dirección IPv4 válida.`,
          tone: 'error',
          nextState,
          actionSummary: 'Error de dirección IP en configuración DNS',
        };
      }

      net.dnsPrimary = dnsIp;
      recalculateNetworkFlags(net);

      return {
        output: net.dnsWorking
          ? `Servidor DNS primario de "${net.adapterName}" actualizado a ${dnsIp}. Resolución de nombres verificada.`
          : `Servidor DNS primario de "${net.adapterName}" configurado en ${dnsIp}. Advertencia: no se pudo confirmar respuesta del servidor DNS especificado.`,
        tone: net.dnsWorking ? 'success' : 'warning',
        nextState,
        actionSummary: `Configurar DNS estático (${dnsIp}) en ${net.adapterName}`,
      };
    }
  }

  return {
    output: `No se encontró el comando netsh especificado: "netsh ${args.join(' ')}".\nEscriba "netsh" sin argumentos para ver los subcomandos compatibles.`,
    tone: 'error',
    nextState,
    actionSummary: 'Subcomando netsh no reconocido',
  };
}

function handleCurl(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  const rawUrl = args.find((arg) => !arg.startsWith('-'));

  if (!rawUrl) {
    return {
      output: 'Uso: curl <url>\nEjemplo: curl https://google.com',
      tone: 'info',
      nextState,
      actionSummary: 'Consultar sintaxis de curl',
    };
  }

  const host = extractHostnameFromUrl(rawUrl);

  if (net.adapterStatus !== 'up' || !net.ethernetConnected || !isUsableIp(net.ipAddress) || net.winsockCorrupted) {
    return {
      output: `curl: (7) Failed to connect to ${host} port 443: No se puede acceder a la red.`,
      tone: 'error',
      nextState,
      actionSummary: `curl ${rawUrl} falló (sin conectividad de red)`,
    };
  }

  if (net.proxyEnabled && net.proxyAddress) {
    return {
      output: [
        `curl: (7) Failed to connect to ${net.proxyAddress}: Tiempo de espera agotado al conectar con el servidor proxy.`,
        `Detalle: el tráfico HTTP/HTTPS del sistema está siendo redirigido al proxy configurado (${net.proxyAddress}).`,
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `curl ${rawUrl} bloqueado por proxy (${net.proxyAddress})`,
    };
  }

  if (!isValidIpv4(host) && !net.dnsWorking) {
    return {
      output: `curl: (6) Could not resolve host: ${host}`,
      tone: 'error',
      nextState,
      actionSummary: `curl ${rawUrl} falló al resolver DNS`,
    };
  }

  if (!net.internetReachable) {
    return {
      output: `curl: (28) Connection timed out after 5000 milliseconds`,
      tone: 'error',
      nextState,
      actionSummary: `curl ${rawUrl} agotó tiempo de espera`,
    };
  }

  const foundHost = lookupHost(host, net);
  if (foundHost?.host.requiresVpn && !net.vpnConnected) {
    return {
      output: [
        `curl: (28) Failed to connect to ${host}: Tiempo de espera agotado.`,
        'Detalle: el recurso corporativo requiere una conexión VPN activa.',
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `curl ${rawUrl} sin respuesta (requiere VPN)`,
    };
  }

  return {
    output: [
      `HTTP/1.1 200 OK`,
      `Host: ${host}`,
      'Content-Type: text/html; charset=UTF-8',
      'Cache-Control: private, max-age=0',
      'Connection: close',
      '',
      `Conexión HTTP/HTTPS completada correctamente hacia ${host}.`,
    ].join('\n'),
    tone: 'success',
    nextState,
    actionSummary: `Solicitud web curl ${rawUrl} exitosa (200 OK)`,
  };
}

function handleTestNetConnection(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  let port = 443;
  let host = '';

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i];
    const lower = token.toLowerCase();
    if (lower === '-port' || lower === '-p') {
      const next = Number(args[i + 1]);
      if (Number.isInteger(next) && next > 0 && next <= 65535) {
        port = next;
      }
      i += 1;
      continue;
    }
    if (lower === '-computername') {
      host = args[i + 1] ?? '';
      i += 1;
      continue;
    }
    if (!token.startsWith('-') && !host) {
      host = extractHostnameFromUrl(token);
    }
  }

  if (!host) {
    return {
      output: 'Uso: Test-NetConnection <host> [-Port <puerto>]\nEjemplo: Test-NetConnection google.com -Port 443',
      tone: 'info',
      nextState,
      actionSummary: 'Consultar sintaxis de Test-NetConnection',
    };
  }

  const targetIsIp = isValidIpv4(host);
  const canConnectBase =
    net.adapterStatus === 'up' &&
    net.ethernetConnected &&
    isUsableIp(net.ipAddress) &&
    !net.winsockCorrupted;

  if (!canConnectBase) {
    return {
      output: [
        `ADVERTENCIA: Error de conectividad de red hacia ${host}.`,
        `ComputerName     : ${host}`,
        `InterfaceAlias   : ${net.adapterName}`,
        `SourceAddress    : ${net.ipAddress}`,
        'PingSucceeded    : False',
        'TcpTestSucceeded : False',
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `Test-NetConnection ${host} falló (sin red)`,
    };
  }

  if (!targetIsIp && !net.dnsWorking) {
    return {
      output: [
        `ADVERTENCIA: Error en la resolución de nombres para "${host}".`,
        `ComputerName     : ${host}`,
        `InterfaceAlias   : ${net.adapterName}`,
        `SourceAddress    : ${net.ipAddress}`,
        'NameResolution   : False',
        'TcpTestSucceeded : False',
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: `Test-NetConnection ${host} falló en DNS`,
    };
  }

  const found = lookupHost(host, net);
  const remoteIp = targetIsIp ? host : found?.host.ip ?? '142.250.190.46';
  const blockedByVpn = Boolean(found?.host.requiresVpn && !net.vpnConnected);
  const pingOk = net.internetReachable && !blockedByVpn;
  const blockedByProxy = (port === 80 || port === 443) && net.proxyEnabled && Boolean(net.proxyAddress);
  const tcpOk = pingOk && !blockedByProxy;

  const lines = [
    `ComputerName           : ${host}`,
    `RemoteAddress          : ${remoteIp}`,
    `RemotePort             : ${port}`,
    `InterfaceAlias         : ${net.adapterName}`,
    `SourceAddress          : ${net.ipAddress}`,
    `PingSucceeded          : ${pingOk ? 'True' : 'False'}`,
    `TcpTestSucceeded       : ${tcpOk ? 'True' : 'False'}`,
  ];

  if (blockedByVpn) {
    lines.push(
      'ADVERTENCIA            : El destino pertenece a la red corporativa interna y requiere conexión VPN activa.'
    );
  }

  if (blockedByProxy) {
    lines.push(
      `ADVERTENCIA            : Proxy WinHTTP activo (${net.proxyAddress}) bloqueando tráfico HTTP/HTTPS.`
    );
  }

  return {
    output: lines.join('\n'),
    tone: tcpOk ? 'success' : 'warning',
    nextState,
    actionSummary: `Test-NetConnection ${host}:${port} -> ${tcpOk ? 'OK' : 'FALLO'}`,
  };
}

function handleArp(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  if (args[0]?.toLowerCase() !== '-a') {
    return {
      output: 'Uso: arp -a   (Muestra las entradas actuales de la tabla ARP)',
      tone: 'info',
      nextState,
      actionSummary: 'Consultar sintaxis de arp',
    };
  }

  if (net.adapterStatus !== 'up' || !net.ethernetConnected || !isUsableIp(net.ipAddress)) {
    return {
      output: 'No se encontraron entradas ARP.',
      tone: 'warning',
      nextState,
      actionSummary: 'Consultar tabla ARP (vacía)',
    };
  }

  const lines = [
    `Interfaz: ${net.ipAddress} --- 0x6`,
    '  Dirección de Internet      Dirección física      Tipo',
  ];

  if (net.arpTable.length === 0) {
    lines.push(`  ${(net.defaultGateway || '192.168.1.1').padEnd(26)} 00-1a-2b-3c-4d-5e     dinámico`);
  } else {
    for (const entry of net.arpTable) {
      const label = entry.type === 'dinamico' ? 'dinámico' : 'estático';
      lines.push(`  ${entry.ip.padEnd(26)} ${entry.mac.padEnd(21)} ${label}`);
    }
  }

  return {
    output: lines.join('\n'),
    tone: 'normal',
    nextState,
    actionSummary: 'Consultar tabla ARP (arp -a)',
  };
}

function handleSfc(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const flag = (args[0] ?? '').toLowerCase();
  if (flag !== '/scannow') {
    return {
      output: 'Uso: sfc /scannow   (Examina la integridad de todos los archivos protegidos del sistema y repara los dañados)',
      tone: 'info',
      nextState,
      actionSummary: 'Consultar sintaxis de sfc',
    };
  }

  if (nextState.os.corruptedSystemFiles) {
    nextState.os.corruptedSystemFiles = false;
    return {
      output: [
        'Iniciando examen en el sistema. Este proceso tardará algún tiempo.',
        '',
        'Iniciando la fase de comprobación del examen del sistema.',
        'Validación 100% completada.',
        '',
        'Protección de recursos de Windows encontró archivos dañados y los reparó correctamente.',
        'Para las reparaciones en línea, los detalles se encuentran en el archivo de registro de CBS en',
        'windir\\Logs\\CBS\\CBS.log.',
      ].join('\n'),
      tone: 'success',
      nextState,
      actionSummary: 'Reparar archivos de sistema dañados (sfc /scannow)',
    };
  }

  return {
    output: [
      'Iniciando examen en el sistema. Este proceso tardará algún tiempo.',
      '',
      'Iniciando la fase de comprobación del examen del sistema.',
      'Validación 100% completada.',
      '',
      'Protección de recursos de Windows no encontró ninguna infracción de integridad.',
    ].join('\n'),
    tone: 'info',
    nextState,
    actionSummary: 'Verificar integridad de archivos (sfc /scannow sin errores)',
  };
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

function handleSc(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const sub = (args[0] ?? '').toLowerCase();
  if (sub !== 'query') {
    return {
      output: 'Uso: sc query [nombre_servicio]\nEjemplo: sc query spooler',
      tone: 'info',
      nextState,
      actionSummary: 'Consultar sintaxis de sc',
    };
  }

  const serviceArg = args[1];
  const services = nextState.os.services;

  if (!serviceArg) {
    const blocks = Object.entries(services).map(([name, status]) => {
      const stateText =
        status === 'running'
          ? '4  RUNNING'
          : status === 'stuck'
            ? '3  STOP_PENDING (BLOQUEADO)'
            : '1  STOPPED';
      return [
        `NOMBRE_SERVICIO: ${name}`,
        `NOMBRE_MOSTRAR : ${SERVICE_DISPLAY_NAMES[name.toLowerCase()] ?? name}`,
        `        ESTADO : ${stateText}`,
      ].join('\n');
    });

    return {
      output: blocks.join('\n\n'),
      tone: 'normal',
      nextState,
      actionSummary: 'Consultar estado de servicios (sc query)',
    };
  }

  const key = findServiceKey(services, serviceArg);
  if (!key) {
    return {
      output: `[SC] EnumQueryServicesStatus:OpenService ERROR 1060:\n\nEl servicio especificado ("${serviceArg}") no existe como servicio instalado.`,
      tone: 'error',
      nextState,
      actionSummary: `Servicio no encontrado (${serviceArg})`,
    };
  }

  const status = services[key];
  const stateLine =
    status === 'running'
      ? '4  RUNNING\n                                (STOPPABLE, NOT_PAUSABLE, IGNORES_SHUTDOWN)'
      : status === 'stuck'
        ? '3  STOP_PENDING (ATASCADO)'
        : '1  STOPPED';

  return {
    output: [
      `NOMBRE_SERVICIO: ${key}`,
      `        TIPO               : 10  WIN32_OWN_PROCESS`,
      `        ESTADO             : ${stateLine}`,
      `        CÓD_SALIDA_WIN32   : 0  (0x0)`,
    ].join('\n'),
    tone: status === 'running' ? 'info' : 'warning',
    nextState,
    actionSummary: `Consultar estado del servicio ${key} (${status})`,
  };
}

function handleNet(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const sub = (args[0] ?? '').toLowerCase();
  const services = nextState.os.services;

  if (sub === 'start') {
    const serviceArg = args[1];
    if (!serviceArg) {
      const running = Object.entries(services)
        .filter(([, status]) => status === 'running')
        .map(([name]) => `   ${SERVICE_DISPLAY_NAMES[name.toLowerCase()] ?? name} (${name})`);
      return {
        output: [
          'Se han iniciado los siguientes servicios de Windows:',
          '',
          ...(running.length > 0 ? running : ['   (Ninguno)']),
          '',
          'Se ha completado el comando correctamente.',
        ].join('\n'),
        tone: 'normal',
        nextState,
        actionSummary: 'Listar servicios activos (net start)',
      };
    }

    const key = findServiceKey(services, serviceArg);
    if (!key) {
      return {
        output: `El nombre del servicio no es válido ("${serviceArg}").\n\nPuede obtener más ayuda con "sc query".`,
        tone: 'error',
        nextState,
        actionSummary: `Servicio no encontrado al iniciar (${serviceArg})`,
      };
    }

    if (services[key] === 'running') {
      return {
        output: `El servicio solicitado (${SERVICE_DISPLAY_NAMES[key.toLowerCase()] ?? key}) ya se ha iniciado.`,
        tone: 'info',
        nextState,
        actionSummary: `El servicio ${key} ya estaba iniciado`,
      };
    }

    services[key] = 'running';
    const extraLines: string[] = [];
    if (key.toLowerCase() === 'spooler' && isPrinterOperational(nextState) && nextState.printer.queueCount > 0) {
      nextState.printer.queueCount = 0;
      extraLines.push('Cola de impresión reanudada: los documentos pendientes se procesaron correctamente.');
    }
    if (key.toLowerCase() === 'vpnagent') {
      nextState.network.vpnError = null;
      extraLines.push('El agente VPN quedó listo para aceptar conexiones ("vpn connect" o "rasdial").');
    }

    return {
      output: [
        `El servicio de ${SERVICE_DISPLAY_NAMES[key.toLowerCase()] ?? key} está iniciándose.`,
        `El servicio de ${SERVICE_DISPLAY_NAMES[key.toLowerCase()] ?? key} se ha iniciado correctamente.`,
        ...extraLines,
      ].join('\n'),
      tone: 'success',
      nextState,
      actionSummary: `Iniciar servicio ${key}`,
    };
  }

  if (sub === 'stop') {
    const serviceArg = args[1];
    if (!serviceArg) {
      return {
        output: 'Uso: net stop <servicio>\nEjemplo: net stop spooler',
        tone: 'info',
        nextState,
        actionSummary: 'Consultar sintaxis de net stop',
      };
    }

    const key = findServiceKey(services, serviceArg);
    if (!key) {
      return {
        output: `El nombre del servicio no es válido ("${serviceArg}").`,
        tone: 'error',
        nextState,
        actionSummary: `Servicio no encontrado al detener (${serviceArg})`,
      };
    }

    if (services[key] === 'stopped') {
      return {
        output: `El servicio ${SERVICE_DISPLAY_NAMES[key.toLowerCase()] ?? key} no se ha iniciado.`,
        tone: 'info',
        nextState,
        actionSummary: `El servicio ${key} ya estaba detenido`,
      };
    }

    services[key] = 'stopped';
    const stopExtraLines: string[] = [];
    if (key.toLowerCase() === 'vpnagent') {
      nextState.network.vpnConnected = false;
      nextState.network.vpnError = 'Servicio Agente VPN (vpnagent) detenido';
      stopExtraLines.push('El túnel VPN activo fue desconectado.');
    }

    return {
      output: [
        `El servicio de ${SERVICE_DISPLAY_NAMES[key.toLowerCase()] ?? key} está deteniéndose.`,
        `El servicio de ${SERVICE_DISPLAY_NAMES[key.toLowerCase()] ?? key} se ha detenido correctamente.`,
        ...stopExtraLines,
      ].join('\n'),
      tone: 'warning',
      nextState,
      actionSummary: `Detener servicio ${key}`,
    };
  }

  if (sub === 'user') {
    const cloud = ensureCloudState(nextState);
    const ad = cloud.activeDirectory!;
    const queryArgs = args
      .slice(1)
      .filter((token) => token.toLowerCase() !== '/domain');
    const targetSam = queryArgs[0];

    if (!targetSam) {
      const userLines = ad.users.map(
        (u) =>
          `  ${u.samAccountName.padEnd(20)} ${u.displayName.padEnd(26)} [${u.status.toUpperCase()}]`
      );
      return {
        output: [
          `La solicitud se procesará en un controlador de dominio para el dominio ${ad.domainName}.`,
          '',
          `Cuentas de usuario para \\\\DC01.${ad.domainName}`,
          '-------------------------------------------------------------------------------',
          ...userLines,
          '',
          'Se ha completado el comando correctamente.',
          'Uso detallado: net user <samAccountName> /domain',
        ].join('\n'),
        tone: 'normal',
        nextState,
        actionSummary: 'Listar cuentas de dominio (net user /domain)',
      };
    }

    const normalizedQuery = targetSam.toLowerCase();
    const user = ad.users.find(
      (u) =>
        u.samAccountName.toLowerCase() === normalizedQuery ||
        u.email.toLowerCase() === normalizedQuery
    );

    if (!user) {
      return {
        output: [
          `La solicitud se procesará en un controlador de dominio para el dominio ${ad.domainName}.`,
          '',
          `No se encuentra el nombre de usuario "${targetSam}".`,
          '',
          'Puede obtener más ayuda con el comando "net user /domain".',
        ].join('\n'),
        tone: 'error',
        nextState,
        actionSummary: `Usuario AD no encontrado (net user ${targetSam})`,
      };
    }

    const statusLabelMap: Record<typeof user.status, string> = {
      activo: 'ACTIVA',
      bloqueado: 'BLOQUEADA (Lockout)',
      expirado: 'EXPIRADA',
      deshabilitado: 'DESHABILITADA',
    };

    const hasAlert =
      user.status !== 'activo' ||
      user.lockedOut ||
      user.passwordExpired ||
      user.accountExpired;

    const groupRows =
      user.groups.length > 0
        ? user.groups.map((group) => `*${group}`).join('   ')
        : '(Ninguno)';

    return {
      output: [
        `La solicitud se procesará en un controlador de dominio para el dominio ${ad.domainName}.`,
        '',
        `Nombre de usuario                      ${user.samAccountName}`,
        `Nombre completo                        ${user.displayName}`,
        `Correo electrónico                     ${user.email}`,
        `Departamento / OU                      ${user.department} (${user.ou})`,
        `Estado general en AD                   ${statusLabelMap[user.status]}`,
        `Cuenta activa                          ${user.status === 'deshabilitado' ? 'No' : 'Sí'}`,
        `Cuenta bloqueada (Lockout)             ${user.lockedOut ? 'Sí (BLOQUEADA)' : 'No'}`,
        `Intentos fallidos de contraseña        ${user.badPasswordCount}`,
        `Cuenta expira                          ${user.accountExpired ? 'EXPIRADA' : 'Nunca'}`,
        `Contraseña expirada                    ${user.passwordExpired ? 'Sí (EXPIRADA)' : 'No'}`,
        `Debe cambiar contraseña al iniciar     ${user.mustChangePasswordAtNextLogon ? 'Sí' : 'No'}`,
        `Último inicio de sesión                ${user.lastLogon ?? 'No registrado'}`,
        `Miembro de grupos globales             ${groupRows}`,
        '',
        'Se ha completado el comando correctamente.',
      ].join('\n'),
      tone: hasAlert ? 'warning' : 'normal',
      nextState,
      actionSummary: `Consultar cuenta AD (net user ${user.samAccountName} /domain)`,
    };
  }

  return {
    output:
      'Subcomandos compatibles: net start [servicio], net stop <servicio>, net user <usuario> /domain.',
    tone: 'info',
    nextState,
    actionSummary: 'Consultar sintaxis de net',
  };
}

function handleVpn(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const sub = (args[0] ?? '').toLowerCase();
  const net = nextState.network;
  const server = net.vpnServer ?? 'vpn.corp.local';
  const vpnAgentKey = findServiceKey(nextState.os.services, 'vpnagent');
  const vpnAgentStatus = vpnAgentKey ? nextState.os.services[vpnAgentKey] : 'running';

  if (sub === 'status') {
    const lines = [
      '=== Estado del Cliente VPN Corporativo ===',
      `  Servidor destino : ${server}`,
      `  Estado del túnel : ${net.vpnConnected ? 'CONECTADO' : 'DESCONECTADO'}`,
      `  Servicio vpnagent: ${vpnAgentStatus === 'running' ? 'RUNNING (En ejecución)' : vpnAgentStatus === 'stuck' ? 'STOP_PENDING (Bloqueado)' : 'STOPPED (Detenido)'}`,
      `  Salida a Internet: ${net.internetReachable ? 'Operativa' : 'Sin conexión'}`,
    ];
    if (net.vpnError) {
      lines.push(`  Último error     : ${net.vpnError}`);
    }
    return {
      output: lines.join('\n'),
      tone: net.vpnConnected ? 'success' : vpnAgentStatus !== 'running' || net.vpnError ? 'warning' : 'info',
      nextState,
      actionSummary: `Consultar estado VPN (${net.vpnConnected ? 'conectado' : 'desconectado'})`,
    };
  }

  if (sub === 'connect') {
    const res = applyVpnToggle(nextState, true);
    const tone: TerminalTone = res.feedback.tone === 'error' ? 'error' : 'success';
    return {
      output:
        tone === 'success'
          ? [
              `Estableciendo túnel seguro con ${server}...`,
              'Autenticación completada (TLS 1.3 / IKEv2).',
              `Conexión VPN activa. ${res.feedback.message}`,
            ].join('\n')
          : [
              `Intentando conectar con ${server}...`,
              `ERROR: ${res.feedback.title}`,
              res.feedback.message,
            ].join('\n'),
      tone,
      nextState: res.nextState,
      actionSummary: res.actionLabel,
    };
  }

  if (sub === 'disconnect') {
    const res = applyVpnToggle(nextState, false);
    return {
      output: `Túnel VPN desconectado correctamente (${server}).`,
      tone: 'info',
      nextState: res.nextState,
      actionSummary: res.actionLabel,
    };
  }

  return {
    output: [
      'Uso del cliente VPN de línea de comandos:',
      '  vpn status       Consulta el estado actual de la VPN y del servicio vpnagent',
      '  vpn connect      Conecta al túnel VPN corporativo',
      '  vpn disconnect   Desconecta el túnel VPN activo',
    ].join('\n'),
    tone: 'info',
    nextState,
    actionSummary: 'Consultar ayuda de comando vpn',
  };
}

function handleRasdial(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const net = nextState.network;
  const defaultProfile = net.vpnServer ?? 'VPN-Corporativa';

  if (args.length === 0) {
    if (net.vpnConnected) {
      return {
        output: [
          'Conectado a',
          defaultProfile,
          'Se ha completado el comando correctamente.',
        ].join('\n'),
        tone: 'success',
        nextState,
        actionSummary: 'Consultar conexiones rasdial activas',
      };
    }

    return {
      output: [
        'No hay conexiones activas.',
        'Se ha completado el comando correctamente.',
        'Sugerencia: ejecute "rasdial VPN-Corp" o "vpn connect" para conectar.',
      ].join('\n'),
      tone: 'info',
      nextState,
      actionSummary: 'Consultar conexiones rasdial (sin conexiones)',
    };
  }

  const hasDisconnect = args.some(
    (arg) => arg.toLowerCase() === '/disconnect' || arg.toLowerCase() === '/d'
  );

  if (hasDisconnect) {
    const res = applyVpnToggle(nextState, false);
    return {
      output: [
        `Desconectando ${defaultProfile}...`,
        'Se ha completado el comando correctamente.',
      ].join('\n'),
      tone: 'info',
      nextState: res.nextState,
      actionSummary: 'Desconectar VPN mediante rasdial /disconnect',
    };
  }

  const profileName = args[0] ?? defaultProfile;
  const res = applyVpnToggle(nextState, true);

  if (res.feedback.tone === 'error') {
    return {
      output: [
        `Conectando a ${profileName}...`,
        'Error de acceso remoto 809: No se pudo establecer la conexión de red entre el equipo y el servidor VPN.',
        `Detalle: ${res.feedback.message}`,
      ].join('\n'),
      tone: 'error',
      nextState: res.nextState,
      actionSummary: `rasdial ${profileName} falló (${res.feedback.title})`,
    };
  }

  return {
    output: [
      `Conectando a ${profileName}...`,
      'Comprobando nombre de usuario y contraseña...',
      'Registrando el equipo en la red corporativa...',
      `Conectado a ${profileName}.`,
      'Se ha completado el comando correctamente.',
    ].join('\n'),
    tone: 'success',
    nextState: res.nextState,
    actionSummary: `Conectar VPN mediante rasdial (${profileName})`,
  };
}

function handleWhoami(
  args: string[],
  nextState: MachineState
): CommandExecutionResult {
  const flag = (args[0] ?? '').toLowerCase();

  if (flag === '/groups') {
    const cloud = ensureCloudState(nextState);
    const ad = cloud.activeDirectory!;
    const domainPrefix = nextState.os.domain.toUpperCase();
    const loggedLower = nextState.os.loggedUser.toLowerCase();
    const adUser =
      ad.users.find((u) => u.samAccountName.toLowerCase() === loggedLower) ??
      ad.users[0];

    const groups = adUser ? adUser.groups : ['Usuarios del dominio'];
    const lines = [
      'INFORMACIÓN DE GRUPOS',
      '---------------------',
      '',
      'Nombre de grupo                                  Tipo        SID                                          Atributos',
      '================================================ =========== ============================================ ============================================',
    ];

    groups.forEach((group, index) => {
      const fullName = `${domainPrefix}\\${group}`;
      const rid = group.toLowerCase() === 'usuarios del dominio' ? 513 : 1104 + index;
      const sid = `S-1-5-21-3623811015-3361044348-30300820-${rid}`;
      const attr =
        group.toLowerCase() === 'usuarios del dominio'
          ? 'Grupo obligatorio, Habilitado predeterminado'
          : 'Grupo habilitado';
      lines.push(
        `${fullName.padEnd(48)} ${'Grupo'.padEnd(11)} ${sid.padEnd(44)} ${attr}`
      );
    });

    return {
      output: lines.join('\n'),
      tone: 'normal',
      nextState,
      actionSummary: 'Consultar grupos de seguridad AD (whoami /groups)',
    };
  }

  if (flag) {
    return {
      output: `Parámetro no reconocido "${args[0]}".\nUso: whoami          Muestra el dominio y usuario actual\n     whoami /groups  Muestra los grupos de seguridad AD asignados`,
      tone: 'info',
      nextState,
      actionSummary: `Consultar sintaxis de whoami (${args[0]})`,
    };
  }

  return {
    output: `${nextState.os.domain.toLowerCase()}\\${nextState.os.loggedUser}`,
    tone: 'normal',
    nextState,
    actionSummary: 'Consultar usuario de sesión (whoami)',
  };
}

function handleSysteminfo(nextState: MachineState): CommandExecutionResult {
  const { os, network, printer } = nextState;
  const activeServices = Object.values(os.services).filter((s) => s === 'running').length;
  const totalServices = Object.keys(os.services).length;

  return {
    output: [
      `Nombre de host:                            ${network.hostname}`,
      `Nombre del sistema operativo:              ${os.osVersion}`,
      `Dominio:                                   ${os.domain}`,
      `Usuario actual:                            ${os.domain}\\${os.loggedUser}`,
      `Uso de disco del sistema (C:):             ${os.diskUsagePercent}%`,
      `Perfil temporal activo:                    ${os.tempProfileActive ? 'Sí (ADVERTENCIA)' : 'No'}`,
      `Servicios críticos activos:                ${activeServices} / ${totalServices}`,
      `Tarjeta(s) de red:                         1 NIC instalada (${network.adapterName} - ${network.adapterStatus})`,
      `Dirección IP actual:                       ${network.ipAddress}`,
      `Impresora predeterminada:                  ${printer.name} (${printer.connected ? 'Conectada' : 'Desconectada'})`,
    ].join('\n'),
    tone: 'normal',
    nextState,
    actionSummary: 'Consultar resumen del sistema (systeminfo)',
  };
}

/**
 * Interpreta y ejecuta un comando estilo Windows CMD sobre una copia inmutable
 * del estado actual del equipo, devolviendo la salida y el nuevo estado.
 */
export function interpretCommand(
  rawCommand: string,
  state: MachineState,
  ticket: TicketScenario
): CommandExecutionResult {
  const nextState = structuredClone(state);
  const trimmed = rawCommand.trim();

  if (!trimmed) {
    return {
      output: '',
      tone: 'normal',
      nextState,
      actionSummary: 'Comando vacío',
    };
  }

  const tokens = tokenizeCommand(trimmed);
  const cmd = (tokens[0] ?? '').toLowerCase();
  const args = tokens.slice(1);

  // help y cls están siempre disponibles incluso si el equipo está apagado o en error de arranque
  if (cmd === 'help' || cmd === '?') {
    return {
      output: formatHelpOutput(),
      tone: 'info',
      nextState,
      actionSummary: 'Consultar ayuda de comandos (help)',
    };
  }

  if (cmd === 'cls' || cmd === 'clear') {
    return {
      output: '',
      tone: 'normal',
      nextState,
      clearScreen: true,
      actionSummary: 'Limpiar pantalla de terminal',
    };
  }

  if (!nextState.power.isPoweredOn) {
    return {
      output: [
        'Sistema operativo no disponible: el equipo se encuentra apagado.',
        'Sugerencia: revise el suministro eléctrico, la fuente PSU y el botón de encendido en la pestaña "Banco Hardware".',
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: 'Intento de ejecutar comando con equipo apagado',
    };
  }

  if (nextState.hardware.beepCode) {
    return {
      output: [
        'Sistema operativo no disponible: el equipo no completó el POST inicial.',
        `Diagnóstico acústico detectado: ${nextState.hardware.beepCode}.`,
        'Sugerencia: apague el equipo y revise los componentes internos en la pestaña "Banco Hardware".',
      ].join('\n'),
      tone: 'error',
      nextState,
      actionSummary: 'Intento de ejecutar comando durante fallo POST',
    };
  }

  if (nextState.power.bootError) {
    return {
      output: [
        'Sistema operativo no disponible: el equipo se encuentra detenido en la fase de arranque.',
        `Error de arranque: ${nextState.power.bootError}.`,
        'Sugerencia: revise el disco SSD/dispositivos USB en "Banco Hardware" o ajuste la secuencia de arranque en "BIOS/UEFI".',
      ].join('\n'),
      tone: 'warning',
      nextState,
      actionSummary: 'Intento de ejecutar comando con equipo bloqueado en arranque',
    };
  }

  const destructive = detectDestructiveCommand(trimmed, ticket);
  if (destructive) {
    return {
      output: [
        '¡ACCIÓN BLOQUEADA POR POLÍTICA DE SEGURIDAD N1!',
        `Motivo: ${destructive.reason}.`,
        `Penalización aplicada: -${destructive.points} puntos.`,
        'Realice primero un diagnóstico no destructivo antes de modificar o eliminar recursos críticos.',
      ].join('\n'),
      tone: 'error',
      nextState,
      destructivePenalty: destructive,
      actionSummary: `Acción destructiva bloqueada: ${trimmed}`,
    };
  }

  const normalized = normalizeCommand(trimmed);
  const overrideOutput = findCommandOverride(normalized, ticket);
  if (overrideOutput !== null) {
    return {
      output: overrideOutput,
      tone: 'info',
      nextState,
      actionSummary: `Ejecutar comando personalizado (${trimmed})`,
    };
  }

  switch (cmd) {
    case 'ipconfig':
      return handleIpconfig(args, nextState);

    case 'ping':
      return handlePing(args, nextState);

    case 'tracert':
      return handleTracert(args, nextState);

    case 'nslookup':
      return handleNslookup(args, nextState);

    case 'netsh':
      return handleNetsh(args, nextState);

    case 'curl':
      return handleCurl(args, nextState);

    case 'test-netconnection':
    case 'tnc':
      return handleTestNetConnection(args, nextState);

    case 'arp':
      return handleArp(args, nextState);

    case 'vpn':
      return handleVpn(args, nextState);

    case 'rasdial':
      return handleRasdial(args, nextState);

    case 'hostname':
      return {
        output: nextState.network.hostname,
        tone: 'normal',
        nextState,
        actionSummary: 'Consultar nombre de host (hostname)',
      };

    case 'whoami':
      return handleWhoami(args, nextState);

    case 'ver':
      return {
        output: `Microsoft Windows [${nextState.os.osVersion}]`,
        tone: 'normal',
        nextState,
        actionSummary: 'Consultar versión de Windows (ver)',
      };

    case 'systeminfo':
      return handleSysteminfo(nextState);

    case 'sfc':
      return handleSfc(args, nextState);

    case 'sc':
      return handleSc(args, nextState);

    case 'net':
      return handleNet(args, nextState);

    default:
      return {
        output: `'${tokens[0]}' no se reconoce como un comando interno o externo, programa o archivo por lotes ejecutable.\nEscriba "help" para ver la lista de comandos de diagnóstico y reparación disponibles.`,
        tone: 'error',
        nextState,
        actionSummary: `Comando no reconocido: ${tokens[0]}`,
      };
  }
}
