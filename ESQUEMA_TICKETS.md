# Esquema Maestro de Tickets — Simulador de Soporte Técnico N1

Este documento define el contrato formal de datos para crear, validar y mantener escenarios de entrenamiento en el **Simulador Interactivo de Soporte Técnico N1**.

---

## 1. Regla de Oro: Separación Motor / Datos y Desacoplamiento Síntoma-Causa

1. **Motor agnóstico de casos**: Los motores (`src/engine/commandInterpreter.ts`, `src/engine/hardwareEngine.ts`, `src/engine/windowsToolsEngine.ts`, `src/engine/cloudAdminEngine.ts` y `src/engine/conditionEvaluator.ts`) **no contienen lógica fija por número de ticket**. Todo comportamiento depende exclusivamente del estado actual de la máquina (`MachineState`) y de las condiciones declaradas en el JSON del escenario.
2. **Desacoplamiento Síntoma-Causa**: Varios tickets pueden presentar exactamente el mismo síntoma vago reportado por el usuario (por ejemplo, *"No tengo internet"*), pero ocultar causas raíz totalmente distintas (`dnsWorking: false`, IP APIPA `169.254.x.x`, `proxyEnabled: true`, `adapterStatus: "disabled"` o `winsockCorrupted: true`). El técnico debe diagnosticar con herramientas reales antes de aplicar una corrección.
3. **Validación formal**: Todos los escenarios deben ajustarse al esquema JSON formal definido en [`schema.json`](./schema.json) y a la interfaz `TicketScenario` de [`src/types/simulator.ts`](./src/types/simulator.ts).

---

## 2. Tabla de Campos Principales (`TicketScenario`)

| Campo | Tipo | Obligatorio | Valores permitidos / Descripción |
| :--- | :--- | :---: | :--- |
| `schemaVersion` | `string` | Sí | Versión semántica del esquema (ej. `"1.0.0"`). |
| `id` | `string` | Sí | Slug único en minúsculas y guiones (ej. `"inc-1006-winsock"`). |
| `code` | `string` | Sí | Código de mesa de ayuda visible (ej. `"INC-1006"`). |
| `title` | `string` | Sí | Título breve redactado como síntoma de usuario (sin revelar la causa raíz). |
| `category` | `string` | Sí | `"redes"` \| `"hardware"` \| `"impresoras"` \| `"sistema_operativo"` \| `"cuentas_ad_m365"` |
| `priority` | `string` | Sí | `"baja"` \| `"media"` \| `"alta"` \| `"critica"` |
| `difficulty` | `string` | Sí | `"basico"` \| `"intermedio"` \| `"avanzado"` |
| `requester` | `object` | Sí | Datos del usuario afectado (`name`, `role`, `department`, `location`, `avatarInitials`, `extension?`). |
| `reportedSymptom` | `string` | Sí | Mensaje inicial del usuario final en el chat de soporte. |
| `createdAt` | `string` | Sí | Fecha/hora ISO-8601 (ej. `"2026-12-01T10:30:00Z"`). |
| `slaMinutes` | `number` | Sí | Tiempo objetivo de resolución (SLA) en minutos. |
| `optimalSteps` | `number` | Sí | Número óptimo de pasos técnicos de diagnóstico/solución. Se concede un margen de `+2` pasos sin penalización; cada paso extra resta `-2` puntos. |
| `rootCause` | `object` | Sí | Explicación pedagógica mostrada al evaluar (`code`, `title`, `explanation`, `recommendedFix`). |
| `hints` | `string[]` | Sí | Pistas progresivas ordenadas de menor a mayor ayuda (`-5` pts por pista revelada). |
| `chatOptions` | `ChatQuestionOption[]` | Sí | Banco de preguntas de descarte N1 con respuestas realistas del usuario. |
| `initialState` | `MachineState` | Sí | Estado completo inicial del equipo afectado (energía, hardware, red, SO e impresora). |
| `resolutionConditions` | `ResolutionCondition[]` | Sí | Reglas declarativas que deben cumplirse simultáneamente para considerar el ticket resuelto. |
| `destructiveRules` | `DestructiveRule[]` | No | Reglas adicionales de comandos prohibidos o contraproducentes específicas del escenario. |
| `commandOverrides` | `Record<string, string>` | No | Salidas de terminal personalizadas para comandos concretos (clave en minúsculas normalizada). |

---

## 3. Detalle de Secciones Clave

### 3.1 `initialState` (`MachineState`)

Representa una instantánea completa del equipo antes de la intervención del técnico. Se divide en 5 subobjetos obligatorios y 2 subobjetos opcionales de administración corporativa (Fase 3):

- **`power`**: alimentación eléctrica (`outletOn`, `psuSwitchOn`, `powerCableConnected`, `powerButtonConnected`), estado encendido (`isPoweredOn`), orden de arranque BIOS (`biosBootOrder`) y error de arranque (`bootError`).
- **`hardware`**:
  - Obligatorios: destino de cable de monitor (`"gpu" | "motherboard" | "disconnected"`), fuente de entrada (`"HDMI1" | "HDMI2" | "DP1"`), `monitorExpectedSource`, estado de RAM (`ramSeated`, `ramClean`), ventilador CPU (`cpuFanSpinning`), temperatura (`cpuTempC`) y código de pitidos (`beepCode`).
  - Opcionales (Fase 2 — Banco de Hardware y POST/Arranque):
    - `ssdConnected` (`boolean?`): indica si la unidad de arranque SSD/NVMe está conectada (si se omite, el motor asume `true`).
    - `ssdModel` (`string?`): nombre/modelo descriptivo de la unidad SSD/NVMe.
    - `usbConnected` (`boolean?`): indica si hay un dispositivo USB conectado (relevante para conflictos de orden de arranque BIOS).
    - `usbDeviceName` (`string?`): etiqueta del dispositivo USB conectado.
    - `caseFanSpinning` (`boolean?`): estado del ventilador de chasis (sincronizado automáticamente con energía).
    - `videoSignalOk` (`boolean?`): señal de video efectiva en el monitor; si se omite en tickets de Fase 1, se calcula automáticamente al cargar el escenario (`isPoweredOn && ramSeated && ramClean && monitorCableTarget === "gpu" && monitorSource === monitorExpectedSource`).
- **`network`**:
  - `adapterName` (ej. `"Ethernet"`), `adapterStatus` (`"up" | "disconnected" | "disabled"`), `ethernetConnected`.
  - Parámetros DHCP: `dhcpEnabled`, `dhcpServerReachable`, y el pool que entregará el servidor al renovar (`dhcpAssignedIp`, `dhcpAssignedMask`, `dhcpAssignedGateway`, `dhcpAssignedDnsPrimary`, `dhcpAssignedDnsSecondary`).
  - Configuración activa actual: `ipAddress`, `subnetMask`, `defaultGateway`, `dnsPrimary`, `dnsSecondary`.
  - Indicadores de conectividad evaluados dinámicamente: `dnsWorking`, `gatewayReachable`, `internetReachable`, `proxyEnabled`, `proxyAddress`, `vpnConnected`, `winsockCorrupted`.
  - Campos opcionales VPN (Fase 2): `vpnServer` (`string?`, ej. `"vpn.corp.local"`) y `vpnError` (`string | null`, opcional, muestra el último error del cliente VPN).
  - `arpTable` y mapa `hosts` (`Record<string, ReachableHost>`) con latencia, TTL y banderas `requiresDns` / `requiresVpn`.
- **`os`**: versión de Windows, usuario, dominio, diccionario `services` (`"running" | "stopped" | "stuck"`, incluyendo servicios como `spooler`, `dnscache`, `dhcp`, `wuauserv` o `vpnagent`), uso de disco, `corruptedSystemFiles`, `tempProfileActive` y campo opcional (Fase 2) `devices` (`DeviceManagerEntry[]`) para el Administrador de dispositivos:
  - Cada entrada de `os.devices` contiene: `id` (`string`), `name` (`string`), `category` (`"Red" | "Pantalla" | "Impresoras" | "USB" | "Almacenamiento"`), `status` (`"ok" | "disabled" | "driver_error" | "warning"`) y `driverVersion` (`string`).
- **`printer`**: nombre, conectividad (`"usb" | "network"`), `ipAddress` opcional (IP real de la impresora en red), `configuredPortIp` opcional (Fase 2 — IP configurada en el puerto TCP/IP de Windows para simular desajustes de puerto), atasco de papel (`paperJam`), tóner (`tonerEmpty`), modo sin conexión (`offlineMode`) y cola de impresión (`queueCount`).
- **`activeDirectory`** *(opcional — Fase 3 — Consola ADUC)*: si se omite en tickets de Fase 1/2, `ensureCloudState()` genera automáticamente un directorio corporativo coherente basado en `os.loggedUser` y `os.domain` junto a dos usuarios corporativos adicionales. Cuando se declara en el JSON contiene:
  - `domainName` (`string`): FQDN del dominio (ej. `"corp.local"`).
  - `availableGroups` (`string[]`): catálogo de grupos de seguridad disponibles (ej. `"Usuarios del dominio"`, `"VPN-Corporativa"`, `"Carpeta-Finanzas-RW"`).
  - `users` (`AdUserRecord[]`): usuarios del dominio con `id`, `samAccountName`, `displayName`, `email`, `department`, `ou`, `status` (`"activo" | "bloqueado" | "expirado" | "deshabilitado"`), `lockedOut`, `badPasswordCount`, `passwordExpired`, `mustChangePasswordAtNextLogon`, `accountExpired`, `groups` (`string[]`) y `lastLogon?`.
  - **Integración con VPN y Terminal**: si `availableGroups` incluye `"VPN-Corporativa"`, el cliente VPN (`applyVpnToggle` / `vpn connect` / `rasdial`) valida que el usuario pertenezca al grupo antes de permitir el túnel. En consola también se consultan datos reales de AD mediante `whoami /groups` y `net user <usuario> /domain`.
- **`m365`** *(opcional — Fase 3 — Centro de Administración Microsoft 365 / Entra ID / Exchange Online)*: si se omite, `ensureCloudState()` genera un tenant corporativo coherente. Cuando se declara en el JSON contiene:
  - `tenantName` (`string`): nombre visible del tenant.
  - `availableLicenses` (`M365LicenseSku[]`): catálogo de licencias con `sku`, `name`, `total` y `assigned`.
  - `users` (`M365UserRecord[]`): identidades en la nube con `id`, `upn`, `displayName`, `department`, `signInBlocked`, `licenses` (`string[]`), `mfaStatus` (`"activo" | "requiere_registro" | "bloqueado" | "deshabilitado"`), `mfaDevice?`, `mfaResetDone?`, `mailboxUsedGb`, `mailboxQuotaGb`, `archiveEnabled`, `credentialLoopDetected?`, `tokenRevoked?`, `aliases` (`string[]`) y `sharedMailboxes` (`string[]`).
  - `sharedMailboxes` (`M365SharedMailbox[]`): buzones compartidos con `address`, `displayName` y `members` (`string[]` de UPNs).

### 3.2 `chatOptions` (Preguntas de descarte condicionadas)

Permiten entrenar la entrevista técnica N1 antes de lanzar comandos a ciegas:

| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `id` | `string` | Identificador único de la pregunta dentro del ticket. |
| `question` | `string` | Pregunta formulada por el técnico. |
| `answer` | `string` | Respuesta realista del usuario final. |
| `category` | `string?` | `"alcance"` \| `"entorno"` \| `"cambios"` \| `"sintoma"` |
| `clueTag` | `string?` | Etiqueta corta de pista descubierta que se guarda en el resumen del caso. |
| `requiresAskedIds` | `string[]?` | Lista de IDs de preguntas previas que deben haberse hecho para desbloquear esta pregunta de seguimiento. |

### 3.3 `resolutionConditions` (Evaluación declarativa)

Cada condición inspecciona `MachineState` mediante una ruta **dot-notation** (`path`) y un operador:

| Operador | Comportamiento | Requiere `value` |
| :--- | :--- | :---: |
| `equals` | Igualdad estricta (`actual === value`). | Sí |
| `not_equals` | Desigualdad estricta (`actual !== value`). | Sí |
| `starts_with` | Comprueba que un `string` comience por `value`. | Sí |
| `not_starts_with` | Comprueba que un `string` **no** comience por `value` (ideal para APIPA `"169.254."`). | Sí |
| `truthy` | Comprueba que el valor sea verdadero/no vacío (`Boolean(actual)`). | No |
| `falsy` | Comprueba que el valor sea falso, `null`, `undefined` o vacío (`!Boolean(actual)`). | No |
| `includes` | Comprueba que un array contenga `value` (`actual.includes(value)`) o, como alternativa, que un `string` contenga la subcadena `value`. Ideal para grupos AD, licencias M365, alias o buzones compartidos. | Sí |
| `not_includes` | Comprueba que un array (o `string`) **no** contenga `value`. | Sí |

Ejemplos de rutas válidas (incluyendo **índices numéricos de arrays** desde Fase 2 y rutas **AD/M365** desde Fase 3):
- `"network.dnsWorking"`
- `"network.ipAddress"`
- `"network.proxyEnabled"`
- `"network.proxyAddress"`
- `"network.adapterStatus"`
- `"network.vpnConnected"`
- `"hardware.videoSignalOk"`
- `"power.bootError"`
- `"power.biosBootOrder.0"` *(primer dispositivo en la prioridad de arranque BIOS)*
- `"os.services.spooler"`
- `"os.services.vpnagent"`
- `"os.devices.0.status"` *(estado del primer dispositivo en el Administrador de dispositivos)*
- `"os.corruptedSystemFiles"`
- `"printer.configuredPortIp"`
- `"activeDirectory.users.0.lockedOut"` *(estado de bloqueo de la cuenta AD)*
- `"activeDirectory.users.0.groups"` *(array evaluable con `includes` / `not_includes`, ej. `"VPN-Corporativa"`)*
- `"m365.users.0.licenses"` *(array de SKUs asignados en Microsoft 365)*
- `"m365.users.0.mfaResetDone"` *(confirmación de restablecimiento MFA)*
- `"m365.users.0.sharedMailboxes"` *(buzones compartidos delegados al usuario)*

### 3.4 `destructiveRules`, Seguridad Eléctrica y Metodología N1 (Fase 3)

Además de las reglas globales de seguridad integradas en la terminal (`format`, `diskpart`, `del /f /s /q c:\`, `rd /s /q`, `rm -rf`, `shutdown /r`, `reg delete`, `bcdedit /delete`, `net user /delete`) y la **regla automática de seguridad eléctrica en el Banco de Hardware** (`-20` pts si el técnico manipula RAM, SSD o ventilador de CPU con `power.isPoweredOn === true`), el motor aplica en Fase 3:

- **Diagnóstico previo obligatorio (`-15` pts)**: si el técnico aplica una acción correctiva sin haber hecho antes al menos una acción de diagnóstico/descarte (pregunta en el Chat, comando de lectura en Terminal como `ipconfig`/`ping`/`sc query`/`net user`/`whoami /groups`, o `inspect_user` en AD/M365), se registra una penalización única de `-15` pts.
- **Control de SLA (`-10` pts)**: si el tiempo transcurrido supera `slaMinutes * 60` segundos, se descuenta `-10` pts y `withinSla` pasa a `false`.
- **Tasa de Eficiencia y Calificación (`S` / `A` / `B` / `C` / `D`)**: `evaluateTicket` calcula `efficiencyRate` (0–100) ponderando puntuación (70%), pasos óptimos (20%) y cumplimiento de metodología + SLA (10%), asignando el grado `S` cuando el caso se resuelve con `score >= 95`, dentro del SLA y con diagnóstico previo.

Cada ticket puede además declarar reglas destructivas propias:

```json
"destructiveRules": [
  {
    "commandPattern": "netsh\\s+interface\\s+set\\s+interface.*disable",
    "penalty": 10,
    "reason": "Deshabilitar el adaptador de red cuando el fallo era exclusivamente de DNS"
  }
]
```

---

## 4. Ejemplo Completo Listo para Copiar y Pegar

```json
{
  "schemaVersion": "1.0.0",
  "id": "inc-1006-winsock",
  "code": "INC-1006",
  "title": "No tengo internet tras eliminar un programa sospechoso",
  "category": "redes",
  "priority": "alta",
  "difficulty": "intermedio",
  "requester": {
    "name": "Andrés Peña",
    "role": "Diseñador Gráfico",
    "department": "Marketing",
    "location": "Planta 3 - Estudio 2",
    "avatarInitials": "AP",
    "extension": "3118"
  },
  "reportedSymptom": "El antivirus limpió un programa raro hace unos minutos y desde entonces no tengo internet en ninguna aplicación, aunque mi PC sí aparece conectado por cable.",
  "createdAt": "2026-12-01T11:10:00Z",
  "slaMinutes": 45,
  "optimalSteps": 3,
  "rootCause": {
    "code": "NET_WINSOCK_CORRUPTED",
    "title": "Catálogo Winsock y pila TCP/IP dañados",
    "explanation": "El software malicioso alteró el catálogo de sockets de Windows (Winsock). Aunque la dirección IP era correcta, cualquier intento de abrir un socket fallaba.",
    "recommendedFix": "Restablecer el catálogo con 'netsh winsock reset' (o 'netsh int ip reset') y verificar conectividad con ping."
  },
  "hints": [
    "Prueba un 'ping 127.0.0.1' o 'ping 8.8.8.8'. Si falla incluso la pila local con error de socket, el problema está en Winsock/TCP-IP.",
    "Utiliza 'netsh winsock reset' para reparar el catálogo de sockets de Windows."
  ],
  "chatOptions": [
    {
      "id": "q1006-cambios",
      "question": "¿Ocurrió algo justo antes de perder la conexión?",
      "answer": "Sí, Windows Defender detectó y eliminó un adware que se había instalado con una fuente gratuita.",
      "category": "cambios",
      "clueTag": "Limpieza reciente de malware/adware"
    },
    {
      "id": "q1006-alcance",
      "question": "¿Otros compañeros de Marketing tienen el mismo problema?",
      "answer": "No, solo ocurre en mi estación de trabajo.",
      "category": "alcance",
      "clueTag": "Fallo aislado al equipo"
    }
  ],
  "initialState": {
    "power": {
      "outletOn": true,
      "psuSwitchOn": true,
      "powerCableConnected": true,
      "powerButtonConnected": true,
      "isPoweredOn": true,
      "biosBootOrder": ["NVMe0: Windows Boot Manager"],
      "bootError": null
    },
    "hardware": {
      "monitorCableTarget": "gpu",
      "monitorSource": "DP1",
      "monitorExpectedSource": "DP1",
      "ramSeated": true,
      "ramClean": true,
      "cpuFanSpinning": true,
      "cpuTempC": 45,
      "beepCode": null
    },
    "network": {
      "adapterName": "Ethernet",
      "adapterStatus": "up",
      "ethernetConnected": true,
      "wifiEnabled": false,
      "dhcpEnabled": true,
      "dhcpServerReachable": true,
      "dhcpAssignedIp": "192.168.50.21",
      "dhcpAssignedMask": "255.255.255.0",
      "dhcpAssignedGateway": "192.168.50.1",
      "dhcpAssignedDnsPrimary": "192.168.50.10",
      "dhcpAssignedDnsSecondary": "8.8.8.8",
      "ipAddress": "192.168.50.21",
      "subnetMask": "255.255.255.0",
      "defaultGateway": "192.168.50.1",
      "dnsPrimary": "192.168.50.10",
      "dnsSecondary": "8.8.8.8",
      "dnsWorking": false,
      "gatewayReachable": false,
      "internetReachable": false,
      "proxyEnabled": false,
      "proxyAddress": null,
      "vpnConnected": false,
      "hostname": "PC-MKT-02",
      "macAddress": "50-EB-F6-22-91-0C",
      "winsockCorrupted": true,
      "arpTable": [
        { "ip": "192.168.50.1", "mac": "00-1B-21-50-00-01", "type": "dinamico" }
      ],
      "hosts": {
        "8.8.8.8": { "ip": "8.8.8.8", "latencyMs": 15, "reachable": true, "ttl": 57 },
        "google.com": { "ip": "142.250.190.46", "latencyMs": 18, "reachable": true, "ttl": 117, "requiresDns": true }
      }
    },
    "os": {
      "osVersion": "Versión 10.0.22631.4317 (Windows 11 Pro)",
      "loggedUser": "apena",
      "domain": "CORP",
      "services": {
        "spooler": "running",
        "dnscache": "running",
        "dhcp": "running",
        "wuauserv": "running"
      },
      "diskUsagePercent": 62,
      "corruptedSystemFiles": false,
      "tempProfileActive": false
    },
    "printer": {
      "name": "Epson SureColor - Marketing",
      "connected": true,
      "connectionType": "network",
      "ipAddress": "192.168.50.210",
      "paperJam": false,
      "tonerEmpty": false,
      "offlineMode": false,
      "queueCount": 0
    }
  },
  "resolutionConditions": [
    {
      "path": "network.winsockCorrupted",
      "operator": "equals",
      "value": false,
      "description": "El catálogo Winsock fue restablecido"
    },
    {
      "path": "network.internetReachable",
      "operator": "equals",
      "value": true,
      "description": "La conectividad a Internet volvió a estar operativa"
    }
  ]
}
```

---

## 5. Cómo Añadir Nuevos Tickets Sin Tocar Código del Motor

1. Crea un nuevo archivo JSON dentro de `src/data/tickets/` siguiendo la convención `inc-XXXX-tema.json` (por ejemplo, `inc-1006-winsock.json`).
2. Valida que cumpla [`schema.json`](./schema.json) (todos los campos obligatorios presentes, tipos exactos y `resolutionConditions` coherentes con `initialState`).
3. Registra el archivo en el arreglo exportado `initialTickets` dentro de `src/data/tickets/index.ts`.
4. **No necesitas modificar** `commandInterpreter.ts`, `conditionEvaluator.ts` ni `useSimulatorStore.ts`: el simulador cargará el nuevo escenario, sus preguntas de chat, sus pistas y sus reglas de evaluación de forma automática.
