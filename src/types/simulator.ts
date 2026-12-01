export type TicketCategory =
  | 'redes'
  | 'hardware'
  | 'impresoras'
  | 'sistema_operativo'
  | 'cuentas_ad_m365';

export type TicketPriority = 'baja' | 'media' | 'alta' | 'critica';

export type TicketDifficulty = 'basico' | 'intermedio' | 'avanzado';

export type TicketStatus = 'abierto' | 'en_progreso' | 'resuelto';

export type WorkspaceTab =
  | 'terminal'
  | 'chat'
  | 'hardware'
  | 'panel'
  | 'bios'
  | 'admin';

export type EfficiencyGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface TicketRequester {
  name: string;
  role: string;
  department: string;
  location: string;
  avatarInitials: string;
  extension?: string;
}

export interface PowerState {
  outletOn: boolean;
  psuSwitchOn: boolean;
  powerCableConnected: boolean;
  powerButtonConnected: boolean;
  isPoweredOn: boolean;
  biosBootOrder: string[];
  bootError: string | null;
}

export interface HardwareState {
  monitorCableTarget: 'gpu' | 'motherboard' | 'disconnected';
  monitorSource: 'HDMI1' | 'HDMI2' | 'DP1';
  monitorExpectedSource: 'HDMI1' | 'HDMI2' | 'DP1';
  ramSeated: boolean;
  ramClean: boolean;
  cpuFanSpinning: boolean;
  cpuTempC: number;
  beepCode: string | null;
  ssdConnected?: boolean;
  ssdModel?: string;
  usbConnected?: boolean;
  usbDeviceName?: string;
  caseFanSpinning?: boolean;
  videoSignalOk?: boolean;
}

export interface ArpEntry {
  ip: string;
  mac: string;
  type: 'dinamico' | 'estatico';
}

export interface ReachableHost {
  ip: string;
  latencyMs: number;
  reachable: boolean;
  ttl?: number;
  requiresDns?: boolean;
  requiresVpn?: boolean;
}

export interface NetworkState {
  adapterName: string;
  adapterStatus: 'up' | 'disconnected' | 'disabled';
  ethernetConnected: boolean;
  wifiEnabled: boolean;
  dhcpEnabled: boolean;
  dhcpServerReachable: boolean;
  dhcpAssignedIp: string;
  dhcpAssignedMask: string;
  dhcpAssignedGateway: string;
  dhcpAssignedDnsPrimary: string;
  dhcpAssignedDnsSecondary: string;
  ipAddress: string;
  subnetMask: string;
  defaultGateway: string;
  dnsPrimary: string;
  dnsSecondary: string;
  dnsWorking: boolean;
  gatewayReachable: boolean;
  internetReachable: boolean;
  proxyEnabled: boolean;
  proxyAddress: string | null;
  vpnConnected: boolean;
  vpnServer?: string;
  vpnError?: string | null;
  hostname: string;
  macAddress: string;
  winsockCorrupted: boolean;
  arpTable: ArpEntry[];
  hosts: Record<string, ReachableHost>;
}

export interface DeviceManagerEntry {
  id: string;
  name: string;
  category: 'Red' | 'Pantalla' | 'Impresoras' | 'USB' | 'Almacenamiento';
  status: 'ok' | 'disabled' | 'driver_error' | 'warning';
  driverVersion: string;
}

export interface OsState {
  osVersion: string;
  loggedUser: string;
  domain: string;
  services: Record<string, 'running' | 'stopped' | 'stuck'>;
  diskUsagePercent: number;
  corruptedSystemFiles: boolean;
  tempProfileActive: boolean;
  devices?: DeviceManagerEntry[];
}

export interface PrinterState {
  name: string;
  connected: boolean;
  connectionType: 'usb' | 'network';
  ipAddress?: string;
  configuredPortIp?: string;
  paperJam: boolean;
  tonerEmpty: boolean;
  offlineMode: boolean;
  queueCount: number;
}

export interface AdUserRecord {
  id: string;
  samAccountName: string;
  displayName: string;
  email: string;
  department: string;
  ou: string;
  status: 'activo' | 'bloqueado' | 'expirado' | 'deshabilitado';
  lockedOut: boolean;
  badPasswordCount: number;
  passwordExpired: boolean;
  mustChangePasswordAtNextLogon: boolean;
  accountExpired: boolean;
  groups: string[];
  lastLogon?: string;
}

export interface ActiveDirectoryState {
  domainName: string;
  availableGroups: string[];
  users: AdUserRecord[];
}

export interface M365LicenseSku {
  sku: string;
  name: string;
  total: number;
  assigned: number;
}

export interface M365SharedMailbox {
  address: string;
  displayName: string;
  members: string[];
}

export interface M365UserRecord {
  id: string;
  upn: string;
  displayName: string;
  department: string;
  signInBlocked: boolean;
  licenses: string[];
  mfaStatus: 'activo' | 'requiere_registro' | 'bloqueado' | 'deshabilitado';
  mfaDevice?: string;
  mfaResetDone?: boolean;
  mailboxUsedGb: number;
  mailboxQuotaGb: number;
  archiveEnabled: boolean;
  credentialLoopDetected?: boolean;
  tokenRevoked?: boolean;
  aliases: string[];
  sharedMailboxes: string[];
}

export interface M365TenantState {
  tenantName: string;
  availableLicenses: M365LicenseSku[];
  users: M365UserRecord[];
  sharedMailboxes: M365SharedMailbox[];
}

export interface MachineState {
  power: PowerState;
  hardware: HardwareState;
  network: NetworkState;
  os: OsState;
  printer: PrinterState;
  activeDirectory?: ActiveDirectoryState;
  m365?: M365TenantState;
}

export interface ChatQuestionOption {
  id: string;
  question: string;
  answer: string;
  category?: 'alcance' | 'entorno' | 'cambios' | 'sintoma';
  clueTag?: string;
  requiresAskedIds?: string[];
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'technician' | 'system';
  text: string;
  timestamp: string;
  clueTag?: string;
}

export interface ResolutionCondition {
  /** Dot-notation path into MachineState, e.g. "activeDirectory.users.0.groups" */
  path: string;
  operator:
    | 'equals'
    | 'not_equals'
    | 'starts_with'
    | 'not_starts_with'
    | 'truthy'
    | 'falsy'
    | 'includes'
    | 'not_includes';
  value?: string | number | boolean | null;
  description: string;
}

export interface DestructiveRule {
  commandPattern: string;
  penalty: number;
  reason: string;
}

export interface TicketScenario {
  schemaVersion: string;
  id: string;
  code: string;
  title: string;
  category: TicketCategory;
  priority: TicketPriority;
  difficulty: TicketDifficulty;
  requester: TicketRequester;
  reportedSymptom: string;
  createdAt: string;
  slaMinutes: number;
  optimalSteps: number;
  rootCause: {
    code: string;
    title: string;
    explanation: string;
    recommendedFix: string;
  };
  hints: string[];
  chatOptions: ChatQuestionOption[];
  initialState: MachineState;
  resolutionConditions: ResolutionCondition[];
  destructiveRules?: DestructiveRule[];
  commandOverrides?: Record<string, string>;
}

export interface TerminalEntry {
  id: string;
  timestamp: string;
  prompt?: string;
  command?: string;
  output: string;
  tone?: 'normal' | 'error' | 'success' | 'info' | 'warning';
}

export interface ActionLogEntry {
  id: string;
  timestamp: string;
  module: 'terminal' | 'chat' | 'hardware' | 'panel' | 'bios' | 'ad' | 'm365' | 'ticket';
  kind?: 'diagnostic' | 'remediation' | 'destructive' | 'system';
  action: string;
  detail: string;
  isDestructive?: boolean;
  scoreDelta: number;
}

export interface TicketEvaluation {
  resolved: boolean;
  score: number;
  maxScore: number;
  stepsTaken: number;
  optimalSteps: number;
  elapsedSeconds: number;
  slaSeconds: number;
  withinSla: boolean;
  diagnosticBeforeFix: boolean;
  efficiencyRate: number;
  grade: EfficiencyGrade;
  penalties: Array<{ reason: string; points: number }>;
  conditionsStatus: Array<{ description: string; met: boolean }>;
  rootCauseTitle: string;
  rootCauseExplanation: string;
  recommendedFix: string;
}

export interface TicketProgress {
  status: TicketStatus;
  bestScore: number | null;
  attempts: number;
  resolvedAt?: string;
  bestTimeSeconds?: number;
  lastEfficiencyRate?: number;
  withinSla?: boolean;
  bestGrade?: EfficiencyGrade;
}

export type HardwareAction =
  | { type: 'toggle_outlet' }
  | { type: 'toggle_psu_switch' }
  | { type: 'toggle_power_cable' }
  | { type: 'press_power_button' }
  | { type: 'reboot_pc' }
  | { type: 'toggle_ram_seated' }
  | { type: 'clean_ram_pins' }
  | { type: 'toggle_ssd_connected' }
  | { type: 'clean_cpu_fan' }
  | { type: 'set_monitor_cable'; target: 'gpu' | 'motherboard' | 'disconnected' }
  | { type: 'set_monitor_source'; source: 'HDMI1' | 'HDMI2' | 'DP1' }
  | { type: 'toggle_ethernet_cable' }
  | { type: 'toggle_usb_device' }
  | { type: 'toggle_printer_connection' }
  | { type: 'clear_paper_jam' }
  | { type: 'replace_toner' };

export type AdAction =
  | { type: 'inspect_user'; userId: string }
  | { type: 'unlock_account'; userId: string }
  | { type: 'reset_password'; userId: string; mustChangeAtNextLogon: boolean }
  | { type: 'toggle_must_change_password'; userId: string }
  | { type: 'extend_account_expiration'; userId: string }
  | { type: 'enable_account'; userId: string }
  | { type: 'disable_account'; userId: string }
  | { type: 'add_to_group'; userId: string; group: string }
  | { type: 'remove_from_group'; userId: string; group: string };

export type M365Action =
  | { type: 'inspect_user'; userId: string }
  | { type: 'assign_license'; userId: string; sku: string }
  | { type: 'remove_license'; userId: string; sku: string }
  | { type: 'reset_mfa'; userId: string }
  | { type: 'toggle_signin_block'; userId: string }
  | { type: 'enable_archive_cleanup'; userId: string }
  | { type: 'revoke_sessions'; userId: string }
  | { type: 'add_alias'; userId: string; alias: string }
  | { type: 'grant_shared_mailbox'; userId: string; mailboxAddress: string }
  | { type: 'revoke_shared_mailbox'; userId: string; mailboxAddress: string };

export interface NetworkAdapterConfigInput {
  ipMode: 'dhcp' | 'static';
  ipAddress?: string;
  subnetMask?: string;
  defaultGateway?: string;
  dnsMode: 'dhcp' | 'static';
  dnsPrimary?: string;
  dnsSecondary?: string;
}

export interface SystemFeedback {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
}

export interface SimulatorStore {
  tickets: TicketScenario[];
  activeTicketId: string | null;
  activeTab: WorkspaceTab;
  machineState: MachineState | null;
  terminalHistory: TerminalEntry[];
  commandHistory: string[];
  chatMessages: ChatMessage[];
  askedQuestionIds: string[];
  discoveredClues: string[];
  actionLog: ActionLogEntry[];
  hintsRevealed: number;
  penalties: Array<{ reason: string; points: number }>;
  evaluation: TicketEvaluation | null;
  lastFeedback: SystemFeedback | null;
  progressByTicketId: Record<string, TicketProgress>;
  categoryFilter: TicketCategory | 'todas';
  searchQuery: string;
  ticketStartedAt: number;
  diagnosedBeforeRemediation: boolean;
  remediatedWithoutDiagnosis: boolean;
  metricsOpen: boolean;

  // Actions — Fase 1
  selectTicket: (ticketId: string) => void;
  resetActiveTicket: () => void;
  setActiveTab: (tab: WorkspaceTab) => void;
  setCategoryFilter: (category: TicketCategory | 'todas') => void;
  setSearchQuery: (query: string) => void;
  executeCommand: (rawCommand: string) => void;
  clearTerminal: () => void;
  askChatQuestion: (questionId: string) => void;
  revealNextHint: () => void;
  verifyAndCloseTicket: () => TicketEvaluation | null;
  dismissEvaluation: () => void;

  // Actions — Fase 2
  dismissFeedback: () => void;
  performHardwareAction: (action: HardwareAction) => void;
  updateBiosBootOrder: (newOrder: string[]) => void;
  saveBiosAndReboot: () => void;
  controlWindowsService: (serviceName: string, action: 'start' | 'stop' | 'restart') => void;
  updateNetworkAdapterConfig: (config: NetworkAdapterConfigInput) => void;
  toggleVpnConnection: (connect: boolean) => void;
  updatePrinterConfig: (
    action: 'clear_queue' | 'toggle_offline' | 'update_port_ip',
    payload?: string
  ) => void;
  controlDeviceManager: (
    deviceId: string,
    action: 'enable' | 'disable' | 'reinstall_driver'
  ) => void;

  // Actions — Fase 3
  setMetricsOpen: (open: boolean) => void;
  performAdAction: (action: AdAction) => void;
  performM365Action: (action: M365Action) => void;
}
