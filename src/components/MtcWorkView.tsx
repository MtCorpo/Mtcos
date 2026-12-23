import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  Globe,
  HeartHandshake,
  Loader2,
  MapPin,
  Navigation,
  PauseCircle,
  Play,
  Plus,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  Smartphone,
  Wallet,
} from 'lucide-react';
import {
  calculateDonationBreakdown,
  DONATION_TIERS_PLN,
  FOREIGN_COUNTRY_DASHBOARDS,
  haversineKm,
  MTC_WORK_GEO_HUBS,
  POLISH_VOIVODESHIP_CITIES,
  SMS_PREMIUM_ENABLED,
} from '../data/mtcWorkData';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import type {
  ActiveSession,
  CreatorDonationRecord,
  DonationMethod,
  DonationTierPln,
  FeatureActivationRecord,
  JobOfferStatus,
  JobSourceTile,
  JobSyncLogEntry,
  Locale,
  MtcWorkListing,
  MtcWorkListingCategory,
  MtcWorkSocialChannel,
  MtcWorkSocialQueueItem,
  MtcWorkUserBalanceAccount,
  NormalizedJobOffer,
  SocialChannelOrigin,
  SocialChannelPlatform,
  SocialQueueStatus,
  SocialTargetAppTab,
} from '../types/mtc';
import { apiUrl } from '../lib/apiBase';

export type MtcWorkTab =
  | 'local_gigs'
  | 'pup_dashboard'
  | 'foreign_dashboard'
  | 'donations'
  | 'social_automation'
  | 'schema_api';

interface MtcWorkViewProps {
  locale: Locale;
  session: ActiveSession;
  verifiedUid: string | null;
  workListings: MtcWorkListing[];
  accounts: MtcWorkUserBalanceAccount[];
  donations: CreatorDonationRecord[];
  featureActivations: FeatureActivationRecord[];
  socialChannels: MtcWorkSocialChannel[];
  socialQueue: MtcWorkSocialQueueItem[];
  initialTab?: MtcWorkTab;
  onAddWorkListing: (listing: Omit<MtcWorkListing, 'id' | 'createdAt'>) => void;
  onClaimWorkListing: (payload: {
    listingId: string;
    workerAccountId: string;
    workerName: string;
    escrowPln?: number;
  }) => void;
  onRecordBalanceTransfer: (payload: {
    fromAccountId: string;
    toAccountId: string;
    amountPln: number;
    note: string;
  }) => void;
  onRecordDonation: (payload: {
    method: DonationMethod;
    tierPln: DonationTierPln;
    donorAccountId: string;
    blikCode?: string;
  }) => void;
  onSaveSocialChannels: (channels: MtcWorkSocialChannel[]) => void;
  onMergeSocialQueue: (items: MtcWorkSocialQueueItem[]) => void;
  onImportFbJobToListings: (job: {
    id: string;
    category: MtcWorkListingCategory;
    title: string;
    trade: string;
    description: string;
    city: string;
    country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
    lat: number;
    lon: number;
    rateLabel: string;
    currency: 'PLN' | 'EUR' | 'NOK';
    sourceGroupName: string;
  }) => void;
  onSaveOfferToFirestore: (offer: NormalizedJobOffer) => Promise<void>;
  onSaveListingToFirestore: (listing: MtcWorkListing) => Promise<void>;
}

interface TileApiResult {
  ok: boolean;
  tile: JobSourceTile;
  cacheHit: boolean;
  totalOffers: number;
  offers: NormalizedJobOffer[];
  syncLog: JobSyncLogEntry;
  error?: string;
}

interface ForeignCountryApiResult {
  ok: boolean;
  country: 'NL' | 'DE' | 'BE' | 'NO';
  tiles: JobSourceTile[];
  totalOffers: number;
  offers: NormalizedJobOffer[];
  syncLog: JobSyncLogEntry;
  error?: string;
}

interface AppAnalysisReport {
  appId: string;
  appName: string;
  analyzedAt: string;
  paymentStatus: {
    blik51020: string;
    smsPremium51020: string;
  };
  databaseStatus: {
    provider: string;
    databaseId: string;
    collectionsCount: number;
    collections: string[];
  };
  jobFeedsStatus: {
    policy: string;
    pupTilesCount: number;
    pupConnector: string;
    foreignTilesCount: number;
    foreignCountries: string[];
    foreignConnector: string;
    cachedOffersTotal: number;
  };
  socialAutomationStatus: {
    totalChannels: number;
    linkedUrlsCount: number;
    awaitingLinkCount: number;
    autoDailyEnabledCount: number;
    queuedPostsCount: number;
    inboundFbImportsCount: number;
    lastDailyRunAt: string | null;
    deliveryTransport: string;
  };
  complianceChecklist: { id: string; label: string; state: string }[];
}

const DEFAULT_FOREIGN_TRADE_PRESETS = ['malarz', 'stolarz', 'pomocnik', 'magazyn', 'elektryk', 'spawacz'];

export function MtcWorkView({
  locale,
  session,
  verifiedUid,
  workListings,
  accounts,
  donations,
  featureActivations,
  socialChannels,
  socialQueue,
  initialTab = 'local_gigs',
  onAddWorkListing,
  onClaimWorkListing,
  onRecordBalanceTransfer,
  onRecordDonation,
  onSaveSocialChannels,
  onMergeSocialQueue,
  onImportFbJobToListings,
  onSaveOfferToFirestore,
  onSaveListingToFirestore,
}: MtcWorkViewProps) {
  const canWrite = hasModulePermission(session, 'mtc-work', 'write');
  const [tab, setTab] = useState<MtcWorkTab>(initialTab);
  const [globalStatusBanner, setGlobalStatusBanner] = useState<string | null>(null);

  const flashBanner = useCallback((msg: string) => {
    setGlobalStatusBanner(msg);
    window.setTimeout(() => {
      setGlobalStatusBanner((cur) => (cur === msg ? null : cur));
    }, 4000);
  }, []);

  // ==================== SHARED TILES METADATA & LOGS ====================
  const [tiles, setTiles] = useState<JobSourceTile[]>([]);
  const [tilesLoading, setTilesLoading] = useState(false);
  const [syncLogs, setSyncLogs] = useState<JobSyncLogEntry[]>([]);
  const [savingCloudId, setSavingCloudId] = useState<string | null>(null);

  const fetchTilesMetadata = useCallback(async () => {
    setTilesLoading(true);
    try {
      const res = await fetch(apiUrl('/api/jobs/tiles'));
      const data = (await res.json()) as { ok?: boolean; tiles?: JobSourceTile[] };
      if (res.ok && data.ok && Array.isArray(data.tiles)) {
        setTiles(data.tiles);
      }
    } catch {
      // ignore transient network check
    } finally {
      setTilesLoading(false);
    }
  }, []);

  const fetchRecentLogs = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/jobs/sync-logs?limit=25'));
      const data = (await res.json()) as { ok?: boolean; logs?: JobSyncLogEntry[] };
      if (res.ok && data.ok && Array.isArray(data.logs)) {
        setSyncLogs(data.logs);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void fetchTilesMetadata();
    void fetchRecentLogs();
  }, [fetchTilesMetadata, fetchRecentLogs]);

  // ==================== TAB 1: PULPIT GŁÓWNY — LOKALNE ZLECENIA GEO & BILANS ====================
  const [geoLat, setGeoLat] = useState<number>(52.2297);
  const [geoLon, setGeoLon] = useState<number>(21.0122);
  const [geoLabel, setGeoLabel] = useState<string>('Warszawa (PL)');
  const [geoRadiusKm, setGeoRadiusKm] = useState<number>(450);
  const [localCategoryFilter, setLocalCategoryFilter] = useState<
    'all' | 'quick_gigs' | 'youth_seeking' | 'employer_jobs'
  >('all');
  const [localSearchQuery, setLocalSearchQuery] = useState<string>('');
  const [geoBusy, setGeoBusy] = useState<boolean>(false);

  const [showAddPosting, setShowAddPosting] = useState(false);
  const [postKind, setPostKind] = useState<MtcWorkListingCategory>('zlecenie_pracy');
  const [postTitle, setPostTitle] = useState('');
  const [postTrade, setPostTrade] = useState('');
  const [postCity, setPostCity] = useState('Warszawa');
  const [postCountry, setPostCountry] = useState<MtcWorkListing['country']>('PL');
  const [postRate, setPostRate] = useState('250 PLN za zlecenie (ok. 2h)');
  const [postAvailability, setPostAvailability] = useState('Dziś / po południu · ok. 2h');
  const [postDesc, setPostDesc] = useState('');

  // Inline claim / apply state per gig card
  const [claimingListingId, setClaimingListingId] = useState<string | null>(null);
  const [claimWorkerAccId, setClaimWorkerAccId] = useState<string>(
    accounts.find((a) => a.role === 'worker')?.id ?? accounts[0]?.id ?? '',
  );
  const [claimCustomName, setClaimCustomName] = useState<string>('');
  const [claimEscrowInput, setClaimEscrowInput] = useState<string>('0');

  // User balances transfer state
  const [fromAccId, setFromAccId] = useState<string>(
    accounts.find((a) => a.role === 'employer')?.id ?? accounts[0]?.id ?? '',
  );
  const [toAccId, setToAccId] = useState<string>(
    accounts.find((a) => a.role === 'worker')?.id ?? accounts[1]?.id ?? '',
  );
  const [transferAmount, setTransferAmount] = useState<string>('150');
  const [transferNote, setTransferNote] = useState<string>('Rozliczenie zlecenia lokalnego (DEMO)');
  const [transferNotice, setTransferNotice] = useState<string | null>(null);

  const handleDetectGpsLocal = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      flashBanner(
        tx(
          locale,
          'Browser Geolocation API unavailable — pick a city hub below.',
          'Geolokalizacja przeglądarki niedostępna — wybierz miasto z listy.',
        ),
      );
      return;
    }
    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        setGeoLat(lat);
        setGeoLon(lon);
        setGeoLabel(tx(locale, 'My GPS Position', 'Moja lokalizacja GPS'));
        setGeoBusy(false);
        flashBanner(`GPS aktywny: ${lat}, ${lon} — posortowano zlecenia według odległości.`);
      },
      (err) => {
        setGeoBusy(false);
        flashBanner(`Brak dostępu GPS (${err.message}) — używam wybranego punktu miasta.`);
      },
      { timeout: 6000 },
    );
  };

  const filteredLocalListings = useMemo(() => {
    const q = localSearchQuery.trim().toLowerCase();
    return workListings
      .map((w) => ({
        ...w,
        distanceKm: haversineKm(geoLat, geoLon, w.lat, w.lng),
      }))
      .filter((w) => w.distanceKm <= geoRadiusKm)
      .filter((w) => {
        if (localCategoryFilter === 'quick_gigs') {
          return w.category === 'zlecenie_pracy' || w.category === 'konserwacja_naprawa';
        }
        if (localCategoryFilter === 'youth_seeking') {
          return w.category === 'szukam_pracy';
        }
        if (localCategoryFilter === 'employer_jobs') {
          return w.category === 'dam_prace';
        }
        return true;
      })
      .filter((w) => {
        if (!q) return true;
        return `${w.title} ${w.trade} ${w.description} ${w.city}`.toLowerCase().includes(q);
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [workListings, geoLat, geoLon, geoRadiusKm, localCategoryFilter, localSearchQuery]);

  const handleSubmitPosting = () => {
    if (!postTitle.trim() || !canWrite) return;
    const hub =
      MTC_WORK_GEO_HUBS.find((h) => h.label.toLowerCase().includes(postCity.trim().toLowerCase())) ??
      MTC_WORK_GEO_HUBS.find((h) => h.country === postCountry) ??
      MTC_WORK_GEO_HUBS[0];

    onAddWorkListing({
      category: postKind,
      title: postTitle.trim(),
      trade:
        postTrade.trim() ||
        (postKind === 'zlecenie_pracy'
          ? 'Szybkie zlecenie sąsiedzkie'
          : postKind === 'szukam_pracy'
            ? 'Młodzież / Szukam zajęcia'
            : postKind === 'konserwacja_naprawa'
              ? 'Naprawa / Pomoc domowa'
              : 'Dam pracę / Etat'),
      description:
        postDesc.trim() ||
        'Ogłoszenie w systemie mtcwork.ai.studio — szybkie zlecenie geolokalizacyjne lub oferta pracy.',
      city: postCity.trim() || hub.label,
      country: postCountry,
      lat: hub.lat,
      lng: hub.lng,
      workAnytimeHours: true,
      availabilityLabel: postAvailability.trim() || 'Elastycznie / kiedy chcesz',
      rateLabel: postRate.trim() || 'Wg uzgodnień',
      currency: postCountry === 'PL' ? 'PLN' : 'EUR',
      microFeeLabel: 'Bilans użytkowników mtcwork.ai.studio (DEMO)',
      assignedAgentCode: 'MTCWORK_DIRECT',
      complianceFlag: postCountry === 'PL' ? 'SEPARATE_ENTITY_LEDGER' : 'REQUIRES_KRAZ_BEFORE_LIVE',
      isDemoSample: true,
      requiresFullUpdateBeforeLive: postCountry !== 'PL',
      sourceNote: 'Pulpit Główny · Ogłoszenie geolokalizacyjne użytkownika',
      claimStatus: 'open',
    });

    setPostTitle('');
    setPostTrade('');
    setPostDesc('');
    setShowAddPosting(false);
    flashBanner('Dodano nowe ogłoszenie na Pulpit Główny (Geolokalizacja).');
  };

  const handleConfirmClaimGig = (listing: MtcWorkListing) => {
    if (!canWrite) return;
    const workerAcc = accounts.find((a) => a.id === claimWorkerAccId);
    const workerName = claimCustomName.trim() || workerAcc?.userName || session.holder;
    const escrow = Number(claimEscrowInput);
    onClaimWorkListing({
      listingId: listing.id,
      workerAccountId: claimWorkerAccId,
      workerName,
      escrowPln: Number.isFinite(escrow) && escrow > 0 ? escrow : undefined,
    });
    setClaimingListingId(null);
    setClaimCustomName('');
    setClaimEscrowInput('0');
    flashBanner(`Zlecenie "${listing.title.slice(0, 48)}..." przyjęte przez: ${workerName}`);
  };

  const handleSubmitTransfer = () => {
    const amount = Number(transferAmount);
    if (!canWrite || !fromAccId || !toAccId || fromAccId === toAccId || !Number.isFinite(amount) || amount <= 0) {
      return;
    }
    const sender = accounts.find((a) => a.id === fromAccId);
    if (!sender || sender.availablePln < amount) {
      setTransferNotice('Brak wystarczających środków na koncie nadawcy.');
      return;
    }
    onRecordBalanceTransfer({
      fromAccountId: fromAccId,
      toAccountId: toAccId,
      amountPln: amount,
      note: transferNote.trim() || 'Rozliczenie bilansowe mtcwork.ai.studio',
    });
    setTransferNotice(`Zaksięgowano rozliczenie: ${formatPln(amount, locale)}`);
    window.setTimeout(() => setTransferNotice(null), 3000);
  };

  // ==================== TAB 2: DEDYKOWANY PULPIT PUP (16 WOJEWÓDZTW + MIASTA) ====================
  const [selectedPupTileId, setSelectedPupTileId] = useState<string>('tile-pup-malopolskie');
  const [selectedPupCity, setSelectedPupCity] = useState<string>('ALL');
  const [pupKeyword, setPupKeyword] = useState<string>('');
  const [pupStatusFilter, setPupStatusFilter] = useState<'ALL' | JobOfferStatus>('ALL');
  const [pupAutoRefresh, setPupAutoRefresh] = useState<boolean>(false);
  const [pupBusy, setPupBusy] = useState<boolean>(false);
  const [pupError, setPupError] = useState<string | null>(null);
  const [pupResult, setPupResult] = useState<TileApiResult | null>(null);

  const selectedVoivodeshipConfig = useMemo(
    () =>
      POLISH_VOIVODESHIP_CITIES.find((v) => v.tileId === selectedPupTileId) ??
      POLISH_VOIVODESHIP_CITIES[0],
    [selectedPupTileId],
  );

  const loadPupTile = useCallback(
    async (
      tileId: string,
      opts?: { city?: string; query?: string; forceRefresh?: boolean },
    ) => {
      setPupBusy(true);
      setPupError(null);
      try {
        const params = new URLSearchParams({ include_expired: '1' });
        const cityVal = opts?.city ?? selectedPupCity;
        const queryVal = opts?.query ?? pupKeyword;
        if (cityVal && cityVal !== 'ALL') params.set('city', cityVal);
        if (queryVal.trim()) params.set('q', queryVal.trim());
        if (opts?.forceRefresh) params.set('refresh', '1');

        const res = await fetch(apiUrl(`/api/jobs/by-tile/${encodeURIComponent(tileId)}?${params.toString()}`));
        const data = (await res.json()) as TileApiResult;
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `PUP Sync HTTP ${res.status}`);
        }
        setPupResult(data);
        setTiles((prev) => prev.map((t) => (t.tileId === data.tile.tileId ? data.tile : t)));
        void fetchRecentLogs();
      } catch (err) {
        setPupError(err instanceof Error ? err.message : String(err));
      } finally {
        setPupBusy(false);
      }
    },
    [selectedPupCity, pupKeyword, fetchRecentLogs],
  );

  useEffect(() => {
    if (tab === 'pup_dashboard' && !pupResult && !pupBusy) {
      void loadPupTile(selectedPupTileId, { city: 'ALL', query: '' });
    }
  }, [tab, pupResult, pupBusy, selectedPupTileId, loadPupTile]);

  useEffect(() => {
    if (!pupAutoRefresh || tab !== 'pup_dashboard') return;
    const timer = window.setInterval(() => {
      void loadPupTile(selectedPupTileId, { forceRefresh: true });
    }, 15 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [pupAutoRefresh, tab, selectedPupTileId, loadPupTile]);

  const handleSelectVoivodeship = (tileId: string) => {
    setSelectedPupTileId(tileId);
    setSelectedPupCity('ALL');
    void loadPupTile(tileId, { city: 'ALL', query: pupKeyword });
  };

  const visiblePupOffers = useMemo(() => {
    const list = pupResult?.offers ?? [];
    if (pupStatusFilter === 'ALL') return list;
    return list.filter((o) => o.status === pupStatusFilter);
  }, [pupResult, pupStatusFilter]);

  // ==================== TAB 3: PULPIT ZAGRANICA — 4 OSOBNE PULPITY (NL / DE / BE / NO) ====================
  const [selectedForeignCountry, setSelectedForeignCountry] = useState<'NL' | 'DE' | 'BE' | 'NO'>('NL');
  const [foreignQuery, setForeignQuery] = useState<string>('');
  const [foreignCity, setForeignCity] = useState<string>('ALL');
  const [foreignBusy, setForeignBusy] = useState<boolean>(false);
  const [foreignError, setForeignError] = useState<string | null>(null);
  const [foreignResultsByCountry, setForeignResultsByCountry] = useState<
    Partial<Record<'NL' | 'DE' | 'BE' | 'NO', ForeignCountryApiResult>>
  >({});

  const activeForeignConfig = useMemo(
    () =>
      FOREIGN_COUNTRY_DASHBOARDS.find((c) => c.country === selectedForeignCountry) ??
      FOREIGN_COUNTRY_DASHBOARDS[0],
    [selectedForeignCountry],
  );

  const loadForeignCountry = useCallback(
    async (
      country: 'NL' | 'DE' | 'BE' | 'NO',
      opts?: { query?: string; city?: string; forceRefresh?: boolean },
    ) => {
      setForeignBusy(true);
      setForeignError(null);
      try {
        const params = new URLSearchParams();
        const qVal = opts?.query !== undefined ? opts.query : foreignQuery;
        const cVal = opts?.city !== undefined ? opts.city : foreignCity;
        if (qVal.trim()) params.set('q', qVal.trim());
        if (cVal && cVal !== 'ALL') params.set('city', cVal);
        if (opts?.forceRefresh) params.set('refresh', '1');

        const qs = params.toString();
        const res = await fetch(apiUrl(`/api/jobs/foreign/${country}${qs ? `?${qs}` : ''}`));
        const data = (await res.json()) as ForeignCountryApiResult;
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `Foreign sync HTTP ${res.status}`);
        }
        setForeignResultsByCountry((prev) => ({ ...prev, [country]: data }));
        void fetchTilesMetadata();
        void fetchRecentLogs();
      } catch (err) {
        setForeignError(err instanceof Error ? err.message : String(err));
      } finally {
        setForeignBusy(false);
      }
    },
    [foreignQuery, foreignCity, fetchTilesMetadata, fetchRecentLogs],
  );

  useEffect(() => {
    if (tab === 'foreign_dashboard' && !foreignResultsByCountry[selectedForeignCountry] && !foreignBusy) {
      void loadForeignCountry(selectedForeignCountry, { query: '', city: 'ALL' });
    }
  }, [tab, selectedForeignCountry, foreignResultsByCountry, foreignBusy, loadForeignCountry]);

  const handleSwitchForeignCountry = (country: 'NL' | 'DE' | 'BE' | 'NO') => {
    setSelectedForeignCountry(country);
    setForeignCity('ALL');
    void loadForeignCountry(country, { query: foreignQuery, city: 'ALL' });
  };

  const activeForeignResult = foreignResultsByCountry[selectedForeignCountry];

  // ==================== TAB 4: DAROWIZNY BLIK 5/10/20 (SMS WYŁĄCZONY TYMCZASOWO) ====================
  const [blikTier, setBlikTier] = useState<DonationTierPln>(10);
  const [blikCode, setBlikCode] = useState<string>('742910');
  const [donorAccountId, setDonorAccountId] = useState<string>(
    accounts.find((a) => a.role !== 'creator')?.id ?? accounts[0]?.id ?? '',
  );
  const [donationNotice, setDonationNotice] = useState<string | null>(null);

  const creatorAccount = accounts.find((a) => a.role === 'creator');
  const donationsLive =
    featureActivations.find((f) => f.id === 'feat-mtcwork-donations')?.mode === 'live_activated';

  const handleTriggerBlikDonation = (tierPln: DonationTierPln) => {
    if (!canWrite) return;
    if (!/^\d{6}$/.test(blikCode.trim())) {
      setDonationNotice('Wpisz poprawny 6-cyfrowy kod BLIK (np. 742910).');
      return;
    }
    const calc = calculateDonationBreakdown('blik', tierPln);
    onRecordDonation({
      method: 'blik',
      tierPln,
      donorAccountId,
      blikCode: blikCode.trim(),
    });
    setDonationNotice(
      `Zaksięgowano darowiznę BLIK ${tierPln} PLN na rozwój mtcwork.ai.studio (netto twórcy: ${calc.creatorNetPln.toFixed(2)} PLN).`,
    );
    window.setTimeout(() => setDonationNotice(null), 4000);
  };

  // ==================== TAB 5: ANALIZA APLIKACJI & AUTOMATYZACJA FB / IG ====================
  const [analysisReport, setAnalysisReport] = useState<AppAnalysisReport | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [socialBusy, setSocialBusy] = useState(false);
  const [channelDraftUrls, setChannelDraftUrls] = useState<Record<string, string>>({});

  // Add attached FB group form
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupUrl, setNewGroupUrl] = useState('');
  const [newGroupOrigin, setNewGroupOrigin] = useState<SocialChannelOrigin>('user_submitted');
  const [newGroupTargetTab, setNewGroupTargetTab] = useState<SocialTargetAppTab>('user_postings');
  const [newGroupScope, setNewGroupScope] = useState<'PL' | 'NL' | 'DE' | 'BE' | 'NO' | 'EU' | 'GLOBAL'>('PL');

  // Inbound FB post import form
  const [inboundGroupName, setInboundGroupName] = useState('Grupa FB · Praca Zagranica & Kraj');
  const [inboundTargetTab, setInboundTargetTab] = useState<SocialTargetAppTab>('user_postings');
  const [inboundTitle, setInboundTitle] = useState('');
  const [inboundCity, setInboundCity] = useState('Katowice');
  const [inboundCountry, setInboundCountry] = useState<'PL' | 'NL' | 'DE' | 'BE' | 'NO'>('PL');
  const [inboundRate, setInboundRate] = useState('35 PLN/h lub 250 PLN/zlec.');
  const [inboundDesc, setInboundDesc] = useState('');

  const loadSocialAnalysisAndState = useCallback(async () => {
    setAnalysisLoading(true);
    try {
      const [anaRes, chRes, qRes] = await Promise.all([
        fetch(apiUrl('/api/mtcwork/analysis')),
        fetch(apiUrl('/api/mtcwork/social/channels')),
        fetch(apiUrl('/api/mtcwork/social/queue')),
      ]);
      if (anaRes.ok) {
        const anaData = (await anaRes.json()) as { ok?: boolean; analysis?: AppAnalysisReport };
        if (anaData.ok && anaData.analysis) setAnalysisReport(anaData.analysis);
      }
      if (chRes.ok) {
        const chData = (await chRes.json()) as { ok?: boolean; channels?: MtcWorkSocialChannel[] };
        if (chData.ok && Array.isArray(chData.channels) && chData.channels.length > 0) {
          // Merge server-held URLs cleanly without discarding locally stored URLs
          const localMap = new Map(socialChannels.map((c) => [c.id, c]));
          const merged = chData.channels.map((srv) => {
            const loc = localMap.get(srv.id);
            if (loc && loc.url && !srv.url) return loc;
            return srv;
          });
          onSaveSocialChannels(merged);
        }
      }
      if (qRes.ok) {
        const qData = (await qRes.json()) as { ok?: boolean; queue?: MtcWorkSocialQueueItem[] };
        if (qData.ok && Array.isArray(qData.queue) && qData.queue.length > 0) {
          onMergeSocialQueue(qData.queue);
        }
      }
    } catch {
      // non-fatal
    } finally {
      setAnalysisLoading(false);
    }
  }, [onMergeSocialQueue, onSaveSocialChannels, socialChannels]);

  useEffect(() => {
    if (tab === 'social_automation' && !analysisReport && !analysisLoading) {
      void loadSocialAnalysisAndState();
    }
  }, [tab, analysisReport, analysisLoading, loadSocialAnalysisAndState]);

  const handleSaveChannelUrl = async (channel: MtcWorkSocialChannel) => {
    const nextUrl = (channelDraftUrls[channel.id] ?? channel.url).trim();
    setSocialBusy(true);
    try {
      const res = await fetch(apiUrl(`/api/mtcwork/social/channels/${encodeURIComponent(channel.id)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: nextUrl,
          autoPublishDaily: channel.autoPublishDaily,
          bidirectionalSync: channel.bidirectionalSync,
          dailyTimeSlot: channel.dailyTimeSlot,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; channel?: MtcWorkSocialChannel };
      const updated: MtcWorkSocialChannel =
        res.ok && data.ok && data.channel
          ? data.channel
          : {
              ...channel,
              url: nextUrl,
              status: nextUrl ? (channel.autoPublishDaily ? 'auto_active' : 'linked_ready') : 'awaiting_link',
              updatedAt: new Date().toISOString(),
            };
      onSaveSocialChannels(socialChannels.map((c) => (c.id === channel.id ? updated : c)));
      flashBanner(`Zapisano link dla kanału "${updated.name}".`);
      void loadSocialAnalysisAndState();
    } finally {
      setSocialBusy(false);
    }
  };

  const handleToggleChannelFlag = async (
    channel: MtcWorkSocialChannel,
    field: 'autoPublishDaily' | 'bidirectionalSync',
  ) => {
    const nextVal = !channel[field];
    const updated: MtcWorkSocialChannel = {
      ...channel,
      [field]: nextVal,
      status: !channel.url
        ? 'awaiting_link'
        : field === 'autoPublishDaily'
          ? nextVal
            ? 'auto_active'
            : 'linked_ready'
          : channel.status,
      updatedAt: new Date().toISOString(),
    };
    onSaveSocialChannels(socialChannels.map((c) => (c.id === channel.id ? updated : c)));
    try {
      await fetch(apiUrl(`/api/mtcwork/social/channels/${encodeURIComponent(channel.id)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: nextVal }),
      });
    } catch {
      // local state already saved
    }
  };

  const handleAddAttachedGroup = async () => {
    if (!newGroupName.trim() || !canWrite) return;
    setSocialBusy(true);
    try {
      const res = await fetch(apiUrl('/api/mtcwork/social/channels'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: 'facebook_group' as SocialChannelPlatform,
          origin: newGroupOrigin,
          name: newGroupName.trim(),
          url: newGroupUrl.trim(),
          countryScope: newGroupScope,
          targetAppTab: newGroupTargetTab,
          bidirectionalSync: true,
          autoPublishDaily: true,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; channel?: MtcWorkSocialChannel };
      if (res.ok && data.ok && data.channel) {
        onSaveSocialChannels([data.channel, ...socialChannels]);
        setNewGroupName('');
        setNewGroupUrl('');
        flashBanner(`Podpięto nową grupę FB: "${data.channel.name}".`);
      }
    } finally {
      setSocialBusy(false);
    }
  };

  const handleRunDailySocialCycle = async (extraCandidates?: {
    id: string;
    title: string;
    city: string;
    country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
    rateLabel: string;
    targetTab: SocialTargetAppTab;
    sourceUrl?: string;
    requiresKraz?: boolean;
  }[]) => {
    setSocialBusy(true);
    try {
      // Sync channel URLs to server memory first so URL links saved locally are included
      for (const ch of socialChannels) {
        if (ch.url.trim()) {
          await fetch(apiUrl(`/api/mtcwork/social/channels/${encodeURIComponent(ch.id)}`), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: ch.url, autoPublishDaily: ch.autoPublishDaily }),
          }).catch(() => undefined);
        }
      }

      const candidatePostings =
        extraCandidates && extraCandidates.length > 0
          ? extraCandidates
          : workListings.slice(0, 6).map((w) => ({
              id: w.id,
              title: w.title,
              city: w.city,
              country: w.country === 'AT' ? 'DE' : w.country,
              rateLabel: w.rateLabel,
              targetTab: (w.country === 'PL' ? 'user_postings' : 'foreign_agencies') as SocialTargetAppTab,
              requiresKraz: w.complianceFlag === 'REQUIRES_KRAZ_BEFORE_LIVE',
            }));

      const res = await fetch(apiUrl('/api/mtcwork/social/run-daily'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidatePostings,
          includeLivePupAndForeign: !extraCandidates?.length,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        createdCount?: number;
        items?: MtcWorkSocialQueueItem[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Nie udało się uruchomić cyklu dziennego FB/IG.');
      }
      if (Array.isArray(data.items) && data.items.length > 0) {
        onMergeSocialQueue(data.items);
      }
      flashBanner(
        `Cykl dzienny FB / IG wykonany: dodano ${data.createdCount ?? 0} postów do kolejki publikacji.`,
      );
      void loadSocialAnalysisAndState();
    } catch (err) {
      flashBanner(err instanceof Error ? err.message : String(err));
    } finally {
      setSocialBusy(false);
    }
  };

  const handleQueueOfferOrListingToSocial = async (item: {
    id: string;
    title: string;
    city: string;
    country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
    rateLabel: string;
    targetTab: SocialTargetAppTab;
    sourceUrl?: string;
    requiresKraz?: boolean;
  }) => {
    await handleRunDailySocialCycle([item]);
  };

  const handleImportInboundFb = async () => {
    if (!inboundTitle.trim() || !inboundCity.trim() || !canWrite) return;
    setSocialBusy(true);
    try {
      const res = await fetch(apiUrl('/api/mtcwork/social/inbound-fb'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceGroupName: inboundGroupName.trim() || 'Grupa FB Użytkowników',
          targetTab: inboundTargetTab,
          title: inboundTitle.trim(),
          description: inboundDesc.trim() || inboundTitle.trim(),
          city: inboundCity.trim(),
          country: inboundCountry,
          rateLabel: inboundRate.trim() || 'Do uzgodnienia',
          queueCrossPostToMasterGroup: true,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        deduplicated?: boolean;
        imported?: {
          id: string;
          category: MtcWorkListingCategory;
          title: string;
          trade: string;
          description: string;
          city: string;
          country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
          lat: number;
          lon: number;
          rateLabel: string;
          currency: 'PLN' | 'EUR' | 'NOK';
          sourceGroupName: string;
        };
        queuedCrossPosts?: MtcWorkSocialQueueItem[];
      };
      if (res.ok && data.ok && data.imported) {
        if (!data.deduplicated) {
          onImportFbJobToListings(data.imported);
        }
        if (Array.isArray(data.queuedCrossPosts) && data.queuedCrossPosts.length > 0) {
          onMergeSocialQueue(data.queuedCrossPosts);
        }
        setInboundTitle('');
        setInboundDesc('');
        flashBanner(
          data.deduplicated
            ? 'Ogłoszenie z tej grupy FB już istnieje (deduplikacja).'
            : `Zaimportowano post z grupy FB (${data.imported.city}) i dodano na pulpit!`,
        );
      }
    } finally {
      setSocialBusy(false);
    }
  };

  const handleQueueStatusChange = async (itemId: string, nextStatus: SocialQueueStatus) => {
    onMergeSocialQueue(
      socialQueue.map((q) =>
        q.id === itemId ? { ...q, status: nextStatus, updatedAt: new Date().toISOString() } : q,
      ),
    );
    try {
      await fetch(apiUrl(`/api/mtcwork/social/queue/${encodeURIComponent(itemId)}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
    } catch {
      // ignore if item wasn't in transient backend memory
    }
  };

  const handleCopyCaption = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flashBanner('Skopiowano gotową treść posta FB / IG do schowka.');
    } catch {
      flashBanner('Zaznacz i skopiuj treść z pola posta ręcznie.');
    }
  };

  const handleSaveOfferCloud = async (offer: NormalizedJobOffer) => {
    if (!verifiedUid) {
      flashBanner('Zaloguj się kontem Google w pasku górnym, aby zapisywać oferty w Cloud Firestore.');
      return;
    }
    setSavingCloudId(offer.id);
    try {
      await onSaveOfferToFirestore(offer);
      flashBanner(`Zapisano ofertę "${offer.title.slice(0, 42)}..." w Cloud Firestore.`);
    } finally {
      setSavingCloudId(null);
    }
  };

  const handleSaveListingCloud = async (listing: MtcWorkListing) => {
    if (!verifiedUid) {
      flashBanner('Zaloguj się kontem Google w pasku górnym, aby zapisywać zlecenia w Cloud Firestore.');
      return;
    }
    setSavingCloudId(listing.id);
    try {
      await onSaveListingToFirestore(listing);
      flashBanner(`Zapisano zlecenie "${listing.title.slice(0, 42)}..." w Cloud Firestore.`);
    } finally {
      setSavingCloudId(null);
    }
  };

  // Derived metrics
  const totalEmployerWorkerBalance = accounts
    .filter((a) => a.role !== 'creator')
    .reduce((sum, a) => sum + a.availablePln, 0);
  const totalDonationsNet = donations.reduce((sum, d) => sum + d.creatorNetPln, 0);
  const linkedSocialCount = socialChannels.filter((c) => Boolean(c.url.trim())).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              mtcwork.ai.studio
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              locale,
              '3 dedicated workspaces: Local Geo Gigs & Student Side-Jobs · 16-Voivodeship PUP Offices · 4 EU Country Dashboards (NL/DE/BE/NO) · Immediate BLIK 5/10/20',
              '3 osobne pulpity: Zlecenia lokalne Geo & Młodzież · Urzędy Pracy PUP (16 woj.) · Zagranica (NL/DE/BE/NO) · Aktywny BLIK 5/10/20',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setTab('donations')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Smartphone className="w-4 h-4" />
            {tx(locale, 'Support BLIK 5/10/20', 'Wesprzyj BLIK 5 / 10 / 20 PLN')}
          </button>

          <div className="grid grid-cols-3 gap-3 text-right border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 px-4 py-2">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(locale, 'Balances', 'Salda')}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                {formatPln(totalEmployerWorkerBalance, locale)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(locale, 'Creator BLIK', 'Dla twórcy')}
              </div>
              <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                {formatPln(creatorAccount?.availablePln ?? totalDonationsNet, locale)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(locale, 'PUP + EU Tiles', 'Kafelki PUP/EU')}
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                {tiles.length}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mode & Live Status Banner */}
      <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-3 text-xs text-slate-700 dark:text-slate-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
          <span>
            <strong className="text-slate-900 dark:text-white">BLIK 5/10/20 PLN aktywny od razu</strong>
            {' · '}
            SMS Premium <strong className="text-amber-700 dark:text-amber-400">WYŁĄCZONY tymczasowo</strong>
            {' · '}
            Pulpit Główny, PUP i Zagranica działają jako osobne niezależne pulpity.
          </span>
        </div>
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {verifiedUid ? 'Firestore Sync ON' : 'Tryb lokalny (zaloguj Google do chmury)'}
        </span>
      </div>

      {globalStatusBanner && (
        <div className="px-4 py-2.5 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{globalStatusBanner}</span>
        </div>
      )}

      {/* Navigation Tabs (6 Strictly Separated Modules) */}
      <div className="border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1">
        {(
          [
            {
              id: 'local_gigs',
              icon: MapPin,
              pl: `Pulpit Główny · Zlecenia Geo (${filteredLocalListings.length})`,
              en: `Local Gigs & Geo (${filteredLocalListings.length})`,
            },
            {
              id: 'pup_dashboard',
              icon: Building2,
              pl: 'Pulpit PUP · Urzędy Pracy (16 woj.)',
              en: 'PUP Labor Offices (16 Regions)',
            },
            {
              id: 'foreign_dashboard',
              icon: Globe,
              pl: 'Pulpit Zagranica (NL · DE · BE · NO)',
              en: 'Foreign Markets (NL · DE · BE · NO)',
            },
            {
              id: 'donations',
              icon: HeartHandshake,
              pl: `Darowizny BLIK 5/10/20 (${donations.length})`,
              en: `BLIK Donations 5/10/20 (${donations.length})`,
            },
            {
              id: 'social_automation',
              icon: Share2,
              pl: `Analiza & FB / IG (${linkedSocialCount}/${socialChannels.length})`,
              en: `Analysis & FB / IG (${linkedSocialCount}/${socialChannels.length})`,
            },
            {
              id: 'schema_api',
              icon: Database,
              pl: 'Baza Firestore & Logi Sync',
              en: 'Firestore DB & Sync Logs',
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-blue-700 text-blue-700 dark:text-blue-400 dark:border-blue-400'
                  : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {locale === 'pl' ? item.pl : item.en}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: PULPIT GŁÓWNY — LOKALNE ZLECENIA GEO & BILANS ==================== */}
      {tab === 'local_gigs' && (
        <div className="space-y-6">
          {/* Local Geolocation + Keyword Search Bar */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tx(
                    locale,
                    'Geolocated Local Gigs, Side-Jobs & Student Earn-Fast Board',
                    'Pulpit Główny: Szybkie zlecenia lokalne, dorobienie po godzinach & oferty użytkowników (Geolokalizacja)',
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Pomalowanie płotu (2h · 250 PLN), wytrzepanie dywana, odśnieżenie podwórka, pomoc młodzieży/studentów na biegu lub pełny etat.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDetectGpsLocal}
                  disabled={geoBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 hover:bg-blue-100/70 whitespace-nowrap"
                >
                  {geoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Navigation className="w-3.5 h-3.5" />}
                  {tx(locale, 'Use My GPS', 'Użyj mojego GPS')}
                </button>
                {canWrite && (
                  <button
                    type="button"
                    onClick={() => setShowAddPosting((s) => !s)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Dodaj zlecenie / Szukam zajęcia
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Twoja lokalizacja bazowa
                </label>
                <select
                  value={geoLabel}
                  onChange={(e) => {
                    const chosen = MTC_WORK_GEO_HUBS.find((h) => h.label === e.target.value);
                    if (chosen) {
                      setGeoLat(chosen.lat);
                      setGeoLon(chosen.lng);
                      setGeoLabel(chosen.label);
                    }
                  }}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {MTC_WORK_GEO_HUBS.map((h) => (
                    <option key={h.id} value={h.label}>
                      {h.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
                  Promień wyszukiwania: {geoRadiusKm} km
                </label>
                <input
                  type="range"
                  min={15}
                  max={600}
                  step={15}
                  value={geoRadiusKm}
                  onChange={(e) => setGeoRadiusKm(Number(e.target.value))}
                  className="w-full mt-2"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Szukaj zlecenia / zajęcia lokalnego
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={localSearchQuery}
                    onChange={(e) => setLocalSearchQuery(e.target.value)}
                    placeholder="np. płot, dywan, szafka, odśnieżenie, student, elektryk..."
                    className="w-full pl-8 pr-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* Quick Category Filters */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {(
                [
                  { id: 'all', label: 'Wszystkie lokalne' },
                  { id: 'quick_gigs', label: 'Szybkie zlecenia (2–4h · płot / dywan / śnieg / naprawy)' },
                  { id: 'youth_seeking', label: 'Młodzież & Studenci (Szukam zajęcia na biegu)' },
                  { id: 'employer_jobs', label: 'Dam pracę / Stały etat' },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setLocalCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap ${
                    localCategoryFilter === cat.id
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </section>

          {/* Add Posting Form */}
          {showAddPosting && canWrite && (
            <section className="border border-blue-200 dark:border-blue-900 rounded-lg bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-3 text-xs">
              <div className="font-semibold text-slate-900 dark:text-white">
                Nowe ogłoszenie lokalne (Pulpit Główny)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <select
                  value={postKind}
                  onChange={(e) => setPostKind(e.target.value as MtcWorkListingCategory)}
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="zlecenie_pracy">Dam szybkie zlecenie (np. płot / podwórko)</option>
                  <option value="konserwacja_naprawa">Naprawa / Pomoc domowa (dywan / szafka)</option>
                  <option value="szukam_pracy">Młodzież / Student: Szukam zajęcia na biegu</option>
                  <option value="dam_prace">Dam pracę (Etat / Dłuższa współpraca)</option>
                </select>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Tytuł np. Pomalowanie płotu – 2h / 250 PLN"
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white md:col-span-2"
                />
                <input
                  type="text"
                  value={postRate}
                  onChange={(e) => setPostRate(e.target.value)}
                  placeholder="Stawka np. 250 PLN / 2h"
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={postTrade}
                  onChange={(e) => setPostTrade(e.target.value)}
                  placeholder="Kategoria / Branża"
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={postCity}
                  onChange={(e) => setPostCity(e.target.value)}
                  placeholder="Miasto / Dzielnica"
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={postAvailability}
                  onChange={(e) => setPostAvailability(e.target.value)}
                  placeholder="Kiedy / Czas np. Dziś 2h"
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <select
                  value={postCountry}
                  onChange={(e) => setPostCountry(e.target.value as MtcWorkListing['country'])}
                  className="px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="PL">Polska (PL)</option>
                  <option value="NL">Holandia (NL)</option>
                  <option value="DE">Niemcy (DE)</option>
                  <option value="BE">Belgia (BE)</option>
                  <option value="NO">Norwegia (NO)</option>
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <textarea
                  rows={2}
                  value={postDesc}
                  onChange={(e) => setPostDesc(e.target.value)}
                  placeholder="Krótki opis zlecenia lub tego, w czym możesz pomóc po szkole / pracy..."
                  className="flex-1 px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={!postTitle.trim()}
                  onClick={handleSubmitPosting}
                  className="px-5 py-2 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-45 self-end sm:self-stretch"
                >
                  Opublikuj na Pulpicie Głównym
                </button>
              </div>
            </section>
          )}

          {/* Local Gigs & User Postings Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filteredLocalListings.map((item) => {
              const isClaimed = item.claimStatus === 'claimed';
              const isClaimOpen = claimingListingId === item.id;
              const categoryLabel =
                item.category === 'zlecenie_pracy'
                  ? 'Szybkie zlecenie'
                  : item.category === 'konserwacja_naprawa'
                    ? 'Pomoc / Naprawa'
                    : item.category === 'szukam_pracy'
                      ? 'Młodzież / Szukam zajęcia'
                      : 'Dam pracę';

              return (
                <article
                  key={item.id}
                  className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span
                        className={`font-semibold ${
                          item.category === 'szukam_pracy'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-blue-700 dark:text-blue-400'
                        }`}
                      >
                        {categoryLabel}
                        {isClaimed && item.claimedBy ? ` · PRZYJĘTE (${item.claimedBy})` : ''}
                      </span>
                      <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {item.city}, {item.country} · {item.distanceKm} km
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.description}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                      <span className="text-slate-500 dark:text-slate-400">
                        {item.availabilityLabel}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {item.rateLabel}
                      </span>
                    </div>
                  </div>

                  {isClaimOpen && canWrite && (
                    <div className="p-3 rounded-md border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 space-y-2 text-xs">
                      <div className="font-medium text-slate-900 dark:text-white">
                        Zgłoszenie / Przyjęcie zlecenia
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={claimWorkerAccId}
                          onChange={(e) => setClaimWorkerAccId(e.target.value)}
                          className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                        >
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.userName}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={claimCustomName}
                          onChange={(e) => setClaimCustomName(e.target.value)}
                          placeholder="Twoje imię / tel. (opcjonalnie)"
                          className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={claimEscrowInput}
                          onChange={(e) => setClaimEscrowInput(e.target.value)}
                          placeholder="Depozyt PLN (opcj.)"
                          className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="flex items-center gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setClaimingListingId(null)}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        >
                          Anuluj
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConfirmClaimGig(item)}
                          className="px-3 py-1 rounded bg-emerald-700 text-white font-medium hover:bg-emerald-800"
                        >
                          Potwierdź zgłoszenie
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {!isClaimed && canWrite && (
                        <button
                          type="button"
                          onClick={() => setClaimingListingId(isClaimOpen ? null : item.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 text-white font-medium hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {item.category === 'szukam_pracy' ? 'Zleć pracę' : 'Przyjmij zlecenie'}
                        </button>
                      )}
                      {isClaimed && (
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          Zarezerwowane przez: {item.claimedBy}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveListingCloud(item)}
                        disabled={savingCloudId === item.id}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        Firestore
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleQueueOfferOrListingToSocial({
                            id: item.id,
                            title: item.title,
                            city: item.city,
                            country: item.country === 'AT' ? 'DE' : item.country,
                            rateLabel: item.rateLabel,
                            targetTab: 'user_postings',
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline"
                      >
                        <Send className="w-3 h-3" />
                        FB/IG
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Integrated User Balances & Settlement Box */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5 pt-2">
            <section className="xl:col-span-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  System bilansowy użytkowników (mtcwork.ai.studio)
                </h2>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {accounts.length} kont
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4 font-medium">Użytkownik</th>
                      <th className="py-2.5 px-3 font-medium">Rola</th>
                      <th className="py-2.5 px-3 font-medium">Miasto</th>
                      <th className="py-2.5 px-3 font-medium text-right">Dostępne</th>
                      <th className="py-2.5 px-3 font-medium text-right">W depozycie</th>
                      <th className="py-2.5 px-4 font-medium text-right">Darowizny</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {accounts.map((acc) => (
                      <tr key={acc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-white">
                          {acc.userName}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {acc.role === 'creator'
                            ? 'Twórca'
                            : acc.role === 'employer'
                              ? 'Zleceniodawca'
                              : 'Wykonawca'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">{acc.city}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                          {formatPln(acc.availablePln, locale)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                          {formatPln(acc.pendingPln, locale)}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatPln(acc.donatedPln, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Rozliczenie zlecenia między saldami (DEMO)
                </h3>
              </div>
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Konto zlecającego (Nadawca)
                  </label>
                  <select
                    value={fromAccId}
                    onChange={(e) => setFromAccId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.userName} ({a.availablePln.toFixed(2)} PLN)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    Konto wykonawcy (Odbiorca)
                  </label>
                  <select
                    value={toAccId}
                    onChange={(e) => setToAccId(e.target.value)}
                    className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.userName} ({a.availablePln.toFixed(2)} PLN)
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Kwota (PLN)
                    </label>
                    <input
                      type="number"
                      min={1}
                      step={5}
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      className="w-full px-2.5 py-2 font-mono tabular-nums rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Tytuł zlecenia
                    </label>
                    <input
                      type="text"
                      value={transferNote}
                      onChange={(e) => setTransferNote(e.target.value)}
                      className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canWrite || fromAccId === toAccId}
                  onClick={handleSubmitTransfer}
                  className="w-full py-2 px-3 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-45"
                >
                  Przekaż wypłatę między saldami
                </button>
                {transferNotice && (
                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                    {transferNotice}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: DEDYKOWANY PULPIT PUP (16 WOJEWÓDZTW + MIASTA) ==================== */}
      {tab === 'pup_dashboard' && (
        <div className="space-y-5">
          {/* PUP Controls */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Pulpit Urzędów Pracy PUP / CBOP — Wszystkie 16 Województw i Miasta
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Osobny pulpit zsynchronizowany z EURES PL / CBOP (oferty.praca.gov.pl). Wybór województwa lub miasta ładuje wyłącznie oferty PUP.
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pupAutoRefresh}
                    onChange={(e) => setPupAutoRefresh(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Auto-odświeżanie (15 min)
                </label>
                <button
                  type="button"
                  disabled={pupBusy}
                  onClick={() => void loadPupTile(selectedPupTileId, { forceRefresh: true })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${pupBusy ? 'animate-spin' : ''}`} />
                  Odśwież PUP teraz
                </button>
              </div>
            </div>

            {/* Voivodeship, City, Keyword Search */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Województwo (16 do wyboru)
                </label>
                <select
                  value={selectedPupTileId}
                  onChange={(e) => handleSelectVoivodeship(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {POLISH_VOIVODESHIP_CITIES.map((v) => (
                    <option key={v.tileId} value={v.tileId}>
                      Woj. {v.label} ({v.cities.slice(0, 2).join(', ')})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Miasto w woj. {selectedVoivodeshipConfig.label}
                </label>
                <select
                  value={selectedPupCity}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    setSelectedPupCity(nextCity);
                    void loadPupTile(selectedPupTileId, { city: nextCity, query: pupKeyword });
                  }}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="ALL">Wszystkie miasta w województwie</option>
                  {selectedVoivodeshipConfig.cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Szukaj zawodu / stanowiska w PUP
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={pupKeyword}
                      onChange={(e) => setPupKeyword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          void loadPupTile(selectedPupTileId, { city: selectedPupCity, query: pupKeyword });
                        }
                      }}
                      placeholder="np. malarz, stolarz, pomocnik, elektryk, kierowca..."
                      className="w-full pl-8 pr-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={pupBusy}
                    onClick={() => void loadPupTile(selectedPupTileId, { city: selectedPupCity, query: pupKeyword })}
                    className="px-3.5 py-2 rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium hover:opacity-90 whitespace-nowrap"
                  >
                    Szukaj w PUP
                  </button>
                </div>
              </div>
            </div>

            {/* 16 Voivodeships Click Grid */}
            <div className="space-y-1.5">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Szybki wybór województwa (kliknięcie ładuje oferty PUP bezpośrednio w tym pulpicie):
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                {POLISH_VOIVODESHIP_CITIES.map((v) => {
                  const tileMeta = tiles.find((t) => t.tileId === v.tileId);
                  const active = selectedPupTileId === v.tileId;
                  return (
                    <button
                      key={v.tileId}
                      type="button"
                      onClick={() => handleSelectVoivodeship(v.tileId)}
                      className={`text-left px-2.5 py-2 rounded-md border text-[11px] transition-colors ${
                        active
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      <div className="font-semibold truncate">{v.label}</div>
                      <div className="text-[10px] opacity-80 font-mono tabular-nums">
                        {tileMeta?.lastSyncedAt ? `${tileMeta.cachedCount} ofert` : 'Kliknij PUP'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {pupError && (
            <div className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{pupError}</span>
            </div>
          )}

          {/* PUP Offers Results */}
          {pupResult && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {pupResult.tile.name} · {visiblePupOffers.length} ofert PUP
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {pupResult.cacheHit ? 'CACHE OK' : 'SYNC LIVE'} · {pupResult.syncLog.durationMs} ms ·{' '}
                    {pupResult.syncLog.connectorNote}
                  </div>
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
                  {(['ALL', 'ACTIVE', 'UPDATED', 'EXPIRED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPupStatusFilter(st)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                        pupStatusFilter === st
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {visiblePupOffers.length === 0 ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900">
                  Brak ofert PUP dla wybranych filtrów miasta / słowa kluczowego. Wyczyść filtr miasta lub wpisz inne stanowisko.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {visiblePupOffers.map((offer) => (
                    <article
                      key={offer.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          <span>
                            PUP / CBOP · {offer.externalId} ·{' '}
                            <strong
                              className={
                                offer.status === 'EXPIRED'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-emerald-700 dark:text-emerald-400'
                              }
                            >
                              {offer.status}
                            </strong>
                          </span>
                          <span>
                            {offer.city}
                            {offer.powiat ? ` (${offer.powiat})` : ''}, PL
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{offer.title}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{offer.description}</p>
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="text-slate-500 dark:text-slate-400">{offer.employerOrAgency}</span>
                          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                            {offer.salaryMin !== null
                              ? `${offer.salaryMin}${offer.salaryMax ? `–${offer.salaryMax}` : ''} ${offer.currency}/${offer.salaryPeriod === 'hourly' ? 'h' : 'msc'}`
                              : 'Wg uzgodnień PUP'}
                          </span>
                        </div>
                      </div>
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={savingCloudId === offer.id}
                            onClick={() => void handleSaveOfferCloud(offer)}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 hover:text-blue-700"
                          >
                            <CloudUpload className="w-3.5 h-3.5" />
                            Zapisz w Firestore
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleQueueOfferOrListingToSocial({
                                id: offer.id,
                                title: offer.title,
                                city: offer.city,
                                country: 'PL',
                                rateLabel:
                                  offer.salaryMin !== null
                                    ? `${offer.salaryMin}${offer.salaryMax ? `–${offer.salaryMax}` : ''} ${offer.currency}`
                                    : offer.contractType,
                                targetTab: 'pup_offices',
                                sourceUrl: offer.sourceUrl,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            <Send className="w-3 h-3" />
                            Kolejkuj do FB/IG
                          </button>
                        </div>
                        <a
                          href={offer.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          CBOP / EURES
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ==================== TAB 3: PULPIT ZAGRANICA — 4 OSOBNE PULPITY + WYSZUKIWARKA ==================== */}
      {tab === 'foreign_dashboard' && (
        <div className="space-y-5">
          {/* Country Switcher (4 Separate Country Dashboards) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {FOREIGN_COUNTRY_DASHBOARDS.map((cfg) => {
              const active = selectedForeignCountry === cfg.country;
              const cachedRes = foreignResultsByCountry[cfg.country];
              return (
                <button
                  key={cfg.country}
                  type="button"
                  onClick={() => handleSwitchForeignCountry(cfg.country)}
                  className={`text-left border rounded-lg p-3.5 transition-colors ${
                    active
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">
                      {locale === 'pl' ? cfg.labelPl : cfg.labelEn}
                    </span>
                    <span className="font-mono text-xs opacity-85">{cfg.currency}</span>
                  </div>
                  <div className={`text-[11px] mt-1 truncate ${active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    {cfg.connectorNote}
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums mt-2 ${active ? 'text-white' : 'text-blue-700 dark:text-blue-400'}`}>
                    {cachedRes ? `${cachedRes.totalOffers} ofert załadowanych` : 'Kliknij pulpit kraju'}
                  </div>
                </button>
              );
            })}
          </div>

          {/* KRAZ Compliance Banner */}
          <div className="border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 rounded-lg p-3 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <span>
              <strong>Ochrona prawna KRAZ:</strong> Pulpit {activeForeignConfig.labelPl} wyświetla oferty z live feedów EURES EU / Arbeitnow oraz agencji przypisanych do MTC OS w celach informacyjno-testowych przed uzyskaniem wpisu KRAZ.
            </span>
          </div>

          {/* Search & City Bar for Selected Foreign Country */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="md:col-span-2">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Wyszukaj zawód w {activeForeignConfig.labelPl} (automatyczne tłumaczenie PL → EU)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={foreignQuery}
                      onChange={(e) => setForeignQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          void loadForeignCountry(selectedForeignCountry, {
                            query: foreignQuery,
                            city: foreignCity,
                          });
                        }
                      }}
                      placeholder="np. malarz, stolarz, pomocnik, spawacz, elektryk, magazyn..."
                      className="w-full pl-8 pr-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={foreignBusy}
                    onClick={() =>
                      void loadForeignCountry(selectedForeignCountry, {
                        query: foreignQuery,
                        city: foreignCity,
                      })
                    }
                    className="px-4 py-2 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    Szukaj ({selectedForeignCountry})
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Miasto w {selectedForeignCountry}
                </label>
                <select
                  value={foreignCity}
                  onChange={(e) => {
                    const c = e.target.value;
                    setForeignCity(c);
                    void loadForeignCountry(selectedForeignCountry, { query: foreignQuery, city: c });
                  }}
                  className="w-full px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="ALL">Wszystkie miasta ({selectedForeignCountry})</option>
                  {activeForeignConfig.cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={foreignBusy}
                  onClick={() =>
                    void loadForeignCountry(selectedForeignCountry, {
                      query: foreignQuery,
                      city: foreignCity,
                      forceRefresh: true,
                    })
                  }
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${foreignBusy ? 'animate-spin' : ''}`} />
                  Odśwież na żywo
                </button>
              </div>
            </div>

            {/* Quick Trade Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">Szybkie zawody:</span>
              <button
                type="button"
                onClick={() => {
                  setForeignQuery('');
                  void loadForeignCountry(selectedForeignCountry, { query: '', city: foreignCity });
                }}
                className={`px-2.5 py-1 rounded border text-[11px] ${
                  !foreignQuery
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                Wszystkie
              </button>
              {Array.from(new Set([...activeForeignConfig.tradePresets, ...DEFAULT_FOREIGN_TRADE_PRESETS])).map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setForeignQuery(preset);
                      void loadForeignCountry(selectedForeignCountry, {
                        query: preset,
                        city: foreignCity,
                      });
                    }}
                    className={`px-2.5 py-1 rounded border text-[11px] ${
                      foreignQuery.toLowerCase() === preset
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {preset}
                  </button>
                ),
              )}
            </div>
          </section>

          {foreignError && (
            <div className="p-3 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{foreignError}</span>
            </div>
          )}

          {foreignBusy && !activeForeignResult ? (
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900">
              <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-700" />
              Pobieram aktualne oferty z {activeForeignConfig.labelPl}…
            </div>
          ) : activeForeignResult ? (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {activeForeignConfig.labelPl} — {activeForeignResult.offers.length} ofert
                  {foreignQuery ? ` dla "${foreignQuery}"` : ''}
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {activeForeignResult.syncLog.connectorNote}
                </span>
              </div>

              {activeForeignResult.offers.length === 0 ? (
                <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900">
                  Brak wyników dla zapytania "{foreignQuery}" w kraju {selectedForeignCountry}. Wybierz inny zawód lub wyczyść filtr miasta.
                </div>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {activeForeignResult.offers.map((offer) => (
                    <article
                      key={offer.id}
                      className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          <span>
                            {offer.country} · {offer.externalId} ·{' '}
                            <strong className="text-emerald-700 dark:text-emerald-400">{offer.status}</strong>
                          </span>
                          <span>
                            {offer.city}, {offer.country}
                          </span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{offer.title}</h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{offer.description}</p>
                        <div className="flex items-center justify-between text-xs pt-1">
                          <span className="text-slate-500 dark:text-slate-400">{offer.employerOrAgency}</span>
                          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                            {offer.salaryMin !== null
                              ? `${offer.salaryMin}${offer.salaryMax ? `–${offer.salaryMax}` : ''} ${offer.currency}/${offer.salaryPeriod === 'hourly' ? 'h' : 'msc'}`
                              : offer.contractType}
                          </span>
                        </div>
                      </div>
                      <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={savingCloudId === offer.id}
                            onClick={() => void handleSaveOfferCloud(offer)}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300 hover:text-blue-700"
                          >
                            <CloudUpload className="w-3.5 h-3.5" />
                            Zapisz w Firestore
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleQueueOfferOrListingToSocial({
                                id: offer.id,
                                title: offer.title,
                                city: offer.city,
                                country: offer.country,
                                rateLabel:
                                  offer.salaryMin !== null
                                    ? `${offer.salaryMin}${offer.salaryMax ? `–${offer.salaryMax}` : ''} ${offer.currency}`
                                    : offer.contractType,
                                targetTab: 'foreign_agencies',
                                sourceUrl: offer.sourceUrl,
                                requiresKraz: true,
                              })
                            }
                            className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-400 hover:underline"
                          >
                            <Send className="w-3 h-3" />
                            Kolejkuj do FB/IG
                          </button>
                        </div>
                        <a
                          href={offer.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
                        >
                          Źródło
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}
        </div>
      )}

      {/* ==================== TAB 4: DAROWIZNY BLIK 5/10/20 (SMS WYŁĄCZONY) ==================== */}
      {tab === 'donations' && (
        <div className="space-y-6">
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Konto wspierającego rozwój aplikacji mtcwork.ai.studio
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Darowizna BLIK działa natychmiastowo (100% kwoty zwiększa saldo twórcy).
              </div>
            </div>
            <select
              value={donorAccountId}
              onChange={(e) => setDonorAccountId(e.target.value)}
              className="px-3 py-2 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              {accounts
                .filter((a) => a.role !== 'creator')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.userName} ({a.availablePln.toFixed(2)} PLN)
                  </option>
                ))}
            </select>
          </div>

          {donationNotice && (
            <div className="px-4 py-2.5 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {donationNotice}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* BLIK 5 / 10 / 20 PLN — ACTIVE IMMEDIATELY */}
            <section className="border-2 border-blue-600 dark:border-blue-500 rounded-lg bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">
                    AKTYWNE OD ZARAZ · {donationsLive ? 'TRYB LIVE' : 'REJESTR DEMO'}
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    Darowizna BLIK na rozwój aplikacji (5 / 10 / 20 PLN)
                  </h2>
                </div>
                <Smartphone className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {DONATION_TIERS_PLN.map((tier) => (
                  <button
                    key={`blik-${tier}`}
                    type="button"
                    onClick={() => setBlikTier(tier)}
                    className={`py-3 px-3 rounded-md border text-center font-mono tabular-nums transition-colors ${
                      blikTier === tier
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-base font-semibold">{tier} PLN</div>
                    <div className="text-[11px] opacity-85">BLIK {tier}</div>
                  </button>
                ))}
              </div>

              <div className="space-y-2 text-xs">
                <label className="block text-[11px] text-slate-500 dark:text-slate-400">
                  6-cyfrowy kod BLIK
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={6}
                    value={blikCode}
                    onChange={(e) => setBlikCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-36 px-3 py-2 font-mono text-sm tracking-widest tabular-nums rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={!canWrite}
                    onClick={() => handleTriggerBlikDonation(blikTier)}
                    className="flex-1 py-2 px-4 rounded-md bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-45 whitespace-nowrap"
                  >
                    Przekaż BLIK {blikTier} PLN
                  </button>
                </div>
              </div>
            </section>

            {/* SMS PREMIUM — PAUSED / DISABLED TEMPORARILY */}
            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-slate-50/70 dark:bg-slate-900/60 p-5 space-y-4 opacity-80">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
                    WYŁĄCZONY TYMCZASOWO (PAUSED)
                  </div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                    SMS Premium (5 / 10 / 20 PLN) — Wstrzymany
                  </h2>
                </div>
                <PauseCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Kanał SMS Premium został wyłączony do czasu uruchomienia umowy z operatorem bramki SMS. Dotychczasowe wpisy historyczne są zachowane poniżej, a bieżące wsparcie twórcy odbywa się przez <strong>BLIK 5 / 10 / 20 PLN</strong>.
              </p>

              <div className="grid grid-cols-3 gap-2.5">
                {DONATION_TIERS_PLN.map((tier) => (
                  <button
                    key={`sms-disabled-${tier}`}
                    type="button"
                    disabled={!SMS_PREMIUM_ENABLED}
                    className="py-2.5 px-3 rounded-md border border-slate-200 dark:border-slate-800 text-center font-mono tabular-nums text-slate-400 cursor-not-allowed"
                  >
                    <div className="text-sm font-semibold">{tier} PLN</div>
                    <div className="text-[10px]">Wyłączony</div>
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled
                className="w-full py-2 px-4 rounded-md bg-slate-300 dark:bg-slate-800 text-slate-500 text-xs font-medium cursor-not-allowed"
              >
                SMS Premium wyłączony — użyj BLIK 5 / 10 / 20 PLN
              </button>
            </section>
          </div>

          {/* Donation Ledger Table */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Rejestr darowizn dla twórcy (BLIK + historia)
              </h3>
              <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                Łącznie netto twórcy: {formatPln(totalDonationsNet, locale)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-medium">Data</th>
                    <th className="py-2.5 px-3 font-medium">Kanał</th>
                    <th className="py-2.5 px-3 font-medium">Wspierający</th>
                    <th className="py-2.5 px-3 font-medium text-right">Brutto</th>
                    <th className="py-2.5 px-3 font-medium text-right">Netto twórcy</th>
                    <th className="py-2.5 px-4 font-medium">Referencja</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {donations.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatShortTime(d.createdAt)}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                        {d.method === 'blik' ? `BLIK ${d.tierPln} PLN` : `SMS ${d.tierPln} PLN (historia)`}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200">{d.donorLabel}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {d.grossPaidPln.toFixed(2)} PLN
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {d.creatorNetPln.toFixed(2)} PLN
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">{d.referenceCode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================== TAB 5: ANALIZA APLIKACJI & AUTOMATYZACJA FB / IG ==================== */}
      {tab === 'social_automation' && (
        <div className="space-y-6">
          {/* App Analysis Card */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Analiza gotowości mtcwork.ai.studio & Automatyzacja codzienna FB / IG
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={analysisLoading}
                  onClick={() => void loadSocialAnalysisAndState()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${analysisLoading ? 'animate-spin' : ''}`} />
                  Odśwież analizę
                </button>
                <button
                  type="button"
                  disabled={socialBusy || !canWrite}
                  onClick={() => void handleRunDailySocialCycle()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  Uruchom dzienny cykl publikacji FB / IG
                </button>
              </div>
            </div>

            {analysisReport && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[11px] text-slate-500">Płatności & Wsparcie</div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                    BLIK 5/10/20: AKTYWNY
                  </div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-400">
                    SMS Premium: WYŁĄCZONY
                  </div>
                </div>
                <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[11px] text-slate-500">Baza Cloud Firestore</div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {analysisReport.databaseStatus.collectionsCount} podkolekcji mtcWork*
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    {analysisReport.databaseStatus.databaseId}
                  </div>
                </div>
                <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[11px] text-slate-500">PUP & Rynki Zagraniczne</div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {analysisReport.jobFeedsStatus.pupTilesCount} woj. PUP · {analysisReport.jobFeedsStatus.foreignCountries.join('/')}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Ofert w cache: {analysisReport.jobFeedsStatus.cachedOffersTotal}
                  </div>
                </div>
                <div className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[11px] text-slate-500">Kanały FB / IG</div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                    {linkedSocialCount}/{socialChannels.length} linków podpiętych
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Transport: {analysisReport.socialAutomationStatus.deliveryTransport}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Social Channels Links Management */}
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Profil Główny FB, Główna Grupa FB, Instagram oraz Podpięte Grupy Zagraniczne i PUP
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Wklej docelowe linki URL (FB Profil, Główna Grupa FB, Instagram, Grupy użytkowników). Zapisują się w serwerze oraz w Twoim Firestore.
              </p>
            </div>

            <div className="space-y-3">
              {socialChannels.map((ch) => {
                const draftUrl = channelDraftUrls[ch.id] ?? ch.url;
                return (
                  <div
                    key={ch.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-md p-3 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-900 dark:text-white">{ch.name}</span>
                        <span className="ml-2 font-mono text-[11px] text-slate-500">
                          {ch.platform} · {ch.targetAppTab} · {ch.dailyTimeSlot}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px]">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ch.autoPublishDaily}
                            onChange={() => void handleToggleChannelFlag(ch, 'autoPublishDaily')}
                          />
                          Auto codziennie
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ch.bidirectionalSync}
                            onChange={() => void handleToggleChannelFlag(ch, 'bidirectionalSync')}
                          />
                          Dwukierunkowo (FB ↔ App)
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={draftUrl}
                        onChange={(e) =>
                          setChannelDraftUrls((prev) => ({ ...prev, [ch.id]: e.target.value }))
                        }
                        placeholder="Wklej link https://www.facebook.com/... lub https://instagram.com/..."
                        className="flex-1 px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-[11px] text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={socialBusy || !canWrite}
                        onClick={() => void handleSaveChannelUrl(ch)}
                        className="px-3 py-1.5 rounded bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium hover:opacity-90 whitespace-nowrap"
                      >
                        Zapisz link
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add Additional Attached FB Group */}
            {canWrite && (
              <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2 text-xs">
                <div className="font-medium text-slate-900 dark:text-white">
                  Podepnij dodatkową grupę FB (np. dodaną przez użytkowników lub agencję)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                  <input
                    type="text"
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="Nazwa grupy FB..."
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                  <input
                    type="url"
                    value={newGroupUrl}
                    onChange={(e) => setNewGroupUrl(e.target.value)}
                    placeholder="https://facebook.com/groups/..."
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
                  />
                  <select
                    value={newGroupOrigin}
                    onChange={(e) => setNewGroupOrigin(e.target.value as SocialChannelOrigin)}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="user_submitted">Grupa dodana przez użytkowników</option>
                    <option value="foreign_agencies_tab">Grupa Agencji Zagranicznych</option>
                    <option value="pup_office_tab">Grupa Urzędów Pracy (PUP)</option>
                  </select>
                  <select
                    value={newGroupScope}
                    onChange={(e) => {
                      const val = e.target.value as typeof newGroupScope;
                      setNewGroupScope(val);
                      setNewGroupTargetTab(
                        val === 'PL' ? 'user_postings' : 'foreign_agencies',
                      );
                    }}
                    className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="PL">Polska (PL)</option>
                    <option value="NL">Holandia (NL)</option>
                    <option value="DE">Niemcy (DE)</option>
                    <option value="BE">Belgia (BE)</option>
                    <option value="NO">Norwegia (NO)</option>
                    <option value="EU">EU / Wszystkie</option>
                  </select>
                  <button
                    type="button"
                    disabled={socialBusy || !newGroupName.trim()}
                    onClick={() => void handleAddAttachedGroup()}
                    className="px-3 py-1.5 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-45"
                  >
                    Podepnij grupę FB
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Inbound FB Import + Queue Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            {/* Inbound FB Post Import */}
            <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Import ogłoszenia z grupy FB → Aplikacja
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Wklej ogłoszenie z grupy FB (krajowej lub zagranicznej) — automatycznie geokoduje miasto, doda ofertę na pulpit i przygotuje cross-post na Główną Grupę FB.
              </p>
              <input
                type="text"
                value={inboundGroupName}
                onChange={(e) => setInboundGroupName(e.target.value)}
                placeholder="Nazwa źródłowej grupy FB"
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={inboundTargetTab}
                  onChange={(e) => setInboundTargetTab(e.target.value as SocialTargetAppTab)}
                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="user_postings">Pulpit Główny / Zlecenia</option>
                  <option value="foreign_agencies">Zakładka Zagranica</option>
                  <option value="pup_offices">Zakładka PUP</option>
                </select>
                <select
                  value={inboundCountry}
                  onChange={(e) =>
                    setInboundCountry(e.target.value as 'PL' | 'NL' | 'DE' | 'BE' | 'NO')
                  }
                  className="px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  <option value="PL">PL</option>
                  <option value="NL">NL</option>
                  <option value="DE">DE</option>
                  <option value="BE">BE</option>
                  <option value="NO">NO</option>
                </select>
              </div>
              <input
                type="text"
                value={inboundTitle}
                onChange={(e) => setInboundTitle(e.target.value)}
                placeholder="Tytuł ogłoszenia z FB..."
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={inboundCity}
                  onChange={(e) => setInboundCity(e.target.value)}
                  placeholder="Miasto (do Geo)"
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={inboundRate}
                  onChange={(e) => setInboundRate(e.target.value)}
                  placeholder="Stawka"
                  className="px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <textarea
                rows={2}
                value={inboundDesc}
                onChange={(e) => setInboundDesc(e.target.value)}
                placeholder="Treść ogłoszenia..."
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={socialBusy || !canWrite || !inboundTitle.trim() || !inboundCity.trim()}
                onClick={() => void handleImportInboundFb()}
                className="w-full py-2 rounded bg-blue-700 text-white font-medium hover:bg-blue-800 disabled:opacity-45"
              >
                Importuj do aplikacji + Kolejkuj Hub
              </button>
            </section>

            {/* Daily Queue List */}
            <section className="xl:col-span-2 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Kolejka dziennej publikacji FB / IG ({socialQueue.length})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Kliknij „Kopiuj treść” lub „Otwórz grupę FB”, a po wrzuceniu oznacz „Opublikowane”.
                </span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[520px] overflow-y-auto">
                {socialQueue.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Kolejka pusta — kliknij „Uruchom dzienny cykl publikacji FB / IG” powyżej albo „FB/IG” przy dowolnej ofercie.
                  </div>
                ) : (
                  socialQueue.map((item) => (
                    <div key={item.id} className="p-4 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {item.headline}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {item.targetPlatform} · {item.scheduledDateKey} {item.scheduledTime} ·{' '}
                          <strong
                            className={
                              item.status === 'published' || item.status === 'dispatched_webhook'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-blue-700 dark:text-blue-400'
                            }
                          >
                            {item.status}
                          </strong>
                        </span>
                      </div>
                      <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded p-2.5">
                        {item.captionText}
                      </pre>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">{item.deliveryNote}</span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyCaption(item.captionText)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <Copy className="w-3 h-3" />
                            Kopiuj post
                          </button>
                          {item.targetUrl && (
                            <a
                              href={item.targetUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-400 hover:underline"
                            >
                              Otwórz FB/IG
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                          {item.status !== 'published' && (
                            <button
                              type="button"
                              onClick={() => void handleQueueStatusChange(item.id, 'published')}
                              className="px-2.5 py-1 rounded bg-emerald-700 text-white hover:bg-emerald-800"
                            >
                              Opublikowane
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ==================== TAB 6: BAZA FIRESTORE & LOGI SYNC ==================== */}
      {tab === 'schema_api' && (
        <div className="space-y-5">
          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Cloud Firestore (`ai-studio-mtcos-...`) & On-Demand API Endpoints
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                <div className="font-semibold text-blue-700 dark:text-blue-400">
                  /users/{'{uid}'}/mtcWorkAccounts · mtcWorkDonations · mtcWorkJobPostings
                </div>
                <div className="text-slate-600 dark:text-slate-400 font-sans mt-1">
                  Podkolekcje kont bilansowych, darowizn BLIK 5/10/20 oraz zapisanych ofert pracy z zachowaniem reguł właściciela.
                </div>
              </div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                <div className="font-semibold text-blue-700 dark:text-blue-400">
                  /users/{'{uid}'}/mtcWorkSocialChannels · mtcWorkSocialQueue
                </div>
                <div className="text-slate-600 dark:text-slate-400 font-sans mt-1">
                  Zapisane linki profilu FB, Głównej Grupy FB, Instagrama i podpiętych grup oraz kolejka codziennej publikacji.
                </div>
              </div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                <div className="font-semibold text-blue-700 dark:text-blue-400">
                  GET /api/jobs/by-tile/:tileId?q=&city=
                </div>
                <div className="text-slate-600 dark:text-slate-400 font-sans mt-1">
                  Wszystkie 16 województw PUP + filtrowanie po mieście i słowie kluczowym (`GET /api/jobs` zwraca 403).
                </div>
              </div>
              <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                <div className="font-semibold text-blue-700 dark:text-blue-400">
                  GET /api/jobs/foreign/:country?q=&city=
                </div>
                <div className="text-slate-600 dark:text-slate-400 font-sans mt-1">
                  Dedykowane pulpity krajowe `NL`, `DE`, `BE`, `NO` z tłumaczeniem polskich nazw zawodów (`malarz`, `stolarz`, `pomocnik`).
                </div>
              </div>
            </div>
          </section>

          <section className="border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Historia uruchomień On-Demand ({syncLogs.length})
              </h3>
              <button
                type="button"
                onClick={() => void fetchRecentLogs()}
                className="text-xs text-blue-700 dark:text-blue-400 hover:underline"
              >
                Odśwież logi
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 font-medium">Trigger</th>
                    <th className="py-2.5 px-3 font-medium">Target</th>
                    <th className="py-2.5 px-3 font-medium text-right">Cache</th>
                    <th className="py-2.5 px-3 font-medium text-right">Offers</th>
                    <th className="py-2.5 px-3 font-medium text-right">ms</th>
                    <th className="py-2.5 px-4 font-medium">Connector Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {syncLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-slate-500 dark:text-slate-400">
                        Brak zarejestrowanych zapytań — przejdź na Pulpit PUP lub Pulpit Zagranica.
                      </td>
                    </tr>
                  ) : (
                    syncLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 px-4 font-mono">{log.triggerType}</td>
                        <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">
                          {log.tileId || `${log.queryLat?.toFixed(2)}, ${log.queryLon?.toFixed(2)} (${log.radiusKm}km)`}
                        </td>
                        <td className="py-2 px-3 text-right font-mono">{log.cacheHit ? 'HIT' : 'MISS'}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{log.fetchedCount}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{log.durationMs}</td>
                        <td className="py-2 px-4 text-slate-500 dark:text-slate-400 truncate max-w-xs">
                          {log.connectorNote}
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
  );
}
