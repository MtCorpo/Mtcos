import crypto from 'crypto';
import fs from 'fs';
import { geocodeLocation } from '../jobs/geocoder.js';
import { onDemandJobService } from '../jobs/onDemandJobService.js';

export type SocialChannelPlatform =
  | 'facebook_profile'
  | 'facebook_master_group'
  | 'facebook_group'
  | 'instagram';

export type SocialChannelOrigin =
  | 'system_hub'
  | 'foreign_agencies_tab'
  | 'pup_office_tab'
  | 'user_submitted';

export type SocialTargetAppTab = 'foreign_agencies' | 'pup_offices' | 'user_postings' | 'all';

export type SocialQueueStatus =
  | 'queued'
  | 'dispatched_webhook'
  | 'ready_manual_copy'
  | 'published'
  | 'skipped';

export interface SocialChannelRecord {
  id: string;
  platform: SocialChannelPlatform;
  origin: SocialChannelOrigin;
  name: string;
  handleOrSlug: string;
  url: string;
  countryScope: 'PL' | 'NL' | 'DE' | 'BE' | 'NO' | 'EU' | 'GLOBAL';
  targetAppTab: SocialTargetAppTab;
  bidirectionalSync: boolean;
  autoPublishDaily: boolean;
  dailyTimeSlot: string;
  dailyQuota: number;
  status: 'awaiting_link' | 'linked_ready' | 'auto_active' | 'paused';
  lastPublishedAt: string | null;
  notes: string;
  updatedAt: string;
}

export interface SocialQueueItemRecord {
  id: string;
  direction: 'outbound_publish' | 'inbound_import';
  sourcePostingId: string;
  targetChannelId: string;
  targetPlatform: SocialChannelPlatform;
  targetTab: SocialTargetAppTab;
  headline: string;
  captionText: string;
  targetUrl: string;
  scheduledDateKey: string;
  scheduledTime: string;
  status: SocialQueueStatus;
  deliveryNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface InboundFbImportedJob {
  id: string;
  sourceChannelId: string;
  sourceGroupName: string;
  targetTab: SocialTargetAppTab;
  category: 'dam_prace' | 'szukam_pracy' | 'zlecenie_pracy' | 'foreign_market' | 'pup_office';
  title: string;
  trade: string;
  description: string;
  city: string;
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
  lat: number;
  lon: number;
  rateLabel: string;
  currency: 'PLN' | 'EUR' | 'NOK';
  sourceUrl: string;
  contentHash: string;
  importedAt: string;
}

interface PersistedSocialStore {
  channels: SocialChannelRecord[];
  queue: SocialQueueItemRecord[];
  inboundImports: InboundFbImportedJob[];
  lastDailyRunAt: string | null;
}

const SOCIAL_STORE_PATH = '/tmp/mtcwork-social-automation.json';

const INITIAL_SOCIAL_CHANNELS: SocialChannelRecord[] = [
  {
    id: 'soc-fb-profile-main',
    platform: 'facebook_profile',
    origin: 'system_hub',
    name: 'Profil Główny Facebook — MTC Work System',
    handleOrSlug: 'mtcwork.profile',
    url: '',
    countryScope: 'GLOBAL',
    targetAppTab: 'all',
    bidirectionalSync: false,
    autoPublishDaily: true,
    dailyTimeSlot: '08:00',
    dailyQuota: 6,
    status: 'awaiting_link',
    lastPublishedAt: null,
    notes: 'Główny profil FB systemu mtcwork.ai.studio — wklej link po przesłaniu.',
    updatedAt: '2026-12-10T08:00:00Z',
  },
  {
    id: 'soc-fb-master-group',
    platform: 'facebook_master_group',
    origin: 'system_hub',
    name: 'Główna Grupa Facebook — Praca Polska & Zagranica (Hub)',
    handleOrSlug: 'mtcwork.hub.group',
    url: '',
    countryScope: 'EU',
    targetAppTab: 'all',
    bidirectionalSync: true,
    autoPublishDaily: true,
    dailyTimeSlot: '08:30',
    dailyQuota: 12,
    status: 'awaiting_link',
    lastPublishedAt: null,
    notes: 'Grupa centralna spięta z grupami agencji zagranicznych oraz krajowych urzędów pracy (PUP).',
    updatedAt: '2026-12-10T08:00:00Z',
  },
  {
    id: 'soc-ig-main',
    platform: 'instagram',
    origin: 'system_hub',
    name: 'Profil Instagram — @mtcwork.ai.studio',
    handleOrSlug: '@mtcwork.ai.studio',
    url: '',
    countryScope: 'GLOBAL',
    targetAppTab: 'all',
    bidirectionalSync: false,
    autoPublishDaily: true,
    dailyTimeSlot: '12:30',
    dailyQuota: 4,
    status: 'awaiting_link',
    lastPublishedAt: null,
    notes: 'Codzienne podsumowania ofert pracy PL/EU i kart szybkiej aplikacji.',
    updatedAt: '2026-12-10T08:00:00Z',
  },
  {
    id: 'soc-fb-grp-foreign-eu',
    platform: 'facebook_group',
    origin: 'foreign_agencies_tab',
    name: 'Grupy FB · Praca Zagranica (NL / DE / BE / NO — Agencje)',
    handleOrSlug: 'fb.groups/praca-zagranica-eu',
    url: '',
    countryScope: 'EU',
    targetAppTab: 'foreign_agencies',
    bidirectionalSync: true,
    autoPublishDaily: true,
    dailyTimeSlot: '09:30',
    dailyQuota: 8,
    status: 'awaiting_link',
    lastPublishedAt: null,
    notes: 'Wymiana dwukierunkowa między zakładką Agencje Zagraniczne a grupami FB NL/DE/BE/NO.',
    updatedAt: '2026-12-10T08:00:00Z',
  },
  {
    id: 'soc-fb-grp-pup-pl',
    platform: 'facebook_group',
    origin: 'pup_office_tab',
    name: 'Grupy FB · Oferty Pracy Urzędy Pracy (PUP / CBOP Polska)',
    handleOrSlug: 'fb.groups/pup-cbop-polska',
    url: '',
    countryScope: 'PL',
    targetAppTab: 'pup_offices',
    bidirectionalSync: true,
    autoPublishDaily: true,
    dailyTimeSlot: '10:30',
    dailyQuota: 8,
    status: 'awaiting_link',
    lastPublishedAt: null,
    notes: 'Synchronizacja ogłoszeń z krajowych urzędów pracy (PUP/CBOP) do zakładki i grup FB.',
    updatedAt: '2026-12-10T08:00:00Z',
  },
  {
    id: 'soc-fb-grp-user-community',
    platform: 'facebook_group',
    origin: 'user_submitted',
    name: 'Grupa Społeczności Użytkowników · Dam / Szukam Pracy',
    handleOrSlug: 'fb.groups/mtcwork-ogloszenia-uzytkownikow',
    url: '',
    countryScope: 'PL',
    targetAppTab: 'user_postings',
    bidirectionalSync: true,
    autoPublishDaily: true,
    dailyTimeSlot: '17:00',
    dailyQuota: 10,
    status: 'awaiting_link',
    lastPublishedAt: null,
    notes: 'Grupy FB dodawane samodzielnie przez użytkowników — automatyczny cross-posting w obie strony.',
    updatedAt: '2026-12-10T08:00:00Z',
  },
];

export interface CandidatePostingForSocial {
  id: string;
  title: string;
  city: string;
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO' | 'AT';
  rateLabel: string;
  targetTab: SocialTargetAppTab;
  sourceUrl?: string;
  requiresKraz?: boolean;
}

class DailySocialAutomationService {
  private channels: SocialChannelRecord[];
  private queue: SocialQueueItemRecord[];
  private inboundImports: InboundFbImportedJob[];
  private lastDailyRunAt: string | null;

  constructor() {
    this.channels = INITIAL_SOCIAL_CHANNELS.map((c) => ({ ...c }));
    this.queue = [];
    this.inboundImports = [];
    this.lastDailyRunAt = null;
    this.loadStore();
  }

  private loadStore() {
    try {
      if (!fs.existsSync(SOCIAL_STORE_PATH)) return;
      const raw = fs.readFileSync(SOCIAL_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedSocialStore>;
      if (Array.isArray(parsed.channels) && parsed.channels.length > 0) {
        this.channels = parsed.channels;
      }
      if (Array.isArray(parsed.queue)) {
        this.queue = parsed.queue.slice(0, 120);
      }
      if (Array.isArray(parsed.inboundImports)) {
        this.inboundImports = parsed.inboundImports.slice(0, 100);
      }
      if (typeof parsed.lastDailyRunAt === 'string') {
        this.lastDailyRunAt = parsed.lastDailyRunAt;
      }
    } catch {
      // Ignore corrupt cache safely
    }
  }

  private saveStore() {
    try {
      const payload: PersistedSocialStore = {
        channels: this.channels,
        queue: this.queue.slice(0, 120),
        inboundImports: this.inboundImports.slice(0, 100),
        lastDailyRunAt: this.lastDailyRunAt,
      };
      fs.writeFileSync(SOCIAL_STORE_PATH, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Ignore disk error cleanly
    }
  }

  getSystemConfig() {
    const webhookConfigured = Boolean(process.env.MTC_SOCIAL_WEBHOOK_URL?.trim());
    const metaGraphTokenConfigured = Boolean(process.env.MTC_META_PAGE_ACCESS_TOKEN?.trim());
    return {
      smsPremiumEnabled: false,
      smsPremiumNotePl: 'System SMS Premium jest tymczasowo wyłączony (aktywny pozostaje BLIK 5/10/20 PLN).',
      blikEnabled: true,
      databaseProvider: 'firestore',
      databaseId: 'ai-studio-mtcos-48393588-8be4-4cb1-a9e7-52b60653177d',
      firestoreCollections: [
        'mtcWorkAccounts',
        'mtcWorkDonations',
        'mtcWorkJobPostings',
        'mtcWorkSocialChannels',
        'mtcWorkSocialQueue',
      ],
      webhookConfigured,
      metaGraphTokenConfigured,
    };
  }

  getAppAnalysisReport() {
    const cfg = this.getSystemConfig();
    const linkedChannels = this.channels.filter((c) => Boolean(c.url.trim())).length;
    const autoActiveChannels = this.channels.filter((c) => c.autoPublishDaily).length;
    const tiles = onDemandJobService.getTilesMetadata();
    const pupTiles = tiles.filter((t) => t.sourceType === 'pup_cbop_sync');
    const foreignTiles = tiles.filter((t) => t.sourceType === 'foreign_agencies_sync');

    return {
      appId: 'app-mtcwork-ai-studio',
      appName: 'mtcwork.ai.studio',
      analyzedAt: new Date().toISOString(),
      paymentStatus: {
        blik51020: 'active_demo_ledger',
        smsPremium51020: 'paused_disabled',
      },
      databaseStatus: {
        provider: 'Cloud Firestore',
        databaseId: cfg.databaseId,
        collectionsCount: cfg.firestoreCollections.length,
        collections: cfg.firestoreCollections,
      },
      jobFeedsStatus: {
        policy: 'ON_DEMAND_ONLY',
        pupTilesCount: pupTiles.length,
        pupConnector: 'LIVE EURES PL / CBOP (fallback offline-safe)',
        foreignTilesCount: foreignTiles.length,
        foreignCountries: ['NL', 'DE', 'BE', 'NO'],
        foreignConnector: 'LIVE EURES EU + Arbeitnow DE (fallback offline-safe)',
        cachedOffersTotal: tiles.reduce((acc, t) => acc + t.cachedCount, 0),
      },
      socialAutomationStatus: {
        totalChannels: this.channels.length,
        linkedUrlsCount: linkedChannels,
        awaitingLinkCount: this.channels.length - linkedChannels,
        autoDailyEnabledCount: autoActiveChannels,
        queuedPostsCount: this.queue.length,
        inboundFbImportsCount: this.inboundImports.length,
        lastDailyRunAt: this.lastDailyRunAt,
        deliveryTransport: cfg.metaGraphTokenConfigured
          ? 'meta_graph_api'
          : cfg.webhookConfigured
            ? 'external_webhook'
            : 'ready_manual_copy_and_open_group',
      },
      complianceChecklist: [
        {
          id: 'cmp-sms',
          label: 'SMS Premium wyłączony tymczasowo · aktywny wyłącznie BLIK 5/10/20 PLN',
          state: 'ok',
        },
        {
          id: 'cmp-kraz',
          label: 'Blokada KRAZ dla agencji zagranicznych przed wdrożeniem LIVE (informacyjnie/DEMO)',
          state: 'enforced',
        },
        {
          id: 'cmp-social-links',
          label:
            linkedChannels >= 3
              ? `Podpięto ${linkedChannels} kanałów FB / IG`
              : `Oczekuje na wklejenie linków FB Profil / Główna Grupa / IG (${linkedChannels}/${this.channels.length} podpiętych)`,
          state: linkedChannels >= 3 ? 'ok' : 'awaiting_user_links',
        },
      ],
    };
  }

  getChannels(): SocialChannelRecord[] {
    return this.channels;
  }

  getQueue(): SocialQueueItemRecord[] {
    return this.queue;
  }

  getInboundImports(): InboundFbImportedJob[] {
    return this.inboundImports;
  }

  upsertChannel(input: {
    id?: string;
    platform: SocialChannelPlatform;
    origin: SocialChannelOrigin;
    name: string;
    handleOrSlug?: string;
    url?: string;
    countryScope?: 'PL' | 'NL' | 'DE' | 'BE' | 'NO' | 'EU' | 'GLOBAL';
    targetAppTab?: SocialTargetAppTab;
    bidirectionalSync?: boolean;
    autoPublishDaily?: boolean;
    dailyTimeSlot?: string;
    dailyQuota?: number;
    notes?: string;
  }): SocialChannelRecord {
    const nowIso = new Date().toISOString();
    const cleanUrl = (input.url ?? '').trim().slice(0, 400);
    const hasUrl = /^https?:\/\//i.test(cleanUrl);
    const existing = input.id ? this.channels.find((c) => c.id === input.id) : undefined;

    if (existing) {
      const updated: SocialChannelRecord = {
        ...existing,
        platform: input.platform ?? existing.platform,
        origin: input.origin ?? existing.origin,
        name: (input.name || existing.name).trim().slice(0, 140),
        handleOrSlug: (input.handleOrSlug ?? existing.handleOrSlug).trim().slice(0, 120),
        url: cleanUrl,
        countryScope: input.countryScope ?? existing.countryScope,
        targetAppTab: input.targetAppTab ?? existing.targetAppTab,
        bidirectionalSync:
          typeof input.bidirectionalSync === 'boolean'
            ? input.bidirectionalSync
            : existing.bidirectionalSync,
        autoPublishDaily:
          typeof input.autoPublishDaily === 'boolean'
            ? input.autoPublishDaily
            : existing.autoPublishDaily,
        dailyTimeSlot: (input.dailyTimeSlot ?? existing.dailyTimeSlot).slice(0, 16),
        dailyQuota: Math.min(50, Math.max(1, Number(input.dailyQuota ?? existing.dailyQuota) || 5)),
        status: !hasUrl
          ? 'awaiting_link'
          : (input.autoPublishDaily ?? existing.autoPublishDaily)
            ? 'auto_active'
            : 'linked_ready',
        notes: (input.notes ?? existing.notes).trim().slice(0, 400),
        updatedAt: nowIso,
      };
      this.channels = this.channels.map((c) => (c.id === updated.id ? updated : c));
      this.saveStore();
      return updated;
    }

    const created: SocialChannelRecord = {
      id: `soc-usr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      platform: input.platform,
      origin: input.origin,
      name: input.name.trim().slice(0, 140),
      handleOrSlug: (input.handleOrSlug || input.name).trim().slice(0, 120),
      url: cleanUrl,
      countryScope: input.countryScope ?? 'EU',
      targetAppTab: input.targetAppTab ?? 'user_postings',
      bidirectionalSync: input.bidirectionalSync ?? true,
      autoPublishDaily: input.autoPublishDaily ?? true,
      dailyTimeSlot: (input.dailyTimeSlot || '11:00').slice(0, 16),
      dailyQuota: Math.min(50, Math.max(1, Number(input.dailyQuota) || 6)),
      status: hasUrl ? 'auto_active' : 'awaiting_link',
      lastPublishedAt: null,
      notes: (input.notes || 'Kanał dodany ręcznie w hubie mtcwork.ai.studio').trim().slice(0, 400),
      updatedAt: nowIso,
    };

    this.channels = [created, ...this.channels];
    this.saveStore();
    return created;
  }

  patchChannel(
    id: string,
    patch: Partial<
      Pick<
        SocialChannelRecord,
        | 'url'
        | 'name'
        | 'handleOrSlug'
        | 'autoPublishDaily'
        | 'bidirectionalSync'
        | 'dailyTimeSlot'
        | 'dailyQuota'
        | 'status'
        | 'notes'
      >
    >,
  ): SocialChannelRecord | null {
    const target = this.channels.find((c) => c.id === id);
    if (!target) return null;
    const cleanUrl = typeof patch.url === 'string' ? patch.url.trim().slice(0, 400) : target.url;
    const hasUrl = /^https?:\/\//i.test(cleanUrl);
    const nextAuto =
      typeof patch.autoPublishDaily === 'boolean' ? patch.autoPublishDaily : target.autoPublishDaily;

    const updated: SocialChannelRecord = {
      ...target,
      name: typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim().slice(0, 140) : target.name,
      handleOrSlug:
        typeof patch.handleOrSlug === 'string' && patch.handleOrSlug.trim()
          ? patch.handleOrSlug.trim().slice(0, 120)
          : target.handleOrSlug,
      url: cleanUrl,
      autoPublishDaily: nextAuto,
      bidirectionalSync:
        typeof patch.bidirectionalSync === 'boolean'
          ? patch.bidirectionalSync
          : target.bidirectionalSync,
      dailyTimeSlot:
        typeof patch.dailyTimeSlot === 'string' && patch.dailyTimeSlot.trim()
          ? patch.dailyTimeSlot.trim().slice(0, 16)
          : target.dailyTimeSlot,
      dailyQuota:
        typeof patch.dailyQuota === 'number'
          ? Math.min(50, Math.max(1, Math.round(patch.dailyQuota)))
          : target.dailyQuota,
      status: patch.status
        ? patch.status
        : !hasUrl
          ? 'awaiting_link'
          : nextAuto
            ? 'auto_active'
            : 'linked_ready',
      notes: typeof patch.notes === 'string' ? patch.notes.trim().slice(0, 400) : target.notes,
      updatedAt: new Date().toISOString(),
    };

    this.channels = this.channels.map((c) => (c.id === id ? updated : c));
    this.saveStore();
    return updated;
  }

  private formatSocialCaption(
    post: CandidatePostingForSocial,
    channel: SocialChannelRecord,
  ): string {
    const tabLabel =
      post.targetTab === 'foreign_agencies'
        ? 'AGENCJA ZAGRANICZNA / EU'
        : post.targetTab === 'pup_offices'
          ? 'URZĄD PRACY (PUP / CBOP)'
          : 'OGŁOSZENIE UŻYTKOWNIKA (MTC WORK)';
    const utmUrl = post.sourceUrl
      ? `${post.sourceUrl}${post.sourceUrl.includes('?') ? '&' : '?'}utm_source=${channel.platform}&utm_medium=daily_auto`
      : `https://mtcwork.ai.studio/?utm_source=${channel.platform}&tab=${post.targetTab}`;
    const krazNote = post.requiresKraz
      ? '\n[Informacja prawna: publikacja w bazie MTC Work · oferty agencji EU wymagają weryfikacji KRAZ przy zawarciu umowy]'
      : '';
    const igLine =
      channel.platform === 'instagram'
        ? '\nLink w bio / Karta szybkiego podglądu: mtcwork.ai.studio'
        : '';

    return [
      `[${tabLabel}] ${post.title}`,
      `Lokalizacja: ${post.city} (${post.country}) · Stawka: ${post.rateLabel}`,
      `Kanał: ${channel.name}`,
      `Szczegóły / Aplikuj: ${utmUrl}${krazNote}${igLine}`,
      `#MTCWork #Praca${post.country} #OfertyPracy #${post.targetTab === 'pup_offices' ? 'UrządPracy' : 'PracaZagranica'}`,
    ]
      .join('\n')
      .slice(0, 2200);
  }

  private async dispatchItemIfConfigured(
    item: SocialQueueItemRecord,
    channel: SocialChannelRecord,
  ): Promise<{ status: SocialQueueStatus; deliveryNote: string }> {
    const webhookUrl = process.env.MTC_SOCIAL_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'mtcwork.social.daily_publish',
            channel,
            item,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
          return {
            status: 'dispatched_webhook',
            deliveryNote: `Wysłano automatycznie przez webhook (${res.status}) do ${channel.name}.`,
          };
        }
      } catch {
        // Fallback to manual copy queue safely
      }
    }

    const metaToken = process.env.MTC_META_PAGE_ACCESS_TOKEN?.trim();
    if (metaToken && channel.platform !== 'instagram' && channel.url) {
      const targetIdMatch = channel.url.match(/(?:groups|pages)\/([^/?#]+)/i);
      const nodeId = targetIdMatch?.[1];
      if (nodeId) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 3500);
          const graphRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(nodeId)}/feed`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                message: item.captionText,
                link: item.targetUrl || undefined,
                access_token: metaToken,
              }),
              signal: controller.signal,
            },
          );
          clearTimeout(timer);
          if (graphRes.ok) {
            return {
              status: 'published',
              deliveryNote: `Opublikowano przez Meta Graph API (node ${nodeId}).`,
            };
          }
        } catch {
          // Fallback safely to manual copy mode
        }
      }
    }

    return {
      status: 'ready_manual_copy',
      deliveryNote: channel.url
        ? `Post wygenerowany i gotowy do publikacji 1-klik w ${channel.name} (brak tokenu Meta Graph API / webhooka w env).`
        : `Post przygotowany w kolejce dziennej — wklej link docelowy dla "${channel.name}", aby aktywować otwieranie/webhook.`,
    };
  }

  async runDailyAutomationCycle(input?: {
    candidatePostings?: CandidatePostingForSocial[];
    includeLivePupAndForeign?: boolean;
  }) {
    const now = new Date();
    const nowIso = now.toISOString();
    const dateKey = nowIso.slice(0, 10);

    const candidates: CandidatePostingForSocial[] = Array.isArray(input?.candidatePostings)
      ? [...input.candidatePostings]
      : [];

    // Pull on-demand active offers for daily cycle if requested or pool is sparse
    if (input?.includeLivePupAndForeign !== false && candidates.length < 6) {
      const seedTiles = ['tile-pup-dolnoslaskie', 'tile-agency-nl-limburg'];
      for (const tileId of seedTiles) {
        try {
          const synced = await onDemandJobService.onTileClick(tileId, {
            triggerType: 'tile_click',
          });
          if (synced?.offers?.length) {
            for (const o of synced.offers.slice(0, 2)) {
              candidates.push({
                id: o.id,
                title: o.title,
                city: o.city,
                country: o.country,
                rateLabel:
                  o.salaryMin !== null
                    ? `${o.salaryMin}${o.salaryMax ? `–${o.salaryMax}` : ''} ${o.currency}`
                    : `${o.contractType} · ${o.country}`,
                targetTab:
                  o.sourceType === 'foreign_agencies_sync' ? 'foreign_agencies' : 'pup_offices',
                sourceUrl: o.sourceUrl,
                requiresKraz: o.sourceType === 'foreign_agencies_sync',
              });
            }
          }
        } catch {
          // Non-fatal
        }
      }
    }

    for (const imp of this.inboundImports.slice(0, 2)) {
      candidates.push({
        id: imp.id,
        title: imp.title,
        city: imp.city,
        country: imp.country,
        rateLabel: imp.rateLabel,
        targetTab: imp.targetTab,
        sourceUrl: imp.sourceUrl,
        requiresKraz: imp.targetTab === 'foreign_agencies',
      });
    }

    const activeChannels = this.channels.filter(
      (c) => c.autoPublishDaily && c.status !== 'paused',
    );
    const createdItems: SocialQueueItemRecord[] = [];
    const existingKeys = new Set(
      this.queue.map((q) => `${q.scheduledDateKey}:${q.targetChannelId}:${q.sourcePostingId}`),
    );

    for (const channel of activeChannels) {
      const matchingPosts = candidates
        .filter((p) => channel.targetAppTab === 'all' || p.targetTab === channel.targetAppTab)
        .slice(0, Math.min(3, channel.dailyQuota));

      for (const post of matchingPosts) {
        const dedupeKey = `${dateKey}:${channel.id}:${post.id}`;
        if (existingKeys.has(dedupeKey)) continue;
        existingKeys.add(dedupeKey);

        const captionText = this.formatSocialCaption(post, channel);
        const draftItem: SocialQueueItemRecord = {
          id: `sq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          direction: 'outbound_publish',
          sourcePostingId: post.id,
          targetChannelId: channel.id,
          targetPlatform: channel.platform,
          targetTab: post.targetTab,
          headline: `${post.title.slice(0, 120)} · ${post.city}`,
          captionText,
          targetUrl: channel.url || post.sourceUrl || 'https://mtcwork.ai.studio',
          scheduledDateKey: dateKey,
          scheduledTime: channel.dailyTimeSlot,
          status: 'queued',
          deliveryNote: '',
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        const dispatch = await this.dispatchItemIfConfigured(draftItem, channel);
        draftItem.status = dispatch.status;
        draftItem.deliveryNote = dispatch.deliveryNote;
        createdItems.push(draftItem);
      }

      if (matchingPosts.length > 0) {
        channel.lastPublishedAt = nowIso;
        channel.updatedAt = nowIso;
      }
    }

    this.queue = [...createdItems, ...this.queue].slice(0, 120);
    this.lastDailyRunAt = nowIso;
    this.saveStore();

    return {
      executedAt: nowIso,
      dateKey,
      channelsProcessed: activeChannels.length,
      createdCount: createdItems.length,
      items: createdItems,
      queueTotal: this.queue.length,
    };
  }

  importInboundFromFbGroup(input: {
    sourceChannelId?: string;
    sourceGroupName: string;
    targetTab: SocialTargetAppTab;
    category?: 'dam_prace' | 'szukam_pracy' | 'zlecenie_pracy' | 'foreign_market' | 'pup_office';
    title: string;
    trade?: string;
    description: string;
    city: string;
    country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
    rateLabel: string;
    currency?: 'PLN' | 'EUR' | 'NOK';
    sourceUrl?: string;
    queueCrossPostToMasterGroup?: boolean;
  }): { imported: InboundFbImportedJob; deduplicated: boolean; queuedCrossPosts: SocialQueueItemRecord[] } {
    const nowIso = new Date().toISOString();
    const contentHash = crypto
      .createHash('sha256')
      .update(
        `${input.targetTab}|${input.title.trim().toLowerCase()}|${input.city.trim().toLowerCase()}|${input.rateLabel.trim()}`,
      )
      .digest('hex');

    const duplicate = this.inboundImports.find((item) => item.contentHash === contentHash);
    if (duplicate) {
      return { imported: duplicate, deduplicated: true, queuedCrossPosts: [] };
    }

    const geo = geocodeLocation(input.city, undefined, input.country);
    const currency =
      input.currency ?? (input.country === 'PL' ? 'PLN' : input.country === 'NO' ? 'NOK' : 'EUR');
    const resolvedCategory =
      input.category ??
      (input.targetTab === 'foreign_agencies'
        ? 'foreign_market'
        : input.targetTab === 'pup_offices'
          ? 'pup_office'
          : 'dam_prace');

    const imported: InboundFbImportedJob = {
      id: `fbimp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      sourceChannelId: input.sourceChannelId || 'soc-fb-grp-user-community',
      sourceGroupName: input.sourceGroupName.trim().slice(0, 140),
      targetTab: input.targetTab,
      category: resolvedCategory,
      title: input.title.trim().slice(0, 220),
      trade: (input.trade || 'Ogłoszenie z grupy FB').trim().slice(0, 120),
      description: input.description.trim().slice(0, 1800),
      city: input.city.trim().slice(0, 100),
      country: input.country,
      lat: geo.lat,
      lon: geo.lon,
      rateLabel: input.rateLabel.trim().slice(0, 80),
      currency,
      sourceUrl: (input.sourceUrl || '').trim().slice(0, 380),
      contentHash,
      importedAt: nowIso,
    };

    this.inboundImports = [imported, ...this.inboundImports].slice(0, 100);

    const queuedCrossPosts: SocialQueueItemRecord[] = [];
    if (input.queueCrossPostToMasterGroup !== false) {
      const hubTargets = this.channels.filter(
        (c) => c.platform === 'facebook_master_group' || c.platform === 'facebook_profile',
      );
      for (const ch of hubTargets) {
        const qItem: SocialQueueItemRecord = {
          id: `sq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          direction: 'inbound_import',
          sourcePostingId: imported.id,
          targetChannelId: ch.id,
          targetPlatform: ch.platform,
          targetTab: imported.targetTab,
          headline: `[Import FB -> ${imported.targetTab}] ${imported.title}`,
          captionText: this.formatSocialCaption(
            {
              id: imported.id,
              title: imported.title,
              city: imported.city,
              country: imported.country,
              rateLabel: imported.rateLabel,
              targetTab: imported.targetTab,
              sourceUrl: imported.sourceUrl,
              requiresKraz: imported.targetTab === 'foreign_agencies',
            },
            ch,
          ),
          targetUrl: ch.url || imported.sourceUrl || 'https://mtcwork.ai.studio',
          scheduledDateKey: nowIso.slice(0, 10),
          scheduledTime: ch.dailyTimeSlot,
          status: 'ready_manual_copy',
          deliveryNote: `Zaimportowano z grupy "${imported.sourceGroupName}" do zakładki ${imported.targetTab} i dodano do kolejki Hub.`,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        queuedCrossPosts.push(qItem);
      }
      this.queue = [...queuedCrossPosts, ...this.queue].slice(0, 120);
    }

    this.saveStore();
    return { imported, deduplicated: false, queuedCrossPosts };
  }

  updateQueueStatus(id: string, status: SocialQueueStatus): SocialQueueItemRecord | null {
    const found = this.queue.find((q) => q.id === id);
    if (!found) return null;
    const updated: SocialQueueItemRecord = {
      ...found,
      status,
      deliveryNote:
        status === 'published'
          ? `Oznaczono jako opublikowane (${new Date().toLocaleTimeString('pl-PL')}).`
          : status === 'skipped'
            ? 'Pominięto w bieżącym cyklu dziennym.'
            : found.deliveryNote,
      updatedAt: new Date().toISOString(),
    };
    this.queue = this.queue.map((q) => (q.id === id ? updated : q));
    this.saveStore();
    return updated;
  }
}

export const dailySocialAutomationService = new DailySocialAutomationService();
