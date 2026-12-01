import { type ReactNode, useState } from 'react';
import {
  AlertTriangle,
  Cable,
  CheckCircle2,
  Cpu,
  Fan,
  HardDrive,
  MemoryStick,
  Monitor,
  Plug,
  Power,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Usb,
  Volume2,
  Wifi,
  Zap,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';
import type { HardwareAction } from '../types/simulator';

type ComponentSelection =
  | 'power'
  | 'ram'
  | 'cpu'
  | 'ssd'
  | 'video'
  | 'network_usb'
  | 'printer';

const COMPONENT_TABS: Array<{ id: ComponentSelection; label: string }> = [
  { id: 'power', label: 'Energía / PSU' },
  { id: 'ram', label: 'Memoria RAM' },
  { id: 'cpu', label: 'CPU / Fan' },
  { id: 'ssd', label: 'SSD NVMe' },
  { id: 'video', label: 'Monitor / Video' },
  { id: 'network_usb', label: 'Red / USB' },
  { id: 'printer', label: 'Impresora' },
];

export function HardwareBenchView() {
  const machineState = useSimulatorStore((s) => s.machineState);
  const performHardwareAction = useSimulatorStore((s) => s.performHardwareAction);
  const setActiveTab = useSimulatorStore((s) => s.setActiveTab);

  const [selected, setSelected] = useState<ComponentSelection>('power');

  if (!machineState) return null;

  const { power, hardware, network, printer } = machineState;
  const ssdConnected = hardware.ssdConnected ?? true;
  const ssdModel = hardware.ssdModel ?? 'SSD NVMe 512GB';
  const usbConnected = hardware.usbConnected ?? false;
  const usbDeviceName = hardware.usbDeviceName ?? 'Unidad USB Corporativa';

  const hasPowerPath =
    power.outletOn && power.powerCableConnected && power.psuSwitchOn;
  const isPoweredOn = power.isPoweredOn;
  const ramOk = hardware.ramSeated && hardware.ramClean;
  const fanSpinning = hardware.cpuFanSpinning && isPoweredOn;

  const tempColor =
    hardware.cpuTempC >= 80
      ? '#dc2626'
      : hardware.cpuTempC >= 65
        ? '#d97706'
        : '#059669';

  // Estado calculado de la pantalla del monitor
  type MonitorDisplayState =
    | 'off'
    | 'no_signal_cable'
    | 'no_signal_post'
    | 'wrong_source'
    | 'boot_error'
    | 'windows_ok';

  const getMonitorDisplayState = (): MonitorDisplayState => {
    if (!isPoweredOn) return 'off';
    if (hardware.beepCode) return 'no_signal_post';
    if (
      hardware.monitorCableTarget === 'disconnected' ||
      hardware.monitorCableTarget === 'motherboard'
    ) {
      return 'no_signal_cable';
    }
    if (hardware.monitorSource !== hardware.monitorExpectedSource) {
      return 'wrong_source';
    }
    if (power.bootError) return 'boot_error';
    return 'windows_ok';
  };

  const monitorDisplay = getMonitorDisplayState();

  const dispatchAction = (action: HardwareAction) => {
    performHardwareAction(action);
  };

  const isInternalComponent =
    selected === 'ram' || selected === 'ssd' || selected === 'cpu';

  const strokeFor = (id: ComponentSelection, defaultColor: string) =>
    selected === id ? '#2563eb' : defaultColor;

  const strokeWidthFor = (id: ComponentSelection, defaultWidth = 1.6) =>
    selected === id ? 2.6 : defaultWidth;

  return (
    <section className="flex-1 flex flex-col min-h-0 bg-[#f8fafc] text-slate-900 overflow-y-auto">
      {/* Banner de estado físico y seguridad eléctrica */}
      <div
        className={`px-4 py-3 border-b flex items-center justify-between gap-3 flex-wrap shrink-0 ${
          isPoweredOn
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              isPoweredOn
                ? 'bg-amber-100 border-amber-200 text-amber-700'
                : 'bg-emerald-100 border-emerald-200 text-emerald-700'
            }`}
          >
            {isPoweredOn ? (
              <ShieldAlert className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`font-terminal text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                  isPoweredOn
                    ? 'bg-amber-100 text-amber-800 border-amber-300'
                    : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                }`}
              >
                {isPoweredOn
                  ? 'PC ENCENDIDO · RIESGO ELÉCTRICO'
                  : 'PC APAGADO · SEGURO PARA MANTENIMIENTO INTERNO'}
              </span>

              {hardware.beepCode && (
                <span className="inline-flex items-center gap-1.5 font-terminal text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 animate-pulse">
                  <Volume2 className="w-3.5 h-3.5 text-rose-600" />
                  POST BEEP: {hardware.beepCode}
                </span>
              )}
            </div>

            <p
              className={`text-[11px] mt-0.5 ${
                isPoweredOn ? 'text-amber-800' : 'text-emerald-800'
              }`}
            >
              {isPoweredOn
                ? 'Advertencia: manipular RAM, SSD o ventilador con el equipo encendido provoca cortocircuito (-20 pts). Apaga primero el equipo.'
                : 'Sin tensión interna en la placa base. Puedes retirar/limpiar RAM, revisar el SSD NVMe o limpiar el disipador con seguridad.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => dispatchAction({ type: 'press_power_button' })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer shadow-xs ${
              isPoweredOn
                ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200'
                : 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{isPoweredOn ? 'Apagar PC' : 'Encender PC'}</span>
          </button>

          <button
            type="button"
            onClick={() => dispatchAction({ type: 'reboot_pc' })}
            disabled={!isPoweredOn}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reiniciar PC</span>
          </button>
        </div>
      </div>

      {/* Contenido principal: Diagrama SVG + Panel contextual */}
      <div className="flex-1 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-0">
        {/* Columna izquierda: Banco SVG interactivo */}
        <div className="lg:col-span-8 flex flex-col gap-3 min-w-0">
          {/* Selector rápido de módulos */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {COMPONENT_TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelected(item.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                  selected === item.id
                    ? 'bg-blue-50 text-blue-700 border-blue-300 shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:text-slate-900 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {/* Contenedor del Diagrama SVG */}
          <div className="rounded-xl bg-white border border-slate-200 p-3.5 shadow-sm relative overflow-hidden">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[11px] font-terminal uppercase tracking-wider text-slate-600 font-semibold">
                Banco Técnico Interactivo · Haz clic en cualquier componente
              </span>
              <span className="text-[11px] font-terminal text-slate-500">
                Host: {network.hostname}
              </span>
            </div>

            <svg
              viewBox="0 0 920 520"
              className="w-full h-auto select-none rounded-lg bg-[#f1f5f9] border border-slate-200"
              role="img"
              aria-label="Diagrama interactivo de banco de hardware del equipo"
            >
              <defs>
                <pattern
                  id="benchGrid"
                  width="24"
                  height="24"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 24 0 L 0 0 0 24"
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="1"
                  />
                </pattern>
                <style>{`
                  @keyframes hwSpin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                  }
                  @keyframes hwDash {
                    to { stroke-dashoffset: -24; }
                  }
                  .hw-fan-spin {
                    transform-box: fill-box;
                    transform-origin: center;
                    animation: hwSpin 0.9s linear infinite;
                  }
                  .hw-cable-flow {
                    stroke-dasharray: 6 6;
                    animation: hwDash 1.2s linear infinite;
                  }
                  .hw-clickable {
                    cursor: pointer;
                    transition: opacity 0.15s ease, filter 0.15s ease;
                  }
                  .hw-clickable:hover {
                    filter: brightness(0.96);
                  }
                `}</style>
              </defs>

              {/* Fondo cuadriculado técnico claro */}
              <rect width="920" height="520" fill="url(#benchGrid)" />

              {/* Etiquetas de zonas */}
              <text
                x="28"
                y="26"
                fill="#475569"
                fontSize="11"
                fontWeight="bold"
                fontFamily="monospace"
                letterSpacing="1.5"
              >
                INTERIOR DE LA TORRE (CHASIS ABIERTO)
              </text>
              <text
                x="560"
                y="26"
                fill="#475569"
                fontSize="11"
                fontWeight="bold"
                fontFamily="monospace"
                letterSpacing="1.5"
              >
                PERIFÉRICOS Y CONECTIVIDAD
              </text>

              {/* =================== CHASIS DE LA TORRE =================== */}
              <rect
                x="26"
                y="40"
                width="462"
                height="388"
                rx="14"
                fill="#e2e8f0"
                stroke={isPoweredOn ? '#2563eb' : '#94a3b8'}
                strokeWidth="2"
              />
              {/* Indicador LED frontal de chasis */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('power')}
              >
                <rect
                  x="38"
                  y="50"
                  width="126"
                  height="24"
                  rx="6"
                  fill="#ffffff"
                  stroke="#cbd5e1"
                />
                <circle
                  cx="52"
                  cy="62"
                  r="4.5"
                  fill={isPoweredOn ? '#059669' : '#94a3b8'}
                />
                <text
                  x="64"
                  y="66"
                  fill={isPoweredOn ? '#047857' : '#475569'}
                  fontSize="10"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {isPoweredOn ? 'PWR ON' : 'PWR OFF'}
                </text>
              </g>

              {/* =================== PLACA BASE =================== */}
              <rect
                x="48"
                y="84"
                width="418"
                height="242"
                rx="8"
                fill="#f8fafc"
                stroke="#94a3b8"
                strokeWidth="1.5"
              />
              {/* Trazos decorativos de circuito */}
              <path
                d="M 70 110 H 120 V 140 M 320 265 H 385 V 230 M 145 280 H 240"
                fill="none"
                stroke="#cbd5e1"
                strokeWidth="1.2"
              />
              <text
                x="60"
                y="102"
                fill="#475569"
                fontSize="9.5"
                fontWeight="bold"
                fontFamily="monospace"
              >
                MAINBOARD ATX · B650-PRO
              </text>

              {/* Panel trasero I/O de Placa Base (Video Integrado) */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('video')}
              >
                <rect
                  x="452"
                  y="116"
                  width="24"
                  height="52"
                  rx="4"
                  fill="#cbd5e1"
                  stroke={
                    hardware.monitorCableTarget === 'motherboard'
                      ? '#d97706'
                      : strokeFor('video', '#64748b')
                  }
                  strokeWidth={strokeWidthFor('video')}
                />
                <text
                  x="445"
                  y="110"
                  textAnchor="end"
                  fill="#475569"
                  fontSize="8.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  HDMI MB
                </text>
                <rect
                  x="458"
                  y="130"
                  width="12"
                  height="20"
                  rx="2"
                  fill={
                    hardware.monitorCableTarget === 'motherboard'
                      ? '#d97706'
                      : '#475569'
                  }
                />
              </g>

              {/* =================== CPU + VENTILADOR =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('cpu')}
              >
                <rect
                  x="102"
                  y="116"
                  width="132"
                  height="116"
                  rx="10"
                  fill="#e2e8f0"
                  stroke={strokeFor(
                    'cpu',
                    hardware.cpuTempC >= 80 ? '#dc2626' : '#94a3b8',
                  )}
                  strokeWidth={strokeWidthFor('cpu')}
                />
                {/* Aro del ventilador */}
                <circle
                  cx="168"
                  cy="166"
                  r="36"
                  fill="#ffffff"
                  stroke="#94a3b8"
                  strokeWidth="2"
                />
                {/* Aspas del ventilador */}
                <g className={fanSpinning ? 'hw-fan-spin' : ''}>
                  {[0, 60, 120, 180, 240, 300].map((angle) => (
                    <path
                      key={angle}
                      d="M 168 166 Q 178 140 192 146 Q 186 164 168 166 Z"
                      fill={fanSpinning ? '#2563eb' : '#64748b'}
                      opacity={fanSpinning ? 0.9 : 0.7}
                      transform={`rotate(${angle} 168 166)`}
                    />
                  ))}
                  <circle cx="168" cy="166" r="8" fill="#cbd5e1" stroke="#64748b" />
                </g>
                {/* Etiqueta y Temperatura CPU */}
                <text
                  x="112"
                  y="222"
                  fill="#334155"
                  fontSize="9.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  CPU FAN
                </text>
                <text
                  x="224"
                  y="222"
                  textAnchor="end"
                  fill={tempColor}
                  fontSize="11"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {hardware.cpuTempC}°C
                </text>
              </g>

              {/* =================== MÓDULO RAM =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('ram')}
              >
                {/* Slot DIMM */}
                <rect
                  x="258"
                  y="110"
                  width="54"
                  height="128"
                  rx="6"
                  fill="#f1f5f9"
                  stroke={strokeFor(
                    'ram',
                    ramOk ? '#059669' : '#dc2626',
                  )}
                  strokeWidth={strokeWidthFor('ram')}
                />
                {/* Módulo físico (se inclina un poco si no está bien encajada) */}
                <g
                  transform={
                    hardware.ramSeated ? '' : 'translate(3, -5) rotate(3 285 174)'
                  }
                >
                  <rect
                    x="266"
                    y="120"
                    width="16"
                    height="108"
                    rx="3"
                    fill={
                      ramOk
                        ? '#059669'
                        : !hardware.ramSeated
                          ? '#dc2626'
                          : '#d97706'
                    }
                    stroke={
                      ramOk
                        ? '#047857'
                        : !hardware.ramSeated
                          ? '#b91c1c'
                          : '#b45309'
                    }
                    strokeWidth="1.4"
                  />
                  {/* Chips negros de RAM */}
                  {[130, 148, 166, 184, 202].map((yPos) => (
                    <rect
                      key={yPos}
                      x="269"
                      y={yPos}
                      width="10"
                      height="11"
                      rx="1"
                      fill="#1e293b"
                    />
                  ))}
                  {/* Pines dorados / sucios */}
                  <rect
                    x="283"
                    y="126"
                    width="3.5"
                    height="96"
                    fill={hardware.ramClean ? '#eab308' : '#78350f'}
                  />
                </g>
                {/* Segundo slot libre */}
                <rect
                  x="294"
                  y="120"
                  width="10"
                  height="108"
                  rx="2"
                  fill="#e2e8f0"
                  stroke="#94a3b8"
                  strokeDasharray="3 3"
                />
                <text
                  x="285"
                  y="251"
                  textAnchor="middle"
                  fill={ramOk ? '#047857' : '#b91c1c'}
                  fontSize="9.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  RAM {!hardware.ramSeated ? 'SUELTA' : !hardware.ramClean ? 'SUCIA' : 'OK'}
                </text>
              </g>

              {/* =================== SSD NVMe =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('ssd')}
              >
                <rect
                  x="332"
                  y="118"
                  width="104"
                  height="46"
                  rx="6"
                  fill={ssdConnected ? '#eff6ff' : '#fef2f2'}
                  stroke={strokeFor(
                    'ssd',
                    ssdConnected ? '#2563eb' : '#dc2626',
                  )}
                  strokeWidth={strokeWidthFor('ssd')}
                  strokeDasharray={ssdConnected ? undefined : '4 3'}
                />
                <rect
                  x="340"
                  y="128"
                  width="18"
                  height="16"
                  rx="2"
                  fill={ssdConnected ? '#2563eb' : '#94a3b8'}
                />
                <text
                  x="364"
                  y="137"
                  fill={ssdConnected ? '#1e3a8a' : '#b91c1c'}
                  fontSize="9.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  M.2 NVMe
                </text>
                <text
                  x="340"
                  y="156"
                  fill="#475569"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  {ssdConnected ? ssdModel.slice(0, 16) : 'DESCONECTADO'}
                </text>
              </g>

              {/* =================== TARJETA GRÁFICA DEDICADA (GPU) =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('video')}
              >
                <rect
                  x="76"
                  y="264"
                  width="398"
                  height="48"
                  rx="7"
                  fill="#cbd5e1"
                  stroke={strokeFor(
                    'video',
                    hardware.monitorCableTarget === 'gpu' ? '#2563eb' : '#64748b',
                  )}
                  strokeWidth={strokeWidthFor('video')}
                />
                <circle
                  cx="124"
                  cy="288"
                  r="14"
                  fill="#475569"
                  stroke="#334155"
                />
                <circle
                  cx="166"
                  cy="288"
                  r="14"
                  fill="#475569"
                  stroke="#334155"
                />
                <text
                  x="200"
                  y="285"
                  fill="#0f172a"
                  fontSize="10.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  GPU DEDICADA · RTX / PCIe x16
                </text>
                <text
                  x="200"
                  y="300"
                  fill="#334155"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  Salida Principal HDMI / DisplayPort
                </text>
                {/* Puerto trasero GPU */}
                <rect
                  x="458"
                  y="278"
                  width="18"
                  height="20"
                  rx="2"
                  fill={
                    hardware.monitorCableTarget === 'gpu'
                      ? '#2563eb'
                      : '#475569'
                  }
                  stroke="#334155"
                />
              </g>

              {/* =================== FUENTE DE PODER (PSU) =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('power')}
              >
                <rect
                  x="48"
                  y="340"
                  width="222"
                  height="74"
                  rx="8"
                  fill="#475569"
                  stroke={strokeFor(
                    'power',
                    hasPowerPath ? '#059669' : '#dc2626',
                  )}
                  strokeWidth={strokeWidthFor('power')}
                />
                <text
                  x="62"
                  y="362"
                  fill="#ffffff"
                  fontSize="11"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  FUENTE PSU 650W
                </text>
                <text
                  x="62"
                  y="378"
                  fill={hasPowerPath ? '#a7f3d0' : '#fecaca'}
                  fontSize="9.5"
                  fontFamily="monospace"
                >
                  {hasPowerPath
                    ? 'TENSIÓN OK · STANDBY LISTO'
                    : 'SIN CORRIENTE EN PSU'}
                </text>
                {/* LED PSU */}
                <circle
                  cx="68"
                  cy="398"
                  r="4.5"
                  fill={hasPowerPath ? '#10b981' : '#ef4444'}
                />
                <text
                  x="80"
                  y="401"
                  fill="#e2e8f0"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  LED {hasPowerPath ? 'VERDE' : 'OFF'}
                </text>

                {/* Switch I / O clicable directamente */}
                <g
                  className="hw-clickable"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelected('power');
                    dispatchAction({ type: 'toggle_psu_switch' });
                  }}
                >
                  <rect
                    x="206"
                    y="356"
                    width="50"
                    height="42"
                    rx="6"
                    fill={power.psuSwitchOn ? '#059669' : '#dc2626'}
                    stroke={power.psuSwitchOn ? '#a7f3d0' : '#fecaca'}
                    strokeWidth="1.6"
                  />
                  <text
                    x="231"
                    y="374"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="12"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {power.psuSwitchOn ? 'I' : 'O'}
                  </text>
                  <text
                    x="231"
                    y="390"
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    SWITCH
                  </text>
                </g>
              </g>

              {/* =================== PUERTOS TRASEROS RED + USB =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('network_usb')}
              >
                <rect
                  x="292"
                  y="340"
                  width="174"
                  height="74"
                  rx="8"
                  fill="#ffffff"
                  stroke={strokeFor('network_usb', '#94a3b8')}
                  strokeWidth={strokeWidthFor('network_usb')}
                />
                <text
                  x="306"
                  y="360"
                  fill="#0f172a"
                  fontSize="10"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  CONECTORES I/O
                </text>

                {/* Puerto RJ-45 */}
                <rect
                  x="306"
                  y="370"
                  width="70"
                  height="32"
                  rx="5"
                  fill={network.ethernetConnected ? '#ecfdf5' : '#fef2f2'}
                  stroke={network.ethernetConnected ? '#059669' : '#dc2626'}
                />
                <circle
                  cx="317"
                  cy="386"
                  r="3.5"
                  fill={network.ethernetConnected ? '#059669' : '#dc2626'}
                />
                <text
                  x="326"
                  y="389"
                  fill="#0f172a"
                  fontSize="9"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  RJ-45
                </text>

                {/* Puerto USB */}
                <rect
                  x="386"
                  y="370"
                  width="70"
                  height="32"
                  rx="5"
                  fill={usbConnected ? '#eff6ff' : '#f1f5f9'}
                  stroke={usbConnected ? '#2563eb' : '#94a3b8'}
                />
                <text
                  x="421"
                  y="389"
                  textAnchor="middle"
                  fill={usbConnected ? '#1d4ed8' : '#475569'}
                  fontSize="9"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {usbConnected ? 'USB IN' : 'USB --'}
                </text>
              </g>

              {/* =================== REGLETA Y CABLE DE PODER =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('power')}
              >
                {/* Cable eléctrico desde regleta hacia PSU */}
                <path
                  d="M 185 456 H 124 V 414"
                  fill="none"
                  stroke={
                    power.powerCableConnected
                      ? power.outletOn
                        ? '#059669'
                        : '#64748b'
                      : '#dc2626'
                  }
                  strokeWidth="4"
                  strokeDasharray={power.powerCableConnected ? undefined : '6 5'}
                  className={
                    power.powerCableConnected && power.outletOn
                      ? 'hw-cable-flow'
                      : undefined
                  }
                />
                <rect
                  x="185"
                  y="440"
                  width="244"
                  height="58"
                  rx="10"
                  fill="#ffffff"
                  stroke={strokeFor(
                    'power',
                    power.outletOn ? '#059669' : '#dc2626',
                  )}
                  strokeWidth={strokeWidthFor('power')}
                />
                <circle
                  cx="207"
                  cy="469"
                  r="6"
                  fill={power.outletOn ? '#059669' : '#dc2626'}
                />
                <text
                  x="222"
                  y="464"
                  fill="#0f172a"
                  fontSize="10.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  REGLETA AC · {power.outletOn ? 'ENCENDIDA' : 'APAGADA'}
                </text>
                <text
                  x="222"
                  y="481"
                  fill={power.powerCableConnected ? '#047857' : '#b91c1c'}
                  fontSize="9"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  Cable AC:{' '}
                  {power.powerCableConnected ? 'CONECTADO' : 'DESCONECTADO'}
                </text>
              </g>

              {/* =================== CABLE DE VIDEO (GPU / MB -> MONITOR) =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('video')}
              >
                {hardware.monitorCableTarget === 'gpu' && (
                  <path
                    d="M 476 288 C 530 288, 520 170, 566 170"
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="4"
                    className={isPoweredOn ? 'hw-cable-flow' : undefined}
                  />
                )}
                {hardware.monitorCableTarget === 'motherboard' && (
                  <path
                    d="M 476 142 C 520 142, 525 170, 566 170"
                    fill="none"
                    stroke="#d97706"
                    strokeWidth="4"
                    strokeDasharray="6 4"
                  />
                )}
                {hardware.monitorCableTarget === 'disconnected' && (
                  <g>
                    <path
                      d="M 566 170 C 534 170, 524 210, 508 228"
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth="3.5"
                      strokeDasharray="5 4"
                    />
                    <circle cx="506" cy="230" r="5" fill="#dc2626" />
                    <text
                      x="512"
                      y="252"
                      fill="#b91c1c"
                      fontSize="8.5"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      CABLE SUELTO
                    </text>
                  </g>
                )}
              </g>

              {/* =================== MONITOR INTERACTIVO =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('video')}
              >
                {/* Marco monitor */}
                <rect
                  x="566"
                  y="44"
                  width="326"
                  height="214"
                  rx="12"
                  fill="#334155"
                  stroke={strokeFor(
                    'video',
                    monitorDisplay === 'windows_ok' ? '#2563eb' : '#64748b',
                  )}
                  strokeWidth={strokeWidthFor('video', 2)}
                />
                {/* Pantalla interior */}
                <rect
                  x="580"
                  y="58"
                  width="298"
                  height="174"
                  rx="6"
                  fill={
                    monitorDisplay === 'windows_ok'
                      ? '#dbeafe'
                      : '#0f172a'
                  }
                  stroke="#1e293b"
                />

                {/* Contenido dinámico de pantalla */}
                {monitorDisplay === 'off' && (
                  <g>
                    <text
                      x="729"
                      y="142"
                      textAnchor="middle"
                      fill="#64748b"
                      fontSize="13"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      SIN ALIMENTACIÓN
                    </text>
                    <text
                      x="729"
                      y="162"
                      textAnchor="middle"
                      fill="#475569"
                      fontSize="10"
                      fontFamily="monospace"
                    >
                      Equipo apagado · Modo Standby
                    </text>
                  </g>
                )}

                {(monitorDisplay === 'no_signal_cable' ||
                  monitorDisplay === 'no_signal_post') && (
                  <g>
                    <rect
                      x="634"
                      y="112"
                      width="190"
                      height="66"
                      rx="6"
                      fill="#1e293b"
                      stroke="#ef4444"
                      strokeWidth="1.5"
                    />
                    <text
                      x="729"
                      y="140"
                      textAnchor="middle"
                      fill="#fca5a5"
                      fontSize="13"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      SIN SEÑAL (NO SIGNAL)
                    </text>
                    <text
                      x="729"
                      y="160"
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {monitorDisplay === 'no_signal_post'
                        ? 'Fallo POST detectado'
                        : hardware.monitorCableTarget === 'motherboard'
                          ? 'Puerto placa sin video'
                          : 'Cable de video desconectado'}
                    </text>
                  </g>
                )}

                {monitorDisplay === 'wrong_source' && (
                  <g>
                    <rect
                      x="618"
                      y="112"
                      width="222"
                      height="66"
                      rx="6"
                      fill="#1e293b"
                      stroke="#f59e0b"
                      strokeWidth="1.5"
                    />
                    <text
                      x="729"
                      y="140"
                      textAnchor="middle"
                      fill="#fcd34d"
                      fontSize="12"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      Entrada {hardware.monitorSource} sin señal
                    </text>
                    <text
                      x="729"
                      y="160"
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      Verifica el selector Input / Source
                    </text>
                  </g>
                )}

                {monitorDisplay === 'boot_error' && (
                  <g>
                    <text
                      x="594"
                      y="84"
                      fill="#e2e8f0"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      UEFI BIOS POST · American Megatrends
                    </text>
                    <text
                      x="594"
                      y="114"
                      fill="#f87171"
                      fontSize="11.5"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      No bootable device found
                    </text>
                    <text
                      x="594"
                      y="136"
                      fill="#cbd5e1"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {(power.bootError ?? '').slice(0, 42)}
                    </text>
                    <text
                      x="594"
                      y="168"
                      fill="#60a5fa"
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      Press DEL / F2 to enter UEFI Setup_
                    </text>
                  </g>
                )}

                {monitorDisplay === 'windows_ok' && (
                  <g>
                    {/* Fondo de escritorio Windows corporativo claro */}
                    <rect
                      x="580"
                      y="58"
                      width="298"
                      height="174"
                      rx="6"
                      fill="#dbeafe"
                    />
                    <circle cx="729" cy="135" r="52" fill="#2563eb" opacity="0.12" />
                    {/* Ventana mini */}
                    <rect
                      x="644"
                      y="82"
                      width="170"
                      height="94"
                      rx="6"
                      fill="#ffffff"
                      stroke="#93c5fd"
                      strokeWidth="1.2"
                    />
                    <rect
                      x="644"
                      y="82"
                      width="170"
                      height="16"
                      rx="6"
                      fill="#2563eb"
                    />
                    <rect x="644" y="92" width="170" height="6" fill="#2563eb" />
                    <text
                      x="729"
                      y="122"
                      textAnchor="middle"
                      fill="#0f172a"
                      fontSize="12"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      Windows Operativo
                    </text>
                    <text
                      x="729"
                      y="141"
                      textAnchor="middle"
                      fill="#059669"
                      fontSize="10"
                      fontWeight="bold"
                      fontFamily="monospace"
                    >
                      Señal OK · {hardware.monitorSource}
                    </text>
                    <text
                      x="729"
                      y="159"
                      textAnchor="middle"
                      fill="#475569"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {machineState.os.loggedUser}@{machineState.os.domain}
                    </text>
                    {/* Barra de tareas */}
                    <rect
                      x="580"
                      y="214"
                      width="298"
                      height="18"
                      fill="#f8fafc"
                      fillOpacity="0.95"
                    />
                    <line x1="580" y1="214" x2="878" y2="214" stroke="#cbd5e1" strokeWidth="1" />
                    <rect x="717" y="218" width="10" height="10" rx="2" fill="#2563eb" />
                    <rect x="731" y="218" width="10" height="10" rx="2" fill="#94a3b8" />
                  </g>
                )}

                {/* Base y LED del monitor */}
                <circle
                  cx="868"
                  cy="246"
                  r="3.5"
                  fill={
                    monitorDisplay === 'windows_ok'
                      ? '#10b981'
                      : isPoweredOn
                        ? '#f59e0b'
                        : '#64748b'
                  }
                />
                <text
                  x="584"
                  y="249"
                  fill="#e2e8f0"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  SOURCE: {hardware.monitorSource}
                </text>
                <rect x="706" y="258" width="46" height="16" fill="#64748b" />
                <rect x="674" y="274" width="110" height="8" rx="4" fill="#475569" />
              </g>

              {/* =================== TARJETA PERIFÉRICO RED + USB =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('network_usb')}
              >
                <rect
                  x="566"
                  y="300"
                  width="326"
                  height="86"
                  rx="10"
                  fill="#ffffff"
                  stroke={strokeFor('network_usb', '#cbd5e1')}
                  strokeWidth={strokeWidthFor('network_usb')}
                />
                <text
                  x="582"
                  y="322"
                  fill="#0f172a"
                  fontSize="10.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  RED ETHERNET &amp; DISPOSITIVO USB
                </text>

                {/* Estado Ethernet */}
                <rect
                  x="582"
                  y="334"
                  width="144"
                  height="38"
                  rx="6"
                  fill={network.ethernetConnected ? '#ecfdf5' : '#fef2f2'}
                  stroke={network.ethernetConnected ? '#059669' : '#dc2626'}
                />
                <circle
                  cx="596"
                  cy="353"
                  r="4.5"
                  fill={network.ethernetConnected ? '#059669' : '#dc2626'}
                />
                <text
                  x="608"
                  y="350"
                  fill="#0f172a"
                  fontSize="9.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  RJ-45 {network.ethernetConnected ? 'LINK UP' : 'UNPLUGGED'}
                </text>
                <text
                  x="608"
                  y="364"
                  fill="#475569"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  {network.ipAddress || '0.0.0.0'}
                </text>

                {/* Estado USB */}
                <rect
                  x="736"
                  y="334"
                  width="142"
                  height="38"
                  rx="6"
                  fill={usbConnected ? '#eff6ff' : '#f8fafc'}
                  stroke={usbConnected ? '#2563eb' : '#cbd5e1'}
                />
                <text
                  x="748"
                  y="350"
                  fill={usbConnected ? '#1d4ed8' : '#475569'}
                  fontSize="9.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  USB: {usbConnected ? 'INSERTADO' : 'VACÍO'}
                </text>
                <text
                  x="748"
                  y="364"
                  fill="#475569"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  {usbConnected ? usbDeviceName.slice(0, 18) : 'Sin dispositivo'}
                </text>
              </g>

              {/* =================== IMPRESORA =================== */}
              <g
                className="hw-clickable"
                onClick={() => setSelected('printer')}
              >
                <rect
                  x="566"
                  y="404"
                  width="326"
                  height="94"
                  rx="10"
                  fill="#ffffff"
                  stroke={strokeFor(
                    'printer',
                    printer.paperJam || printer.tonerEmpty || !printer.connected
                      ? '#dc2626'
                      : printer.offlineMode
                        ? '#d97706'
                        : '#059669',
                  )}
                  strokeWidth={strokeWidthFor('printer')}
                />
                {/* Silueta minimalista impresora de oficina */}
                <rect
                  x="582"
                  y="424"
                  width="54"
                  height="42"
                  rx="5"
                  fill="#e2e8f0"
                  stroke="#94a3b8"
                />
                <rect x="592" y="416" width="34" height="10" rx="2" fill="#ffffff" stroke="#cbd5e1" />
                <rect
                  x="590"
                  y="454"
                  width="38"
                  height="22"
                  rx="2"
                  fill={printer.paperJam ? '#fecdd3' : '#ffffff'}
                  stroke={printer.paperJam ? '#dc2626' : '#94a3b8'}
                />

                <text
                  x="650"
                  y="428"
                  fill="#0f172a"
                  fontSize="10.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {printer.name.slice(0, 26)}
                </text>
                <text
                  x="650"
                  y="445"
                  fill="#475569"
                  fontSize="9"
                  fontFamily="monospace"
                >
                  Tipo: {printer.connectionType === 'network' ? 'WiFi / Red' : 'USB'} ·{' '}
                  {printer.connected ? 'Conectada' : 'Desconectada'}
                </text>

                {/* Badges de estado impresora */}
                <rect
                  x="650"
                  y="456"
                  width="92"
                  height="22"
                  rx="4"
                  fill={
                    printer.paperJam
                      ? '#fef2f2'
                      : printer.offlineMode
                        ? '#fffbeb'
                        : '#ecfdf5'
                  }
                  stroke={
                    printer.paperJam
                      ? '#fca5a5'
                      : printer.offlineMode
                        ? '#fcd34d'
                        : '#6ee7b7'
                  }
                />
                <text
                  x="696"
                  y="470"
                  textAnchor="middle"
                  fill={
                    printer.paperJam
                      ? '#b91c1c'
                      : printer.offlineMode
                        ? '#b45309'
                        : '#047857'
                  }
                  fontSize="8.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {printer.paperJam
                    ? 'ATASCO PAPEL'
                    : printer.offlineMode
                      ? 'SIN CONEXIÓN'
                      : 'LISTA'}
                </text>

                <rect
                  x="750"
                  y="456"
                  width="126"
                  height="22"
                  rx="4"
                  fill="#f1f5f9"
                  stroke="#cbd5e1"
                />
                <text
                  x="813"
                  y="470"
                  textAnchor="middle"
                  fill="#334155"
                  fontSize="8.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  COLA: {printer.queueCount} TRABAJOS
                </text>
              </g>
            </svg>
          </div>
        </div>

        {/* Columna derecha: Panel Contextual de Acciones Físicas */}
        <div className="lg:col-span-4 flex flex-col gap-3 min-w-0">
          <div className="rounded-xl bg-white border border-slate-200 shadow-sm p-4 space-y-4">
            {/* Aviso contextual si selecciona componente interno con PC encendido */}
            {isInternalComponent && isPoweredOn && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-800">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-amber-900">
                    ¡Equipo con corriente activa!
                  </p>
                  <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
                    Apaga el PC antes de tocar este componente interno o sufrirás
                    cortocircuito (-20 pts).
                  </p>
                </div>
              </div>
            )}

            {/* === ENERGÍA / PSU === */}
            {selected === 'power' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Sistema de Energía y PSU
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Regleta AC, cable de alimentación e interruptor de fuente
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <StatusPill
                    label="Regleta AC"
                    value={power.outletOn ? 'Encendida' : 'Apagada'}
                    ok={power.outletOn}
                  />
                  <StatusPill
                    label="Cable AC"
                    value={power.powerCableConnected ? 'Conectado' : 'Desconectado'}
                    ok={power.powerCableConnected}
                  />
                  <StatusPill
                    label="Switch PSU"
                    value={power.psuSwitchOn ? 'Encendido (I)' : 'Apagado (O)'}
                    ok={power.psuSwitchOn}
                  />
                  <StatusPill
                    label="Estado PC"
                    value={isPoweredOn ? 'Encendido' : 'Apagado'}
                    ok={isPoweredOn}
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <ActionButton
                    icon={<Plug className="w-3.5 h-3.5" />}
                    label={
                      power.outletOn
                        ? 'Apagar interruptor de regleta'
                        : 'Encender interruptor de regleta'
                    }
                    onClick={() => dispatchAction({ type: 'toggle_outlet' })}
                  />
                  <ActionButton
                    icon={<Cable className="w-3.5 h-3.5" />}
                    label={
                      power.powerCableConnected
                        ? 'Desconectar cable de poder'
                        : 'Conectar cable de poder a la PSU'
                    }
                    onClick={() => dispatchAction({ type: 'toggle_power_cable' })}
                  />
                  <ActionButton
                    icon={<Zap className="w-3.5 h-3.5" />}
                    label={
                      power.psuSwitchOn
                        ? 'Apagar switch PSU (O)'
                        : 'Encender switch PSU (I)'
                    }
                    onClick={() => dispatchAction({ type: 'toggle_psu_switch' })}
                  />
                  <ActionButton
                    icon={<Power className="w-3.5 h-3.5" />}
                    label={
                      isPoweredOn
                        ? 'Presionar botón Power (Apagar)'
                        : 'Presionar botón Power (Encender)'
                    }
                    tone={isPoweredOn ? 'danger' : 'primary'}
                    onClick={() => dispatchAction({ type: 'press_power_button' })}
                  />
                </div>
              </div>
            )}

            {/* === RAM === */}
            {selected === 'ram' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <MemoryStick className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Módulo de Memoria RAM
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Ranura DIMM A2 · 16GB DDR4/DDR5
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <StatusPill
                    label="Anclaje físico"
                    value={hardware.ramSeated ? 'Bien encajada' : 'Suelta / Desencajada'}
                    ok={hardware.ramSeated}
                  />
                  <StatusPill
                    label="Contactos / Pines"
                    value={hardware.ramClean ? 'Limpios' : 'Sucios / Oxidados'}
                    ok={hardware.ramClean}
                  />
                </div>

                {hardware.beepCode && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-[11px] text-rose-700 font-terminal">
                    Código POST activo: {hardware.beepCode}
                  </div>
                )}

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <ActionButton
                    icon={<MemoryStick className="w-3.5 h-3.5" />}
                    label={
                      hardware.ramSeated
                        ? 'Retirar / Desencajar módulo RAM'
                        : 'Reencajar módulo RAM firmemente'
                    }
                    tone={!hardware.ramSeated && !isPoweredOn ? 'primary' : 'default'}
                    onClick={() => dispatchAction({ type: 'toggle_ram_seated' })}
                  />
                  <ActionButton
                    icon={<Sparkles className="w-3.5 h-3.5" />}
                    label="Limpiar pines de contacto de la RAM"
                    tone={!hardware.ramClean && !isPoweredOn ? 'primary' : 'default'}
                    onClick={() => dispatchAction({ type: 'clean_ram_pins' })}
                  />
                </div>
              </div>
            )}

            {/* === CPU / VENTILADOR === */}
            {selected === 'cpu' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Procesador y Refrigeración
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Disipador térmico y ventilador CPU_FAN
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <StatusPill
                    label="Ventilador CPU"
                    value={
                      !isPoweredOn
                        ? 'Detenido (PC Off)'
                        : hardware.cpuFanSpinning
                          ? 'Girando OK'
                          : 'Atascado / Detenido'
                    }
                    ok={!isPoweredOn || hardware.cpuFanSpinning}
                  />
                  <StatusPill
                    label="Temperatura"
                    value={`${hardware.cpuTempC} °C`}
                    ok={hardware.cpuTempC < 75}
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <ActionButton
                    icon={<Fan className="w-3.5 h-3.5" />}
                    label="Limpiar ventilador y disipador de CPU"
                    tone={
                      (!hardware.cpuFanSpinning || hardware.cpuTempC >= 75) &&
                      !isPoweredOn
                        ? 'primary'
                        : 'default'
                    }
                    onClick={() => dispatchAction({ type: 'clean_cpu_fan' })}
                  />
                </div>
              </div>
            )}

            {/* === SSD NVMe === */}
            {selected === 'ssd' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <HardDrive className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Almacenamiento SSD / NVMe
                    </h3>
                    <p className="text-[11px] text-slate-500">{ssdModel}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 text-xs">
                  <StatusPill
                    label="Estado de conexión M.2"
                    value={ssdConnected ? 'Conectado en M.2_1' : 'Desconectado'}
                    ok={ssdConnected}
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <ActionButton
                    icon={<HardDrive className="w-3.5 h-3.5" />}
                    label={
                      ssdConnected
                        ? 'Desconectar unidad SSD NVMe'
                        : 'Conectar unidad SSD NVMe'
                    }
                    tone={!ssdConnected && !isPoweredOn ? 'primary' : 'default'}
                    onClick={() => dispatchAction({ type: 'toggle_ssd_connected' })}
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab('bios')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-blue-600 border border-slate-300 shadow-xs transition-colors cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>Verificar detección en BIOS / UEFI</span>
                  </button>
                </div>
              </div>
            )}

            {/* === MONITOR / VIDEO === */}
            {selected === 'video' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Monitor className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Monitor y Cable de Video
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Conexión de salida de video y selector de entrada OSD
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <StatusPill
                    label="Cable conectado a"
                    value={
                      hardware.monitorCableTarget === 'gpu'
                        ? 'GPU Dedicada'
                        : hardware.monitorCableTarget === 'motherboard'
                          ? 'Placa Base'
                          : 'Desconectado'
                    }
                    ok={hardware.monitorCableTarget === 'gpu'}
                  />
                  <StatusPill
                    label="Entrada (Source)"
                    value={hardware.monitorSource}
                    ok={hardware.monitorSource === hardware.monitorExpectedSource}
                  />
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-200">
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                    Destino del cable HDMI / DP
                  </p>
                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        { id: 'gpu', label: 'Conectar a Tarjeta Gráfica (GPU)' },
                        {
                          id: 'motherboard',
                          label: 'Conectar a Salida Placa Base',
                        },
                        { id: 'disconnected', label: 'Desconectar cable de video' },
                      ] as const
                    ).map((opt) => {
                      const active = hardware.monitorCableTarget === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            dispatchAction({
                              type: 'set_monitor_cable',
                              target: opt.id,
                            })
                          }
                          className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium border transition-colors flex items-center justify-between cursor-pointer ${
                            active
                              ? 'bg-blue-50 border-blue-300 text-blue-700'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {active && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500 pt-1">
                    Selector de entrada del monitor (Source)
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['HDMI1', 'HDMI2', 'DP1'] as const).map((src) => {
                      const active = hardware.monitorSource === src;
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() =>
                            dispatchAction({
                              type: 'set_monitor_source',
                              source: src,
                            })
                          }
                          className={`px-2.5 py-2 rounded-lg font-terminal text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {src}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* === RED / USB === */}
            {selected === 'network_usb' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Wifi className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Cable de Red y Puerto USB
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Enlace físico RJ-45 y dispositivos externos USB
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <StatusPill
                    label="Cable Ethernet"
                    value={network.ethernetConnected ? 'Conectado' : 'Desconectado'}
                    ok={network.ethernetConnected}
                  />
                  <StatusPill
                    label="Puerto USB"
                    value={usbConnected ? usbDeviceName : 'Vacío'}
                    ok={!usbConnected || Boolean(usbDeviceName)}
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <ActionButton
                    icon={<Cable className="w-3.5 h-3.5" />}
                    label={
                      network.ethernetConnected
                        ? 'Desconectar cable Ethernet RJ-45'
                        : 'Conectar cable Ethernet RJ-45'
                    }
                    tone={!network.ethernetConnected ? 'primary' : 'default'}
                    onClick={() =>
                      dispatchAction({ type: 'toggle_ethernet_cable' })
                    }
                  />
                  <ActionButton
                    icon={<Usb className="w-3.5 h-3.5" />}
                    label={
                      usbConnected
                        ? `Retirar / Expulsar USB (${usbDeviceName})`
                        : `Insertar unidad USB (${usbDeviceName})`
                    }
                    onClick={() => dispatchAction({ type: 'toggle_usb_device' })}
                  />
                </div>
              </div>
            )}

            {/* === IMPRESORA === */}
            {selected === 'printer' && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
                    <Printer className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">
                      {printer.name}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Conexión:{' '}
                      {printer.connectionType === 'network' ? 'Red / WiFi' : 'USB'}
                      {printer.ipAddress ? ` · IP ${printer.ipAddress}` : ''}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <StatusPill
                    label="Conexión física"
                    value={printer.connected ? 'Conectada' : 'Desconectada'}
                    ok={printer.connected}
                  />
                  <StatusPill
                    label="Atasco de papel"
                    value={printer.paperJam ? '¡Atascada!' : 'Sin atasco'}
                    ok={!printer.paperJam}
                  />
                  <StatusPill
                    label="Tóner / Tinta"
                    value={printer.tonerEmpty ? 'Vacío' : 'Con carga'}
                    ok={!printer.tonerEmpty}
                  />
                  <StatusPill
                    label="Cola / Modo"
                    value={`${printer.queueCount} trab. · ${printer.offlineMode ? 'Offline' : 'Online'}`}
                    ok={!printer.offlineMode}
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <ActionButton
                    icon={<Cable className="w-3.5 h-3.5" />}
                    label={
                      printer.connected
                        ? 'Desconectar impresora'
                        : 'Conectar impresora'
                    }
                    tone={!printer.connected ? 'primary' : 'default'}
                    onClick={() =>
                      dispatchAction({ type: 'toggle_printer_connection' })
                    }
                  />
                  <ActionButton
                    icon={<AlertTriangle className="w-3.5 h-3.5" />}
                    label="Retirar atasco de papel"
                    tone={printer.paperJam ? 'primary' : 'default'}
                    disabled={!printer.paperJam}
                    onClick={() => dispatchAction({ type: 'clear_paper_jam' })}
                  />
                  <ActionButton
                    icon={<RefreshCw className="w-3.5 h-3.5" />}
                    label="Reemplazar cartucho de tóner"
                    tone={printer.tonerEmpty ? 'primary' : 'default'}
                    disabled={!printer.tonerEmpty}
                    onClick={() => dispatchAction({ type: 'replace_toner' })}
                  />
                  <button
                    type="button"
                    onClick={() => setActiveTab('panel')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white hover:bg-slate-50 text-blue-600 border border-slate-300 shadow-xs transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Gestionar cola y puertos en Panel Windows</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function StatusPill({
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
      <span className="text-[10px] uppercase tracking-wider text-slate-500 block">
        {label}
      </span>
      <span
        className={`font-terminal text-[11px] font-semibold block truncate mt-0.5 ${
          ok ? 'text-emerald-700' : 'text-rose-700'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function ActionButton({
  icon,
  label,
  onClick,
  tone = 'default',
  disabled = false,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  tone?: 'default' | 'primary' | 'danger';
  disabled?: boolean;
}) {
  const toneClasses =
    tone === 'primary'
      ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-600 font-semibold shadow-xs'
      : tone === 'danger'
        ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 font-medium'
        : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300 font-medium shadow-xs';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`w-full inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${toneClasses}`}
    >
      <span className="shrink-0">{icon}</span>
      <span className="text-left leading-snug">{label}</span>
    </button>
  );
}
