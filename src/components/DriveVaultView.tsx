import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Download,
  ExternalLink,
  FileSearch,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { invokeMtcAiAgent } from '../lib/aiClient';
import {
  mergeAiBizPlanVerification,
  runDeterministicBizPlanCheck,
} from '../lib/dailyCloseEngine';
import {
  createDriveFolder,
  formatDriveFileSize,
  friendlyDriveMime,
  getDriveItemMetadata,
  listDriveFolderContents,
  listDriveFolders,
  parseGoogleDriveId,
  readDriveFileTextExcerpt,
  trashDriveFile,
  uploadTextFileToDrive,
  type GoogleDriveItem,
} from '../lib/googleDriveClient';
import { formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  BusinessDocCategory,
  BusinessDocLinkRecord,
  BusinessDocSourceType,
  BusinessPlanVerification,
  DailyCloseSnapshot,
  EntityDefinition,
  EntityScope,
  GoogleDriveLinkConfig,
  Locale,
  ModuleId,
  RegisteredApp,
} from '../types/mtc';

export type DriveVaultTab = 'drive' | 'links' | 'verifier';

interface DriveVaultViewProps {
  locale: Locale;
  session: ActiveSession;
  entityScope: EntityScope;
  entities: EntityDefinition[];
  apps: RegisteredApp[];
  driveConfig: GoogleDriveLinkConfig;
  businessDocs: BusinessDocLinkRecord[];
  latestDailyClose?: DailyCloseSnapshot | null;
  driveAccessToken: string | null;
  googleEmail: string | null;
  onConnectGoogleDrive: () => Promise<string | null>;
  onUpdateDriveConfig: (patch: Partial<GoogleDriveLinkConfig>) => void;
  onAddBusinessDoc: (
    doc: Omit<BusinessDocLinkRecord, 'id' | 'createdAt' | 'updatedAt'>,
  ) => void;
  onUpdateBusinessDoc: (id: string, patch: Partial<BusinessDocLinkRecord>) => void;
  onDeleteBusinessDoc: (id: string) => void;
  onSaveVerification: (docId: string, verification: BusinessPlanVerification) => void;
  onLogDriveAction: (action: string, reason: string) => void;
  onNavigateModule: (moduleId: ModuleId, subTab?: string) => void;
  initialTab?: DriveVaultTab;
}

type PendingDriveMutation =
  | { kind: 'create_folder'; name: string; parentId: string | null }
  | {
      kind: 'upload_report';
      fileName: string;
      content: string;
      folderId: string | null;
      folderLabel: string;
      summary: string;
    }
  | { kind: 'trash_file'; item: GoogleDriveItem };

const CATEGORY_LABELS: Record<BusinessDocCategory, { pl: string; en: string }> = {
  business_plan: { pl: 'Biznesplan', en: 'Business Plan' },
  architecture: { pl: 'Architektura platformy', en: 'Platform Architecture' },
  financial_model: { pl: 'Model finansowy', en: 'Financial Model' },
  legal_compliance: { pl: 'Prawo i zgodność', en: 'Legal & Compliance' },
  tokenomics: { pl: 'Tokenomia / Krypto', en: 'Tokenomics / Crypto' },
  grant_application: { pl: 'Wniosek dotacyjny', en: 'Grant Application' },
  partner_deck: { pl: 'Oferta / Deck partnerski', en: 'Partner Deck' },
};

const SOURCE_LABELS: Record<BusinessDocSourceType, string> = {
  google_drive: 'Google Drive',
  google_doc: 'Google Docs',
  google_sheet: 'Google Sheets',
  project_url: 'Link projektu',
  webnode: 'Webnode',
  github: 'GitHub',
  pdf_spec: 'PDF / Spec',
};

export function GoogleSignInButton({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className="inline-flex items-center gap-2.5 px-4 py-2 rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-medium shadow-xs hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 whitespace-nowrap"
    >
      <svg
        version="1.1"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        className="w-4 h-4 shrink-0"
        aria-hidden="true"
      >
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      <span>{busy ? 'Łączenie z Google…' : label}</span>
    </button>
  );
}

function downloadTextFile(filename: string, content: string, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function DriveVaultView({
  locale,
  session,
  entityScope,
  entities,
  apps,
  driveConfig,
  businessDocs,
  latestDailyClose,
  driveAccessToken,
  googleEmail,
  onConnectGoogleDrive,
  onUpdateDriveConfig,
  onAddBusinessDoc,
  onUpdateBusinessDoc,
  onDeleteBusinessDoc,
  onSaveVerification,
  onLogDriveAction,
  onNavigateModule,
  initialTab = 'drive',
}: DriveVaultViewProps) {
  const [tab, setTab] = useState<DriveVaultTab>(initialTab);
  const [authBusy, setAuthBusy] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Drive browser state
  const [folderUrlInput, setFolderUrlInput] = useState(driveConfig.connectedFolderUrl || '');
  const [driveSearch, setDriveSearch] = useState('');
  const [foldersList, setFoldersList] = useState<GoogleDriveItem[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string>(
    driveConfig.connectedFolderId ?? 'root',
  );
  const [breadcrumbs, setBreadcrumbs] = useState<{ id: string; name: string }[]>(() =>
    driveConfig.connectedFolderId
      ? [{ id: driveConfig.connectedFolderId, name: driveConfig.connectedFolderName }]
      : [{ id: 'root', name: 'Mój Dysk' }],
  );
  const [driveItems, setDriveItems] = useState<GoogleDriveItem[]>([]);
  const [newFolderName, setNewFolderName] = useState('MTC OS — Dokumentacja i Bilanse');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);

  // Explicit user confirmation modal for ALL Drive mutating/destructive operations
  const [pendingMutation, setPendingMutation] = useState<PendingDriveMutation | null>(null);
  const [mutationBusy, setMutationBusy] = useState(false);

  // Business docs & links filters + add modal
  const [docSearch, setDocSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | BusinessDocCategory>('all');
  const [showAddDoc, setShowAddDoc] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newSourceType, setNewSourceType] = useState<BusinessDocSourceType>('google_drive');
  const [newEntityId, setNewEntityId] = useState<EntityScope>(entityScope);
  const [newAppId, setNewAppId] = useState<string>('');
  const [newCategory, setNewCategory] = useState<BusinessDocCategory>('business_plan');
  const [newVersion, setNewVersion] = useState('v1.0');
  const [newNotes, setNewNotes] = useState('');
  const [newExcerpt, setNewExcerpt] = useState('');

  // Business Plan AI Verifier state
  const [selectedDocId, setSelectedDocId] = useState<string>(businessDocs[0]?.id ?? '');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [useGrounding, setUseGrounding] = useState(false);
  const [verifierQuestion, setVerifierQuestion] = useState('');
  const [adhocTitle, setAdhocTitle] = useState('');
  const [adhocUrl, setAdhocUrl] = useState('');
  const [adhocText, setAdhocText] = useState('');
  const [adhocResult, setAdhocResult] = useState<BusinessPlanVerification | null>(null);
  const [adhocBusy, setAdhocBusy] = useState(false);

  const canWrite = hasModulePermission(session, 'drive-vault', 'write');

  const refreshDriveFolder = useCallback(
    async (folderId: string, query = '', explicitToken?: string | null) => {
      const token = explicitToken ?? driveAccessToken;
      if (!token) return;
      setDriveBusy(true);
      setDriveError(null);
      try {
        const [items, topFolders] = await Promise.all([
          listDriveFolderContents(folderId, query, token),
          listDriveFolders('', token),
        ]);
        setDriveItems(items);
        setFoldersList(topFolders);
        onUpdateDriveConfig({ lastSyncedAt: new Date().toISOString() });
      } catch (err) {
        setDriveError(err instanceof Error ? err.message : String(err));
      } finally {
        setDriveBusy(false);
      }
    },
    [driveAccessToken, onUpdateDriveConfig],
  );

  useEffect(() => {
    if (driveAccessToken && tab === 'drive' && driveItems.length === 0 && !driveBusy) {
      void refreshDriveFolder(currentFolderId, driveSearch, driveAccessToken);
    }
  }, [driveAccessToken, tab, currentFolderId, driveSearch, driveItems.length, driveBusy, refreshDriveFolder]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setDriveError(null);
    try {
      const token = await onConnectGoogleDrive();
      if (token) {
        setFeedback(tx(locale, 'Google Drive connected in memory.', 'Połączono z Google Drive (token wyłącznie w pamięci sesji).'));
        await refreshDriveFolder(currentFolderId, '', token);
      }
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : String(err));
    } finally {
      setAuthBusy(false);
    }
  };

  const handleBindFolderByUrl = async () => {
    const parsedId = parseGoogleDriveId(folderUrlInput);
    if (!parsedId) {
      setDriveError(
        tx(
          locale,
          'Paste a valid Google Drive folder link (https://drive.google.com/drive/folders/...) or folder ID.',
          'Wklej poprawny link folderu Google Drive (https://drive.google.com/drive/folders/...) lub jego ID.',
        ),
      );
      return;
    }
    setDriveError(null);
    if (driveAccessToken) {
      setDriveBusy(true);
      try {
        const meta = await getDriveItemMetadata(parsedId, driveAccessToken);
        const url = meta.webViewLink ?? `https://drive.google.com/drive/folders/${meta.id}`;
        onUpdateDriveConfig({
          connectedFolderId: meta.id,
          connectedFolderName: meta.name,
          connectedFolderUrl: url,
          lastSyncedAt: new Date().toISOString(),
        });
        setCurrentFolderId(meta.id);
        setBreadcrumbs([{ id: meta.id, name: meta.name }]);
        setFolderUrlInput(url);
        await refreshDriveFolder(meta.id, '', driveAccessToken);
        onLogDriveAction(`Linked Google Drive folder "${meta.name}"`, `Folder ID: ${meta.id}`);
        setFeedback(`${tx(locale, 'Linked folder:', 'Podłączono folder:')} ${meta.name}`);
      } catch (err) {
        setDriveError(err instanceof Error ? err.message : String(err));
      } finally {
        setDriveBusy(false);
      }
    } else {
      const url = folderUrlInput.trim().startsWith('http')
        ? folderUrlInput.trim()
        : `https://drive.google.com/drive/folders/${parsedId}`;
      onUpdateDriveConfig({
        connectedFolderId: parsedId,
        connectedFolderName: `Folder Drive (${parsedId.slice(0, 8)}…)`,
        connectedFolderUrl: url,
      });
      setCurrentFolderId(parsedId);
      setBreadcrumbs([{ id: parsedId, name: `Folder (${parsedId.slice(0, 8)}…)` }]);
      setFeedback(
        tx(
          locale,
          'Folder ID saved. Sign in with Google to browse and read files.',
          'Zapisano ID folderu. Zaloguj się przez Google, aby przeglądać i analizować pliki.',
        ),
      );
    }
  };

  const handleOpenFolder = async (folder: GoogleDriveItem, setAsPrimary = false) => {
    setCurrentFolderId(folder.id);
    setBreadcrumbs((prev) => {
      const idx = prev.findIndex((b) => b.id === folder.id);
      if (idx >= 0) return prev.slice(0, idx + 1);
      return setAsPrimary
        ? [{ id: folder.id, name: folder.name }]
        : [...prev, { id: folder.id, name: folder.name }];
    });
    if (setAsPrimary) {
      const url = folder.webViewLink ?? `https://drive.google.com/drive/folders/${folder.id}`;
      onUpdateDriveConfig({
        connectedFolderId: folder.id,
        connectedFolderName: folder.name,
        connectedFolderUrl: url,
      });
      setFolderUrlInput(url);
      onLogDriveAction(`Selected primary Google Drive folder "${folder.name}"`, folder.id);
    }
    await refreshDriveFolder(folder.id, '');
  };

  const handleImportDriveFileToRegistry = async (item: GoogleDriveItem, openVerifier = false) => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const { text, note } = await readDriveFileTextExcerpt(item, 4200, driveAccessToken);
      const sourceType: BusinessDocSourceType =
        item.mimeType === 'application/vnd.google-apps.document'
          ? 'google_doc'
          : item.mimeType === 'application/vnd.google-apps.spreadsheet'
            ? 'google_sheet'
            : item.mimeType === 'application/pdf'
              ? 'pdf_spec'
              : 'google_drive';

      onAddBusinessDoc({
        title: item.name,
        url: item.webViewLink ?? `https://drive.google.com/file/d/${item.id}/view`,
        sourceType,
        driveFileId: item.id,
        entityId: entityScope,
        category: /token|coin|mica|krypto/i.test(item.name)
          ? 'tokenomics'
          : /finan|bilans|budżet|model|sheet/i.test(item.name)
            ? 'financial_model'
            : /umow|regulam|rodo|praw|cites/i.test(item.name)
              ? 'legal_compliance'
              : 'business_plan',
        version: item.modifiedTime ? item.modifiedTime.slice(0, 10) : 'v1.0',
        ownerLabel: item.owners?.[0]?.displayName ?? googleEmail ?? 'Google Drive',
        notes: note ?? `Zaimportowano z Google Drive (${friendlyDriveMime(item.mimeType)}).`,
        excerpt: text,
        status: 'in_review',
      });
      onLogDriveAction(`Imported Google Drive file "${item.name}" to vault`, item.id);
      setFeedback(
        note
          ? `${item.name}: ${note}`
          : `${tx(locale, 'Imported for verification:', 'Dodano do rejestru i weryfikacji:')} ${item.name}`,
      );
      if (openVerifier) {
        setAdhocTitle(item.name);
        setAdhocUrl(item.webViewLink ?? `https://drive.google.com/file/d/${item.id}/view`);
        setAdhocText(text);
        setTab('verifier');
      }
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : String(err));
    } finally {
      setDriveBusy(false);
    }
  };

  const executeConfirmedDriveMutation = async () => {
    if (!pendingMutation) return;
    setMutationBusy(true);
    setDriveError(null);
    try {
      if (pendingMutation.kind === 'create_folder') {
        const created = await createDriveFolder(
          pendingMutation.name,
          pendingMutation.parentId,
          driveAccessToken,
        );
        const url = created.webViewLink ?? `https://drive.google.com/drive/folders/${created.id}`;
        onUpdateDriveConfig({
          connectedFolderId: created.id,
          connectedFolderName: created.name,
          connectedFolderUrl: url,
          lastSyncedAt: new Date().toISOString(),
        });
        setFolderUrlInput(url);
        setCurrentFolderId(created.id);
        setBreadcrumbs([{ id: created.id, name: created.name }]);
        setShowNewFolderInput(false);
        onLogDriveAction(`Created Google Drive folder "${created.name}"`, created.id);
        setFeedback(`${tx(locale, 'Folder created and connected:', 'Utworzono i podłączono folder:')} ${created.name}`);
        await refreshDriveFolder(created.id, '');
      } else if (pendingMutation.kind === 'upload_report') {
        const uploaded = await uploadTextFileToDrive({
          name: pendingMutation.fileName,
          content: pendingMutation.content,
          mimeType: 'text/markdown; charset=UTF-8',
          folderId: pendingMutation.folderId,
          accessToken: driveAccessToken,
        });
        onLogDriveAction(
          `Uploaded "${uploaded.name}" to Google Drive`,
          `Folder: ${pendingMutation.folderLabel}`,
        );
        setFeedback(`${tx(locale, 'Saved to Google Drive:', 'Zapisano na Dysku Google:')} ${uploaded.name}`);
        if (currentFolderId === (pendingMutation.folderId ?? 'root')) {
          await refreshDriveFolder(currentFolderId, driveSearch);
        }
      } else if (pendingMutation.kind === 'trash_file') {
        await trashDriveFile(pendingMutation.item.id, driveAccessToken);
        onLogDriveAction(
          `Moved Google Drive file "${pendingMutation.item.name}" to trash`,
          pendingMutation.item.id,
        );
        setFeedback(`${tx(locale, 'Moved to trash:', 'Przeniesiono do kosza Google Drive:')} ${pendingMutation.item.name}`);
        await refreshDriveFolder(currentFolderId, driveSearch);
      }
      setPendingMutation(null);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : String(err));
    } finally {
      setMutationBusy(false);
    }
  };

  const handleVerifyDoc = async (doc: BusinessDocLinkRecord, runLiveAi: boolean) => {
    const baseCheck = runDeterministicBizPlanCheck(
      doc,
      runLiveAi ? 'MTC BIZPLAN AI' : 'MTC BIZPLAN AI (Rule Check)',
    );
    if (!runLiveAi) {
      onSaveVerification(doc.id, baseCheck);
      setFeedback(`${doc.title}: ${baseCheck.score}/100 (${baseCheck.verdict})`);
      return;
    }

    setVerifyingId(doc.id);
    setDriveError(null);
    try {
      const entityName =
        doc.entityId === 'all'
          ? 'Cała MTC Grupa (5 podmiotów + 2 aplikacje sportowe)'
          : entities.find((e) => e.id === doc.entityId)?.name ?? doc.entityId;
      const appName = doc.appId ? apps.find((a) => a.id === doc.appId)?.name : undefined;
      const res = await invokeMtcAiAgent({
        agentId: 'mtc_bizplan_ai',
        locale,
        taskMode: 'business_plan_verification',
        useSearchGrounding: useGrounding,
        entityContext: [
          `Podmiot: ${entityName}${appName ? ` | Aplikacja: ${appName}` : ''}`,
          `Kategoria: ${doc.category} | Wersja: ${doc.version} | Źródło: ${doc.sourceType}`,
          `URL: ${doc.url}`,
          `Wstępna punktacja regułowa: ${baseCheck.score}/100`,
          `Mocne strony regułowe: ${baseCheck.strengths.join('; ') || 'brak'}`,
          `Braki regułowe: ${baseCheck.gaps.join('; ') || 'brak'}`,
        ].join('\n'),
        prompt: [
          `Zweryfikuj dokument biznesowy / projekt: "${doc.title}".`,
          `Notatki operatora: ${doc.notes || 'brak'}.`,
          `Treść / fragment dokumentacji:\n${doc.excerpt || '(brak fragmentu — oceń na podstawie metadanych i wskaż wymagane sekcje)'}`,
          verifierQuestion.trim() ? `Dodatkowe pytanie operatora: ${verifierQuestion.trim()}` : '',
          'Wskaż konkretne luki, ryzyka prawno-podatkowe, integrację z pełną platformą cyfrową MTC OS (7 paneli + księgowość + tokenomia) oraz plan 30/60/90 dni.',
        ]
          .filter(Boolean)
          .join('\n\n'),
      });
      const merged = mergeAiBizPlanVerification(
        baseCheck,
        res.text,
        res.model,
        `MTC BIZPLAN AI (${res.model})`,
      );
      onSaveVerification(doc.id, merged);
      setFeedback(`${doc.title}: ${merged.score}/100 (${merged.verdict.toUpperCase()})`);
    } catch (err) {
      // Save deterministic check and notify honestly about AI failure
      onSaveVerification(doc.id, baseCheck);
      setDriveError(
        `${tx(locale, 'Live AI unavailable — saved local rule check:', 'Model AI chwilowo niedostępny — zapisano kontrolę regułową:')} ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setVerifyingId(null);
    }
  };

  const handleRunAdhocVerifier = async (liveAi: boolean) => {
    if (!adhocTitle.trim() && !adhocText.trim()) return;
    const base = runDeterministicBizPlanCheck({
      title: adhocTitle.trim() || 'Szkic biznesplanu',
      url: adhocUrl.trim(),
      category: 'business_plan',
      excerpt: adhocText.trim(),
      notes: '',
    });
    if (!liveAi) {
      setAdhocResult(base);
      return;
    }
    setAdhocBusy(true);
    setDriveError(null);
    try {
      const res = await invokeMtcAiAgent({
        agentId: 'mtc_bizplan_ai',
        locale,
        taskMode: 'adhoc_business_plan_audit',
        useSearchGrounding: useGrounding,
        entityContext: `Ekosystem MTC OS (5 podmiotów + MK AI SPORT + MTC KROPELKA – Global Sport). Link: ${adhocUrl || 'brak'}`,
        prompt: `Zweryfikuj biznesplan / projekt "${adhocTitle || 'Projekt MTC'}":\n\n${adhocText}\n\n${verifierQuestion ? `Pytanie: ${verifierQuestion}` : ''}`,
      });
      setAdhocResult(
        mergeAiBizPlanVerification(base, res.text, res.model, `MTC BIZPLAN AI (${res.model})`),
      );
    } catch (err) {
      setAdhocResult(base);
      setDriveError(err instanceof Error ? err.message : String(err));
    } finally {
      setAdhocBusy(false);
    }
  };

  const scopedDocs = businessDocs.filter((d) => {
    if (entityScope !== 'all' && d.entityId !== 'all' && d.entityId !== entityScope) return false;
    if (catFilter !== 'all' && d.category !== catFilter) return false;
    if (docSearch.trim()) {
      const q = docSearch.toLowerCase();
      return (
        d.title.toLowerCase().includes(q) ||
        d.url.toLowerCase().includes(q) ||
        d.notes.toLowerCase().includes(q) ||
        d.excerpt.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeDoc =
    businessDocs.find((d) => d.id === selectedDocId) ?? scopedDocs[0] ?? businessDocs[0] ?? null;

  const verifiedCount = businessDocs.filter(
    (d) => d.status === 'verified' || d.verification?.verdict === 'ready',
  ).length;
  const needsRevCount = businessDocs.filter(
    (d) => d.verification?.verdict === 'needs_revision',
  ).length;
  const highRiskCount = businessDocs.filter(
    (d) => d.verification?.verdict === 'high_risk',
  ).length;

  const formatVerificationMarkdown = (doc: BusinessDocLinkRecord, v: BusinessPlanVerification) =>
    [
      `# Raport Weryfikacji Biznesplanu — ${doc.title}`,
      '',
      `- **URL / źródło:** ${doc.url}`,
      `- **Kategoria:** ${CATEGORY_LABELS[doc.category].pl} | **Wersja:** ${doc.version}`,
      `- **Wynik:** **${v.score}/100** | **Werdykt:** **${v.verdict.toUpperCase()}**`,
      `- **Sprawdzono:** ${v.checkedAt} (${v.checkedBy})`,
      '',
      '## Podsumowanie',
      v.summary,
      '',
      '## Mocne strony',
      ...(v.strengths.length ? v.strengths.map((s) => `- ${s}`) : ['- (brak)']),
      '',
      '## Braki / rekomendacje',
      ...(v.gaps.length ? v.gaps.map((g) => `- ${g}`) : ['- (brak)']),
      ...(v.fullReport ? ['', '## Pełna analiza MTC BIZPLAN AI', v.fullReport] : []),
    ].join('\n');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(locale, 'Google Drive & Business Docs Vault', 'Dysk Google, Dokumentacja i Weryfikacja Projektów')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              locale,
              'Live Google Drive folder bridge, project links registry, and MTC BIZPLAN AI verification across all 7 MTC workspaces.',
              'Połączony folder Google Drive, rejestr linków projektowych i dokumentacji oraz agent weryfikacji biznesplanów dla 7 obszarów MTC OS.',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!driveAccessToken ? (
            <GoogleSignInButton
              label={tx(locale, 'Sign in with Google', 'Połącz Google Drive')}
              busy={authBusy}
              onClick={() => void handleSignIn()}
            />
          ) : (
            <div className="inline-flex items-center gap-2 px-3 py-2 text-xs rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[200px]">{googleEmail ?? 'Google Drive OK'}</span>
            </div>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => setShowAddDoc(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              {tx(locale, 'Add project link / doc', 'Dodaj link / dokument')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateModule('crypto-treasury', 'daily_close')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {tx(locale, 'Daily Close Sync', 'Bilans dzienny')}
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Google Drive Folder', 'Folder Google Drive')}
          </p>
          <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white truncate">
            {driveConfig.connectedFolderId
              ? driveConfig.connectedFolderName
              : tx(locale, 'Not linked yet', 'Niepodłączony')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono truncate">
            {driveAccessToken
              ? tx(locale, 'Session active (RAM)', 'Sesja aktywna (RAM)')
              : tx(locale, 'Sign in to browse', 'Wymaga logowania Google')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Docs & Project Links', 'Dokumenty i linki')}
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {businessDocs.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {scopedDocs.length} {tx(locale, 'in active scope', 'w aktywnym zakresie')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Verified Ready', 'Zweryfikowane (READY)')}
          </p>
          <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {verifiedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {needsRevCount} {tx(locale, 'revision', 'do poprawy')} · {highRiskCount}{' '}
            {tx(locale, 'high risk', 'ryzyko')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Last Daily Close Sync', 'Ostatni bilans dzienny')}
          </p>
          <p className="mt-1 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {latestDailyClose ? latestDailyClose.dateKey : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {latestDailyClose?.exportedDriveName
              ? `Drive: ${latestDailyClose.exportedDriveName}`
              : tx(locale, 'Ready to export', 'Gotowy do eksportu')}
          </p>
        </div>
      </div>

      {/* Notices */}
      {driveError && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-900 dark:text-red-200 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700 dark:text-red-400" />
            <span>{driveError}</span>
          </div>
          <button type="button" onClick={() => setDriveError(null)} aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {feedback && (
        <div className="px-4 py-2.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-xs text-blue-900 dark:text-blue-200 flex items-center justify-between gap-3">
          <span>{feedback}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Close">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
        {(
          [
            ['drive', tx(locale, 'Google Drive Folder', 'Folder Google Drive'), FolderOpen],
            ['links', tx(locale, `Project Links & Docs (${businessDocs.length})`, `Linki projektów i dokumenty (${businessDocs.length})`), Link2],
            ['verifier', tx(locale, 'Business Plan Verifier AI', 'Agent Weryfikacji Biznesplanów'), FileSearch],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: GOOGLE DRIVE FOLDER BROWSER */}
      {tab === 'drive' && (
        <div className="space-y-5">
          {/* Folder Link Bar */}
          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Connect Business Documentation Folder', 'Podłącz folder dokumentacji biznesowej Google Drive')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tx(
                    locale,
                    'Paste your existing Google Drive folder URL or ID, pick a folder below, or create a dedicated MTC OS folder. Every upload, folder creation, or trash action asks for explicit confirmation.',
                    'Wklej link lub ID istniejącego folderu Google Drive, wybierz folder z listy albo utwórz nowy folder MTC OS. Każdy zapis, utworzenie folderu lub przeniesienie do kosza wymaga ręcznego potwierdzenia.',
                  )}
                </p>
              </div>
              {driveConfig.connectedFolderUrl && (
                <a
                  href={driveConfig.connectedFolderUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                >
                  {tx(locale, 'Open in Drive', 'Otwórz w Google Drive')}
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={folderUrlInput}
                onChange={(e) => setFolderUrlInput(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/1AbC... lub ID folderu"
                className="flex-1 px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => void handleBindFolderByUrl()}
                className="px-4 py-2 text-xs font-medium rounded-md bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
              >
                {tx(locale, 'Bind folder', 'Podepnij folder')}
              </button>
              {driveAccessToken && (
                <button
                  type="button"
                  onClick={() => setShowNewFolderInput((v) => !v)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  {tx(locale, 'New folder', 'Nowy folder')}
                </button>
              )}
            </div>

            {showNewFolderInput && driveAccessToken && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Nazwa nowego folderu na Dysku Google"
                  className="flex-1 px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={!newFolderName.trim()}
                  onClick={() =>
                    setPendingMutation({
                      kind: 'create_folder',
                      name: newFolderName.trim(),
                      parentId: currentFolderId === 'root' ? null : currentFolderId,
                    })
                  }
                  className="px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  {tx(locale, 'Create & connect', 'Utwórz i podłącz')}
                </button>
              </div>
            )}
          </section>

          {!driveAccessToken ? (
            <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-8 text-center space-y-4">
              <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(locale, 'Connect your Google account to browse Drive', 'Połącz konto Google, aby przeglądać Dysk Google')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(
                    locale,
                    'The access token is kept only in browser memory during this session and cleared on sign-out. After connecting you can read business docs straight into the AI verifier and export daily balance sheets.',
                    'Po zalogowaniu uzyskasz dostęp do swoich folderów dokumentacji biznesowej, automatycznego wczytywania plików Google Docs/Sheets do agenta weryfikacji oraz eksportu dziennych bilansów. Token sesji jest trzymany wyłącznie w pamięci i znika po wylogowaniu.',
                  )}
                </p>
              </div>
              <div className="flex justify-center">
                <GoogleSignInButton
                  label={tx(locale, 'Sign in with Google', 'Zaloguj przez Google')}
                  busy={authBusy}
                  onClick={() => void handleSignIn()}
                />
              </div>
            </section>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-4 gap-5 items-start">
              {/* Quick Folders Sidebar */}
              <aside className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {tx(locale, 'Recent Drive Folders', 'Foldery na Dysku')}
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshDriveFolder(currentFolderId, driveSearch)}
                    className="text-slate-500 hover:text-slate-900 dark:hover:text-white"
                    title="Odśwież"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${driveBusy ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                <div className="max-h-[420px] overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFolderId('root');
                      setBreadcrumbs([{ id: 'root', name: 'Mój Dysk' }]);
                      void refreshDriveFolder('root', '');
                    }}
                    className={`w-full px-4 py-2.5 text-left flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                      currentFolderId === 'root' ? 'font-semibold text-blue-700 dark:text-blue-400' : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tx(locale, 'My Drive (Root)', 'Mój Dysk (główny)')}</span>
                  </button>
                  {foldersList.map((f) => (
                    <div
                      key={f.id}
                      className="px-4 py-2 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenFolder(f, false)}
                        className={`flex items-center gap-2 min-w-0 text-left flex-1 ${
                          currentFolderId === f.id
                            ? 'font-semibold text-blue-700 dark:text-blue-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Folder className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span className="truncate">{f.name}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleOpenFolder(f, true)}
                        className="text-[11px] text-slate-400 hover:text-blue-700 dark:hover:text-blue-400 shrink-0"
                        title={tx(locale, 'Set as primary MTC folder', 'Ustaw jako główny folder MTC')}
                      >
                        {driveConfig.connectedFolderId === f.id ? '★' : tx(locale, 'Pin', 'Podepnij')}
                      </button>
                    </div>
                  ))}
                  {foldersList.length === 0 && !driveBusy && (
                    <div className="px-4 py-5 text-center text-slate-400">
                      {tx(locale, 'No folders found.', 'Brak folderów.')}
                    </div>
                  )}
                </div>
              </aside>

              {/* Files Table */}
              <section className="xl:col-span-3 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 overflow-x-auto">
                    {breadcrumbs.map((b, i) => (
                      <span key={b.id} className="inline-flex items-center gap-1 whitespace-nowrap">
                        {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentFolderId(b.id);
                            setBreadcrumbs(breadcrumbs.slice(0, i + 1));
                            void refreshDriveFolder(b.id, '');
                          }}
                          className={
                            i === breadcrumbs.length - 1
                              ? 'font-semibold text-slate-900 dark:text-white'
                              : 'hover:underline'
                          }
                        >
                          {b.name}
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={driveSearch}
                        onChange={(e) => setDriveSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            void refreshDriveFolder(currentFolderId, driveSearch);
                          }
                        }}
                        placeholder={tx(locale, 'Filter in folder…', 'Szukaj w folderze…')}
                        className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white w-44"
                      />
                    </div>
                    {latestDailyClose && (
                      <button
                        type="button"
                        onClick={() =>
                          setPendingMutation({
                            kind: 'upload_report',
                            fileName: `MTC_OS_Bilans_Dzienny_${latestDailyClose.dateKey}.md`,
                            content: latestDailyClose.markdownReport,
                            folderId: currentFolderId === 'root' ? null : currentFolderId,
                            folderLabel: breadcrumbs[breadcrumbs.length - 1]?.name ?? 'Mój Dysk',
                            summary: `Eksport dziennego bilansu (${latestDailyClose.dateKey}, suma kontrolna ${latestDailyClose.checksum.slice(0, 10)}…).`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 hover:bg-blue-100 whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {tx(locale, 'Upload daily close', 'Wyślij bilans')}
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 px-4 font-medium">{tx(locale, 'Name', 'Nazwa')}</th>
                        <th className="py-2.5 px-3 font-medium">{tx(locale, 'Type', 'Typ')}</th>
                        <th className="py-2.5 px-3 font-medium text-right">{tx(locale, 'Size', 'Rozmiar')}</th>
                        <th className="py-2.5 px-3 font-medium">{tx(locale, 'Modified', 'Zmodyfikowano')}</th>
                        <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                      {driveBusy ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              {tx(locale, 'Loading Google Drive contents…', 'Wczytywanie plików z Google Drive…')}
                            </span>
                          </td>
                        </tr>
                      ) : driveItems.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                            {tx(locale, 'Folder is empty.', 'Folder jest pusty.')}
                          </td>
                        </tr>
                      ) : (
                        driveItems.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                            <td className="py-2.5 px-4">
                              {item.isFolder ? (
                                <button
                                  type="button"
                                  onClick={() => void handleOpenFolder(item, false)}
                                  className="inline-flex items-center gap-2 font-medium text-slate-900 dark:text-white hover:text-blue-700 dark:hover:text-blue-400 text-left"
                                >
                                  <Folder className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                                  <span className="truncate max-w-[280px]">{item.name}</span>
                                </button>
                              ) : (
                                <div className="inline-flex items-center gap-2 text-slate-900 dark:text-slate-100">
                                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                                  <span className="truncate max-w-[280px]">{item.name}</span>
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {friendlyDriveMime(item.mimeType)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {item.isFolder ? '—' : formatDriveFileSize(item.size)}
                            </td>
                            <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                              {item.modifiedTime ? formatShortTime(item.modifiedTime) : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-3">
                                {item.isFolder ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenFolder(item, true)}
                                    className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                                  >
                                    {tx(locale, 'Pin as MTC folder', 'Ustaw główny')}
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => void handleImportDriveFileToRegistry(item, true)}
                                      className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                                    >
                                      {tx(locale, 'Verify AI', 'Weryfikuj AI')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleImportDriveFileToRegistry(item, false)}
                                      className="text-slate-600 dark:text-slate-300 hover:underline"
                                    >
                                      {tx(locale, 'Add link', 'Dodaj')}
                                    </button>
                                  </>
                                )}
                                {item.webViewLink && (
                                  <a
                                    href={item.webViewLink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
                                    title="Otwórz w Google Drive"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                {!item.isFolder && canWrite && (
                                  <button
                                    type="button"
                                    onClick={() => setPendingMutation({ kind: 'trash_file', item })}
                                    className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                                    title={tx(locale, 'Move app file to trash', 'Przenieś plik aplikacji do kosza')}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PROJECT LINKS & BUSINESS DOCS REGISTRY */}
      {tab === 'links' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder={tx(locale, 'Search docs & project links…', 'Szukaj dokumentów i linków…')}
                  className="pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white w-56"
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value as 'all' | BusinessDocCategory)}
                className="px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              >
                <option value="all">{tx(locale, 'All categories', 'Wszystkie kategorie')}</option>
                {(Object.keys(CATEGORY_LABELS) as BusinessDocCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {locale === 'pl' ? CATEGORY_LABELS[k].pl : CATEGORY_LABELS[k].en}
                  </option>
                ))}
              </select>
            </div>
            {canWrite && (
              <button
                type="button"
                onClick={() => setShowAddDoc(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {tx(locale, 'New link / document', 'Dodaj link projektu')}
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-5 font-medium">{tx(locale, 'Document / Project', 'Dokument / Projekt')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Category / Scope', 'Kategoria / Podmiot')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Source', 'Źródło')}</th>
                  <th className="py-2.5 px-3 font-medium">{tx(locale, 'Verification', 'Ocena AI')}</th>
                  <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {scopedDocs.map((doc) => {
                  const v = doc.verification;
                  const entLabel =
                    doc.entityId === 'all'
                      ? 'MTC Grupa'
                      : entities.find((e) => e.id === doc.entityId)?.shortCode ?? doc.entityId;
                  const isBusy = verifyingId === doc.id;
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-5">
                        <div className="font-medium text-slate-900 dark:text-white">{doc.title}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-[340px]">
                          {doc.notes || doc.url}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <div>{locale === 'pl' ? CATEGORY_LABELS[doc.category].pl : CATEGORY_LABELS[doc.category].en}</div>
                        <div className="text-[11px] font-mono text-slate-400">
                          {entLabel} · {doc.version}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:text-blue-700 dark:hover:text-blue-400 hover:underline"
                        >
                          {SOURCE_LABELS[doc.sourceType]}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono tabular-nums">
                        {v ? (
                          <span
                            className={
                              v.verdict === 'ready'
                                ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                : v.verdict === 'high_risk'
                                  ? 'text-red-700 dark:text-red-400 font-semibold'
                                  : 'text-amber-700 dark:text-amber-400 font-semibold'
                            }
                          >
                            {v.score}/100 · {v.verdict.toUpperCase()}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-sans">
                            {tx(locale, 'Not checked', 'Do weryfikacji')}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleVerifyDoc(doc, false)}
                            className="text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            {tx(locale, 'Rules', 'Reguły')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setSelectedDocId(doc.id);
                              setTab('verifier');
                              void handleVerifyDoc(doc, true);
                            }}
                            className="font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            {isBusy ? 'AI…' : tx(locale, 'Audit AI', 'Audyt AI')}
                          </button>
                          {canWrite && (
                            <button
                              type="button"
                              onClick={() => onDeleteBusinessDoc(doc.id)}
                              className="text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                              title="Usuń z rejestru MTC OS"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {scopedDocs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 dark:text-slate-400">
                      {tx(locale, 'No matching documentation links.', 'Brak pasujących dokumentów lub linków.')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: BUSINESS PLAN VERIFIER AI */}
      {tab === 'verifier' && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          {/* Document picker */}
          <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Documents Queue', 'Kolejka dokumentów i linków')}
              </h2>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[540px] overflow-y-auto text-xs">
              {businessDocs.map((doc) => {
                const active = activeDoc?.id === doc.id;
                const v = doc.verification;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`w-full px-4 py-3 text-left transition-colors ${
                      active
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="font-medium text-slate-900 dark:text-white truncate">
                      {doc.title}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      <span>{doc.version}</span>
                      {v ? (
                        <span
                          className={
                            v.verdict === 'ready'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : v.verdict === 'high_risk'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {v.score}/100
                        </span>
                      ) : (
                        <span>—</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active verification panel + Ad-hoc analyzer */}
          <div className="xl:col-span-2 space-y-6">
            {activeDoc && (
              <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      MTC BIZPLAN & PLATFORM VERIFIER AI · {CATEGORY_LABELS[activeDoc.category].pl} · {activeDoc.version}
                    </div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                      {activeDoc.title}
                    </h2>
                    <a
                      href={activeDoc.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-mono text-blue-700 dark:text-blue-400 hover:underline truncate max-w-full"
                    >
                      {activeDoc.url}
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={verifyingId === activeDoc.id}
                      onClick={() => void handleVerifyDoc(activeDoc, false)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {tx(locale, 'Quick rule check', 'Sprawdź reguły')}
                    </button>
                    <button
                      type="button"
                      disabled={verifyingId === activeDoc.id}
                      onClick={() => void handleVerifyDoc(activeDoc, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      {verifyingId === activeDoc.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {tx(locale, 'Verify with AI', 'Weryfikuj z AI')}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="text"
                    value={verifierQuestion}
                    onChange={(e) => setVerifierQuestion(e.target.value)}
                    placeholder={tx(
                      locale,
                      'Optional focus question (e.g. MiCA readiness, break-even, API gaps)…',
                      'Opcjonalne pytanie (np. zgodność MiCA, próg rentowności, braki API platformy)…',
                    )}
                    className="flex-1 px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={useGrounding}
                      onChange={(e) => setUseGrounding(e.target.checked)}
                    />
                    <Globe className="w-3.5 h-3.5" />
                    Google Search
                  </label>
                </div>

                {activeDoc.excerpt && (
                  <div className="p-3 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 max-h-36 overflow-y-auto whitespace-pre-wrap">
                    {activeDoc.excerpt}
                  </div>
                )}

                {activeDoc.verification && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                          {activeDoc.verification.score}/100
                        </span>
                        <span
                          className={`font-mono font-semibold ${
                            activeDoc.verification.verdict === 'ready'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : activeDoc.verification.verdict === 'high_risk'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {activeDoc.verification.verdict.toUpperCase()}
                        </span>
                        <span className="text-slate-400 font-mono text-[11px]">
                          {activeDoc.verification.checkedBy} · {formatShortTime(activeDoc.verification.checkedAt)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        {canWrite && activeDoc.status !== 'verified' && activeDoc.verification.verdict !== 'high_risk' && (
                          <button
                            type="button"
                            onClick={() => onUpdateBusinessDoc(activeDoc.id, { status: 'verified' })}
                            className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            {tx(locale, 'Mark verified', 'Oznacz zweryfikowany')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            downloadTextFile(
                              `Weryfikacja_${activeDoc.id}.md`,
                              formatVerificationMarkdown(activeDoc, activeDoc.verification!),
                            )
                          }
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          .md
                        </button>
                        {driveAccessToken && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingMutation({
                                kind: 'upload_report',
                                fileName: `Weryfikacja_${activeDoc.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 42)}.md`,
                                content: formatVerificationMarkdown(activeDoc, activeDoc.verification!),
                                folderId: driveConfig.connectedFolderId,
                                folderLabel: driveConfig.connectedFolderName || 'Mój Dysk',
                                summary: `Zapis raportu weryfikacji biznesplanu "${activeDoc.title}" (${activeDoc.verification!.score}/100) do Google Drive.`,
                              })
                            }
                            className="inline-flex items-center gap-1 font-medium text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Drive
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-slate-700 dark:text-slate-200">{activeDoc.verification.summary}</p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {tx(locale, 'Strengths', 'Mocne strony')}
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                          {activeDoc.verification.strengths.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="space-y-1">
                        <div className="font-semibold text-amber-700 dark:text-amber-400">
                          {tx(locale, 'Gaps & Actions', 'Braki i rekomendacje')}
                        </div>
                        <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                          {activeDoc.verification.gaps.length === 0 ? (
                            <li>{tx(locale, 'None detected.', 'Brak krytycznych braków.')}</li>
                          ) : (
                            activeDoc.verification.gaps.map((g, i) => <li key={i}>{g}</li>)
                          )}
                        </ul>
                      </div>
                    </div>

                    {activeDoc.verification.fullReport && (
                      <div className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 whitespace-pre-wrap text-slate-700 dark:text-slate-200 max-h-96 overflow-y-auto leading-relaxed">
                        {activeDoc.verification.fullReport}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* Quick Ad-hoc Paste Verifier */}
            <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Ad-hoc Business Plan / Link Check', 'Szybka weryfikacja tekstu lub linku z zewnątrz')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={adhocTitle}
                  onChange={(e) => setAdhocTitle(e.target.value)}
                  placeholder={tx(locale, 'Project / plan title', 'Tytuł projektu lub biznesplanu')}
                  className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  type="url"
                  value={adhocUrl}
                  onChange={(e) => setAdhocUrl(e.target.value)}
                  placeholder="https://drive.google.com/... lub link projektu"
                  className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <textarea
                rows={4}
                value={adhocText}
                onChange={(e) => setAdhocText(e.target.value)}
                placeholder={tx(
                  locale,
                  'Paste business plan excerpt, financial assumptions, or Drive document text…',
                  'Wklej treść biznesplanu, założenia finansowe lub opis nowej funkcji platformy cyfrowej MTC…',
                )}
                className="w-full px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRunAdhocVerifier(false)}
                  className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {tx(locale, 'Rule check', 'Szybka ocena reguł')}
                </button>
                <button
                  type="button"
                  disabled={adhocBusy || (!adhocTitle.trim() && !adhocText.trim())}
                  onClick={() => void handleRunAdhocVerifier(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {adhocBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {tx(locale, 'Run MTC BIZPLAN AI', 'Analizuj z MTC BIZPLAN AI')}
                </button>
              </div>
              {adhocResult && (
                <div className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
                  <div className="font-mono font-semibold text-slate-900 dark:text-white">
                    {adhocResult.score}/100 · {adhocResult.verdict.toUpperCase()} ({adhocResult.checkedBy})
                  </div>
                  <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                    {adhocResult.fullReport ?? adhocResult.summary}
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ADD PROJECT LINK / DOCUMENT MODAL */}
      {showAddDoc && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newTitle.trim() || !newUrl.trim()) return;
              const driveId = parseGoogleDriveId(newUrl);
              onAddBusinessDoc({
                title: newTitle.trim(),
                url: newUrl.trim(),
                sourceType: newSourceType,
                driveFileId: driveId ?? undefined,
                entityId: newEntityId,
                appId: newAppId || undefined,
                category: newCategory,
                version: newVersion.trim() || 'v1.0',
                ownerLabel: session.label,
                notes: newNotes.trim(),
                excerpt: newExcerpt.trim(),
                status: 'draft',
              });
              setNewTitle('');
              setNewUrl('');
              setNewNotes('');
              setNewExcerpt('');
              setShowAddDoc(false);
              setTab('links');
              setFeedback(tx(locale, 'Documentation link added.', 'Dodano link dokumentacji do rejestru.'));
            }}
            className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Add Project Link / Business Document', 'Dodaj link projektu / dokument biznesowy')}
              </h2>
              <button type="button" onClick={() => setShowAddDoc(false)} aria-label="Close">
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={tx(locale, 'Document title', 'Tytuł dokumentu / projektu')}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <input
                required
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://drive.google.com/... lub https://..."
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={newSourceType}
                  onChange={(e) => setNewSourceType(e.target.value as BusinessDocSourceType)}
                  className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {(Object.keys(SOURCE_LABELS) as BusinessDocSourceType[]).map((k) => (
                    <option key={k} value={k}>
                      {SOURCE_LABELS[k]}
                    </option>
                  ))}
                </select>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as BusinessDocCategory)}
                  className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {(Object.keys(CATEGORY_LABELS) as BusinessDocCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {locale === 'pl' ? CATEGORY_LABELS[k].pl : CATEGORY_LABELS[k].en}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <select
                  value={newEntityId}
                  onChange={(e) => setNewEntityId(e.target.value as EntityScope)}
                  className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="all">MTC Grupa (All)</option>
                  {entities.map((ent) => (
                    <option key={ent.id} value={ent.id}>
                      {ent.name}
                    </option>
                  ))}
                </select>
                <select
                  value={newAppId}
                  onChange={(e) => setNewAppId(e.target.value)}
                  className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="">{tx(locale, 'Any app', 'Dowolna apka')}</option>
                  {apps.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newVersion}
                  onChange={(e) => setNewVersion(e.target.value)}
                  placeholder="v1.0"
                  className="px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder={tx(locale, 'Short note', 'Krótka notatka')}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <textarea
                rows={4}
                value={newExcerpt}
                onChange={(e) => setNewExcerpt(e.target.value)}
                placeholder={tx(
                  locale,
                  'Key excerpt / assumptions for AI verification…',
                  'Streszczenie / założenia finansowe i prawne do oceny przez agenta weryfikacji…',
                )}
                className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowAddDoc(false)}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800"
              >
                {tx(locale, 'Save link', 'Zapisz w rejestrze')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MANDATORY EXPLICIT CONFIRMATION MODAL FOR ALL GOOGLE DRIVE MUTATIONS */}
      {pendingMutation && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs shadow-xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  pendingMutation.kind === 'trash_file'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-blue-700 dark:text-blue-400'
                }`}
              />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {pendingMutation.kind === 'create_folder'
                    ? tx(locale, 'Confirm creating Google Drive folder', 'Potwierdź utworzenie folderu Google Drive')
                    : pendingMutation.kind === 'upload_report'
                      ? tx(locale, 'Confirm uploading file to Google Drive', 'Potwierdź zapis pliku na Dysku Google')
                      : tx(locale, 'Confirm moving file to trash', 'Potwierdź przeniesienie pliku do kosza')}
                </h2>
                <p className="text-slate-600 dark:text-slate-300">
                  {pendingMutation.kind === 'create_folder'
                    ? `Czy utworzyć folder „${pendingMutation.name}” na Twoim Dysku Google i podłączyć go jako główny folder MTC OS?`
                    : pendingMutation.kind === 'upload_report'
                      ? `Czy zapisać plik „${pendingMutation.fileName}” w folderze „${pendingMutation.folderLabel}” na Dysku Google? ${pendingMutation.summary}`
                      : `Czy przenieść plik „${pendingMutation.item.name}” do kosza na Twoim Dysku Google? (Działa wyłącznie dla plików utworzonych przez aplikację.)`}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={mutationBusy}
                onClick={() => setPendingMutation(null)}
                className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={mutationBusy}
                onClick={() => void executeConfirmedDriveMutation()}
                className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-white font-medium disabled:opacity-50 ${
                  pendingMutation.kind === 'trash_file'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {mutationBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {pendingMutation.kind === 'trash_file'
                  ? tx(locale, 'Move to trash', 'Przenieś do kosza')
                  : tx(locale, 'Confirm & execute', 'Potwierdź i wykonaj')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
