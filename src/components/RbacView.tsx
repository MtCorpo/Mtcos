import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldOff,
  X,
} from 'lucide-react';
import { generateFormattedAccessCode, maskAccessCode, sha256Hex } from '../lib/crypto';
import { formatShortTime, MODULE_LABELS, PERMISSION_LABELS, tx } from '../lib/i18n';
import {
  ALL_ENTITY_IDS,
  ALL_MODULE_IDS,
  AUDIT_EVENT_SCHEMA,
  computeEffectiveCodeStatus,
  ENTITY_ENDPOINT_CATALOG,
  evaluateEndpointForCode,
  hasModulePermission,
  RBAC_JSON_SCHEMA,
  ROLE_TEMPLATES,
} from '../lib/rbacEngine';
import type {
  AccessCodeRecord,
  AccessCodeType,
  ActiveSession,
  AuditLogEvent,
  EntityDefinition,
  EntityId,
  EntityScope,
  HttpMethod,
  Locale,
  ModuleId,
  PermissionLevel,
  RegisteredApp,
} from '../types/mtc';

export type RbacSubTab = 'codes' | 'login' | 'matrix' | 'audit' | 'schema';

interface RbacViewProps {
  locale: Locale;
  activeSubTab: RbacSubTab;
  onChangeSubTab: (tab: RbacSubTab) => void;
  session: ActiveSession;
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  codes: AccessCodeRecord[];
  auditLog: AuditLogEvent[];
  onCreateCode: (record: AccessCodeRecord) => void;
  onRevokeCode: (id: string) => void;
  onRotateCode: (id: string, newSecret: string, newHash: string) => void;
  onRedeemCodeString: (rawCode: string) => { ok: boolean; message: string };
  onExitSandbox: () => void;
  onLogPolicyTest: (
    code: AccessCodeRecord,
    entityId: EntityId,
    moduleId: ModuleId,
    method: HttpMethod,
    endpoint: string,
    required: PermissionLevel,
    allowed: boolean,
    reason: string,
  ) => void;
}

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'];
const PERM_LEVELS: PermissionLevel[] = ['none', 'read', 'write', 'approve', 'admin'];

export function RbacView({
  locale,
  activeSubTab,
  onChangeSubTab,
  session,
  entities,
  apps,
  codes,
  auditLog,
  onCreateCode,
  onRevokeCode,
  onRotateCode,
  onRedeemCodeString,
  onExitSandbox,
  onLogPolicyTest,
}: RbacViewProps) {
  const isAdmin = hasModulePermission(session, 'rbac', 'admin');

  // Codes tab state
  const [typeFilter, setTypeFilter] = useState<'all' | 'temporary' | 'permanent'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showCreateDrawer, setShowCreateDrawer] = useState(false);
  const [justIssued, setJustIssued] = useState<AccessCodeRecord | null>(null);

  // Create form state
  const [label, setLabel] = useState('');
  const [holder, setHolder] = useState('');
  const [department, setDepartment] = useState('External Partner · Sewing');
  const [templateId, setTemplateId] = useState(ROLE_TEMPLATES[0].id);
  const [codeType, setCodeType] = useState<AccessCodeType>('temporary');
  const [ttlHours, setTtlHours] = useState<number>(72);
  const [rotationDays, setRotationDays] = useState<number>(90);
  const [maxUses, setMaxUses] = useState<string>('25');
  const [allowAllEntities, setAllowAllEntities] = useState(false);
  const [selectedEntities, setSelectedEntities] = useState<EntityId[]>(['dillocrocodillo']);
  const [selectedApps, setSelectedApps] = useState<string[]>(['app-dillo-studio']);
  const [selectedMethods, setSelectedMethods] = useState<HttpMethod[]>(['GET', 'PATCH']);
  const [selectedEndpoints, setSelectedEndpoints] = useState<string[]>([
    '/api/v1/entities/dillocrocodillo/patterns/*',
    '/api/v1/entities/dillocrocodillo/sewing-batches/*',
  ]);
  const [modulePerms, setModulePerms] = useState<Record<ModuleId, PermissionLevel>>({
    ...ROLE_TEMPLATES[0].permissions,
  });
  const [ipAllowlist, setIpAllowlist] = useState('0.0.0.0/0');
  const [notes, setNotes] = useState('');

  // Code login tab state
  const [codeInput, setCodeInput] = useState('');
  const [loginFeedback, setLoginFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  // Policy tester state
  const [testCodeId, setTestCodeId] = useState(codes[0]?.id ?? '');
  const [testEntity, setTestEntity] = useState<EntityId>('dillocrocodillo');
  const [testModule, setTestModule] = useState<ModuleId>('patterns');
  const [testMethod, setTestMethod] = useState<HttpMethod>('PATCH');
  const [testEndpoint, setTestEndpoint] = useState('/api/v1/entities/dillocrocodillo/sewing-batches/sew-1');
  const [testReqLevel, setTestReqLevel] = useState<PermissionLevel>('write');

  // Audit log tab state
  type AuditCategory = 'all' | 'admin_codes' | 'entity_access' | 'settings' | 'stock_sync' | 'security_legal';
  const [auditOutcomeFilter, setAuditOutcomeFilter] = useState<'all' | 'ALLOW' | 'DENY'>('all');
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<AuditCategory>('all');
  const [auditEntityFilter, setAuditEntityFilter] = useState<'all' | EntityScope>('all');
  const [auditDateFrom, setAuditDateFrom] = useState('');
  const [auditDateTo, setAuditDateTo] = useState('');
  const [auditSearch, setAuditSearch] = useState('');

  const classifyAuditCategory = (ev: AuditLogEvent): Exclude<AuditCategory, 'all'> => {
    const ep = ev.endpoint.toLowerCase();
    const act = ev.action.toLowerCase();
    if (ep.includes('/rbac/') || act.includes('code') || act.includes('kod') || act.includes('sandbox')) {
      return 'admin_codes';
    }
    if (ep.includes('/settings') || act.includes('locale') || act.includes('theme') || act.includes('fx') || act.includes('connector') || act.includes('ustawien') || act.includes('reset')) {
      return 'settings';
    }
    if (ep.includes('/syndication') || ep.includes('/stock') || ev.actorType === 'system_sync') {
      return 'stock_sync';
    }
    if (ev.moduleId === 'law-supervisor' || ep.includes('/compliance') || ep.includes('/privacy') || act.includes('regulamin') || act.includes('privacy') || act.includes('wnios')) {
      return 'security_legal';
    }
    return 'entity_access';
  };

  const applyRoleTemplate = (tplId: string) => {
    setTemplateId(tplId);
    const tpl = ROLE_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setCodeType(tpl.defaultType);
    if (tpl.defaultTtlHours) setTtlHours(tpl.defaultTtlHours);
    setMaxUses(tpl.defaultMaxUses ? String(tpl.defaultMaxUses) : '');
    setSelectedMethods([...tpl.defaultMethods]);
    setModulePerms({ ...tpl.permissions });
    setSelectedEndpoints([...tpl.suggestedEndpoints]);
    if (tplId === 'sewing-partner') {
      setAllowAllEntities(false);
      setSelectedEntities(['dillocrocodillo']);
      setSelectedApps(['app-dillo-studio']);
    } else if (tplId === 'fleet-operator') {
      setAllowAllEntities(false);
      setSelectedEntities(['rec-global-eco']);
      setSelectedApps(['app-rec-fleet']);
    } else if (tplId === 'finance-auditor') {
      setAllowAllEntities(true);
      setSelectedEntities([...ALL_ENTITY_IDS]);
      setSelectedApps([]);
    }
  };

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    }
  };

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !label.trim() || !holder.trim()) return;
    const primaryScope: EntityScope = allowAllEntities
      ? 'all'
      : selectedEntities[0] ?? 'dillocrocodillo';
    const rawSecret = generateFormattedAccessCode(primaryScope, codeType);
    const digest = await sha256Hex(rawSecret);
    const now = new Date();
    const expiresAt =
      codeType === 'temporary'
        ? new Date(now.getTime() + Math.max(1, ttlHours) * 3600 * 1000).toISOString()
        : null;
    const parsedMax = maxUses.trim() ? Math.max(1, Number.parseInt(maxUses, 10) || 1) : null;

    const record: AccessCodeRecord = {
      id: `code_${Date.now().toString(36)}`,
      label: label.trim(),
      partnerOrHolder: holder.trim(),
      department,
      roleTemplate: templateId,
      type: codeType,
      maskedCode: maskAccessCode(rawSecret),
      secretCode: rawSecret,
      codeHash: digest,
      entityScopes: allowAllEntities ? [...ALL_ENTITY_IDS] : selectedEntities,
      allowAllEntities,
      linkedAppIds: selectedApps,
      modulePermissions: { ...modulePerms },
      endpointBindings: selectedEndpoints.length ? selectedEndpoints : ['/api/v1/entities/{entity}/catalog/*'],
      allowedMethods: selectedMethods.length ? selectedMethods : ['GET'],
      status: 'active',
      createdAt: now.toISOString(),
      createdBy: 'rec.global2@gmail.com',
      expiresAt,
      rotationIntervalDays: codeType === 'permanent' ? rotationDays : null,
      maxUses: parsedMax,
      useCount: 0,
      lastUsedAt: null,
      ipAllowlist: ipAllowlist.trim() || '0.0.0.0/0',
      notes: notes.trim(),
    };

    onCreateCode(record);
    setJustIssued(record);
    setShowCreateDrawer(false);
    setLabel('');
    setHolder('');
    setNotes('');
  };

  const handleRotate = async (code: AccessCodeRecord) => {
    if (!isAdmin) return;
    const scope: EntityScope = code.allowAllEntities ? 'all' : code.entityScopes[0] ?? 'all';
    const nextSecret = generateFormattedAccessCode(scope, code.type);
    const nextHash = await sha256Hex(nextSecret);
    onRotateCode(code.id, nextSecret, nextHash);
    setRevealedIds((prev) => ({ ...prev, [code.id]: true }));
  };

  const filteredCodes = codes.filter((c) => {
    const eff = computeEffectiveCodeStatus(c);
    if (typeFilter !== 'all' && c.type !== typeFilter) return false;
    if (statusFilter === 'active' && eff !== 'active') return false;
    if (statusFilter === 'inactive' && eff === 'active') return false;
    return true;
  });

  const auditKpis = useMemo(() => {
    let adminCodes = 0;
    let entityAccess = 0;
    let settingsChanges = 0;
    let denied = 0;
    for (const ev of auditLog) {
      const cat = classifyAuditCategory(ev);
      if (cat === 'admin_codes') adminCodes += 1;
      if (cat === 'entity_access') entityAccess += 1;
      if (cat === 'settings') settingsChanges += 1;
      if (ev.outcome === 'DENY') denied += 1;
    }
    return { total: auditLog.length, adminCodes, entityAccess, settingsChanges, denied };
  }, [auditLog]);

  const filteredAudit = useMemo(() => {
    return auditLog.filter((ev) => {
      if (auditOutcomeFilter !== 'all' && ev.outcome !== auditOutcomeFilter) return false;
      if (auditEntityFilter !== 'all' && ev.entityId !== auditEntityFilter) return false;
      if (auditCategoryFilter !== 'all' && classifyAuditCategory(ev) !== auditCategoryFilter) return false;
      if (auditDateFrom && ev.timestamp.slice(0, 10) < auditDateFrom) return false;
      if (auditDateTo && ev.timestamp.slice(0, 10) > auditDateTo) return false;
      if (auditSearch.trim()) {
        const q = auditSearch.toLowerCase();
        return (
          ev.actorLabel.toLowerCase().includes(q) ||
          ev.endpoint.toLowerCase().includes(q) ||
          ev.action.toLowerCase().includes(q) ||
          ev.reason.toLowerCase().includes(q) ||
          ev.eventHash.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [auditLog, auditOutcomeFilter, auditCategoryFilter, auditEntityFilter, auditDateFrom, auditDateTo, auditSearch]);

  const exportAudit = (format: 'json' | 'csv' | 'html') => {
    let content: string;
    let mime: string;
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      content = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          exportedBy: session.label,
          filter: {
            outcome: auditOutcomeFilter,
            category: auditCategoryFilter,
            entity: auditEntityFilter,
            dateFrom: auditDateFrom || null,
            dateTo: auditDateTo || null,
            search: auditSearch || null,
          },
          summary: auditKpis,
          events: filteredAudit.map((ev) => ({ ...ev, category: classifyAuditCategory(ev) })),
        },
        null,
        2,
      );
      mime = 'application/json';
    } else if (format === 'csv') {
      const header = 'id,timestamp,category,outcome,actor,codeId,entity,method,endpoint,permission,action,reason,eventHash';
      const rows = filteredAudit.map((r) =>
        [
          r.id,
          r.timestamp,
          classifyAuditCategory(r),
          r.outcome,
          `"${r.actorLabel.replace(/"/g, '""')}"`,
          r.codeId ?? '',
          r.entityId,
          r.method,
          `"${r.endpoint.replace(/"/g, '""')}"`,
          r.permissionChecked,
          `"${r.action.replace(/"/g, '""')}"`,
          `"${r.reason.replace(/"/g, '""')}"`,
          r.eventHash,
        ].join(','),
      );
      content = [header, ...rows].join('\n');
      mime = 'text/csv;charset=utf-8';
    } else {
      const esc = (v: string) =>
        v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      const rowsHtml = filteredAudit
        .map(
          (r) => `<tr>
            <td>${esc(r.timestamp)}</td>
            <td><strong>${esc(r.outcome)}</strong> · ${esc(classifyAuditCategory(r))}</td>
            <td>${esc(r.actorLabel)}</td>
            <td>${esc(r.entityId)}</td>
            <td><code>${esc(r.method)} ${esc(r.endpoint)}</code></td>
            <td>${esc(r.action)}<br/><small>${esc(r.reason)}</small></td>
            <td><code>${esc(r.eventHash.slice(0, 14))}</code></td>
          </tr>`,
        )
        .join('');
      content = `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8" />
<title>MTC Control — Raport Audytu (${stamp})</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 6px; }
  .meta { color: #475569; margin-bottom: 16px; }
  .kpis { display: flex; gap: 16px; margin-bottom: 18px; }
  .kpi { border: 1px solid #cbd5e1; padding: 10px 14px; border-radius: 6px; min-width: 120px; }
  .kpi strong { display: block; font-size: 18px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #f1f5f9; }
  code { font-size: 10px; }
  @media print { body { margin: 12px; } }
</style>
</head>
<body>
  <h1>MTC Control — Raport Audytu i Zdarzeń Bezpieczeństwa</h1>
  <div class="meta">Wygenerowano: ${esc(new Date().toISOString())} · Administrator: ${esc(session.label)} · Rekordów: ${filteredAudit.length}</div>
  <div class="kpis">
    <div class="kpi">Wszystkie zdarzenia<strong>${auditKpis.total}</strong></div>
    <div class="kpi">Użycie kodów Admin<strong>${auditKpis.adminCodes}</strong></div>
    <div class="kpi">Dostęp do podmiotów<strong>${auditKpis.entityAccess}</strong></div>
    <div class="kpi">Zmiany ustawień<strong>${auditKpis.settingsChanges}</strong></div>
    <div class="kpi">Blokady DENY<strong>${auditKpis.denied}</strong></div>
  </div>
  <table>
    <thead><tr><th>Czas</th><th>Wynik / Kategoria</th><th>Aktor</th><th>Podmiot</th><th>Endpoint</th><th>Akcja / Powód</th><th>Hash</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;
      mime = 'text/html;charset=utf-8';
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mtc-audit-report-${stamp}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const selectedTestCode = codes.find((c) => c.id === testCodeId) ?? codes[0];
  const policyResult = selectedTestCode
    ? evaluateEndpointForCode(
        selectedTestCode,
        testEntity,
        testModule,
        testMethod,
        testEndpoint,
        testReqLevel,
      )
    : null;

  const tabs: ({ id: RbacSubTab } & Record<Locale, string>)[] = [
    {
      id: 'codes',
      pl: 'Menedżer kodów',
      en: 'Access Codes',
      de: 'Zugangscodes',
      fr: 'Codes d’accès',
      es: 'Códigos',
      uk: 'Коди доступу',
    },
    {
      id: 'login',
      pl: 'Wejście kodem',
      en: 'Code Entry / Sandbox',
      de: 'Code-Login / Sandbox',
      fr: 'Saisie / Sandbox',
      es: 'Acceso / Sandbox',
      uk: 'Вхід за кодом',
    },
    {
      id: 'matrix',
      pl: 'Macierz i tester',
      en: 'Permission Matrix',
      de: 'Rechtematrix',
      fr: 'Matrice RBAC',
      es: 'Matriz de permisos',
      uk: 'Матриця прав',
    },
    {
      id: 'audit',
      pl: 'Log audytu',
      en: 'Audit Log',
      de: 'Audit-Log',
      fr: 'Journal d’audit',
      es: 'Auditoría',
      uk: 'Журнал аудиту',
    },
    {
      id: 'schema',
      pl: 'Schemat RBAC',
      en: 'RBAC Schema & Spec',
      de: 'RBAC-Schema',
      fr: 'Schéma RBAC',
      es: 'Esquema RBAC',
      uk: 'Схема RBAC',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Role-Based Access Control & Codes', 'Kody administracyjne i system RBAC')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {tx(
              locale,
              'Generate temporary (TTL/quota) and permanent entity-scoped administrative codes mapped to exact endpoints with hash-chained audit logs.',
              'Generuj tymczasowe (TTL/limit) i stałe kody dostępowe powiązane z podmiotami, endpointami API oraz niezmiennym logiem audytu SHA-256.',
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {session.mode === 'access_code' && (
            <button
              type="button"
              onClick={onExitSandbox}
              className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {tx(locale, 'Return to Master Admin', 'Wróć do Administratora')}
            </button>
          )}
          <button
            type="button"
            disabled={!isAdmin}
            onClick={() => setShowCreateDrawer(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {tx(locale, 'Generate access code', 'Generuj nowy kod')}
          </button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeSubTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeSubTab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t[locale]}
          </button>
        ))}
      </div>

      {/* One-time generated code reveal banner */}
      {justIssued && (
        <div className="border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-lg p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {tx(locale, 'New administrative access code generated', 'Wygenerowano nowy kod administracyjny')} — {justIssued.label}
            </div>
            <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white break-all">
              {justIssued.secretCode}
            </div>
            <div className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
              SHA-256: {justIssued.codeHash}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCopy('issued', justIssued.secretCode)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100"
            >
              {copiedId === 'issued' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedId === 'issued' ? tx(locale, 'Copied', 'Skopiowano') : tx(locale, 'Copy code', 'Kopiuj kod')}
            </button>
            <button
              type="button"
              onClick={() => onRedeemCodeString(justIssued.secretCode)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
            >
              <LogIn className="w-3.5 h-3.5" />
              {tx(locale, 'Test in sandbox', 'Wejdź kodem')}
            </button>
            <button
              type="button"
              onClick={() => setJustIssued(null)}
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
              aria-label="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* TAB 1: ACCESS CODES */}
      {activeSubTab === 'codes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400">{tx(locale, 'Type:', 'Typ:')}</span>
                {(['all', 'temporary', 'permanent'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`px-2 py-1 rounded ${
                      typeFilter === t
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-medium'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t === 'all'
                      ? tx(locale, 'All', 'Wszystkie')
                      : t === 'temporary'
                        ? tx(locale, 'Temporary', 'Tymczasowe')
                        : tx(locale, 'Permanent', 'Stałe')}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 dark:text-slate-400">{tx(locale, 'State:', 'Stan:')}</span>
                {(['all', 'active', 'inactive'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-2 py-1 rounded ${
                      statusFilter === s
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-medium'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {s === 'all'
                      ? tx(locale, 'All', 'Wszystkie')
                      : s === 'active'
                        ? tx(locale, 'Active', 'Aktywne')
                        : tx(locale, 'Expired / Revoked', 'Nieaktywne')}
                  </button>
                ))}
              </div>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {filteredCodes.length} / {codes.length} {tx(locale, 'keys', 'kodów')}
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-5 font-medium">{tx(locale, 'Holder & Label', 'Nazwa i partner')}</th>
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Code / SHA-256 Digest', 'Kod / skrót SHA-256')}</th>
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Type & Expiry', 'Typ i ważność')}</th>
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Entity & Endpoint Scope', 'Zakres podmiotów i API')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Usage', 'Użycia')}</th>
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Status', 'Status')}</th>
                    <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredCodes.map((code) => {
                    const effStatus = computeEffectiveCodeStatus(code);
                    const revealed = Boolean(revealedIds[code.id]);
                    const unlockedCount = ALL_MODULE_IDS.filter(
                      (m) => code.modulePermissions[m] !== 'none',
                    ).length;

                    return (
                      <tr key={code.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-medium text-slate-900 dark:text-white whitespace-nowrap">
                            {code.label}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {code.partnerOrHolder}
                            {code.department ? ` · ${code.department}` : ''}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs">
                          <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-100 whitespace-nowrap">
                            <span>{revealed && isAdmin && code.secretCode ? code.secretCode : code.maskedCode}</span>
                            {isAdmin && code.secretCode && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRevealedIds((p) => ({ ...p, [code.id]: !p[code.id] }))
                                  }
                                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                  aria-label="Toggle reveal"
                                >
                                  {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(code.id, code.secretCode)}
                                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                  aria-label="Copy code"
                                >
                                  {copiedId === code.id ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            sha256:{code.codeHash.slice(0, 14)}…
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <div className="font-medium">
                            {code.type === 'temporary'
                              ? tx(locale, 'Temporary (TTL)', 'Tymczasowy (TTL)')
                              : tx(locale, 'Permanent', 'Stały')}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                            {code.expiresAt
                              ? `${tx(locale, 'Exp:', 'Do:')} ${code.expiresAt.slice(0, 10)}`
                              : `${tx(locale, 'Rotate', 'Rotacja')} ${code.rotationIntervalDays ?? 90}d`}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 max-w-[240px]">
                          <div className="truncate">
                            {code.allowAllEntities
                              ? tx(locale, 'All 5 entities', 'Wszystkie 5 podmiotów')
                              : code.entityScopes
                                  .map((id) => entities.find((e) => e.id === id)?.shortCode ?? id)
                                  .join(' · ')}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                            {unlockedCount} {tx(locale, 'modules', 'modułów')} · {code.endpointBindings.length}{' '}
                            {tx(locale, 'endpoints', 'endpointów')} · {code.allowedMethods.join('/')}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {code.useCount}
                          {code.maxUses !== null ? ` / ${code.maxUses}` : ' / ∞'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                          <span
                            className={
                              effStatus === 'active'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : effStatus === 'expired' || effStatus === 'exhausted'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-red-700 dark:text-red-400'
                            }
                          >
                            {effStatus === 'active'
                              ? tx(locale, 'Active', 'Aktywny')
                              : effStatus === 'expired'
                                ? tx(locale, 'Expired', 'Wygasł')
                                : effStatus === 'exhausted'
                                  ? tx(locale, 'Quota used', 'Limit')
                                  : tx(locale, 'Revoked', 'Unieważniony')}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-3 text-xs">
                            {effStatus === 'active' && code.secretCode && (
                              <button
                                type="button"
                                onClick={() => onRedeemCodeString(code.secretCode)}
                                className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                              >
                                {tx(locale, 'Enter', 'Wejdź')}
                              </button>
                            )}
                            {isAdmin && effStatus === 'active' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRotate(code)}
                                  className="text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                                  title={tx(locale, 'Rotate secret code', 'Rotuj kod')}
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRevokeCode(code.id)}
                                  className="text-red-700 dark:text-red-400 hover:underline"
                                >
                                  {tx(locale, 'Revoke', 'Unieważnij')}
                                </button>
                              </>
                            )}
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

      {/* TAB 2: CODE ENTRY / SANDBOX */}
      {activeSubTab === 'login' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = onRedeemCodeString(codeInput);
              setLoginFeedback(res);
              if (res.ok) setCodeInput('');
            }}
            className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-6 space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Redeem Administrative / Partner Access Code', 'Logowanie kodem administracyjnym / partnerskim')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {tx(
                  locale,
                  'Entering a valid code restricts the entire MTC OS navigation, entity switcher, and write controls to that code’s exact RBAC binding. Every attempt is logged.',
                  'Wejście kodem automatycznie ogranicza nawigację, wybór podmiotów i akcje edycji wyłącznie do uprawnień przypisanych temu kodowi. Każda próba trafia do audytu.',
                )}
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                {tx(locale, 'Access code', 'Kod dostępu')}
              </label>
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="MTC-DILLO-TMP-7K4M-9P2X"
                className="w-full px-3.5 py-2.5 text-sm font-mono tracking-wide rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            {loginFeedback && (
              <div
                className={`p-3 rounded-md text-xs border ${
                  loginFeedback.ok
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-300'
                }`}
              >
                {loginFeedback.message}
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {tx(locale, 'Verify & unlock scoped session', 'Zweryfikuj i otwórz sesję')}
              </button>
              {session.mode === 'access_code' && (
                <button
                  type="button"
                  onClick={onExitSandbox}
                  className="px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  {tx(locale, 'Restore Master Admin', 'Przywróć Administratora')}
                </button>
              )}
            </div>
          </form>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
            <div className="px-5 py-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Demo Verification Keys (Including Expired & Revoked)', 'Przykładowe kody testowe (w tym wygasłe i unieważnione)')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tx(locale, 'Click any key to prefill the input and verify ALLOW or DENY audit logging.', 'Kliknij kod, aby wpisać go do formularza i przetestować logowanie ALLOW lub DENY.')}
              </p>
            </div>
            {codes.map((c) => {
              const eff = computeEffectiveCodeStatus(c);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setCodeInput(c.secretCode);
                    setLoginFeedback(null);
                  }}
                  className="w-full text-left px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 dark:text-white truncate">{c.label}</div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {c.secretCode}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${
                      eff === 'active'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : eff === 'expired'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {eff.toUpperCase()}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PERMISSION MATRIX & LIVE POLICY TESTER */}
      {activeSubTab === 'matrix' && (
        <div className="space-y-6">
          {/* Interactive Endpoint Authorization Tester */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Zero-Trust Endpoint Authorization Simulator', 'Symulator weryfikacji uprawnień endpointu')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    'Evaluates all 5 RBAC gates: status/TTL/quota, entity isolation, HTTP method, module rank, and endpoint pattern binding.',
                    'Sprawdza 5 bramek RBAC: status/TTL/limit, izolację podmiotu, metodę HTTP, poziom modułu i wzorzec endpointu.',
                  )}
                </p>
              </div>
              {selectedTestCode && policyResult && (
                <button
                  type="button"
                  onClick={() =>
                    onLogPolicyTest(
                      selectedTestCode,
                      testEntity,
                      testModule,
                      testMethod,
                      testEndpoint,
                      testReqLevel,
                      policyResult.allowed,
                      policyResult.reason,
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {tx(locale, 'Record test to audit log', 'Zapisz test w audycie')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
              <div className="lg:col-span-2">
                <label className="block text-slate-500 dark:text-slate-400 mb-1">{tx(locale, 'Access Code', 'Kod dostępu')}</label>
                <select
                  value={testCodeId}
                  onChange={(e) => setTestCodeId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {codes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label} ({computeEffectiveCodeStatus(c)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">{tx(locale, 'Target Entity', 'Podmiot')}</label>
                <select
                  value={testEntity}
                  onChange={(e) => setTestEntity(e.target.value as EntityId)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>{e.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">{tx(locale, 'Module', 'Moduł')}</label>
                <select
                  value={testModule}
                  onChange={(e) => setTestModule(e.target.value as ModuleId)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {ALL_MODULE_IDS.map((m) => (
                    <option key={m} value={m}>{MODULE_LABELS[m][locale]}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">Method</label>
                <select
                  value={testMethod}
                  onChange={(e) => setTestMethod(e.target.value as HttpMethod)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                >
                  {HTTP_METHODS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">{tx(locale, 'Min Rank', 'Min. poziom')}</label>
                <select
                  value={testReqLevel}
                  onChange={(e) => setTestReqLevel(e.target.value as PermissionLevel)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {PERM_LEVELS.filter((l) => l !== 'none').map((l) => (
                    <option key={l} value={l}>{PERMISSION_LABELS[l][locale]}</option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3 lg:col-span-6">
                <label className="block text-slate-500 dark:text-slate-400 mb-1">{tx(locale, 'Endpoint Path', 'Ścieżka endpointu')}</label>
                <input
                  type="text"
                  value={testEndpoint}
                  onChange={(e) => setTestEndpoint(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {policyResult && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {policyResult.allowed ? (
                    <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <ShieldOff className="w-4 h-4 text-red-700 dark:text-red-400" />
                  )}
                  <span
                    className={
                      policyResult.allowed
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }
                  >
                    {policyResult.allowed ? 'ALLOW' : 'DENY'}
                  </span>
                  <span className="text-xs font-normal text-slate-600 dark:text-slate-400">
                    — {policyResult.reason}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs pt-1">
                  {policyResult.checks.map((chk) => (
                    <div key={chk.label} className="space-y-0.5">
                      <div className={chk.passed ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-red-700 dark:text-red-400 font-medium'}>
                        {chk.passed ? 'PASS' : 'FAIL'} · {chk.label}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-words">
                        {chk.detail}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Role Templates Permission Matrix */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Role Template Permission Matrix', 'Macierz uprawnień szablonów ról')}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Role Template', 'Szablon roli')}</th>
                    <th className="py-2.5 px-3 font-medium">Type</th>
                    {ALL_MODULE_IDS.map((m) => (
                      <th key={m} className="py-2.5 px-2.5 font-medium whitespace-nowrap">
                        {MODULE_LABELS[m][locale].split(' ')[0]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono">
                  {ROLE_TEMPLATES.map((tpl) => (
                    <tr key={tpl.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-sans font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {locale === 'pl' ? tpl.namePl : tpl.nameEn}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 uppercase">
                        {tpl.defaultType === 'temporary' ? 'TTL' : 'PERM'}
                      </td>
                      {ALL_MODULE_IDS.map((m) => {
                        const lvl = tpl.permissions[m];
                        const color =
                          lvl === 'admin'
                            ? 'text-blue-700 dark:text-blue-400 font-semibold'
                            : lvl === 'approve'
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : lvl === 'write'
                                ? 'text-slate-900 dark:text-slate-100'
                                : lvl === 'read'
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-slate-300 dark:text-slate-700';
                        return (
                          <td key={m} className={`py-2.5 px-2.5 ${color}`}>
                            {lvl === 'none' ? '—' : lvl}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: AUDIT LOG */}
      {activeSubTab === 'audit' && (
        <div className="space-y-4">
          {/* Audit KPI Summary Tiles */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] text-slate-500">{tx(locale, 'Total Events', 'Wszystkie zdarzenia')}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">{auditKpis.total}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] text-slate-500">{tx(locale, 'Admin Code Usage', 'Użycie kodów Admin')}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-0.5">{auditKpis.adminCodes}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] text-slate-500">{tx(locale, 'Entity Access', 'Dostępy do podmiotów')}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">{auditKpis.entityAccess}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] text-slate-500">{tx(locale, 'Settings Changes', 'Zmiany ustawień')}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">{auditKpis.settingsChanges}</div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="text-[11px] text-slate-500">{tx(locale, 'Denied Attempts', 'Odmowy / Blokady')}</div>
              <div className="text-xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400 mt-0.5">{auditKpis.denied}</div>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  ['all', tx(locale, 'All events', 'Wszystkie')],
                  ['admin_codes', tx(locale, 'Admin Codes', 'Kody Admin')],
                  ['entity_access', tx(locale, 'Entity Access', 'Podmioty')],
                  ['settings', tx(locale, 'Settings', 'Ustawienia')],
                  ['stock_sync', tx(locale, 'Stock Sync', 'Stany 5 kanałów')],
                  ['security_legal', tx(locale, 'Legal & Privacy', 'Prawo & Prywatność')],
                ] as const).map(([cat, label]) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAuditCategoryFilter(cat)}
                    className={`px-2.5 py-1 rounded-md border transition-colors ${
                      auditCategoryFilter === cat
                        ? 'bg-blue-700 text-white border-blue-700 font-medium'
                        : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => exportAudit('csv')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportAudit('json')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> JSON
                </button>
                <button
                  type="button"
                  onClick={() => exportAudit('html')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-slate-900 text-white dark:bg-white dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" /> {tx(locale, 'Report HTML/PDF', 'Raport HTML/PDF')}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {(['all', 'ALLOW', 'DENY'] as const).map((o) => (
                <button
                  key={o}
                  type="button"
                  onClick={() => setAuditOutcomeFilter(o)}
                  className={`px-2.5 py-1.5 rounded-md border ${
                    auditOutcomeFilter === o
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-medium'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {o === 'all' ? tx(locale, 'All outcomes', 'ALLOW + DENY') : o}
                </button>
              ))}
              <select
                value={auditEntityFilter}
                onChange={(e) => setAuditEntityFilter(e.target.value as EntityScope)}
                className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              >
                <option value="all">{tx(locale, 'All entities', 'Wszystkie podmioty')}</option>
                {entities.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
              <input
                type="date"
                value={auditDateFrom}
                onChange={(e) => setAuditDateFrom(e.target.value)}
                aria-label="Date from"
                className="px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              />
              <input
                type="date"
                value={auditDateTo}
                onChange={(e) => setAuditDateTo(e.target.value)}
                aria-label="Date to"
                className="px-2 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
              />
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder={tx(locale, 'Search endpoint, actor, hash…', 'Szukaj endpointu, aktora, kodu…')}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-4 font-medium">{tx(locale, 'Timestamp', 'Czas')}</th>
                    <th className="py-2.5 px-3 font-medium">{tx(locale, 'Outcome', 'Wynik')}</th>
                    <th className="py-2.5 px-3 font-medium">{tx(locale, 'Actor / Code', 'Aktor / Kod')}</th>
                    <th className="py-2.5 px-3 font-medium">{tx(locale, 'Entity & Endpoint', 'Podmiot i endpoint')}</th>
                    <th className="py-2.5 px-3 font-medium">{tx(locale, 'Action & Policy Reason', 'Zdarzenie i powód')}</th>
                    <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Chain Hash', 'Hash łańcucha')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredAudit.map((ev) => (
                    <tr key={ev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatShortTime(ev.timestamp)}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold whitespace-nowrap">
                        <span
                          className={
                            ev.outcome === 'ALLOW'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-700 dark:text-red-400'
                          }
                        >
                          {ev.outcome}
                        </span>
                        <span className="text-slate-400 font-normal"> · {ev.method}</span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-white">{ev.actorLabel}</div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {ev.codeId ?? ev.actorType}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[230px]">
                        <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 truncate">
                          {ev.endpoint}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {ev.entityId} · req: {ev.permissionChecked}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-xs">
                        <div className="text-slate-800 dark:text-slate-200">{ev.action}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{ev.reason}</div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <div>{ev.eventHash.slice(0, 12)}…</div>
                        <div className="text-[10px] text-slate-400">← {ev.prevHash.slice(0, 8)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: RBAC SCHEMA & ENDPOINT SPEC */}
      {activeSubTab === 'schema' && (
        <div className="space-y-6">
          {/* Multi-Tenant RBAC Architecture Diagram */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Multi-Tenant Firestore RBAC Architecture', 'Architektura wielopodmiotowa RBAC (Firestore)')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tx(
                  locale,
                  'Hard tenant separation across all 5 MTC entities using Master-Gate membership subcollections, zero-plaintext SHA-256 access codes, split-collection PII, and immutable audit logs.',
                  'Twarda izolacja 5 podmiotów MTC przez podkolekcje Master-Gate, kody SHA-256 bez tekstu jawnego, izolację PII oraz niezmienny log audytu.',
                )}
              </p>
            </div>
            <div className="overflow-x-auto pb-1">
              <svg viewBox="0 0 1080 225" className="w-full min-w-[780px] h-auto" role="img" aria-label="Multi-Tenant RBAC Architecture">
                <defs>
                  <marker id="rbacArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" className="fill-slate-400 dark:fill-slate-500" />
                  </marker>
                </defs>
                {/* Box 1: Auth */}
                <rect x="14" y="24" width="180" height="140" rx="6" className="fill-slate-50 dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="28" y="48" className="fill-slate-900 dark:fill-slate-100" fontSize="11" fontWeight="700">1. Identity &amp; PII Split</text>
                <text x="28" y="70" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">Google OAuth (verified)</text>
                <text x="28" y="92" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">/admins/{'{uid}'}</text>
                <text x="28" y="114" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">/users/{'{uid}'}</text>
                <text x="28" y="136" className="fill-red-700 dark:fill-red-400 font-mono" fontSize="8.5">/private/info (PII only)</text>

                <line x1="194" y1="94" x2="230" y2="94" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.4" markerEnd="url(#rbacArrow)" />

                {/* Box 2: Access Codes */}
                <rect x="234" y="24" width="210" height="140" rx="6" className="fill-white dark:fill-slate-900 stroke-blue-700 dark:stroke-blue-500" strokeWidth="1.5" />
                <text x="248" y="48" className="fill-blue-700 dark:fill-blue-400" fontSize="11" fontWeight="700">2. /accessCodes/{'{id}'}</text>
                <text x="248" y="70" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9">codeHash: SHA-256 (64ch)</text>
                <text x="248" y="90" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9">TTL / maxUses / status</text>
                <text x="248" y="110" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9">department &amp; partner</text>
                <text x="248" y="130" className="fill-slate-600 dark:fill-slate-300 font-mono" fontSize="9">endpointBindings[]</text>
                <text x="248" y="150" className="fill-emerald-700 dark:fill-emerald-400 font-mono" fontSize="8.5">Zero plaintext in Firestore</text>

                <line x1="444" y1="94" x2="480" y2="94" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.4" markerEnd="url(#rbacArrow)" />

                {/* Box 3: Policy Gate */}
                <rect x="484" y="24" width="185" height="140" rx="6" className="fill-slate-50 dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="498" y="48" className="fill-slate-900 dark:fill-slate-100" fontSize="11" fontWeight="700">3. 5-Gate Policy Check</text>
                <text x="498" y="70" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">1. Active + TTL + Quota</text>
                <text x="498" y="90" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">2. Entity Tenant Match</text>
                <text x="498" y="110" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">3. HTTP Method Allowlist</text>
                <text x="498" y="130" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">4. Module RBAC Rank</text>
                <text x="498" y="150" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">5. Endpoint Regex Match</text>

                <line x1="669" y1="94" x2="705" y2="94" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth="1.4" markerEnd="url(#rbacArrow)" />

                {/* Box 4: Tenant Isolation */}
                <rect x="709" y="24" width="190" height="140" rx="6" className="fill-slate-50 dark:fill-slate-950 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="723" y="48" className="fill-slate-900 dark:fill-slate-100" fontSize="11" fontWeight="700">4. /tenants/{'{entityId}'}</text>
                <text x="723" y="70" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">• dillocrocodillo</text>
                <text x="723" y="88" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">• rec-global-eco</text>
                <text x="723" y="106" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">• mikro-kropelka</text>
                <text x="723" y="124" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">• micro-med (MDR IIa)</text>
                <text x="723" y="142" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="9">• ghost-drive</text>

                {/* Box 5: Master Gate */}
                <rect x="915" y="24" width="150" height="140" rx="6" className="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.2" />
                <text x="927" y="48" className="fill-slate-900 dark:fill-slate-100" fontSize="10.5" fontWeight="700">/members/{'{uid}'}</text>
                <text x="927" y="72" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="8.5">Master Gate sync</text>
                <text x="927" y="92" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="8.5">active: boolean</text>
                <text x="927" y="112" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="8.5">Instant revocation</text>
                <text x="927" y="132" className="fill-slate-600 dark:fill-slate-400 font-mono" fontSize="8.5">on parent tenant</text>
                <line x1="899" y1="94" x2="913" y2="94" className="stroke-slate-400" strokeWidth="1.2" />

                {/* Bottom Immutable Audit Chain */}
                <rect x="14" y="182" width="1051" height="32" rx="5" className="fill-slate-100 dark:fill-slate-800/80 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1" />
                <text x="28" y="202" className="fill-slate-800 dark:fill-slate-200 font-mono" fontSize="9.5">
                  /auditLogs/{'{eventId}'} — Append-Only (allow update, delete: if false) · SHA-256 Chain: eventHash = digest(prevHash | actor | endpoint | ALLOW/DENY)
                </text>
              </svg>
            </div>
          </section>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Access Code JSON Schema (Draft-07)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Temporary (TTL/quota) & permanent rotated key record — stores SHA-256 hash only
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('rbac-schema', RBAC_JSON_SCHEMA)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700"
                >
                  {copiedId === 'rbac-schema' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {tx(locale, 'Copy', 'Kopiuj')}
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono bg-slate-950 text-slate-100 overflow-x-auto max-h-[430px] leading-relaxed">
                {RBAC_JSON_SCHEMA}
              </pre>
            </section>

            <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Append-Only Audit Event Schema
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tamper-evident hash chain (eventHash = SHA-256(prevHash + payload))
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('audit-schema', AUDIT_EVENT_SCHEMA)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-700"
                >
                  {copiedId === 'audit-schema' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {tx(locale, 'Copy', 'Kopiuj')}
                </button>
              </div>
              <pre className="p-4 text-[11px] font-mono bg-slate-950 text-slate-100 overflow-x-auto max-h-[430px] leading-relaxed">
                {AUDIT_EVENT_SCHEMA}
              </pre>
            </section>
          </div>

          {/* Entity Endpoint Catalog */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Canonical Entity Endpoint Registry', 'Katalog endpointów API i uprawnień')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {tx(
                  locale,
                  'Every access code binds explicitly to a subset of these route patterns and minimum permission levels.',
                  'Każdy kod dostępu wiąże się jawnie z wybranymi wzorcami ścieżek oraz minimalnym poziomem uprawnień.',
                )}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-2.5 px-5 font-medium">Endpoint Pattern</th>
                    <th className="py-2.5 px-3 font-medium">Entity Scope</th>
                    <th className="py-2.5 px-3 font-medium">Methods</th>
                    <th className="py-2.5 px-3 font-medium">Module / Min Rank</th>
                    <th className="py-2.5 px-5 font-medium">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {ENTITY_ENDPOINT_CATALOG.map((ep) => (
                    <tr key={ep.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-5 font-mono text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {ep.pattern}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {ep.entityScope}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {ep.methods.join(', ')}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {ep.moduleId} · {ep.minLevel}
                      </td>
                      <td className="py-2.5 px-5 text-slate-600 dark:text-slate-400">
                        {locale === 'pl' ? ep.descriptionPl : ep.descriptionEn}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* CREATE ACCESS CODE DRAWER */}
      {showCreateDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45" role="dialog" aria-modal="true">
          <form
            onSubmit={handleGenerateCode}
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full overflow-y-auto p-6 space-y-5"
          >
            <div className="flex items-start justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Generate Scoped Administrative Code', 'Generator kodu administracyjnego RBAC')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tx(locale, 'CSPRNG code hashed with SHA-256 via Web Crypto API.', 'Kod generowany kryptograficznie i hashowany SHA-256.')}
                </p>
              </div>
              <button type="button" onClick={() => setShowCreateDrawer(false)} className="text-slate-500 hover:text-slate-900 dark:hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Template selector */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx(locale, 'Role Template Preset', 'Szablon uprawnień')}
              </label>
              <select
                value={templateId}
                onChange={(e) => applyRoleTemplate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                {ROLE_TEMPLATES.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {locale === 'pl' ? tpl.namePl : tpl.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx(locale, 'Code label', 'Nazwa kodu')}
                </label>
                <input
                  required
                  maxLength={80}
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g. Zgierz Sewing Batch"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx(locale, 'Partner / Holder', 'Partner / osoba')}
                </label>
                <input
                  required
                  maxLength={100}
                  value={holder}
                  onChange={(e) => setHolder(e.target.value)}
                  placeholder="e.g. Pracownia Północ"
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx(locale, 'Department / Tier', 'Dział / kategoria')}
                </label>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="External Partner · Sewing">External Partner · Sewing</option>
                  <option value="External Partner · Wholesale">External Partner · Wholesale</option>
                  <option value="Internal · Operations">Internal · Operations</option>
                  <option value="Internal · Logistics & Fleet">Internal · Logistics &amp; Fleet</option>
                  <option value="Internal · E-Commerce">Internal · E-Commerce</option>
                  <option value="Internal · Finance & Audit">Internal · Finance &amp; Audit</option>
                  <option value="Internal · Medical QA">Internal · Medical QA</option>
                  <option value="Internal · Engineering & API">Internal · Engineering &amp; API</option>
                </select>
              </div>
            </div>

            {/* Temporary vs Permanent */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx(locale, 'Code Lifecycle', 'Typ ważności')}
                </label>
                <div className="flex gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                  {(['temporary', 'permanent'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setCodeType(t)}
                      className={`flex-1 py-1 text-xs font-medium rounded ${
                        codeType === t
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {t === 'temporary' ? tx(locale, 'Temporary', 'Czasowy') : tx(locale, 'Permanent', 'Stały')}
                    </button>
                  ))}
                </div>
              </div>

              {codeType === 'temporary' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tx(locale, 'TTL Expiry (hours)', 'Ważność (godziny)')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={8760}
                    value={ttlHours}
                    onChange={(e) => setTtlHours(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {tx(locale, 'Rotation cycle (days)', 'Cykl rotacji (dni)')}
                  </label>
                  <input
                    type="number"
                    min={7}
                    max={365}
                    value={rotationDays}
                    onChange={(e) => setRotationDays(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {tx(locale, 'Max uses (blank = ∞)', 'Limit użyć (puste = ∞)')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={maxUses}
                  onChange={(e) => setMaxUses(e.target.value)}
                  placeholder="Unlimited"
                  className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Entity scopes */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {tx(locale, 'Allowed Entities (Strict Isolation)', 'Dozwolone podmioty (izolacja)')}
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={allowAllEntities}
                    onChange={(e) => {
                      setAllowAllEntities(e.target.checked);
                      if (e.target.checked) setSelectedEntities([...ALL_ENTITY_IDS]);
                    }}
                  />
                  {tx(locale, 'All 5 entities', 'Wszystkie 5')}
                </label>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {entities.map((ent) => {
                  const checked = allowAllEntities || selectedEntities.includes(ent.id);
                  return (
                    <button
                      key={ent.id}
                      type="button"
                      onClick={() => {
                        setAllowAllEntities(false);
                        setSelectedEntities((prev) =>
                          prev.includes(ent.id)
                            ? prev.length > 1
                              ? prev.filter((x) => x !== ent.id)
                              : prev
                            : [...prev, ent.id],
                        );
                      }}
                      className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                        checked
                          ? 'bg-blue-700 text-white border-blue-700'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {ent.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* HTTP Methods */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {tx(locale, 'Allowed HTTP Methods', 'Dozwolone metody HTTP')}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {HTTP_METHODS.map((m) => {
                    const active = selectedMethods.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          setSelectedMethods((prev) =>
                            prev.includes(m) ? prev.filter((x) => x !== m) : [...prev, m],
                          )
                        }
                        className={`px-2.5 py-1 text-xs font-mono rounded-md border ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                            : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  {tx(locale, 'IP Allowlist (CIDR)', 'Dozwolone IP (CIDR)')}
                </label>
                <input
                  value={ipAllowlist}
                  onChange={(e) => setIpAllowlist(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Per-Module RBAC Permissions */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {tx(locale, 'Module Permission Levels', 'Poziomy uprawnień modułów')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_MODULE_IDS.map((m) => (
                  <div
                    key={m}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-md border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200 truncate">
                      {MODULE_LABELS[m][locale]}
                    </span>
                    <select
                      value={modulePerms[m]}
                      onChange={(e) =>
                        setModulePerms((prev) => ({
                          ...prev,
                          [m]: e.target.value as PermissionLevel,
                        }))
                      }
                      className="px-2 py-1 text-xs font-mono rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      {PERM_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>{PERMISSION_LABELS[lvl][locale]}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Linked Apps */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {tx(locale, 'Linked Apps (Moje aplikacje)', 'Powiązane aplikacje')}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {apps.map((app) => {
                  const active = selectedApps.includes(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() =>
                        setSelectedApps((prev) =>
                          prev.includes(app.id)
                            ? prev.filter((x) => x !== app.id)
                            : [...prev, app.id],
                        )
                      }
                      className={`px-2.5 py-1 text-xs rounded-md border ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {app.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Endpoint bindings */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {tx(locale, 'Bound API Endpoint Patterns', 'Przypisane wzorce endpointów API')}
              </label>
              <div className="max-h-36 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-md">
                {ENTITY_ENDPOINT_CATALOG.map((ep) => {
                  const active = selectedEndpoints.includes(ep.pattern);
                  return (
                    <label
                      key={ep.id}
                      className="flex items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() =>
                          setSelectedEndpoints((prev) =>
                            prev.includes(ep.pattern)
                              ? prev.filter((x) => x !== ep.pattern)
                              : [...prev, ep.pattern],
                          )
                        }
                      />
                      <span className="font-mono text-slate-800 dark:text-slate-200 truncate">{ep.pattern}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {tx(locale, 'Audit Notes', 'Notatka audytowa')}
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Reason for issuance / partner contract ref"
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCreateDrawer(false)}
                className="px-4 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800"
              >
                {tx(locale, 'Issue SHA-256 access code', 'Wygeneruj kod')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
