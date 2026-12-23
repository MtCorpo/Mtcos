import { useMemo, useState, type SVGProps } from 'react';
import {
  Award,
  Check,
  Crown,
  EyeOff,
  Flame,
  Lock,
  Palette,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { syncChecksumHex } from '../lib/crypto';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { hasModulePermission } from '../lib/rbacEngine';
import { calculateChannelPrice, DEFAULT_PRICING_RULES, resolvePricingRule } from '../lib/syndicationEngine';
import type {
  ActiveSession,
  CanonicalProduct,
  DilloMemCategory,
  DilloMemQuotaState,
  DilloMemRecord,
  DilloMemTierId,
  Locale,
  WearGarmentType,
} from '../types/mtc';

interface DilloMemStudioProps {
  locale: Locale;
  session: ActiveSession;
  memes: DilloMemRecord[];
  quota: DilloMemQuotaState;
  onSaveMeme: (meme: DilloMemRecord, consumePublishCredit: boolean) => void;
  onUpdateMeme: (memeId: string, patch: Partial<DilloMemRecord>) => void;
  onNotifyCreatorSelected: (meme: DilloMemRecord, royaltyPct: number, badge: string) => void;
  onUpgradeQuota: (tierId: DilloMemTierId, billingCycle: '24h' | '30d' | 'free', addCredits?: number) => void;
  onPublishWearToMarketplace: (meme: DilloMemRecord, product: CanonicalProduct) => void;
}

const CATEGORY_META: Record<
  DilloMemCategory,
  {
    labelPl: string;
    labelEn: string;
    bgFrom: string;
    bgTo: string;
    accent: string;
    sampleTop: string[];
    sampleBottom: string[];
  }
> = {
  milosc: {
    labelPl: 'Miłość',
    labelEn: 'Love',
    bgFrom: '#4c0519',
    bgTo: '#9f1239',
    accent: '#fb7185',
    sampleTop: ['GDY KROKODYL PATRZY NA CIEBIE', 'SERCE CITES BIJE MOCNIEJ', 'MIŁOŚĆ PONAD SZUWARY'],
    sampleBottom: ['JAK NA ŚWIEŻĄ RYBKĘ O 6:00', 'GDY KUPUJESZ KARTĘ OPIEKUNA ZOO', 'BO RAZEM CHRONIMY GATUNKI'],
  },
  cyberpunk: {
    labelPl: 'Cyberpunk',
    labelEn: 'Cyberpunk',
    bgFrom: '#0f172a',
    bgTo: '#312e81',
    accent: '#22d3ee',
    sampleTop: ['DILLOBOT v2077 ONLINE', 'WSZCZEP ISO 11784 AKTYWNY', 'NEONOWY BAGIENNY GUARDIAN'],
    sampleBottom: ['CZIP ZESKANOWANY, WODA 28°C', 'ZERO NIELEGALNYCH DRONÓW W ZOO', 'SYNCHRONIZACJA HASH SHA-256'],
  },
  techno: {
    labelPl: 'Techno',
    labelEn: 'Techno',
    bgFrom: '#09090b',
    bgTo: '#064e3b',
    accent: '#34d399',
    sampleTop: ['140 BPM W STREFIE TROPIKALNEJ', 'BASS LINE Z BAGNA NR 4', 'DJ DILLO NA KONSOLECIE'],
    sampleBottom: ['KROKODYLE TAŃCZĄ DO RANA', 'DROP KOLEKCJI MEMCOLLECTIONWEAR', 'BEZ SNU — TYLKO EKO RAVE'],
  },
  losowy: {
    labelPl: 'Losowy',
    labelEn: 'Random',
    bgFrom: '#1e293b',
    bgTo: '#14532d',
    accent: '#facc15',
    sampleTop: ['PONIEDZIAŁEK RANO NA BASENIE', 'KIEDY PYTASZ CZY TO PLUSZAK', 'TRYB KROKODYLA: WYBIERAM SPOKÓJ'],
    sampleBottom: ['A KROKODYL MA WŁASNY CERTYFIKAT', 'NIE — TO SYMBOLICZNA ADOPCJA EN-71', 'DOBRZE, ŻE JEST GENERATOR DILLOMEM'],
  },
};

const TIER_PACKAGES: {
  id: DilloMemTierId;
  name: string;
  genLimit: string;
  pubLimitLabel: string;
  dailyLimit: number | null;
  price24h: string;
  price30d: string;
  perks: string;
}[] = [
  {
    id: 'start',
    name: 'Pakiet Darmowy (Start)',
    genLimit: 'Bez limitu',
    pubLimitLabel: '5 publikacji / dzień',
    dailyLimit: 5,
    price24h: '0,00 zł',
    price30d: '0,00 zł',
    perks: 'Kategorie podstawowe (Miłość, Cyberpunk, Techno, Losowy). Ochrona współwłasności praw.',
  },
  {
    id: 'croco_plus',
    name: 'Pakiet Croco Plus',
    genLimit: 'Bez limitu',
    pubLimitLabel: '15 publikacji / dzień (+10 ekstra)',
    dailyLimit: 15,
    price24h: '4,99 zł',
    price30d: '19,99 zł',
    perks: 'Wszystkie kategorie + publikacja HD bez dodatkowego znaku wodnego na social media.',
  },
  {
    id: 'croco_pro',
    name: 'Pakiet Croco Pro',
    genLimit: 'Bez limitu',
    pubLimitLabel: '55 publikacji / dzień (+50 ekstra)',
    dailyLimit: 55,
    price24h: '19,99 zł',
    price30d: '59,99 zł',
    perks: 'Priorytetowe tagowanie do konkursu MemCollectionWear + unikatowe motywy krokodyli.',
  },
  {
    id: 'croco_unlimited',
    name: 'Pakiet Croco Unlimited',
    genLimit: 'Bez limitu',
    pubLimitLabel: 'Bez limitu',
    dailyLimit: null,
    price24h: '39,99 zł',
    price30d: '119,99 zł',
    perks: 'Nielimitowana publikacja VIP, odznaka VIP, najwyższy priorytet do kolekcji odzieżowej.',
  },
];

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildMemeSvgMarkup(meme: {
  category: DilloMemCategory;
  topCaption: string;
  bottomCaption: string;
  authorAlias: string;
  motifVariant: number;
  licenseHash: string;
}): string {
  const meta = CATEGORY_META[meme.category];
  const top = escapeXml(meme.topCaption.toUpperCase().slice(0, 48));
  const bottom = escapeXml(meme.bottomCaption.toUpperCase().slice(0, 52));
  const badgeTag =
    meme.category === 'milosc'
      ? 'LOVE CROCO'
      : meme.category === 'cyberpunk'
        ? 'CYBER-ISO 2077'
        : meme.category === 'techno'
          ? '140 BPM RAVE'
          : 'CROCO RANDOM';
  const eyeColor = meme.category === 'cyberpunk' ? '#22d3ee' : meme.category === 'techno' ? '#34d399' : '#facc15';
  const glasses =
    meme.category === 'cyberpunk'
      ? `<rect x="172" y="160" width="96" height="26" rx="6" fill="#06b6d4" fill-opacity="0.85" stroke="#cffafe" stroke-width="2"/>`
      : meme.category === 'techno'
        ? `<rect x="170" y="162" width="42" height="22" rx="4" fill="#09090b" stroke="#34d399" stroke-width="2.5"/><rect x="224" y="162" width="42" height="22" rx="4" fill="#09090b" stroke="#34d399" stroke-width="2.5"/>`
        : meme.category === 'milosc'
          ? `<path d="M210 120 C210 112 222 108 228 118 C234 108 246 112 246 120 C246 132 228 142 228 142 C228 142 210 132 210 120 Z" fill="#fb7185"/>`
          : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 460" width="460" height="460">
  <defs>
    <linearGradient id="bg-${meme.motifVariant}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${meta.bgFrom}"/>
      <stop offset="100%" stop-color="${meta.bgTo}"/>
    </linearGradient>
  </defs>
  <rect width="460" height="460" rx="18" fill="url(#bg-${meme.motifVariant})"/>
  <circle cx="230" cy="235" r="135" fill="${meta.accent}" fill-opacity="0.14"/>
  <rect x="20" y="18" width="420" height="58" rx="8" fill="#020617" fill-opacity="0.72"/>
  <text x="230" y="53" text-anchor="middle" font-family="sans-serif" font-size="17" font-weight="800" fill="#ffffff">${top || 'DILLOCROCODILLO MEM'}</text>

  <!-- Stylized Dillo Crocodile Character -->
  <ellipse cx="230" cy="258" rx="92" ry="62" fill="#15803d" stroke="#86efac" stroke-width="3"/>
  <path d="M138 250 Q105 235 88 262 Q108 282 142 272 Z" fill="#166534" stroke="#86efac" stroke-width="2.5"/>
  <rect x="172" y="148" width="122" height="72" rx="34" fill="#16a34a" stroke="#bbf7d0" stroke-width="3"/>
  <rect x="238" y="184" width="112" height="38" rx="18" fill="#22c55e" stroke="#dcfce7" stroke-width="2.5"/>
  <circle cx="195" cy="172" r="9" fill="#ffffff"/><circle cx="197" cy="172" r="4" fill="#020617"/>
  <circle cx="240" cy="172" r="9" fill="#ffffff"/><circle cx="242" cy="172" r="4" fill="#020617"/>
  <circle cx="328" cy="198" r="4" fill="${eyeColor}"/>
  <path d="M255 218 L263 227 L271 218 L279 227 L287 218 L295 227 L303 218" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>
  ${glasses}
  <ellipse cx="230" cy="278" rx="56" ry="26" fill="#bbf7d0" fill-opacity="0.35"/>

  <rect x="20" y="360" width="420" height="58" rx="8" fill="#020617" fill-opacity="0.78"/>
  <text x="230" y="395" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="700" fill="${meta.accent}">${bottom || 'MEMCOLLECTIONWEAR MTC OS'}</text>
  <text x="24" y="442" font-family="monospace" font-size="10" fill="#cbd5e1">${badgeTag} · @${escapeXml(meme.authorAlias)}</text>
  <text x="436" y="442" text-anchor="end" font-family="monospace" font-size="10" fill="#94a3b8">© DilloCrocodillo + Twórca · ${meme.licenseHash.slice(0, 8)}</text>
</svg>`;
}

function CrocodileMemePreview({
  meme,
  protectedView,
  onShieldTrigger,
}: {
  meme: {
    category: DilloMemCategory;
    topCaption: string;
    bottomCaption: string;
    authorAlias: string;
    motifVariant: number;
    licenseHash: string;
  };
  protectedView: boolean;
  onShieldTrigger: () => void;
}) {
  const meta = CATEGORY_META[meme.category];

  return (
    <div
      onContextMenu={(e) => {
        if (protectedView) {
          e.preventDefault();
          onShieldTrigger();
        }
      }}
      className={`relative rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-950 ${
        protectedView ? 'select-none' : ''
      }`}
    >
      <svg
        viewBox="0 0 460 460"
        className="w-full h-auto block pointer-events-none"
        role="img"
        aria-label="DilloMem Crocodile Preview"
      >
        <defs>
          <linearGradient id={`preview-bg-${meme.motifVariant}-${meme.category}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={meta.bgFrom} />
            <stop offset="100%" stopColor={meta.bgTo} />
          </linearGradient>
        </defs>
        <rect width="460" height="460" fill={`url(#preview-bg-${meme.motifVariant}-${meme.category})`} />
        <circle cx="230" cy="235" r="145" fill={meta.accent} fillOpacity="0.14" />
        <rect x="18" y="18" width="424" height="58" rx="8" fill="#020617" fillOpacity="0.72" />
        <text
          x="230"
          y="53"
          textAnchor="middle"
          fontFamily="sans-serif"
          fontSize="16"
          fontWeight="800"
          fill="#ffffff"
        >
          {(meme.topCaption || 'DILLOCROCODILLO MEM').toUpperCase().slice(0, 44)}
        </text>

        <ellipse cx="230" cy="258" rx="92" ry="62" fill="#15803d" stroke="#86efac" strokeWidth="3" />
        <path
          d="M138 250 Q105 235 88 262 Q108 282 142 272 Z"
          fill="#166534"
          stroke="#86efac"
          strokeWidth="2.5"
        />
        <rect x="172" y="148" width="122" height="72" rx="34" fill="#16a34a" stroke="#bbf7d0" strokeWidth="3" />
        <rect x="238" y="184" width="112" height="38" rx="18" fill="#22c55e" stroke="#dcfce7" strokeWidth="2.5" />
        <circle cx="195" cy="172" r="9" fill="#ffffff" />
        <circle cx="197" cy="172" r="4" fill="#020617" />
        <circle cx="240" cy="172" r="9" fill="#ffffff" />
        <circle cx="242" cy="172" r="4" fill="#020617" />
        <circle cx="328" cy="198" r="4" fill={meta.accent} />
        <path
          d="M255 218 L263 227 L271 218 L279 227 L287 218 L295 227 L303 218"
          fill="none"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {meme.category === 'cyberpunk' && (
          <rect
            x="172"
            y="160"
            width="96"
            height="26"
            rx="6"
            fill="#06b6d4"
            fillOpacity="0.85"
            stroke="#cffafe"
            strokeWidth="2"
          />
        )}
        {meme.category === 'techno' && (
          <>
            <rect x="170" y="162" width="42" height="22" rx="4" fill="#09090b" stroke="#34d399" strokeWidth="2.5" />
            <rect x="224" y="162" width="42" height="22" rx="4" fill="#09090b" stroke="#34d399" strokeWidth="2.5" />
          </>
        )}
        {meme.category === 'milosc' && (
          <path
            d="M210 120 C210 112 222 108 228 118 C234 108 246 112 246 120 C246 132 228 142 228 142 C228 142 210 132 210 120 Z"
            fill="#fb7185"
          />
        )}
        <ellipse cx="230" cy="278" rx="56" ry="26" fill="#bbf7d0" fillOpacity="0.35" />

        <rect x="18" y="360" width="424" height="58" rx="8" fill="#020617" fillOpacity="0.78" />
        <text
          x="230"
          y="395"
          textAnchor="middle"
          fontFamily="sans-serif"
          fontSize="14.5"
          fontWeight="700"
          fill={meta.accent}
        >
          {(meme.bottomCaption || 'MEMCOLLECTIONWEAR MTC OS').toUpperCase().slice(0, 48)}
        </text>
        <text x="22" y="442" fontFamily="monospace" fontSize="10" fill="#cbd5e1">
          {meta.labelPl.toUpperCase()} · @{meme.authorAlias}
        </text>
        <text x="438" y="442" textAnchor="end" fontFamily="monospace" fontSize="10" fill="#94a3b8">
          © DilloCrocodillo + Twórca · {meme.licenseHash.slice(0, 8)}
        </text>
      </svg>

      {protectedView && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center opacity-25 -rotate-12"
        >
          <div className="font-mono text-xs tracking-widest font-bold text-white border border-white/60 px-3 py-1 rounded">
            FLAG_SECURE · ANTI-SCREENSHOT SHIELD
          </div>
          <div className="font-mono text-[10px] text-slate-200 mt-1">
            © DilloCrocodillo + @{meme.authorAlias}
          </div>
        </div>
      )}
    </div>
  );
}

function ApparelPrintMockup({
  garmentType,
  meme,
}: {
  garmentType: WearGarmentType;
  meme: DilloMemRecord;
} & SVGProps<SVGSVGElement>) {
  const meta = CATEGORY_META[meme.category];
  return (
    <div className="relative rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 p-4 flex flex-col items-center">
      <svg viewBox="0 0 260 220" className="w-56 h-48">
        {garmentType === 'cap' ? (
          <>
            <path d="M55 125 C55 68 205 68 205 125 Z" fill="#0f172a" stroke="#475569" strokeWidth="3" />
            <path d="M48 125 Q130 154 222 128 Q165 112 48 125 Z" fill="#1e293b" stroke="#64748b" strokeWidth="2.5" />
          </>
        ) : garmentType === 'accessory' ? (
          <>
            <path d="M92 60 C92 26 168 26 168 60" fill="none" stroke="#15803d" strokeWidth="6" />
            <rect x="65" y="60" width="130" height="140" rx="8" fill="#0f172a" stroke="#475569" strokeWidth="3" />
          </>
        ) : (
          <>
            <path
              d={
                garmentType === 'hoodie'
                  ? 'M78 36 L104 24 L156 24 L182 36 L225 68 L206 108 L182 94 L182 198 L78 198 L78 94 L54 108 L35 68 Z'
                  : 'M82 36 L106 26 L154 26 L178 36 L222 62 L204 100 L180 88 L180 196 L80 196 L80 88 L56 100 L38 62 Z'
              }
              fill="#0f172a"
              stroke="#475569"
              strokeWidth="3"
            />
            {garmentType === 'hoodie' && (
              <path d="M104 24 Q130 56 156 24" fill="#1e293b" stroke="#64748b" strokeWidth="2" />
            )}
          </>
        )}

        {/* Embedded Meme Print Box */}
        <rect
          x="94"
          y={garmentType === 'cap' ? '74' : '78'}
          width="72"
          height={garmentType === 'cap' ? '44' : '72'}
          rx="6"
          fill={meta.bgTo}
          stroke={meta.accent}
          strokeWidth="2"
        />
        <ellipse
          cx="130"
          cy={garmentType === 'cap' ? '96' : '112'}
          rx="20"
          ry="13"
          fill="#16a34a"
          stroke="#bbf7d0"
          strokeWidth="1.5"
        />
        <text
          x="130"
          y={garmentType === 'cap' ? '114' : '142'}
          textAnchor="middle"
          fontFamily="monospace"
          fontSize="7"
          fontWeight="700"
          fill="#ffffff"
        >
          {meme.title.slice(0, 14).toUpperCase()}
        </text>
      </svg>
      <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300 mt-1">
        MemCollectionWear · {garmentType.toUpperCase()} · @{meme.authorAlias}
      </div>
    </div>
  );
}

export function DilloMemStudio({
  locale,
  session,
  memes,
  quota,
  onSaveMeme,
  onUpdateMeme,
  onNotifyCreatorSelected,
  onUpgradeQuota,
  onPublishWearToMarketplace,
}: DilloMemStudioProps) {
  const isAdmin = session.mode === 'master_admin';
  const canWrite = hasModulePermission(session, 'reptiles', 'write');
  const canApproveWear = isAdmin || hasModulePermission(session, 'syndication', 'approve');
  const screenProtected = !isAdmin;

  // Generator state (unlimited free generation)
  const [category, setCategory] = useState<DilloMemCategory>('cyberpunk');
  const [motifVariant, setMotifVariant] = useState<number>(1);
  const [topCaption, setTopCaption] = useState<string>(CATEGORY_META.cyberpunk.sampleTop[0]);
  const [bottomCaption, setBottomCaption] = useState<string>(CATEGORY_META.cyberpunk.sampleBottom[0]);
  const [description, setDescription] = useState<string>(
    'Unikatowy DilloMem wygenerowany na własnych zasobach graficznych DilloCrocodillo.',
  );
  const [title, setTitle] = useState<string>('DilloBot v2077 Guardian');
  const [authorAlias, setAuthorAlias] = useState<string>(
    isAdmin ? 'AdminCroco' : `AnonCroco#${session.codeId?.slice(-4) || '7412'}`,
  );
  const [coOwnershipAccepted, setCoOwnershipAccepted] = useState<boolean>(true);
  const [publishChannels, setPublishChannels] = useState<('profile' | 'facebook' | 'instagram' | 'tiktok')[]>([
    'profile',
    'facebook',
  ]);
  const [generationCount, setGenerationCount] = useState<number>(1);
  const [shieldAlerts, setShieldAlerts] = useState<number>(0);
  const [showTierModal, setShowTierModal] = useState<boolean>(false);

  // Admin MemCollectionWear publishing state
  const [selectedWearMemeId, setSelectedWearMemeId] = useState<string>(
    memes.find((m) => m.candidateForWear)?.id ?? memes[0]?.id ?? '',
  );
  const [wearGarment, setWearGarment] = useState<WearGarmentType>('tshirt');
  const [wearBaseCostPln, setWearBaseCostPln] = useState<number>(48);
  const [wearStock, setWearStock] = useState<number>(45);
  const [wearRoyaltyPct, setWearRoyaltyPct] = useState<number>(8);
  const [wearSizes, setWearSizes] = useState<string[]>(['S', 'M', 'L', 'XL']);
  const [wearBadge, setWearBadge] = useState<string>('Twórca MemCollectionWear 2026');
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'published' | 'candidate' | 'marketplace'>('all');

  const draftLicenseHash = useMemo(
    () => syncChecksumHex(`${category}|${topCaption}|${bottomCaption}|${authorAlias}|v${generationCount}`),
    [category, topCaption, bottomCaption, authorAlias, generationCount],
  );

  // Compute remaining daily publications
  const dailyAllowance = useMemo(() => {
    if (isAdmin || quota.tierId === 'admin' || quota.tierId === 'croco_unlimited') {
      return Number.POSITIVE_INFINITY;
    }
    const base =
      quota.tierId === 'croco_pro' ? 55 : quota.tierId === 'croco_plus' ? 15 : 5;
    return base + quota.extraOneTimeCredits;
  }, [isAdmin, quota]);

  const remainingToday = Number.isFinite(dailyAllowance)
    ? Math.max(0, dailyAllowance - quota.publishedTodayCount)
    : Number.POSITIVE_INFINITY;
  const canPublishNow = Number.isFinite(remainingToday) ? remainingToday > 0 : true;

  const handleRandomGenerate = (nextCat?: DilloMemCategory) => {
    const targetCat = nextCat ?? category;
    const meta = CATEGORY_META[targetCat];
    const nextVariant = ((motifVariant + 1) % 3) + 1;
    const tIdx = Math.floor(Math.random() * meta.sampleTop.length);
    const bIdx = Math.floor(Math.random() * meta.sampleBottom.length);
    setCategory(targetCat);
    setMotifVariant(nextVariant);
    setTopCaption(meta.sampleTop[tIdx]);
    setBottomCaption(meta.sampleBottom[bIdx]);
    setTitle(`DilloMem ${meta.labelPl} #${generationCount + 1}`);
    setGenerationCount((c) => c + 1);
  };

  const handleSaveDraftOrPublish = (publishNow: boolean) => {
    if (!canWrite || !coOwnershipAccepted) return;
    if (publishNow && !canPublishNow) {
      setShowTierModal(true);
      return;
    }
    const now = new Date().toISOString();
    const record: DilloMemRecord = {
      id: `dmem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      title: title.trim() || `DilloMem ${CATEGORY_META[category].labelPl}`,
      topCaption: topCaption.trim(),
      bottomCaption: bottomCaption.trim(),
      description: description.trim(),
      category,
      motifVariant,
      accentHex: CATEGORY_META[category].accent,
      authorAlias: authorAlias.trim() || 'AnonCroco',
      createdAt: now,
      publishedAt: publishNow ? now : null,
      publishedDestinations: publishNow ? publishChannels : [],
      coOwnershipAccepted: true,
      licenseHash: draftLicenseHash,
      copyrightNotice:
        'Współwłasność praw autorskich: DilloCrocodillo / MTC OS (postacie i baza) + Twórca (kompozycja i tekst).',
      candidateForWear: false,
      wearCollectionStatus: 'none',
    };
    onSaveMeme(record, publishNow);
    setSelectedWearMemeId(record.id);
  };

  const selectedWearMeme = memes.find((m) => m.id === selectedWearMemeId) ?? memes[0] ?? null;

  const estimatedMarketplacePrice = useMemo(() => {
    if (!selectedWearMeme) return null;
    const dummyProd = {
      id: 'preview',
      sku: 'MCW-PREVIEW',
      ean: '5900000000000',
      entityId: 'dillocrocodillo' as const,
      title: selectedWearMeme.title,
      producerDescription: '',
      entityTemplateDescription: '',
      categoryKey: 'apparel_hoodie',
      categoryLabelEn: 'Apparel',
      categoryLabelPl: 'Odzież',
      sourceType: 'sewing_studio' as const,
      supplierName: 'DilloCrocodillo',
      imageUrl: null,
      baseCostNetPln: Math.max(10, wearBaseCostPln),
      weightKg: 0.38,
      isOversizedPallet: false,
      isRegulatedMedical: false,
      hasCeEn71: true,
      condition: 'new' as const,
      totalPhysicalStock: wearStock,
      safetyStockBuffer: 3,
      reservedStock: 0,
      stockStrategy: 'proportional' as const,
      stockVersion: 1,
      variants: [],
      channelStates: {} as CanonicalProduct['channelStates'],
      pricingOverrides: {},
      updatedAt: '',
    };
    const rule = resolvePricingRule(dummyProd, 'allegro', DEFAULT_PRICING_RULES);
    return calculateChannelPrice(Math.max(10, wearBaseCostPln), rule);
  }, [selectedWearMeme, wearBaseCostPln, wearStock]);

  const handlePublishWearProduct = () => {
    if (!selectedWearMeme || !canApproveWear) return;
    const now = new Date().toISOString();
    const garmentLabels: Record<WearGarmentType, { pl: string; en: string; skuPrefix: string; weight: number }> = {
      tshirt: { pl: 'Koszulka Organic', en: 'Organic T-Shirt', skuPrefix: 'TSH', weight: 0.28 },
      hoodie: { pl: 'Bluza Hoodie Classic', en: 'Classic Hoodie', skuPrefix: 'HOD', weight: 0.65 },
      cap: { pl: 'Czapka Croco Cap', en: 'Croco Cap', skuPrefix: 'CAP', weight: 0.16 },
      accessory: { pl: 'Torba / Akcesorium', en: 'Tote & Accessory', skuPrefix: 'ACC', weight: 0.24 },
    };
    const gInfo = garmentLabels[wearGarment];
    const sku = `MCW-${gInfo.skuPrefix}-${selectedWearMeme.id.slice(-4).toUpperCase()}`;
    const svgData = `data:image/svg+xml;utf8,${encodeURIComponent(
      buildMemeSvgMarkup({
        category: selectedWearMeme.category,
        topCaption: selectedWearMeme.topCaption,
        bottomCaption: selectedWearMeme.bottomCaption,
        authorAlias: selectedWearMeme.authorAlias,
        motifVariant: selectedWearMeme.motifVariant,
        licenseHash: selectedWearMeme.licenseHash,
      }),
    )}`;

    const variants = (wearSizes.length > 0 ? wearSizes : ['M', 'L']).map((sz, i) => ({
      sku: `${sku}-${sz}`,
      label: `Rozmiar ${sz}`,
      attributes: { Size: sz, Collection: 'MemCollectionWear', License: selectedWearMeme.licenseHash.slice(0, 8) },
      stockDelta: Math.floor(wearStock / Math.max(1, wearSizes.length)),
      ean: `59044${String(Date.now() + i).slice(-8)}`,
    }));

    const makeChannelState = (ch: 'olx' | 'allegro' | 'temu' | 'ebay' | 'amazon') => ({
      channelId: ch,
      status: 'published' as const,
      externalListingId: `${ch.toUpperCase()}-MCW-${Date.now().toString().slice(-5)}`,
      allocatedStock: Math.max(1, Math.floor((wearStock - 3) / 5)),
      allocationWeightPct: ch === 'allegro' ? 35 : ch === 'amazon' ? 25 : 13,
      priorityRank: ch === 'allegro' ? 1 : ch === 'amazon' ? 2 : 3,
      lastSyncedAt: now,
      templateMode: 'entity_template' as const,
    });

    const newProduct: CanonicalProduct = {
      id: `prod-mcw-${Date.now().toString(36)}`,
      sku,
      ean: `59044${String(Date.now()).slice(-8)}`,
      entityId: 'dillocrocodillo',
      title: `MemCollectionWear ${gInfo.pl}: ${selectedWearMeme.title}`,
      producerDescription: `Oficjalna limitowana seria odzieży MemCollectionWear na bazie zwycięskiego mema społeczności (@${selectedWearMeme.authorAlias}). Podział praw: ${selectedWearMeme.copyrightNotice} Tantiemy twórcy: ${wearRoyaltyPct}%.`,
      entityTemplateDescription: `Limitowana odzież DilloCrocodillo MemCollectionWear — ${gInfo.pl} z unikatowym nadrukiem "${selectedWearMeme.title}" (Twórca: @${selectedWearMeme.authorAlias}, Odznaka: ${wearBadge}). Materiał organiczny GOTS/OEKO-TEX, separacja danych płatniczych i profilu społecznościowego zgodnie z regulaminem MTC OS.`,
      categoryKey: 'apparel_hoodie',
      categoryLabelEn: `MemCollectionWear · ${gInfo.en}`,
      categoryLabelPl: `MemCollectionWear · ${gInfo.pl}`,
      sourceType: 'sewing_studio',
      supplierName: 'DilloCrocodillo MemCollectionWear Atelier',
      imageUrl: svgData,
      imageKind: 'photo',
      baseCostNetPln: Math.max(10, wearBaseCostPln),
      weightKg: gInfo.weight,
      isOversizedPallet: false,
      isRegulatedMedical: false,
      hasCeEn71: true,
      condition: 'new',
      totalPhysicalStock: Math.max(1, wearStock),
      safetyStockBuffer: Math.min(3, Math.floor(wearStock * 0.1)),
      reservedStock: 0,
      stockStrategy: 'proportional',
      stockVersion: 1,
      variants,
      channelStates: {
        olx: makeChannelState('olx'),
        allegro: makeChannelState('allegro'),
        temu: makeChannelState('temu'),
        ebay: makeChannelState('ebay'),
        amazon: makeChannelState('amazon'),
      },
      pricingOverrides: {},
      updatedAt: now,
    };

    onPublishWearToMarketplace(selectedWearMeme, newProduct);
  };

  const filteredMemes = useMemo(() => {
    return memes.filter((m) => {
      if (galleryFilter === 'published') return Boolean(m.publishedAt);
      if (galleryFilter === 'candidate') return m.candidateForWear;
      if (galleryFilter === 'marketplace') return m.wearCollectionStatus === 'published_marketplace';
      return true;
    });
  }, [memes, galleryFilter]);

  return (
    <div
      className="space-y-6"
      onKeyDown={(e) => {
        if (
          screenProtected &&
          (e.key === 'PrintScreen' ||
            ((e.ctrlKey || e.metaKey) && ['s', 'p'].includes(e.key.toLowerCase())))
        ) {
          e.preventDefault();
          setShieldAlerts((n) => n + 1);
        }
      }}
    >
      {/* Top Status Strip: Daily Limit + Anti-Screenshot Security + Co-Ownership */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {tx(locale, 'Daily Publications (00:00 reset)', 'Limit publikacji / dobę (reset 00:00)')}
            </span>
            <button
              type="button"
              onClick={() => setShowTierModal(true)}
              className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline"
            >
              {tx(locale, 'Packages / Top-up', 'Pakiety i cennik')}
            </button>
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
              {Number.isFinite(dailyAllowance)
                ? `${quota.publishedTodayCount} / ${dailyAllowance}`
                : '∞ (Admin / Unlimited)'}
            </span>
            <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
              Generowanie: Bez limitu
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Aktywny plan: <strong className="text-slate-700 dark:text-slate-200">{isAdmin ? 'Admin (DilloCrocodillo)' : quota.tierId.toUpperCase()}</strong>
            {quota.extraOneTimeCredits > 0 ? ` · +${quota.extraOneTimeCredits} doładowanie` : ''}
          </div>
        </div>

        <div
          className={`border rounded-lg p-4 ${
            screenProtected
              ? 'border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20'
              : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              {screenProtected ? <Lock className="w-3.5 h-3.5 text-amber-700" /> : <Unlock className="w-3.5 h-3.5 text-emerald-700" />}
              {screenProtected ? 'Anti-Screenshot (FLAG_SECURE)' : 'Admin Exemption (FLAG_SECURE OFF)'}
            </span>
            {shieldAlerts > 0 && (
              <span className="text-[10px] font-mono font-semibold text-red-700 dark:text-red-400">
                Blokady: {shieldAlerts}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            {screenProtected
              ? 'Zrzuty ekranu, kopiowanie widoku i nagrywanie są zablokowane dla zwykłych użytkowników (§ 4).'
              : 'Zweryfikowane konto Admin ma pełne uprawnienia do zrzutów, moderacji i eksportu MemCollectionWear.'}
          </p>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            Współwłasność Praw &amp; Separacja Danych
          </div>
          <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
            DilloCrocodillo (postacie, baza graficzna) + Użytkownik (kompozycja, tekst). Płatności Marketplace są w pełni odseparowane od anonimowego aliasu (@{authorAlias}).
          </p>
        </div>
      </div>

      {/* Main Split: Generator DilloMem (Left) + MemCollectionWear Admin Studio (Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT: GENERATOR DILLOMEM */}
        <section className="xl:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                Generator DilloMem (Krokodyle)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Własne zasoby graficzne · Bez limitu generacji · Licznik dotyczy wyłącznie publikacji
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleRandomGenerate()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Generuj nowy ({generationCount})
            </button>
          </div>

          {/* Category Pills */}
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CATEGORY_META) as DilloMemCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => handleRandomGenerate(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  category === cat
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {CATEGORY_META[cat].labelPl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            <div className="md:col-span-6">
              <CrocodileMemePreview
                meme={{
                  category,
                  topCaption,
                  bottomCaption,
                  authorAlias,
                  motifVariant,
                  licenseHash: draftLicenseHash,
                }}
                protectedView={screenProtected}
                onShieldTrigger={() => setShieldAlerts((n) => n + 1)}
              />
            </div>

            <div className="md:col-span-6 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Tytuł / Nazwa projektu
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Tekst górny (kompozycja)
                </label>
                <input
                  value={topCaption}
                  onChange={(e) => setTopCaption(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Tekst dolny / Puenta
                </label>
                <input
                  value={bottomCaption}
                  onChange={(e) => setBottomCaption(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Anonimowy alias społecznościowy
                </label>
                <input
                  value={authorAlias}
                  onChange={(e) => setAuthorAlias(e.target.value)}
                  className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Opis / Kontekst
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Destinations + Copyright Agreement */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-slate-500 dark:text-slate-400 font-medium">Kanały publikacji:</span>
              {(['profile', 'facebook', 'instagram', 'tiktok'] as const).map((dest) => {
                const checked = publishChannels.includes(dest);
                return (
                  <label key={dest} className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPublishChannels((prev) =>
                          checked ? prev.filter((x) => x !== dest) : [...prev, dest],
                        )
                      }
                    />
                    <span className="uppercase font-mono text-[11px]">{dest}</span>
                  </label>
                );
              })}
            </div>

            <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-2.5 rounded border border-slate-200 dark:border-slate-800">
              <input
                type="checkbox"
                checked={coOwnershipAccepted}
                onChange={(e) => setCoOwnershipAccepted(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Potwierdzam klauzulę współwłasności praw autorskich (§ 3): <strong>DilloCrocodillo</strong> (baza postaci, grafika, marka) + <strong>Użytkownik @{authorAlias}</strong> (kompozycja, tekst). Hash licencji: <span className="font-mono">{draftLicenseHash.slice(0, 12)}</span>
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={!canWrite || !coOwnershipAccepted}
                onClick={() => handleSaveDraftOrPublish(false)}
                className="px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
              >
                Zapisz szkic (0 z limitu)
              </button>

              {canPublishNow ? (
                <button
                  type="button"
                  disabled={!canWrite || !coOwnershipAccepted || publishChannels.length === 0}
                  onClick={() => handleSaveDraftOrPublish(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                >
                  <Send className="w-3.5 h-3.5" />
                  Publikuj na Profilu / Social Media ({Number.isFinite(remainingToday) ? `pozostało ${remainingToday}` : 'bez limitu'})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowTierModal(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-md bg-amber-600 text-white hover:bg-amber-700"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Limit dzienny wyczerpany — Dokup pakiet lub +5 (2,99 zł)
                </button>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT: MEMCOLLECTIONWEAR ADMIN -> MARKETPLACE PANEL */}
        <section className="xl:col-span-6 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Shirt className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                MemCollectionWear → Marketplace (Panel Admina)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Selekcja memów społecznościowych, powiadomienie autora, podgląd odzieży i publikacja w Marketplace
              </p>
            </div>
            {!canApproveWear && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
                <EyeOff className="w-3.5 h-3.5" />
                Tylko zweryfikowany Admin
              </span>
            )}
          </div>

          {selectedWearMeme ? (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              <div className="md:col-span-5">
                <ApparelPrintMockup garmentType={wearGarment} meme={selectedWearMeme} />
                <div className="mt-2 p-2.5 rounded border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 text-[11px] text-emerald-900 dark:text-emerald-200">
                  <strong>Separacja prywatności:</strong> Płatności i adresy dostawy Marketplace są izolowane od anonimowego konta @{selectedWearMeme.authorAlias}.
                </div>
              </div>

              <div className="md:col-span-7 space-y-3 text-xs">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Wybrany mem ze społeczności
                  </label>
                  <select
                    value={selectedWearMeme.id}
                    onChange={(e) => setSelectedWearMemeId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    {memes.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} (@{m.authorAlias}) [{m.wearCollectionStatus}]
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Typ odzieży / produktu
                    </label>
                    <select
                      value={wearGarment}
                      onChange={(e) => setWearGarment(e.target.value as WearGarmentType)}
                      className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      <option value="tshirt">Koszulka T-Shirt Organic</option>
                      <option value="hoodie">Bluza Hoodie Classic</option>
                      <option value="cap">Czapka Croco Cap</option>
                      <option value="accessory">Torba / Akcesorium</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Tantiemy dla twórcy (%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={wearRoyaltyPct}
                      onChange={(e) => setWearRoyaltyPct(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Koszt produkcji netto (PLN)
                    </label>
                    <input
                      type="number"
                      min={10}
                      value={wearBaseCostPln}
                      onChange={(e) => setWearBaseCostPln(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                      Nakład serii (szt.)
                    </label>
                    <input
                      type="number"
                      min={5}
                      value={wearStock}
                      onChange={(e) => setWearStock(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 font-mono rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <span className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Rozmiary wariantu
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((sz) => {
                      const active = wearSizes.includes(sz);
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() =>
                            setWearSizes((prev) =>
                              active ? prev.filter((x) => x !== sz) : [...prev, sz],
                            )
                          }
                          className={`px-2.5 py-1 text-[11px] font-mono rounded border ${
                            active
                              ? 'bg-blue-700 text-white border-blue-700'
                              : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Odznaka twórcy mema
                  </label>
                  <input
                    value={wearBadge}
                    onChange={(e) => setWearBadge(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                  />
                </div>

                {estimatedMarketplacePrice && (
                  <div className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between font-mono">
                    <span className="text-slate-500">Sugerowana cena Allegro (z marżą Dillo):</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatPln(estimatedMarketplacePrice.grossPln)} ({estimatedMarketplacePrice.effectiveMarginPct}% marży)
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!canApproveWear}
                    onClick={() => onNotifyCreatorSelected(selectedWearMeme, wearRoyaltyPct, wearBadge)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Award className="w-3.5 h-3.5 text-amber-600" />
                    Oznacz kandydata &amp; powiadom autora
                  </button>

                  <button
                    type="button"
                    disabled={!canApproveWear}
                    onClick={handlePublishWearProduct}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-40"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Opublikuj w Marketplace (MemCollectionWear)
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 py-8 text-center">
              Wygeneruj pierwszego DilloMema po lewej stronie, aby rozpocząć selekcję do kolekcji odzieżowej.
            </div>
          )}
        </section>
      </div>

      {/* COMMUNITY GALLERY & COLLECTION QUEUE */}
      <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Galeria DilloMem &amp; Kolejka Selekcji MemCollectionWear ({filteredMemes.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Wszystkie prace posiadają automatyczny zapis współwłasności praw autorskich oraz kontrolę publikacji
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(
              [
                ['all', 'Wszystkie'],
                ['published', 'Opublikowane'],
                ['candidate', 'Kandydaci odzieży'],
                ['marketplace', 'W Marketplace'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setGalleryFilter(id)}
                className={`px-2.5 py-1 rounded-md border ${
                  galleryFilter === id
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-5">
          {filteredMemes.map((m) => (
            <div
              key={m.id}
              className="border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-3 bg-slate-50/50 dark:bg-slate-950/40"
            >
              <CrocodileMemePreview
                meme={m}
                protectedView={screenProtected}
                onShieldTrigger={() => setShieldAlerts((n) => n + 1)}
              />
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">{m.title}</div>
                  {m.wearCollectionStatus === 'published_marketplace' ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 shrink-0">
                      MARKETPLACE LIVE
                    </span>
                  ) : m.candidateForWear ? (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300 shrink-0">
                      KANDYDAT WEAR
                    </span>
                  ) : null}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  @{m.authorAlias} · {formatShortTime(m.createdAt)} · © {m.licenseHash.slice(0, 8)}
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">{m.description}</div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                <span className="text-[10px] font-mono text-slate-500">
                  {m.publishedAt ? `Pub: ${m.publishedDestinations.join(', ')}` : 'Szkic prywatny'}
                </span>
                <div className="flex items-center gap-2">
                  {canApproveWear && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWearMemeId(m.id);
                        if (!m.candidateForWear) {
                          onUpdateMeme(m.id, { candidateForWear: true, wearCollectionStatus: 'candidate' });
                        }
                      }}
                      className="text-blue-700 dark:text-blue-400 font-medium hover:underline"
                    >
                      Wybierz do odzieży
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PRICING TIERS MODAL (START / CROCO PLUS / CROCO PRO / CROCO UNLIMITED / +5 TOP-UP) */}
      {showTierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-emerald-700" />
                  Cennik Pakietów i Doładowań Generatora DilloMem
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Reset limitów następuje codziennie o 00:00. Samo generowanie grafik krokodyli jest zawsze bezpłatne i bez limitu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTierModal(false)}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Zamknij
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {TIER_PACKAGES.map((pkg) => (
                <div
                  key={pkg.id}
                  className={`border rounded-lg p-4 space-y-2 ${
                    quota.tierId === pkg.id
                      ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900 dark:text-white">{pkg.name}</span>
                    {quota.tierId === pkg.id && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 dark:text-blue-400">
                        <Check className="w-3 h-3" /> Aktywny
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-slate-700 dark:text-slate-200">
                    Publikacje: <strong>{pkg.pubLimitLabel}</strong>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{pkg.perks}</p>
                  {pkg.id !== 'start' && (
                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          onUpgradeQuota(pkg.id, '24h');
                          setShowTierModal(false);
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-medium"
                      >
                        24h · {pkg.price24h}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpgradeQuota(pkg.id, '30d');
                          setShowTierModal(false);
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded bg-blue-700 text-white font-medium"
                      >
                        30 dni · {pkg.price30d}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Flame className="w-4 h-4 text-amber-600" />
                  Jednorazowe doładowanie (+5 publikacji / 24h) — 2,99 zł
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  Szybkie doładowanie limitu po wyczerpaniu darmowej puli 5 publikacji dziennie.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpgradeQuota(quota.tierId, '24h', 5);
                  setShowTierModal(false);
                }}
                className="px-4 py-2 rounded-md bg-amber-600 text-white font-medium hover:bg-amber-700 whitespace-nowrap"
              >
                Dokup +5 publikacji (2,99 zł)
              </button>
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                Zakupy pakietów i produktów MemCollectionWear przetwarzane są w odseparowanym module płatniczym bez łączenia z historią rozmów ani aliasem społecznościowym.
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
