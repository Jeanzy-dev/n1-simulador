import { type ComponentType, type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cog,
  Cpu,
  Globe,
  HardDrive,
  Lock,
  Monitor,
  Network,
  Play,
  PowerOff,
  Printer,
  RefreshCw,
  Shield,
  Square,
  Trash2,
  Unlock,
  Usb,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type {
  DeviceManagerEntry,
  MachineState,
  NetworkAdapterConfigInput,
} from '../types/simulator';

type PanelSubTab = 'services' | 'network' | 'devices' | 'printers';

const SUB_TABS: Array<{
  id: PanelSubTab;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'services', label: 'Servicios de Windows', icon: Cog },
  { id: 'network', label: 'Red, IP/DNS y VPN', icon: Network },
  { id: 'devices', label: 'Administrador de Dispositivos', icon: Cpu },
  { id: 'printers', label: 'Impresoras y Escáneres', icon: Printer },
];

const SERVICE_FRIENDLY_NAMES: Record<
  string,
  { displayName: string; description: string }
> = {
  spooler: {
    displayName: 'Cola de impresión (Print Spooler)',
    description: 'Administra trabajos enviados a impresoras locales y de red.',
  },
  dhcp: {
    displayName: 'Cliente DHCP',
    description: 'Registra y actualiza direcciones IP y registros DNS.',
  },
  dnscache: {
    displayName: 'Cliente DNS',
    description: 'Almacena en caché y resuelve nombres de dominio (DNS).',
  },
  vpnagent: {
    displayName: 'Cliente VPN Corporativo',
    description: 'Gestiona el túnel cifrado hacia la red interna empresarial.',
  },
  wlansvc: {
    displayName: 'Configuración automática de WLAN',
    description: 'Administra adaptadores y perfiles inalámbricos Wi-Fi.',
  },
  lanmanworkstation: {
    displayName: 'Estación de trabajo (SMB)',
    description: 'Mantiene conexiones a recursos compartidos de red.',
  },
  wuauserv: {
    displayName: 'Windows Update',
    description: 'Detecta, descarga e instala actualizaciones de Windows.',
  },
};

const DEVICE_CATEGORY_ICON: Record<
  DeviceManagerEntry['category'],
  ComponentType<{ className?: string }>
> = {
  Red: Network,
  Pantalla: Monitor,
  Impresoras: Printer,
  USB: Usb,
  Almacenamiento: HardDrive,
};

function buildFallbackDevices(machineState: MachineState): DeviceManagerEntry[] {
  const { network, hardware, printer } = machineState;
  const list: DeviceManagerEntry[] = [
    {
      id: 'dev-nic-01',
      name: `${network.adapterName} · Intel(R) Ethernet Connection`,
      category: 'Red',
      status:
        network.adapterStatus === 'disabled'
          ? 'disabled'
          : network.adapterStatus === 'disconnected'
            ? 'warning'
            : 'ok',
      driverVersion: '12.19.2.45',
    },
    {
      id: 'dev-gpu-01',
      name: 'NVIDIA GeForce / Adaptador de Pantalla PCIe',
      category: 'Pantalla',
      status: hardware.monitorCableTarget === 'disconnected' ? 'warning' : 'ok',
      driverVersion: '31.0.15.4633',
    },
    {
      id: 'dev-ssd-01',
      name: hardware.ssdModel ?? 'SSD NVMe 512GB',
      category: 'Almacenamiento',
      status: hardware.ssdConnected === false ? 'warning' : 'ok',
      driverVersion: '10.0.22621.1',
    },
    {
      id: 'dev-prn-01',
      name: printer.name,
      category: 'Impresoras',
      status: !printer.connected || printer.paperJam ? 'warning' : 'ok',
      driverVersion: '4.12.0.118',
    },
  ];

  if (hardware.usbConnected) {
    list.push({
      id: 'dev-usb-01',
      name: hardware.usbDeviceName ?? 'Dispositivo de almacenamiento USB',
      category: 'USB',
      status: 'ok',
      driverVersion: '10.0.22621.2506',
    });
  }

  return list;
}

export function WindowsToolsView() {
  const activeTicketId = useSimulatorStore((s) => s.activeTicketId);
  const machineState = useSimulatorStore((s) => s.machineState);
  const setActiveTab = useSimulatorStore((s) => s.setActiveTab);
  const controlWindowsService = useSimulatorStore((s) => s.controlWindowsService);
  const updateNetworkAdapterConfig = useSimulatorStore(
    (s) => s.updateNetworkAdapterConfig,
  );
  const toggleVpnConnection = useSimulatorStore((s) => s.toggleVpnConnection);
  const updatePrinterConfig = useSimulatorStore((s) => s.updatePrinterConfig);
  const controlDeviceManager = useSimulatorStore((s) => s.controlDeviceManager);

  const [subTab, setSubTab] = useState<PanelSubTab>('services');

  // Estado local del formulario IPv4
  const [ipMode, setIpMode] = useState<'dhcp' | 'static'>('dhcp');
  const [ipAddress, setIpAddress] = useState('');
  const [subnetMask, setSubnetMask] = useState('');
  const [defaultGateway, setDefaultGateway] = useState('');
  const [dnsMode, setDnsMode] = useState<'dhcp' | 'static'>('dhcp');
  const [dnsPrimary, setDnsPrimary] = useState('');
  const [dnsSecondary, setDnsSecondary] = useState('');

  // Estado local de puerto TCP/IP de impresora
  const [portIpInput, setPortIpInput] = useState('');

  const net = machineState?.network;
  const prn = machineState?.printer;

  useEffect(() => {
    if (!net) return;
    setIpMode(net.dhcpEnabled ? 'dhcp' : 'static');
    setIpAddress(net.ipAddress);
    setSubnetMask(net.subnetMask);
    setDefaultGateway(net.defaultGateway);
    const dnsMatchesDhcp =
      net.dhcpEnabled &&
      net.dnsPrimary === net.dhcpAssignedDnsPrimary &&
      net.dnsSecondary === net.dhcpAssignedDnsSecondary;
    setDnsMode(dnsMatchesDhcp ? 'dhcp' : 'static');
    setDnsPrimary(net.dnsPrimary);
    setDnsSecondary(net.dnsSecondary);
  }, [
    activeTicketId,
    net?.dhcpEnabled,
    net?.ipAddress,
    net?.subnetMask,
    net?.defaultGateway,
    net?.dnsPrimary,
    net?.dnsSecondary,
    net?.dhcpAssignedDnsPrimary,
    net?.dhcpAssignedDnsSecondary,
  ]);

  useEffect(() => {
    if (!prn) return;
    setPortIpInput(prn.configuredPortIp ?? prn.ipAddress ?? '');
  }, [activeTicketId, prn?.configuredPortIp, prn?.ipAddress]);

  const devicesList = useMemo(() => {
    if (!machineState) return [];
    if (machineState.os.devices && machineState.os.devices.length > 0) {
      return machineState.os.devices;
    }
    return buildFallbackDevices(machineState);
  }, [machineState]);

  const groupedDevices = useMemo(() => {
    const groups: Partial<
      Record<DeviceManagerEntry['category'], DeviceManagerEntry[]>
    > = {};
    for (const dev of devicesList) {
      const existing = groups[dev.category] ?? [];
      existing.push(dev);
      groups[dev.category] = existing;
    }
    return Object.entries(groups) as Array<
      [DeviceManagerEntry['category'], DeviceManagerEntry[]]
    >;
  }, [devicesList]);

  if (!machineState) return null;

  const { power, hardware, network, os, printer } = machineState;

  // Si Windows no ha arrancado aún (PC apagado, error de boot o fallo POST)
  if (!power.isPoweredOn || Boolean(power.bootError) || Boolean(hardware.beepCode)) {
    const reasonTitle = !power.isPoweredOn
      ? 'El equipo está apagado'
      : hardware.beepCode
        ? `Fallo POST detectado (${hardware.beepCode})`
        : 'Windows no pudo iniciar';
    const reasonDesc = !power.isPoweredOn
      ? 'Las herramientas locales de Windows no están disponibles mientras el equipo permanezca sin energía.'
      : hardware.beepCode
        ? 'El equipo no supera la verificación de hardware inicial (POST). Revisa los componentes internos en el Banco de Hardware.'
        : `El firmware reportó un error de arranque: "${power.bootError}". Revisa la secuencia de arranque en BIOS / UEFI o la conexión del SSD en el Banco de Hardware.`;

    return (
      <section className="flex-1 flex items-center justify-center bg-[#f8fafc] p-6">
        <div className="max-w-lg w-full rounded-xl bg-white border border-slate-200 shadow-sm p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600 mx-auto">
            <PowerOff className="w-6 h-6" />
          </div>
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-1.5">
            <span className="font-terminal text-[11px] font-semibold uppercase tracking-wider text-amber-700">
              Sistema Operativo No Disponible
            </span>
            <h2 className="text-base font-semibold text-slate-900">
              {reasonTitle}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">{reasonDesc}</p>
          </div>
          <div className="flex items-center justify-center gap-2.5 flex-wrap pt-1">
            <button
              type="button"
              onClick={() => setActiveTab('hardware')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Cpu className="w-3.5 h-3.5" />
              Ir al Banco de Hardware
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('bios')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors cursor-pointer"
            >
              <HardDrive className="w-3.5 h-3.5" />
              Abrir BIOS / UEFI
            </button>
          </div>
        </div>
      </section>
    );
  }

  const serviceEntries = Object.entries(os.services);

  const handleApplyNetwork = (e: FormEvent) => {
    e.preventDefault();
    const payload: NetworkAdapterConfigInput = {
      ipMode,
      ipAddress: ipMode === 'static' ? ipAddress.trim() : undefined,
      subnetMask: ipMode === 'static' ? subnetMask.trim() : undefined,
      defaultGateway: ipMode === 'static' ? defaultGateway.trim() : undefined,
      dnsMode,
      dnsPrimary: dnsMode === 'static' ? dnsPrimary.trim() : undefined,
      dnsSecondary: dnsMode === 'static' ? dnsSecondary.trim() : undefined,
    };
    updateNetworkAdapterConfig(payload);
  };

  const handleUpdatePrinterPort = (e: FormEvent) => {
    e.preventDefault();
    if (!portIpInput.trim()) return;
    updatePrinterConfig('update_port_ip', portIpInput.trim());
  };

  const portMismatch =
    printer.connectionType === 'network' &&
    Boolean(printer.ipAddress) &&
    Boolean(printer.configuredPortIp) &&
    printer.ipAddress !== printer.configuredPortIp;

  return (
    <section className="flex-1 flex flex-col min-h-0 bg-[#f8fafc] text-slate-900">
      {/* Barra superior de identidad OS + Sub-pestañas */}
      <div className="bg-white border-b border-slate-200 px-4 pt-3 shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-3 flex-wrap text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <Monitor className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-semibold text-slate-900">{os.osVersion}</span>
            <span className="text-slate-300">·</span>
            <span className="font-terminal text-[11px] text-slate-500">
              {os.domain}\{os.loggedUser}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-terminal text-slate-600">
            <span className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200">
              Host: <strong className="text-blue-700">{network.hostname}</strong>
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200">
              Disco C:{' '}
              <strong
                className={
                  os.diskUsagePercent >= 90 ? 'text-rose-700' : 'text-emerald-700'
                }
              >
                {os.diskUsagePercent}%
              </strong>
            </span>
          </div>
        </div>

        {/* Sub-pestañas internas */}
        <div className="flex items-center gap-1 overflow-x-auto">
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-t-lg border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-blue-600 text-blue-600 bg-blue-50/40'
                    : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? 'text-blue-600' : 'text-slate-400'
                  }`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Contenido de cada sub-pestaña */}
      <div className="flex-1 overflow-y-auto p-5">
        {/* ================= SUB-PESTAÑA 1: SERVICIOS ================= */}
        {subTab === 'services' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Consola de Servicios Locales (services.msc)
                </h3>
                <p className="text-xs text-slate-600">
                  Supervisa, inicia, detiene o reinicia servicios críticos del
                  sistema operativo.
                </p>
              </div>
              <span className="font-terminal text-[11px] px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 shadow-xs">
                {serviceEntries.length} servicios monitoreados
              </span>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-600">
                      <th className="py-2.5 px-4 font-semibold">Servicio</th>
                      <th className="py-2.5 px-4 font-semibold">Identificador</th>
                      <th className="py-2.5 px-4 font-semibold">Estado</th>
                      <th className="py-2.5 px-4 font-semibold text-right">
                        Acciones
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {serviceEntries.map(([serviceKey, status]) => {
                      const info = SERVICE_FRIENDLY_NAMES[
                        serviceKey.toLowerCase()
                      ] ?? {
                        displayName: serviceKey,
                        description: 'Servicio de sistema de Windows.',
                      };

                      return (
                        <tr
                          key={serviceKey}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <p className="font-medium text-slate-900">
                              {info.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {info.description}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-terminal text-blue-700">
                            {serviceKey}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 font-terminal text-[11px] px-2 py-0.5 rounded-full border ${
                                status === 'running'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : status === 'stuck'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  status === 'running'
                                    ? 'bg-emerald-500'
                                    : status === 'stuck'
                                      ? 'bg-amber-500 animate-pulse'
                                      : 'bg-rose-500'
                                }`}
                              />
                              {status === 'running'
                                ? 'En ejecución'
                                : status === 'stuck'
                                  ? 'Atascado'
                                  : 'Detenido'}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  controlWindowsService(serviceKey, 'start')
                                }
                                disabled={status === 'running'}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Play className="w-3 h-3" />
                                Iniciar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  controlWindowsService(serviceKey, 'stop')
                                }
                                disabled={status === 'stopped'}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Square className="w-3 h-3" />
                                Detener
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  controlWindowsService(serviceKey, 'restart')
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Reiniciar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================= SUB-PESTAÑA 2: RED, IP/DNS Y VPN ================= */}
        {subTab === 'network' && (
          <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Propiedades de IPv4 */}
            <form
              onSubmit={handleApplyNetwork}
              className="lg:col-span-7 rounded-xl bg-white border border-slate-200 shadow-sm p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 flex-wrap pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Propiedades de Protocolo de Internet v4 (TCP/IPv4)
                    </h3>
                    <p className="text-[11px] text-slate-500 font-terminal">
                      {network.adapterName} · MAC {network.macAddress}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-terminal text-[11px] px-2 py-0.5 rounded-full border ${
                    network.adapterStatus === 'up'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-rose-50 text-rose-700 border-rose-200'
                  }`}
                >
                  {network.adapterStatus === 'up'
                    ? 'Conectado'
                    : network.adapterStatus === 'disabled'
                      ? 'Deshabilitado'
                      : 'Sin enlace'}
                </span>
              </div>

              {/* Bloque Dirección IP */}
              <div className="space-y-3">
                <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="ipMode"
                    checked={ipMode === 'dhcp'}
                    onChange={() => setIpMode('dhcp')}
                    className="accent-blue-600"
                  />
                  <span>Obtener una dirección IP automáticamente (DHCP)</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="ipMode"
                    checked={ipMode === 'static'}
                    onChange={() => setIpMode('static')}
                    className="accent-blue-600"
                  />
                  <span>Usar la siguiente dirección IP (Estática)</span>
                </label>

                <div
                  className={`grid grid-cols-1 sm:grid-cols-3 gap-2.5 pl-6 transition-opacity ${
                    ipMode === 'dhcp' ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Dirección IP
                    </label>
                    <input
                      type="text"
                      value={ipAddress}
                      onChange={(e) => setIpAddress(e.target.value)}
                      disabled={ipMode === 'dhcp'}
                      placeholder="192.168.10.25"
                      className="w-full font-terminal text-xs px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Máscara de subred
                    </label>
                    <input
                      type="text"
                      value={subnetMask}
                      onChange={(e) => setSubnetMask(e.target.value)}
                      disabled={ipMode === 'dhcp'}
                      placeholder="255.255.255.0"
                      className="w-full font-terminal text-xs px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Puerta de enlace
                    </label>
                    <input
                      type="text"
                      value={defaultGateway}
                      onChange={(e) => setDefaultGateway(e.target.value)}
                      disabled={ipMode === 'dhcp'}
                      placeholder="192.168.10.1"
                      className="w-full font-terminal text-xs px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              {/* Bloque DNS */}
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="dnsMode"
                    checked={dnsMode === 'dhcp'}
                    onChange={() => setDnsMode('dhcp')}
                    className="accent-blue-600"
                  />
                  <span>
                    Obtener la dirección del servidor DNS automáticamente
                  </span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="radio"
                    name="dnsMode"
                    checked={dnsMode === 'static'}
                    onChange={() => setDnsMode('static')}
                    className="accent-blue-600"
                  />
                  <span>Usar las siguientes direcciones de servidor DNS</span>
                </label>

                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 pl-6 transition-opacity ${
                    dnsMode === 'dhcp' ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Servidor DNS preferido
                    </label>
                    <input
                      type="text"
                      value={dnsPrimary}
                      onChange={(e) => setDnsPrimary(e.target.value)}
                      disabled={dnsMode === 'dhcp'}
                      placeholder="10.10.0.2 / 8.8.8.8"
                      className="w-full font-terminal text-xs px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Servidor DNS alternativo
                    </label>
                    <input
                      type="text"
                      value={dnsSecondary}
                      onChange={(e) => setDnsSecondary(e.target.value)}
                      disabled={dnsMode === 'dhcp'}
                      placeholder="1.1.1.1"
                      className="w-full font-terminal text-xs px-2.5 py-2 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3 flex-wrap">
                <div className="text-[11px] text-slate-500 font-terminal">
                  IP actual:{' '}
                  <span className="text-blue-700 font-semibold">
                    {network.ipAddress}
                  </span>{' '}
                  · DNS:{' '}
                  <span className="text-blue-700 font-semibold">
                    {network.dnsPrimary}
                  </span>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Aplicar configuración
                </button>
              </div>
            </form>

            {/* Columna derecha: Cliente VPN Corporativo + Estado enlace */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg border flex items-center justify-center ${
                        network.vpnConnected
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                          : 'bg-slate-100 border-slate-200 text-slate-500'
                      }`}
                    >
                      {network.vpnConnected ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <Unlock className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Cliente VPN Corporativo
                      </h3>
                      <p className="text-[11px] font-terminal text-slate-500">
                        {network.vpnServer ?? 'vpn.empresa.local'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-terminal text-[11px] px-2 py-0.5 rounded-full border ${
                      network.vpnConnected
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {network.vpnConnected ? 'Conectado' : 'Desconectado'}
                  </span>
                </div>

                {network.vpnError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-xs text-rose-700">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span className="leading-snug">{network.vpnError}</span>
                  </div>
                )}

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Servidor Gateway</span>
                    <span className="font-terminal text-slate-900 font-medium">
                      {network.vpnServer ?? 'vpn.empresa.local'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Servicio vpnagent</span>
                    <span
                      className={`font-terminal font-semibold ${
                        os.services.vpnagent === 'running'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {os.services.vpnagent ?? 'running'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleVpnConnection(!network.vpnConnected)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    network.vpnConnected
                      ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                      : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-xs'
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>
                    {network.vpnConnected ? 'Desconectar VPN' : 'Conectar VPN'}
                  </span>
                </button>
              </div>

              {/* Resumen de conectividad */}
              <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-2.5 text-xs">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Diagnóstico rápido de red
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  <MiniMetric
                    label="Cable Ethernet"
                    value={network.ethernetConnected ? 'Conectado' : 'Desconectado'}
                    ok={network.ethernetConnected}
                  />
                  <MiniMetric
                    label="Resolución DNS"
                    value={network.dnsWorking ? 'Operativa' : 'Con fallos'}
                    ok={network.dnsWorking}
                  />
                  <MiniMetric
                    label="Puerta de enlace"
                    value={network.gatewayReachable ? 'Accesible' : 'Inaccesible'}
                    ok={network.gatewayReachable}
                  />
                  <MiniMetric
                    label="Internet"
                    value={network.internetReachable ? 'Con acceso' : 'Sin acceso'}
                    ok={network.internetReachable}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= SUB-PESTAÑA 3: ADMINISTRADOR DE DISPOSITIVOS ================= */}
        {subTab === 'devices' && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Administrador de Dispositivos (devmgmt.msc)
              </h3>
              <p className="text-xs text-slate-600">
                Habilita, deshabilita o reinstala controladores de los
                dispositivos detectados por Windows.
              </p>
            </div>

            <div className="space-y-3">
              {groupedDevices.map(([category, items]) => {
                const CatIcon = DEVICE_CATEGORY_ICON[category];
                return (
                  <div
                    key={category}
                    className="rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden"
                  >
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                      <CatIcon className="w-4 h-4 text-blue-600" />
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                        {category}
                      </h4>
                      <span className="font-terminal text-[10px] text-slate-500">
                        ({items.length})
                      </span>
                    </div>

                    <div className="divide-y divide-slate-200">
                      {items.map((dev) => {
                        const statusMeta =
                          dev.status === 'ok'
                            ? {
                                label: 'Funcionando correctamente',
                                className:
                                  'bg-emerald-50 text-emerald-700 border-emerald-200',
                              }
                            : dev.status === 'disabled'
                              ? {
                                  label: 'Deshabilitado',
                                  className:
                                    'bg-slate-100 text-slate-700 border-slate-200',
                                }
                              : dev.status === 'driver_error'
                                ? {
                                    label: 'Error de controlador (Código 43)',
                                    className:
                                      'bg-rose-50 text-rose-700 border-rose-200',
                                  }
                                : {
                                    label: 'Advertencia',
                                    className:
                                      'bg-amber-50 text-amber-700 border-amber-200',
                                  };

                        return (
                          <div
                            key={dev.id}
                            className="px-4 py-3 flex items-center justify-between gap-4 flex-wrap hover:bg-slate-50/70 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-slate-900">
                                  {dev.name}
                                </span>
                                <span
                                  className={`font-terminal text-[10px] px-2 py-0.5 rounded-full border ${statusMeta.className}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </div>
                              <p className="text-[11px] font-terminal text-slate-500 mt-0.5">
                                Controlador v{dev.driverVersion} · ID: {dev.id}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  controlDeviceManager(dev.id, 'enable')
                                }
                                disabled={dev.status === 'ok'}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                Habilitar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  controlDeviceManager(dev.id, 'disable')
                                }
                                disabled={dev.status === 'disabled'}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              >
                                Deshabilitar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  controlDeviceManager(
                                    dev.id,
                                    'reinstall_driver',
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 cursor-pointer"
                              >
                                <Wrench className="w-3 h-3" />
                                Reinstalar controlador
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= SUB-PESTAÑA 4: IMPRESORAS Y ESCÁNERES ================= */}
        {subTab === 'printers' && (
          <div className="max-w-4xl mx-auto space-y-4">
            {/* Alerta de fallos físicos de impresora */}
            {(printer.paperJam || printer.tonerEmpty || !printer.connected) && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-start gap-2.5 text-xs text-rose-800">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-rose-900">
                      Se requiere intervención física en la impresora
                    </p>
                    <p className="text-[11px] text-rose-700 mt-0.5">
                      {[
                        printer.paperJam ? 'Atasco de papel activo' : null,
                        printer.tonerEmpty ? 'Cartucho de tóner vacío' : null,
                        !printer.connected
                          ? 'Impresora desconectada físicamente'
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('hardware')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 shadow-xs cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  Ir al Banco de Hardware
                </button>
              </div>
            )}

            <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-5 space-y-5">
              {/* Cabecera de la impresora */}
              <div className="flex items-start justify-between gap-4 flex-wrap pb-4 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Printer className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {printer.name}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-slate-600 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        {printer.connectionType === 'network' ? (
                          <Wifi className="w-3.5 h-3.5 text-blue-600" />
                        ) : (
                          <Usb className="w-3.5 h-3.5 text-blue-600" />
                        )}
                        {printer.connectionType === 'network'
                          ? 'Red / WiFi (TCP/IP)'
                          : 'Conexión local USB'}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span
                        className={
                          printer.connected
                            ? 'text-emerald-700 font-medium'
                            : 'text-rose-700 font-medium'
                        }
                      >
                        {printer.connected ? 'En línea física' : 'Desconectada'}
                      </span>
                    </div>
                  </div>
                </div>

                <span
                  className={`font-terminal text-[11px] px-2.5 py-1 rounded-full border ${
                    printer.offlineMode
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {printer.offlineMode
                    ? 'Modo: Sin conexión (Offline)'
                    : 'Modo: En línea (Online)'}
                </span>
              </div>

              {/* Controles de cola y modo sin conexión */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Cola de impresión
                    </span>
                    <span className="font-terminal text-xs px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 font-medium">
                      {printer.queueCount}{' '}
                      {printer.queueCount === 1 ? 'trabajo' : 'trabajos'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Si hay documentos retenidos o corruptos bloqueando el
                    Spooler, vacía la cola antes de reenviar.
                  </p>
                  <button
                    type="button"
                    onClick={() => updatePrinterConfig('clear_queue')}
                    disabled={printer.queueCount === 0}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Vaciar cola de impresión
                  </button>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900">
                      Estado de impresión en Windows
                    </span>
                    {printer.offlineMode ? (
                      <WifiOff className="w-4 h-4 text-amber-600" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Cuando &ldquo;Usar impresora sin conexión&rdquo; está
                    activado, Windows retiene los documentos sin enviarlos.
                  </p>
                  <button
                    type="button"
                    onClick={() => updatePrinterConfig('toggle_offline')}
                    className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      printer.offlineMode
                        ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 shadow-xs'
                        : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300 shadow-xs'
                    }`}
                  >
                    <span>
                      {printer.offlineMode
                        ? 'Desactivar "Usar impresora sin conexión"'
                        : 'Activar "Usar impresora sin conexión"'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Configuración de Puerto TCP/IP (para impresoras de red o cuando existan IPs) */}
              {(printer.connectionType === 'network' ||
                printer.ipAddress ||
                printer.configuredPortIp) && (
                <form
                  onSubmit={handleUpdatePrinterPort}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="text-xs font-semibold text-slate-900">
                      Propiedades del Puerto TCP/IP Estándar
                    </h4>
                    {portMismatch && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                        <AlertTriangle className="w-3 h-3" />
                        La IP del puerto no coincide con la IP del equipo
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
                        IP real detectada en panel de impresora
                      </span>
                      <span className="font-terminal text-sm font-semibold text-emerald-700 block mt-1">
                        {printer.ipAddress ?? 'No detectada'}
                      </span>
                    </div>

                    <div className="rounded-lg bg-white border border-slate-200 p-3">
                      <label
                        htmlFor="printer-port-ip"
                        className="text-[10px] uppercase tracking-wider text-slate-500 block mb-1"
                      >
                        Puerto TCP/IP configurado en Windows
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="printer-port-ip"
                          type="text"
                          value={portIpInput}
                          onChange={(e) => setPortIpInput(e.target.value)}
                          placeholder="192.168.10.200"
                          className="flex-1 min-w-0 font-terminal text-xs px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-500 outline-none"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs whitespace-nowrap transition-colors cursor-pointer"
                        >
                          Actualizar puerto TCP/IP
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function MiniMetric({
  label,
  value,
  ok,
}: {
  label: string;
  value: string;
  ok: boolean;
}) {
  return (
    <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2">
      <span className="text-[10px] text-slate-500 block">{label}</span>
      <span
        className={`font-terminal text-[11px] font-semibold ${
          ok ? 'text-emerald-700' : 'text-rose-700'
        }`}
      >
        {value}
      </span>
    </div>
  );
}
