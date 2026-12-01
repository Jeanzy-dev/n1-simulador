import type { TicketScenario } from '../../types/simulator';

import inc1001Dns from './inc-1001-dns.json';
import inc1002Apipa from './inc-1002-apipa.json';
import inc1003Proxy from './inc-1003-proxy.json';
import inc1004Adaptador from './inc-1004-adaptador.json';
import inc1005SpoolerSfc from './inc-1005-spooler-sfc.json';
import inc2001RamSucia from './inc-2001-ram-sucia.json';
import inc2002VideoSource from './inc-2002-video-source.json';
import inc2003EnergiaPsu from './inc-2003-energia-psu.json';
import inc2004ImpresoraWifiCola from './inc-2004-impresora-wifi-cola.json';
import inc2005ImpresoraAtasco from './inc-2005-impresora-atasco.json';
import inc2006VpnCaida from './inc-2006-vpn-caida.json';
import inc2007IpEstaticaDns from './inc-2007-ip-estatica-dns.json';
import inc2008BootOrderUsb from './inc-2008-boot-order-usb.json';
import inc3001AdCuentaBloqueada from './inc-3001-ad-cuenta-bloqueada.json';
import inc3002M365ResetMfa from './inc-3002-m365-reset-mfa.json';
import inc3003BuzonLleno from './inc-3003-buzon-lleno.json';
import inc3004OutlookBucleCredenciales from './inc-3004-outlook-bucle-credenciales.json';
import inc3005LicenciaM365Software from './inc-3005-licencia-m365-software.json';
import inc3006BuzonCompartidoAlias from './inc-3006-buzon-compartido-alias.json';
import inc3007MixtoRedVsAdPermiso from './inc-3007-mixto-red-vs-ad-permiso.json';
import inc3008MixtoVpnYGrupoAd from './inc-3008-mixto-vpn-y-grupo-ad.json';

export const initialTickets: TicketScenario[] = [
  inc1001Dns as unknown as TicketScenario,
  inc1002Apipa as unknown as TicketScenario,
  inc1003Proxy as unknown as TicketScenario,
  inc1004Adaptador as unknown as TicketScenario,
  inc1005SpoolerSfc as unknown as TicketScenario,
  inc2001RamSucia as unknown as TicketScenario,
  inc2002VideoSource as unknown as TicketScenario,
  inc2003EnergiaPsu as unknown as TicketScenario,
  inc2004ImpresoraWifiCola as unknown as TicketScenario,
  inc2005ImpresoraAtasco as unknown as TicketScenario,
  inc2006VpnCaida as unknown as TicketScenario,
  inc2007IpEstaticaDns as unknown as TicketScenario,
  inc2008BootOrderUsb as unknown as TicketScenario,
  inc3001AdCuentaBloqueada as unknown as TicketScenario,
  inc3002M365ResetMfa as unknown as TicketScenario,
  inc3003BuzonLleno as unknown as TicketScenario,
  inc3004OutlookBucleCredenciales as unknown as TicketScenario,
  inc3005LicenciaM365Software as unknown as TicketScenario,
  inc3006BuzonCompartidoAlias as unknown as TicketScenario,
  inc3007MixtoRedVsAdPermiso as unknown as TicketScenario,
  inc3008MixtoVpnYGrupoAd as unknown as TicketScenario,
];
