import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  Loader2,
  MessageSquare,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  fetchHostedAppPage,
  runComplianceAutoRemediation,
  submitAiPageEdit,
  type HostedAppPagePayload,
} from '../lib/aiClient';
import { tx } from '../lib/i18n';
import type { Locale, RegisteredApp } from '../types/mtc';

interface AppAiEditorModalProps {
  open: boolean;
  locale: Locale;
  app: RegisteredApp | { id: string; name: string; slug: string; webnodeUrl?: string; endpointUrl?: string } | null;
  apps: RegisteredApp[];
  onClose: () => void;
  onOpenAiChat: () => void;
  onLogAudit: (action: string, reason: string, outcome: 'ALLOW' | 'DENY') => void;
  onNotifyToast: (msg: string) => void;
}

function appToSlug(app: { id: string; name: string; slug?: string }): string {
  if (app.slug) return app.slug;
  return (app.id || app.name)
    .toLowerCase()
    .replace(/^app-/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function AppAiEditorModal({
  open,
  locale,
  app,
  apps,
  onClose,
  onOpenAiChat,
  onLogAudit,
  onNotifyToast,
}: AppAiEditorModalProps) {
  const [pageData, setPageData] = useState<HostedAppPagePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [targetFile, setTargetFile] = useState<'SITE_PAGE.html' | 'REGULAMIN.md' | 'README.md'>('SITE_PAGE.html');
  const [instruction, setInstruction] = useState('');
  const [directContent, setDirectContent] = useState('');
  const [editMode, setEditMode] = useState<'ai_prompt' | 'source' | 'preview'>('ai_prompt');
  const [autoGitCommit, setAutoGitCommit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const slug = app ? appToSlug(app) : '';

  const loadPage = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setFeedback(null);
    try {
      const data = await fetchHostedAppPage(slug);
      setPageData(data);
      setDirectContent(
        targetFile === 'SITE_PAGE.html'
          ? data.siteHtml
          : targetFile === 'REGULAMIN.md'
            ? data.regulaminMd
            : data.readmeMd,
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Nie udało się pobrać strony.');
    } finally {
      setLoading(false);
    }
  }, [slug, targetFile]);

  useEffect(() => {
    if (open && slug) {
      void loadPage();
    }
  }, [open, slug, loadPage]);

  useEffect(() => {
    if (!pageData) return;
    setDirectContent(
      targetFile === 'SITE_PAGE.html'
        ? pageData.siteHtml
        : targetFile === 'REGULAMIN.md'
          ? pageData.regulaminMd
          : pageData.readmeMd,
    );
  }, [targetFile, pageData]);

  if (!open || !app) return null;

  const appDescriptors = apps.map((a) => ({
    id: a.id,
    name: a.name,
    source: a.source,
    entityId: a.entityId,
    status: a.status,
    endpointUrl: a.endpointUrl,
    webhookUrl: a.webhookUrl,
    webnodeUrl: a.webnodeUrl,
    linkedModules: a.linkedModules,
    version: a.version,
    descriptionPl: a.descriptionPl,
    descriptionEn: a.descriptionEn,
  }));

  const handleApplyAiChange = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await submitAiPageEdit({
        slug,
        instruction:
          instruction.trim() ||
          `Aktualizacja strony ${app.name} przez Edytor AI (zgodność RODO, EU AI Act Art. 50, gotowe pod GitHub).`,
        targetFile,
        directContent: editMode === 'source' ? directContent : undefined,
        autoGitCommit,
        apps: appDescriptors,
      });
      setFeedback(`${res.appliedSummary} ${res.gitActionSummary}`);
      setInstruction('');
      onLogAudit(
        `AI Site Editor updated ${res.folderPath}/${res.targetFile}`,
        res.gitActionSummary,
        'ALLOW',
      );
      onNotifyToast(
        tx(
          locale,
          `Updated ${res.slug}/${res.targetFile} for GitHub hosting`,
          `Zaktualizowano ${res.slug}/${res.targetFile} (gotowe pod GitHub)`,
        ),
      );
      await loadPage();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Błąd edycji AI.');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickAutoFix = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await runComplianceAutoRemediation({
        appIds: [app.id],
        alertCode: 'AUTO-SITE-REPAIR',
        alertTitle: `Pełna naprawa zgodności strony ${app.name}`,
        autoGitCommit,
        apps: appDescriptors,
      });
      const r = res.results[0];
      setFeedback(
        `Naprawiono: ${r?.scoreBefore ?? 0}% → ${r?.scoreAfter ?? 100}% (${r?.fixedItems.join('; ') ?? 'OK'}). ${res.gitActionSummary}`,
      );
      onLogAudit(
        `Auto-remediated ${app.name} hosted site`,
        `${r?.scoreBefore ?? 0}% -> ${r?.scoreAfter ?? 100}%`,
        'ALLOW',
      );
      onNotifyToast(
        tx(locale, `Compliance auto-fixed for ${app.name}`, `Automatycznie naprawiono regulacje: ${app.name}`),
      );
      await loadPage();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Błąd auto-naprawy.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[90vh] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-700 shrink-0" />
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {tx(locale, 'AI Hosted Page Editor', 'Edytor AI Strony (GitHub Hosting)')} — {app.name}
              </h2>
              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                apps/{slug}/
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
              <span>{tx(locale, 'Co-created with AI · EU AI Act Art. 50', 'Stworzono z AI · EU AI Act Art. 50')}</span>
              {app.webnodeUrl && (
                <>
                  <span>·</span>
                  <a
                    href={app.webnodeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    <Globe className="w-3 h-3" /> {app.webnodeUrl} <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAiChat();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {tx(locale, 'AI Chat', 'Czat AI')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          {/* Target File + Mode Selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['SITE_PAGE.html', 'REGULAMIN.md', 'README.md'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setTargetFile(f)}
                  className={`px-3 py-1.5 rounded-md border font-mono text-[11px] ${
                    targetFile === f
                      ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 font-semibold'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {([
                ['ai_prompt', tx(locale, 'AI Prompt', 'Polecenie AI')],
                ['source', tx(locale, 'Edit Source', 'Kod pliku')],
                ['preview', tx(locale, 'Live Preview', 'Podgląd strony')],
              ] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setEditMode(m)}
                  className={`px-2.5 py-1.5 rounded-md border text-[11px] ${
                    editMode === m
                      ? 'bg-blue-700 text-white border-blue-700 font-semibold'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {feedback && (
            <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{feedback}</span>
            </div>
          )}

          {loading ? (
            <div className="p-10 text-center text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              {tx(locale, 'Loading hosted files…', 'Ładowanie plików strony…')}
            </div>
          ) : editMode === 'ai_prompt' ? (
            <div className="space-y-3">
              <label className="block space-y-1.5">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {tx(
                    locale,
                    'Describe what the AI Editor should update on this GitHub-hosted page:',
                    'Opisz co Edytor AI ma zmienić na stronie hostowanej w GitHub:',
                  )}
                </span>
                <textarea
                  rows={4}
                  value={instruction}
                  onChange={(e) => setInstruction(e.target.value)}
                  placeholder="Np. Dodaj komunikat o pełnej anonimowości społeczności, zaktualizuj kontakt DilloCrocodillo (NDG) lub dopisz nową sekcję oferty..."
                  className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </label>

              <div className="flex flex-wrap gap-1.5">
                {[
                  'Dodaj sekcję pełnej anonimowości użytkowników i ochrony przed bezprawną inwigilacją.',
                  'Zaktualizuj stopkę EU AI Act Art. 50 oraz odnośnik do REGULAMIN.md.',
                  'Dodaj notę o podmiocie indywidualnym (NDG, art. 5 Prawa przedsiębiorców).',
                ].map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => setInstruction(tpl)}
                    className="px-2.5 py-1 text-[11px] rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                  >
                    + {tpl}
                  </button>
                ))}
              </div>
            </div>
          ) : editMode === 'source' ? (
            <textarea
              rows={14}
              value={directContent}
              onChange={(e) => setDirectContent(e.target.value)}
              className="w-full p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-950 text-emerald-200 font-mono text-[11px] leading-relaxed"
            />
          ) : (
            <iframe
              title={`Preview ${app.name}`}
              sandbox=""
              srcDoc={pageData?.siteHtml || ''}
              className="w-full h-[380px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white"
            />
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-3 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={autoGitCommit}
              onChange={(e) => setAutoGitCommit(e.target.checked)}
              className="accent-blue-700"
            />
            <GitBranch className="w-3.5 h-3.5 text-slate-500" />
            <span>{tx(locale, 'Auto-commit to Git repo (ready for GitHub push)', 'Auto-commit do Git (gotowe do push na GitHub)')}</span>
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleQuickAutoFix()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 font-semibold hover:bg-emerald-100 disabled:opacity-50"
            >
              <Wrench className="w-3.5 h-3.5" />
              {tx(locale, 'Auto-Fix Regulations', 'Napraw regulacje AI')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleApplyAiChange()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-blue-700 text-white font-semibold hover:bg-blue-800 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              {tx(locale, 'Apply AI Change to Hosted Site', 'Zastosuj zmianę na stronie')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
