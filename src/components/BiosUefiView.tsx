import { useEffect } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cpu,
  HardDrive,
  PowerOff,
  Save,
  ShieldCheck,
  Usb,
  Volume2,
} from 'lucide-react';
import { useSimulatorStore } from '../store/useSimulatorStore';

export function BiosUefiView() {
  const machineState = useSimulatorStore((s) => s.machineState);
  const setActiveTab = useSimulatorStore((s) => s.setActiveTab);
  const updateBiosBootOrder = useSimulatorStore((s) => s.updateBiosBootOrder);
  const saveBiosAndReboot = useSimulatorStore((s) => s.saveBiosAndReboot);

  const isPoweredOn = machineState?.power.isPoweredOn ?? false;

  useEffect(() => {
    if (!isPoweredOn) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'F10') {
        event.preventDefault();
        saveBiosAndReboot();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPoweredOn, saveBiosAndReboot]);

  if (!machineState) return null;

  const { power, hardware, network } = machineState;
  const ssdConnected = hardware.ssdConnected ?? true;
  const ssdModel = hardware.ssdModel ?? 'SSD NVMe 512GB';
  const usbConnected = hardware.usbConnected ?? false;
  const usbDeviceName = hardware.usbDeviceName ?? 'Unidad USB Externa';

  if (!power.isPoweredOn) {
    return (
      <section className="flex-1 flex items-center justify-center bg-[#f8fafc] p-6">
        <div className="max-w-md w-full rounded-xl bg-white border border-slate-200 shadow-sm p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 mx-auto">
            <PowerOff className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900">
              Equipo apagado · Firmware UEFI inaccesible
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Para acceder a la utilidad de configuración BIOS / UEFI debes
              encender primero el equipo desde el Banco de Hardware.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('hardware')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
          >
            <Cpu className="w-3.5 h-3.5" />
            Ir al Banco de Hardware
          </button>
        </div>
      </section>
    );
  }

  const moveBootEntry = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= power.biosBootOrder.length) return;
    const nextOrder = [...power.biosBootOrder];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    updateBiosBootOrder(nextOrder);
  };

  const todayFormatted = new Date().toLocaleDateString('es-ES', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  return (
    <section className="flex-1 flex flex-col min-h-0 bg-[#f8fafc] p-5 overflow-y-auto">
      <div className="max-w-5xl w-full mx-auto rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col font-terminal text-slate-900">
        {/* Cabecera corporativa de UEFI Utility */}
        <div className="bg-[#1e3a8a] border-b border-blue-900/20 px-5 py-3.5 flex items-center justify-between gap-4 flex-wrap shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center text-white">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-bold tracking-wider uppercase text-white">
                CORP-UEFI BIOS Utility · v3.14 (x64)
              </h2>
              <p className="text-[11px] text-blue-100">
                Equipo: {network.hostname} · Modo Seguro UEFI · Fecha: {todayFormatted}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="px-2.5 py-1 rounded-md bg-white/15 border border-white/25 text-white">
              CPU: {hardware.cpuTempC} °C
            </span>
            <span className="px-2.5 py-1 rounded-md bg-white/15 border border-white/25 text-white">
              RAM: {hardware.ramSeated && hardware.ramClean ? '16384 MB OK' : 'POST ERR'}
            </span>
          </div>
        </div>

        {/* Cuerpo del simulador UEFI */}
        <div className="flex-1 p-5 space-y-5">
          {/* Aviso si hay código de pitido POST */}
          {hardware.beepCode && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5 text-xs text-rose-800">
                <Volume2 className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  Alerta de hardware POST activa ({hardware.beepCode}). Verifica
                  los módulos internos en el Banco de Hardware.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('hardware')}
                className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 shadow-xs cursor-pointer"
              >
                Revisar Hardware
              </button>
            </div>
          )}

          {/* Estado de Arranque / POST */}
          <div
            className={`rounded-xl border p-4 flex items-center justify-between gap-4 flex-wrap ${
              power.bootError
                ? 'bg-rose-50 border-rose-200'
                : 'bg-emerald-50 border-emerald-200'
            }`}
          >
            <div className="flex items-start gap-3">
              {power.bootError ? (
                <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-600">
                  Estado de Arranque / POST
                </p>
                {power.bootError ? (
                  <>
                    <p className="text-xs sm:text-sm font-bold text-rose-800 mt-0.5">
                      Error de arranque: {power.bootError}
                    </p>
                    <p className="text-[11px] text-rose-700 mt-1">
                      Verifica las unidades detectadas y coloca la unidad con el
                      sistema operativo en la prioridad #1 antes de guardar (F10).
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xs sm:text-sm font-bold text-emerald-800 mt-0.5">
                      Arranque válido · Windows Boot Manager listo
                    </p>
                    <p className="text-[11px] text-emerald-700 mt-1">
                      El firmware puede iniciar el sistema operativo sin errores
                      de secuencia de arranque.
                    </p>
                  </>
                )}
              </div>
            </div>

            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded border ${
                power.bootError
                  ? 'bg-rose-100 text-rose-800 border-rose-300'
                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
              }`}
            >
              {power.bootError ? 'BOOT FAIL' : 'BOOT OK'}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Panel 1: Detección de Unidades de Almacenamiento */}
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col">
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-blue-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Storage Detection
                  </h3>
                </div>
                <span className="text-[10px] text-slate-500">AHCI / NVMe</span>
              </div>

              <div className="p-4 space-y-3 text-xs">
                {/* Ranura M.2 NVMe */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 block uppercase">
                      Slot M.2_1 (PCIe Gen4 x4)
                    </span>
                    <span className="font-semibold text-slate-900 block truncate mt-0.5">
                      {ssdConnected ? ssdModel : '[ Vacío / Sin unidad ]'}
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                      ssdConnected
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border-rose-200'
                    }`}
                  >
                    {ssdConnected ? 'DETECTADO' : 'NO DETECTADO'}
                  </span>
                </div>

                {/* Dispositivo USB Externo */}
                <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex items-center gap-2.5">
                    <Usb
                      className={`w-4 h-4 shrink-0 ${
                        usbConnected ? 'text-amber-600' : 'text-slate-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 block uppercase">
                        Puerto USB 3.0 Frontal/Trasero
                      </span>
                      <span className="font-semibold text-slate-900 block truncate mt-0.5">
                        {usbConnected ? usbDeviceName : 'Sin unidad USB conectada'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                      usbConnected
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-slate-100 text-slate-600 border-slate-200'
                    }`}
                  >
                    {usbConnected ? 'CONECTADO' : 'VACÍO'}
                  </span>
                </div>

                {!ssdConnected && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-800 flex items-center justify-between gap-2">
                    <span>
                      Unidad NVMe ausente. Revisa la conexión física en el chasis.
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('hardware')}
                      className="px-2.5 py-1 rounded-md bg-white hover:bg-amber-100/60 text-amber-800 border border-amber-300 font-medium shrink-0 cursor-pointer"
                    >
                      Abrir Hardware
                    </button>
                  </div>
                )}

                <div className="pt-2.5 border-t border-slate-200 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                  <div>
                    <span className="text-slate-500 block">Secure Boot</span>
                    <span className="text-emerald-700 font-semibold inline-flex items-center gap-1 mt-0.5">
                      <ShieldCheck className="w-3.5 h-3.5" /> Enabled
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">UEFI Fast Boot</span>
                    <span className="text-blue-700 font-semibold block mt-0.5">
                      Enabled
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Panel 2: Orden de Arranque (Boot Priority Order) */}
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col">
              <div className="bg-slate-50 border-b border-slate-200 px-4 py-2.5 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Boot Priority Order
                </h3>
                <span className="text-[10px] text-slate-500">
                  Usa ↑ / ↓ para reordenar
                </span>
              </div>

              <div className="p-4 space-y-2 flex-1">
                {power.biosBootOrder.map((device, index) => {
                  const isFirst = index === 0;
                  return (
                    <div
                      key={`${device}-${index}`}
                      className={`rounded-lg px-3 py-2.5 border flex items-center justify-between gap-3 transition-colors ${
                        isFirst
                          ? 'bg-blue-50/70 border-blue-200 text-slate-900'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded border shrink-0 ${
                            isFirst
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-600 border-slate-300'
                          }`}
                        >
                          #{index + 1}
                        </span>
                        <div className="min-w-0">
                          <span className="text-xs font-semibold block truncate">
                            {device}
                          </span>
                          {isFirst && (
                            <span className="text-[10px] text-blue-700">
                              Dispositivo de arranque principal
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveBootEntry(index, -1)}
                          disabled={index === 0}
                          title="Subir prioridad"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] shadow-xs disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                          <span>Subir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBootEntry(index, 1)}
                          disabled={index === power.biosBootOrder.length - 1}
                          title="Bajar prioridad"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] shadow-xs disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                          <span>Bajar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Barra inferior de Guardar y Salir (F10) */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4 text-[11px] text-slate-600 flex-wrap">
              <span>
                <strong className="text-blue-700">↑/↓</strong> Mover prioridad
              </span>
              <span>
                <strong className="text-blue-700">F10</strong> Guardar cambios y
                reiniciar
              </span>
            </div>

            <button
              type="button"
              onClick={saveBiosAndReboot}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Guardar cambios y reiniciar (F10)</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
