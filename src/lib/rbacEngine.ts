import type {
  AccessCodeRecord,
  AccessCodeStatus,
  ActiveSession,
  EntityEndpointBinding,
  EntityId,
  EntityScope,
  HttpMethod,
  ModuleId,
  PermissionLevel,
} from '../types/mtc';

export const ALL_ENTITY_IDS: EntityId[] = [
  'dillocrocodillo',
  'rec-global-eco',
  'mikro-kropelka',
  'micro-med',
  'ghost-drive',
];

export const ALL_MODULE_IDS: ModuleId[] = [
  'overview',
  'ai-brain',
  'entity-hub',
  'apps',
  'rbac',
  'syndication',
  'catalog',
  'orders',
  'finance',
  'social',
  'fleet',
  'patterns',
  'reptiles',
  'studio',
  'accounting',
  'global-agents',
  'drive-vault',
  'crypto-treasury',
  'capital-control',
  'ai-chat',
  'mtc-work',
  'git-agent',
  'law-supervisor',
  'developer-agent',
];

export const PERMISSION_RANK: Record<PermissionLevel, number> = {
  none: 0,
  read: 1,
  write: 2,
  approve: 3,
  admin: 4,
};

export function emptyPermissions(): Record<ModuleId, PermissionLevel> {
  return {
    overview: 'read',
    'ai-brain': 'none',
    'entity-hub': 'read',
    apps: 'none',
    rbac: 'none',
    syndication: 'none',
    catalog: 'none',
    orders: 'none',
    finance: 'none',
    social: 'none',
    fleet: 'none',
    patterns: 'none',
    reptiles: 'none',
    studio: 'none',
    accounting: 'none',
    'global-agents': 'none',
    'drive-vault': 'none',
    'crypto-treasury': 'none',
    'capital-control': 'none',
    'ai-chat': 'none',
    'mtc-work': 'none',
    'git-agent': 'none',
    'law-supervisor': 'none',
    'developer-agent': 'none',
  };
}

export function fullAdminPermissions(): Record<ModuleId, PermissionLevel> {
  return {
    overview: 'admin',
    'ai-brain': 'admin',
    'entity-hub': 'admin',
    apps: 'admin',
    rbac: 'admin',
    syndication: 'admin',
    catalog: 'admin',
    orders: 'admin',
    finance: 'admin',
    social: 'admin',
    fleet: 'admin',
    patterns: 'admin',
    reptiles: 'admin',
    studio: 'admin',
    accounting: 'admin',
    'global-agents': 'admin',
    'drive-vault': 'admin',
    'crypto-treasury': 'admin',
    'capital-control': 'admin',
    'ai-chat': 'admin',
    'mtc-work': 'admin',
    'git-agent': 'admin',
    'law-supervisor': 'admin',
    'developer-agent': 'admin',
  };
}

export interface RoleTemplate {
  id: string;
  nameEn: string;
  namePl: string;
  defaultType: 'temporary' | 'permanent';
  defaultTtlHours: number | null;
  defaultMaxUses: number | null;
  defaultMethods: HttpMethod[];
  descriptionEn: string;
  descriptionPl: string;
  permissions: Record<ModuleId, PermissionLevel>;
  suggestedEndpoints: string[];
}

export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    id: 'entity-manager',
    nameEn: 'Entity Operations Manager',
    namePl: 'Menedżer operacyjny podmiotu',
    defaultType: 'permanent',
    defaultTtlHours: null,
    defaultMaxUses: null,
    defaultMethods: ['GET', 'POST', 'PATCH'],
    descriptionEn: 'Full day-to-day catalog, syndication approval, orders, and social control for assigned entity.',
    descriptionPl: 'Pełna obsługa katalogu, akceptacji ofert, zamówień i social mediów przypisanego podmiotu.',
    permissions: {
      overview: 'read',
      'ai-brain': 'write',
      'entity-hub': 'write',
      apps: 'read',
      rbac: 'none',
      syndication: 'approve',
      catalog: 'write',
      orders: 'write',
      finance: 'read',
      social: 'write',
      fleet: 'read',
      patterns: 'write',
      reptiles: 'write',
      studio: 'write',
      accounting: 'read',
      'global-agents': 'write',
      'drive-vault': 'read',
      'crypto-treasury': 'read',
      'capital-control': 'read',
      'ai-chat': 'write',
      'mtc-work': 'write',
      'git-agent': 'read',
      'law-supervisor': 'read',
      'developer-agent': 'write',
    },
    suggestedEndpoints: [
      '/api/v1/entities/{entity}/catalog/*',
      '/api/v1/entities/{entity}/syndication/*',
      '/api/v1/entities/{entity}/orders/*',
      '/api/v1/entities/{entity}/social/*',
    ],
  },
  {
    id: 'sewing-partner',
    nameEn: 'Sewing Studio Partner (DilloCrocodillo)',
    namePl: 'Partner szwalni (DilloCrocodillo)',
    defaultType: 'temporary',
    defaultTtlHours: 168,
    defaultMaxUses: 40,
    defaultMethods: ['GET', 'PATCH'],
    descriptionEn: 'Scoped solely to DilloCrocodillo CAD patterns, cutting/sewing batches, and stock handoff.',
    descriptionPl: 'Dostęp wyłącznie do wzorów CAD, partii szwalniczych i odbioru stanów DilloCrocodillo.',
    permissions: {
      ...emptyPermissions(),
      overview: 'read',
      patterns: 'write',
      catalog: 'read',
    },
    suggestedEndpoints: [
      '/api/v1/entities/dillocrocodillo/patterns/*',
      '/api/v1/entities/dillocrocodillo/sewing-batches/*',
      '/api/v1/entities/dillocrocodillo/catalog/read',
    ],
  },
  {
    id: 'fleet-operator',
    nameEn: 'Fleet & Site Operator (Rec Global Eco)',
    namePl: 'Koordynator floty (Rec Global Eco)',
    defaultType: 'permanent',
    defaultTtlHours: null,
    defaultMaxUses: null,
    defaultMethods: ['GET', 'POST', 'PATCH'],
    descriptionEn: 'Controls Rec Global Eco live fleet dispatch, field gallery updates, and bulk logistics orders.',
    descriptionPl: 'Zarządza dyspozycją floty Rec Global Eco, mapą live i zamówieniami paletowymi.',
    permissions: {
      ...emptyPermissions(),
      overview: 'read',
      fleet: 'write',
      orders: 'read',
      apps: 'read',
    },
    suggestedEndpoints: [
      '/api/v1/entities/rec-global-eco/fleet/live',
      '/api/v1/entities/rec-global-eco/fleet/dispatch',
      '/api/v1/entities/rec-global-eco/orders/*',
    ],
  },
  {
    id: 'syndication-specialist',
    nameEn: 'Marketplace Syndication Specialist',
    namePl: 'Specjalista syndykacji Marketplace',
    defaultType: 'permanent',
    defaultTtlHours: null,
    defaultMaxUses: null,
    defaultMethods: ['GET', 'POST', 'PATCH'],
    descriptionEn: 'Configures OLX, Allegro, Temu, eBay, and Amazon field mapping, pricing rules, and stock pools.',
    descriptionPl: 'Konfiguruje mapowanie pól OLX, Allegro, Temu, eBay, Amazon, reguły marż i synchronizację stanów.',
    permissions: {
      ...emptyPermissions(),
      overview: 'read',
      syndication: 'approve',
      catalog: 'write',
      apps: 'read',
    },
    suggestedEndpoints: [
      '/api/v1/syndication/mappings/*',
      '/api/v1/syndication/pricing/*',
      '/api/v1/syndication/stock/sync',
      '/api/v1/syndication/channels/*',
    ],
  },
  {
    id: 'finance-auditor',
    nameEn: 'Temporary External Auditor',
    namePl: 'Tymczasowy audytor finansowy',
    defaultType: 'temporary',
    defaultTtlHours: 48,
    defaultMaxUses: 15,
    defaultMethods: ['GET'],
    descriptionEn: 'Strictly read-only access to settlements ledger, orders summary, and audit trail exports.',
    descriptionPl: 'Wyłącznie odczyt rozliczeń, zamówień i eksportu logów audytu bez prawa zapisu.',
    permissions: {
      ...emptyPermissions(),
      overview: 'read',
      finance: 'read',
      accounting: 'read',
      'global-agents': 'read',
      orders: 'read',
      rbac: 'read',
      'mtc-work': 'read',
      'law-supervisor': 'read',
      'developer-agent': 'read',
    },
    suggestedEndpoints: [
      '/api/v1/entities/{entity}/finance/settlements',
      '/api/v1/audit/events',
    ],
  },
  {
    id: 'connector-admin',
    nameEn: 'API & App Integrator',
    namePl: 'Integrator API i aplikacji',
    defaultType: 'temporary',
    defaultTtlHours: 72,
    defaultMaxUses: 100,
    defaultMethods: ['GET', 'POST', 'PUT', 'PATCH'],
    descriptionEn: 'Registers Google AI Studio and Webnode apps, tests webhooks, and manages connector tokens.',
    descriptionPl: 'Rejestruje aplikacje Google AI Studio i Webnode, testuje webhooki i zarządza konektorami.',
    permissions: {
      ...emptyPermissions(),
      overview: 'read',
      apps: 'admin',
      syndication: 'write',
      'git-agent': 'admin',
      'law-supervisor': 'write',
      'developer-agent': 'write',
    },
    suggestedEndpoints: [
      '/api/v1/apps/registry/*',
      '/api/v1/apps/webhooks/test',
      '/api/v1/syndication/connectors/*',
    ],
  },
];

export const ENTITY_ENDPOINT_CATALOG: EntityEndpointBinding[] = [
  {
    id: 'ep-apps-reg',
    entityScope: 'all',
    pattern: '/api/v1/apps/registry/*',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    moduleId: 'apps',
    minLevel: 'read',
    descriptionEn: 'Discover, register, and configure My Apps ecosystem connectors',
    descriptionPl: 'Wykrywanie, rejestracja i konfiguracja aplikacji w Moje aplikacje',
  },
  {
    id: 'ep-apps-wh',
    entityScope: 'all',
    pattern: '/api/v1/apps/webhooks/test',
    methods: ['POST'],
    moduleId: 'apps',
    minLevel: 'write',
    descriptionEn: 'Trigger signed webhook handshakes and payload sync tests',
    descriptionPl: 'Uruchamianie testów webhooków i wymiany danych',
  },
  {
    id: 'ep-rbac-codes',
    entityScope: 'all',
    pattern: '/api/v1/rbac/codes/*',
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    moduleId: 'rbac',
    minLevel: 'admin',
    descriptionEn: 'Issue, rotate, and revoke temporary or permanent administrative codes',
    descriptionPl: 'Generowanie, rotacja i unieważnianie kodów administracyjnych',
  },
  {
    id: 'ep-audit',
    entityScope: 'all',
    pattern: '/api/v1/audit/events',
    methods: ['GET'],
    moduleId: 'rbac',
    minLevel: 'read',
    descriptionEn: 'Query immutable SHA-256 hash-chained audit logs',
    descriptionPl: 'Odczyt niezmiennego logu audytu z łańcuchem SHA-256',
  },
  {
    id: 'ep-syn-map',
    entityScope: 'all',
    pattern: '/api/v1/syndication/mappings/*',
    methods: ['GET', 'POST', 'PATCH'],
    moduleId: 'syndication',
    minLevel: 'write',
    descriptionEn: 'Edit canonical-to-channel field mappings (OLX, Allegro, Temu, eBay, Amazon)',
    descriptionPl: 'Edycja reguł mapowania pól kanałów zewnętrznych',
  },
  {
    id: 'ep-syn-pub',
    entityScope: 'all',
    pattern: '/api/v1/syndication/channels/*/publish',
    methods: ['POST'],
    moduleId: 'syndication',
    minLevel: 'approve',
    descriptionEn: 'Approve and push compiled offer payloads to external marketplaces',
    descriptionPl: 'Akceptacja i publikacja ofert do kanałów sprzedaży',
  },
  {
    id: 'ep-syn-stock',
    entityScope: 'all',
    pattern: '/api/v1/syndication/stock/sync',
    methods: ['POST', 'PATCH'],
    moduleId: 'syndication',
    minLevel: 'write',
    descriptionEn: 'Execute optimistic-locked inventory pool sync & safety buffer updates',
    descriptionPl: 'Synchronizacja stanów magazynowych i bufora bezpieczeństwa',
  },
  {
    id: 'ep-dillo-pat',
    entityScope: 'dillocrocodillo',
    pattern: '/api/v1/entities/dillocrocodillo/patterns/*',
    methods: ['GET', 'POST', 'PATCH'],
    moduleId: 'patterns',
    minLevel: 'write',
    descriptionEn: 'Manage DilloCrocodillo apparel CAD patterns & tech packs',
    descriptionPl: 'Zarządzanie szablonami CAD i specyfikacjami DilloCrocodillo',
  },
  {
    id: 'ep-dillo-sew',
    entityScope: 'dillocrocodillo',
    pattern: '/api/v1/entities/dillocrocodillo/sewing-batches/*',
    methods: ['GET', 'PATCH'],
    moduleId: 'patterns',
    minLevel: 'write',
    descriptionEn: 'Advance sewing workshop (szwalnia) cutting, stitching, and QC stages',
    descriptionPl: 'Aktualizacja etapów produkcji w szwalni i kontroli jakości',
  },
  {
    id: 'ep-rec-fleet',
    entityScope: 'rec-global-eco',
    pattern: '/api/v1/entities/rec-global-eco/fleet/live',
    methods: ['GET', 'PATCH'],
    moduleId: 'fleet',
    minLevel: 'read',
    descriptionEn: 'Read and dispatch Rec Global Eco field fleet live coordinates & loads',
    descriptionPl: 'Odczyt i dyspozycja floty Rec Global Eco na mapie live',
  },
  {
    id: 'ep-krop-cat',
    entityScope: 'mikro-kropelka',
    pattern: '/api/v1/entities/mikro-kropelka/catalog/*',
    methods: ['GET', 'POST', 'PATCH'],
    moduleId: 'catalog',
    minLevel: 'write',
    descriptionEn: 'Manage Mikro Kropelka filtration SKU catalog & cartridges',
    descriptionPl: 'Zarządzanie katalogiem filtrów i wkładów Mikro Kropelka',
  },
  {
    id: 'ep-mmed-comp',
    entityScope: 'micro-med',
    pattern: '/api/v1/entities/micro-med/compliance/*',
    methods: ['GET', 'POST'],
    moduleId: 'syndication',
    minLevel: 'approve',
    descriptionEn: 'Verify MDR Class IIa regulated medical device channel eligibility locks',
    descriptionPl: 'Weryfikacja blokad MDR klasy IIa dla kanałów sprzedaży',
  },
  {
    id: 'ep-ghost-ord',
    entityScope: 'ghost-drive',
    pattern: '/api/v1/entities/ghost-drive/orders/*',
    methods: ['GET', 'PATCH'],
    moduleId: 'orders',
    minLevel: 'write',
    descriptionEn: 'Fulfill Ghost Drive hardware orders and OBD-II serial tracking',
    descriptionPl: 'Obsługa zamówień sprzętu Ghost Drive i numerów seryjnych',
  },
  {
    id: 'ep-fin-set',
    entityScope: 'all',
    pattern: '/api/v1/entities/*/finance/settlements',
    methods: ['GET', 'POST'],
    moduleId: 'finance',
    minLevel: 'read',
    descriptionEn: 'Inspect entity-separated marketplace commission and payout ledgers',
    descriptionPl: 'Odczyt rozdzielonych rozliczeń prowizji i wypłat podmiotów',
  },
  {
    id: 'ep-social-pub',
    entityScope: 'all',
    pattern: '/api/v1/entities/*/social/*',
    methods: ['GET', 'POST', 'PATCH'],
    moduleId: 'social',
    minLevel: 'write',
    descriptionEn: 'Schedule and publish entity-specific social media campaigns',
    descriptionPl: 'Planowanie i publikacja postów social media podmiotu',
  },
];

export function computeEffectiveCodeStatus(code: AccessCodeRecord, nowMs = Date.now()): AccessCodeStatus {
  if (code.status === 'revoked') return 'revoked';
  if (code.expiresAt && new Date(code.expiresAt).getTime() <= nowMs) return 'expired';
  if (code.maxUses !== null && code.useCount >= code.maxUses) return 'exhausted';
  return 'active';
}

export function createMasterAdminSession(): ActiveSession {
  return {
    mode: 'master_admin',
    label: 'Master Administrator',
    holder: 'MTC Grupa Root Console',
    codeId: null,
    codeType: 'root',
    allowedEntities: [...ALL_ENTITY_IDS],
    allowAllEntities: true,
    linkedAppIds: ['*'],
    modulePermissions: fullAdminPermissions(),
    endpointBindings: ['/api/v1/**'],
    allowedMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    expiresAt: null,
    startedAt: new Date().toISOString(),
  };
}

export function createSessionFromCode(code: AccessCodeRecord): ActiveSession {
  return {
    mode: 'access_code',
    label: code.label,
    holder: code.partnerOrHolder,
    codeId: code.id,
    codeType: code.type,
    allowedEntities: code.allowAllEntities ? [...ALL_ENTITY_IDS] : [...code.entityScopes],
    allowAllEntities: code.allowAllEntities,
    linkedAppIds: [...code.linkedAppIds],
    modulePermissions: { ...code.modulePermissions },
    endpointBindings: [...code.endpointBindings],
    allowedMethods: [...code.allowedMethods],
    expiresAt: code.expiresAt,
    startedAt: new Date().toISOString(),
  };
}

export function hasModulePermission(
  session: ActiveSession,
  moduleId: ModuleId,
  required: PermissionLevel = 'read',
): boolean {
  if (session.mode === 'master_admin') return true;
  const current = session.modulePermissions[moduleId] ?? 'none';
  return PERMISSION_RANK[current] >= PERMISSION_RANK[required];
}

export function canAccessEntity(session: ActiveSession, entityId: EntityScope): boolean {
  if (session.mode === 'master_admin' || session.allowAllEntities) return true;
  if (entityId === 'all') return false;
  return session.allowedEntities.includes(entityId);
}

export function matchEndpointPattern(pattern: string, path: string): boolean {
  if (pattern === '/api/v1/**' || pattern === '*') return true;
  const normalized = pattern.replace(/\{entity\}/g, '*');
  const escaped = normalized
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]+');
  const regex = new RegExp(`^${escaped}(?:/.*)?$`);
  return regex.test(path);
}

export interface EndpointEvalResult {
  allowed: boolean;
  reason: string;
  checks: { label: string; passed: boolean; detail: string }[];
}

export function evaluateEndpointForCode(
  code: AccessCodeRecord,
  entityId: EntityId,
  moduleId: ModuleId,
  method: HttpMethod,
  endpointPath: string,
  requiredLevel: PermissionLevel,
): EndpointEvalResult {
  const effectiveStatus = computeEffectiveCodeStatus(code);
  const statusOk = effectiveStatus === 'active';
  const entityOk = code.allowAllEntities || code.entityScopes.includes(entityId);
  const methodOk = code.allowedMethods.includes(method);
  const levelActual = code.modulePermissions[moduleId] ?? 'none';
  const levelOk = PERMISSION_RANK[levelActual] >= PERMISSION_RANK[requiredLevel];
  const expandedBindings = code.endpointBindings.flatMap((b) =>
    b.includes('{entity}')
      ? (code.allowAllEntities ? ALL_ENTITY_IDS : code.entityScopes).map((e) =>
          b.replace('{entity}', e),
        )
      : [b],
  );
  const matchedBinding = expandedBindings.find((p) => matchEndpointPattern(p, endpointPath));
  const pathOk = Boolean(matchedBinding);

  const checks = [
    {
      label: 'Code status & TTL/quota',
      passed: statusOk,
      detail: statusOk
        ? `active (${code.useCount}${code.maxUses ? `/${code.maxUses}` : ''} uses)`
        : `blocked: ${effectiveStatus}`,
    },
    {
      label: 'Entity isolation boundary',
      passed: entityOk,
      detail: entityOk
        ? `entity "${entityId}" inside scope`
        : `entity "${entityId}" outside [${code.entityScopes.join(', ')}]`,
    },
    {
      label: 'HTTP method allowlist',
      passed: methodOk,
      detail: methodOk
        ? `${method} allowed`
        : `${method} denied (allowed: ${code.allowedMethods.join(', ')})`,
    },
    {
      label: 'Module RBAC permission rank',
      passed: levelOk,
      detail: `${moduleId}: ${levelActual} vs required ${requiredLevel}`,
    },
    {
      label: 'Endpoint pattern binding',
      passed: pathOk,
      detail: pathOk ? `matched ${matchedBinding}` : `no binding matched ${endpointPath}`,
    },
  ];

  const firstFail = checks.find((c) => !c.passed);
  return {
    allowed: !firstFail,
    reason: firstFail ? `${firstFail.label}: ${firstFail.detail}` : 'All 5 zero-trust RBAC gates passed.',
    checks,
  };
}

export const RBAC_JSON_SCHEMA = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "$id": "https://mtc-os.internal/schemas/rbac-access-code.v1.json",
  "title": "MtcAccessCodeRecord",
  "type": "object",
  "additionalProperties": false,
  "required": [
    "id", "label", "partnerOrHolder", "type", "codeHash", "maskedPrefix",
    "entityScopes", "allowAllEntities", "modulePermissions",
    "endpointBindings", "allowedMethods", "status", "createdAt", "createdBy"
  ],
  "properties": {
    "id": { "type": "string", "pattern": "^code_[a-z0-9]{6,24}$" },
    "label": { "type": "string", "minLength": 3, "maxLength": 80 },
    "partnerOrHolder": { "type": "string", "minLength": 2, "maxLength": 100 },
    "type": { "type": "string", "enum": ["temporary", "permanent"] },
    "codeHash": {
      "type": "string",
      "pattern": "^[a-f0-9]{64}$",
      "description": "SHA-256 hex digest of raw bearer code (raw code shown once on creation)"
    },
    "maskedPrefix": { "type": "string", "pattern": "^MTC-[A-Z]+-(TMP|PRM)-[A-Z0-9]{4}-\\\\*{4}$" },
    "entityScopes": {
      "type": "array",
      "maxItems": 5,
      "items": {
        "type": "string",
        "enum": ["dillocrocodillo", "rec-global-eco", "mikro-kropelka", "micro-med", "ghost-drive"]
      }
    },
    "allowAllEntities": { "type": "boolean" },
    "linkedAppIds": { "type": "array", "maxItems": 20, "items": { "type": "string" } },
    "modulePermissions": {
      "type": "object",
      "additionalProperties": { "type": "string", "enum": ["none", "read", "write", "approve", "admin"] }
    },
    "endpointBindings": {
      "type": "array",
      "minItems": 1,
      "maxItems": 32,
      "items": { "type": "string", "pattern": "^/api/v1/[a-zA-Z0-9_/*\\\\-{}.]+$" }
    },
    "allowedMethods": {
      "type": "array",
      "items": { "type": "string", "enum": ["GET", "POST", "PATCH", "PUT", "DELETE"] }
    },
    "status": { "type": "string", "enum": ["active", "expired", "revoked", "exhausted"] },
    "expiresAt": { "type": ["string", "null"], "format": "date-time" },
    "rotationIntervalDays": { "type": ["integer", "null"], "minimum": 7, "maximum": 365 },
    "maxUses": { "type": ["integer", "null"], "minimum": 1, "maximum": 1000000 },
    "useCount": { "type": "integer", "minimum": 0 },
    "ipAllowlist": { "type": "string", "maxLength": 240 },
    "createdAt": { "type": "string", "format": "date-time" },
    "createdBy": { "type": "string" }
  }
}`;

export const AUDIT_EVENT_SCHEMA = `{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "MtcAuditLogEvent (Append-Only Hash Chain)",
  "type": "object",
  "required": [
    "id", "timestamp", "actorType", "actorLabel", "entityId",
    "endpoint", "method", "permissionChecked", "outcome",
    "prevHash", "eventHash"
  ],
  "properties": {
    "id": { "type": "string" },
    "timestamp": { "type": "string", "format": "date-time" },
    "actorType": { "enum": ["master_admin", "access_code", "system_sync"] },
    "codeId": { "type": ["string", "null"] },
    "entityId": { "type": "string" },
    "moduleId": { "type": "string" },
    "endpoint": { "type": "string" },
    "method": { "enum": ["GET", "POST", "PATCH", "PUT", "DELETE", "SYNC"] },
    "action": { "type": "string", "maxLength": 160 },
    "permissionChecked": { "enum": ["none", "read", "write", "approve", "admin"] },
    "outcome": { "enum": ["ALLOW", "DENY"] },
    "reason": { "type": "string", "maxLength": 300 },
    "sessionFingerprint": { "type": "string" },
    "prevHash": { "type": "string", "description": "eventHash of N-1 record" },
    "eventHash": { "type": "string", "description": "SHA-256(prevHash + canonicalPayload)" }
  }
}`;
