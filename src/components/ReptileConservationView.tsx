import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Building,
  Check,
  Copy,
  Download,
  FileText,
  Globe,
  HeartHandshake,
  Link2,
  Loader2,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Thermometer,
  Unlink,
  X,
} from 'lucide-react';
import { invokeMtcAiAgent } from '../lib/aiClient';
import { formatPln, formatShortTime, tx } from '../lib/i18n';
import { DilloMemStudio } from './DilloMemStudio';
import type {
  ActiveSession,
  CanonicalProduct,
  CollectibleRarity,
  CrocodileCard,
  CrocodileExamLog,
  DilloMemQuotaState,
  DilloMemRecord,
  DilloMemTierId,
  GlobalAgentId,
  GlobalDocumentType,
  GuardianCertificate,
  Locale,
  ZooInstitution,
} from '../types/mtc';

export type ReptileTab = 'cards' | 'certificates' | 'dillo_orgs' | 'zoo_directory' | 'dillomem';

interface ReptileConservationViewProps {
  locale: Locale;
  session: ActiveSession;
  crocodiles: CrocodileCard[];
  zoos: ZooInstitution[];
  certificates: GuardianCertificate[];
  activeSubTab?: ReptileTab;
  onLogExamUpdate: (
    crocodileId: string,
    exam: Omit<CrocodileExamLog, 'id'>,
  ) => void;
  onIssueCertificate: (payload: {
    crocodileId: string;
    guardianName: string;
    guardianEmail: string;
    supportMode: 'card_purchase' | 'monthly_patron';
  }) => GuardianCertificate | null;
  onMarkTransferSent: (certificateId: string) => void;
  onSendZooDigitizationRequest: (zoo: ZooInstitution) => void;
  onToggleZooConnection: (zooId: string, nextConnected: boolean, nextStatus?: ZooInstitution['agreementStatus']) => void;
  onAddZooInstitution: (zoo: Omit<ZooInstitution, 'id' | 'monitoredReptiles' | 'totalTransferredPln'>) => void;
  onSaveZooAgentDocument: (payload: {
    zoo: ZooInstitution;
    docType: Extract<GlobalDocumentType, 'application' | 'offer' | 'loi' | 'partnership_application'>;
    agentId: GlobalAgentId;
    title: string;
    content: string;
    queueOutbox: boolean;
  }) => void;
  onAddCrocodile: (payload: {
    name: string;
    speciesCommonPl: string;
    speciesCommonEn: string;
    scientificName: string;
    citesId: string;
    microchipId: string;
    zooId: string;
    habitat: string;
    sex: 'M' | 'F';
    ageYears: number;
    weightKg: number;
    lengthCm: number;
    waterTempC: number;
    cardPricePln: number;
    monthlySupportPln: number;
    zooSharePct: number;
    availableSlots: number;
    rarityTier: CollectibleRarity;
    veterinarian: string;
    admissionNote: string;
  }) => void;
  onOpenZooAgent?: () => void;
  dilloMemes: DilloMemRecord[];
  dilloQuota: DilloMemQuotaState;
  onSaveDilloMeme: (meme: DilloMemRecord, consumePublishCredit: boolean) => void;
  onUpdateDilloMeme: (memeId: string, patch: Partial<DilloMemRecord>) => void;
  onNotifyMemeCreatorSelected: (meme: DilloMemRecord, royaltyPct: number, badge: string) => void;
  onUpgradeDilloQuota: (tierId: DilloMemTierId, billingCycle: '24h' | '30d' | 'free', addCredits?: number) => void;
  onPublishWearToMarketplace: (meme: DilloMemRecord, product: CanonicalProduct) => void;
}

function isConnectedToDillo(z: ZooInstitution): boolean {
  if (typeof z.connectedToDillo === 'boolean') return z.connectedToDillo;
  return z.agreementStatus === 'connected' || z.agreementStatus === 'application_pending';
}

function zooTypeLabel(type: ZooInstitution['type'], locale: Locale): string {
  switch (type) {
    case 'zoo':
      return tx(locale, 'Zoological Garden', 'Ogród Zoologiczny (ZOO)');
    case 'research_institute':
      return tx(locale, 'Research Institute', 'Instytut Badawczy');
    case 'ngo_foundation':
      return tx(locale, 'Foundation / NGO', 'Fundacja / NGO');
    case 'sanctuary':
      return tx(locale, 'Crocodile Sanctuary', 'Sanktuarium / Rezerwat');
    case 'microchip_clinic':
      return tx(locale, 'ISO Microchip Clinic', 'Klinika Czipowania ISO');
  }
}

function buildDeterministicZooDraft(
  zoo: ZooInstitution,
  docType: Extract<GlobalDocumentType, 'application' | 'offer' | 'loi' | 'partnership_application'>,
  customPrompt: string,
  locale: Locale,
): { title: string; body: string } {
  const docLabelPl =
    docType === 'loi'
      ? 'List intencyjny (LOI)'
      : docType === 'application'
        ? 'Wniosek o współpracę i objęcie programem cyfryzacji'
        : docType === 'partnership_application'
          ? 'Wniosek partnerski o integrację DilloCrocodillo'
          : 'Pismo oficjalne ws. monitoringu i ochrony krokodyli';
  const docLabelEn =
    docType === 'loi'
      ? 'Letter of Intent (LOI)'
      : docType === 'application'
        ? 'Formal Application for Conservation & Digitization'
        : docType === 'partnership_application'
          ? 'Partnership Integration Application'
          : 'Official Letter — Crocodile Monitoring & CITES Registry';

  const title =
    locale === 'pl'
      ? `${docLabelPl} — ${zoo.name} (${zoo.city})`
      : `${docLabelEn} — ${zoo.name} (${zoo.city})`;

  const extra = customPrompt.trim()
    ? locale === 'pl'
      ? `\n\nUwagi operacyjne i zakres indywidualny:\n- ${customPrompt.trim()}`
      : `\n\nSpecific Operational Notes:\n- ${customPrompt.trim()}`
    : '';

  const body =
    locale === 'pl'
      ? `DilloCrocodillo — jednoosobowa działalność oparta na funkcji nierejestrowanej (NDG, art. 5 Prawa przedsiębiorców)\nData: ${new Date().toISOString().slice(0, 10)}\nAdresat: Dyrekcja / Zespół Herpetologiczny — ${zoo.name}, ${zoo.city} (${zoo.country})\n\nSzanowni Państwo,\n\nW imieniu indywidualnego podmiotu DilloCrocodillo (jednoosobowa działalność oparta na funkcji nierejestrowanej zgodnie z prawem polskim — nie jako grupa kapitałowa) przedkładamy ${docLabelPl.toLowerCase()} dotyczący nawiązania współpracy przy cyfrowej ewidencji dobrostanu gadów, weryfikacji CITES/ISO oraz wsparciu finansowym opieki nad krokodylowatymi (${zoo.crocodileSpeciesFocus || 'Crocodylia'}).\n\nKluczowe założenia proponowanej współpracy:\n1. Podział przychodów z adopcji symbolicznej i kart kolekcjonerskich: ${zoo.revenueSharePct}% środków przekazywanych bezpośrednio na rzecz ${zoo.name}.\n2. Standard identyfikacji i telemetrii: pełna zgodność z ${zoo.microchipStandard || 'ISO 11784/11785 FDX-B'} oraz rejestrem CITES — brak przenoszenia własności zwierząt (wyłącznie adopcja symboliczna i mecenat ochronny).\n3. Prywatność i anonimowość społeczności: pełna separacja danych rozliczeniowych od profili społecznościowych zgodnie z RODO/GDPR i art. 47/51 Konstytucji RP.\n4. Automatyzacja wymiany danych (kanał ${zoo.apiFeedUrl}) po akceptacji warunków brzegowych i procedury RDOŚ/CITES.\n5. Status prawny podmiotu: etap przygotowawczy i niewiążący przed podpisaniem docelowej umowy (limit przychodu NDG weryfikowany łącznie dla osoby fizycznej przed rozpoczęciem sprzedaży regularnej).${extra}\n\nProsimy o informację zwrotną wraz ze wskazaniem osoby kontaktowej po stronie Państwa instytucji w celu omówienia szczegółów.\n\nZ poważaniem,\nDilloCrocodillo (Podmiot indywidualny — NDG)`
      : `DilloCrocodillo — Individual Unregistered Sole Activity (NDG, Art. 5 Polish Entrepreneurs Law)\nDate: ${new Date().toISOString().slice(0, 10)}\nRecipient: Curatorial & Research Leadership — ${zoo.name}, ${zoo.city} (${zoo.country})\n\nDear ${zoo.name} Team,\n\nOn behalf of the individual entity DilloCrocodillo (sole unregistered activity pursuant to Polish law — not acting as a corporate group), we hereby submit this ${docLabelEn} regarding cooperation on digital crocodile welfare registries, CITES/ISO verification, and transparent patronage funding for ${zoo.crocodileSpeciesFocus || 'Crocodylia'}.\n\nKey Collaboration Terms:\n1. Direct Conservation Share: ${zoo.revenueSharePct}% of proceeds from digital guardian cards remitted directly to ${zoo.name}.\n2. Compliance & Telemetry: Full alignment with ${zoo.microchipStandard || 'ISO 11784/11785'} and CITES rules — strictly symbolic adoption and conservation patronage, with zero transfer of animal ownership.\n3. Privacy & Social Anonymity: Strict separation of billing records from anonymous community aliases per GDPR and constitutional privacy rights.\n4. Technical Data Feed: ${zoo.apiFeedUrl} activated solely upon institutional consent.\n5. Stage Note: Non-binding pre-agreement draft prepared solely in the name of DilloCrocodillo (individual entity; statutory NDG revenue thresholds verified prior to live commercial rollout).${extra}\n\nWe kindly request designating a point of contact for a brief introductory alignment.\n\nSincerely,\nDilloCrocodillo (Individual Entity — NDG)`;

  return { title, body };
}

export function ReptileConservationView({
  locale,
  session,
  crocodiles,
  zoos,
  certificates,
  activeSubTab,
  onLogExamUpdate,
  onIssueCertificate,
  onMarkTransferSent,
  onSendZooDigitizationRequest,
  onToggleZooConnection,
  onAddZooInstitution,
  onSaveZooAgentDocument,
  onAddCrocodile,
  onOpenZooAgent,
  dilloMemes,
  dilloQuota,
  onSaveDilloMeme,
  onUpdateDilloMeme,
  onNotifyMemeCreatorSelected,
  onUpgradeDilloQuota,
  onPublishWearToMarketplace,
}: ReptileConservationViewProps) {
  const [subTab, setSubTab] = useState<ReptileTab>(activeSubTab ?? 'cards');
  const [examTarget, setExamTarget] = useState<CrocodileCard | null>(null);
  const [adoptTarget, setAdoptTarget] = useState<CrocodileCard | null>(null);
  const [previewCert, setPreviewCert] = useState<GuardianCertificate | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [showAddReptile, setShowAddReptile] = useState(false);

  // Directory filters & Add Zoo Institution modal
  const [dirSearch, setDirSearch] = useState('');
  const [dirTypeFilter, setDirTypeFilter] = useState<'all' | ZooInstitution['type']>('all');
  const [dirRegionFilter, setDirRegionFilter] = useState<'all' | 'PL' | 'EU' | 'GLOBAL'>('all');
  const [dilloOrgFilter, setDilloOrgFilter] = useState<'all' | 'connected' | 'application_pending'>('all');
  const [showAddZooModal, setShowAddZooModal] = useState(false);
  const [nzName, setNzName] = useState('');
  const [nzCity, setNzCity] = useState('');
  const [nzCountry, setNzCountry] = useState('PL');
  const [nzType, setNzType] = useState<ZooInstitution['type']>('zoo');
  const [nzEmail, setNzEmail] = useState('');
  const [nzSpecies, setNzSpecies] = useState('Crocodylus niloticus, Osteolaemus tetraspis');
  const [nzAccreditation, setNzAccreditation] = useState('EAZA / WAZA');
  const [nzSharePct, setNzSharePct] = useState(65);
  const [nzConnectNow, setNzConnectNow] = useState(false);

  // AI Agent Document Generator modal (Wnioski, Pisma, Listy Intencyjne)
  const [draftTargetZooId, setDraftTargetZooId] = useState<string | null>(null);
  const [draftDocType, setDraftDocType] = useState<
    Extract<GlobalDocumentType, 'application' | 'offer' | 'loi' | 'partnership_application'>
  >('loi');
  const [draftAgentId, setDraftAgentId] = useState<GlobalAgentId>('dillo_eco_partner_ai');
  const [draftPrompt, setDraftPrompt] = useState('');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [draftQueueOutbox, setDraftQueueOutbox] = useState(true);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  useEffect(() => {
    if (activeSubTab) {
      setSubTab(activeSubTab);
    }
  }, [activeSubTab]);

  const connectedOrgs = useMemo(() => zoos.filter((z) => isConnectedToDillo(z)), [zoos]);

  const filteredDilloOrgs = useMemo(() => {
    return connectedOrgs.filter((z) => {
      if (dilloOrgFilter !== 'all' && z.agreementStatus !== dilloOrgFilter) return false;
      if (dirSearch.trim()) {
        const q = dirSearch.trim().toLowerCase();
        const hay = `${z.name} ${z.city} ${z.country} ${z.crocodileSpeciesFocus ?? ''} ${z.accreditedBy ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [connectedOrgs, dilloOrgFilter, dirSearch]);

  const filteredDirectoryZoos = useMemo(() => {
    return zoos.filter((z) => {
      if (dirTypeFilter !== 'all' && z.type !== dirTypeFilter) return false;
      if (dirRegionFilter === 'PL' && z.country !== 'PL') return false;
      if (dirRegionFilter === 'EU' && !['EU', 'DE', 'FR', 'CZ', 'BE', 'NL', 'ES', 'IT'].includes(z.country)) {
        return false;
      }
      if (dirRegionFilter === 'GLOBAL' && !['GLOBAL', 'US', 'AU', 'UK', 'CH'].includes(z.country)) {
        return false;
      }
      if (dirSearch.trim()) {
        const q = dirSearch.trim().toLowerCase();
        const hay = `${z.name} ${z.city} ${z.country} ${z.crocodileSpeciesFocus ?? ''} ${z.accreditedBy ?? ''} ${z.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [zoos, dirTypeFilter, dirRegionFilter, dirSearch]);

  const openAgentDraftModal = (
    zoo: ZooInstitution,
    initialType: Extract<GlobalDocumentType, 'application' | 'offer' | 'loi' | 'partnership_application'> = 'loi',
  ) => {
    setDraftTargetZooId(zoo.id);
    setDraftDocType(initialType);
    setDraftAgentId(initialType === 'loi' ? 'mtc_loi_ai' : 'dillo_eco_partner_ai');
    setDraftPrompt('');
    setDraftError(null);
    const preview = buildDeterministicZooDraft(zoo, initialType, '', locale);
    setDraftTitle(preview.title);
    setDraftContent(preview.body);
  };

  const handleGenerateAiDraft = async () => {
    const zoo = zoos.find((z) => z.id === draftTargetZooId);
    if (!zoo) return;
    setDraftBusy(true);
    setDraftError(null);
    try {
      const docTypeName =
        draftDocType === 'loi'
          ? 'List intencyjny (LOI)'
          : draftDocType === 'application'
            ? 'Wniosek formalny o współpracę i cyfryzację / grant'
            : draftDocType === 'partnership_application'
              ? 'Wniosek partnerski DilloCrocodillo'
              : 'Pismo oficjalne do instytucji zoologicznej';
      const prompt = [
        `Przygotuj profesjonalny dokument typu: ${docTypeName}.`,
        `Adresat: ${zoo.name} (${zoo.city}, ${zoo.country}), typ instytucji: ${zoo.type}, akredytacja: ${zoo.accreditedBy || 'brak'}.`,
        `Gatunki fokusowe: ${zoo.crocodileSpeciesFocus || 'Crocodylia (krokodyle, aligatory, gawiale)'}.`,
        `Standard identyfikacji: ${zoo.microchipStandard || 'ISO 11784/11785 FDX-B'}, proponowany udział finansowy z kart opiekunów: ${zoo.revenueSharePct}%.`,
        `Zasada DilloCrocodillo: adopcja ma charakter wyłącznie symboliczny i ochronny (brak przenoszenia własności zwierząt, pełna zgodność z CITES i zasadami dobrostanu).`,
        draftPrompt.trim() ? `Dodatkowe wytyczne operatora: ${draftPrompt.trim()}` : '',
        `Zwróć najpierw pierwszą linię zaczynającą się od "TEMAT: ..." a poniżej pełną, gotową do wysyłki treść pisma/wniosku/LOI.`,
      ]
        .filter(Boolean)
        .join('\n');

      const res = await invokeMtcAiAgent({
        agentId: draftAgentId,
        prompt,
        locale,
        entityContext: 'dillocrocodillo',
        taskMode: draftDocType,
        useSearchGrounding: false,
      });

      const lines = res.text.trim().split('\n');
      const firstLine = lines[0]?.trim() ?? '';
      if (/^TEMAT\s*:/i.test(firstLine) || /^SUBJECT\s*:/i.test(firstLine)) {
        setDraftTitle(firstLine.replace(/^(TEMAT|SUBJECT)\s*:\s*/i, '').trim());
        setDraftContent(lines.slice(1).join('\n').trim());
      } else {
        setDraftContent(res.text.trim());
      }
    } catch (err: unknown) {
      const fallback = buildDeterministicZooDraft(zoo, draftDocType, draftPrompt, locale);
      setDraftTitle(fallback.title);
      setDraftContent(fallback.body);
      setDraftError(
        err instanceof Error
          ? `${tx(locale, 'AI live endpoint fallback used:', 'Użyto lokalnego szablonu Agenta (brak połączenia AI):')} ${err.message}`
          : tx(locale, 'Fallback template applied.', 'Zastosowano szablon strukturalny.'),
      );
    } finally {
      setDraftBusy(false);
    }
  };

  // Auto-card new reptile form
  const [nrName, setNrName] = useState('');
  const [nrSpeciesPl, setNrSpeciesPl] = useState('Krokodyl nilowy');
  const [nrSpeciesSci, setNrSpeciesSci] = useState('Crocodylus niloticus');
  const [nrZooId, setNrZooId] = useState(zoos[0]?.id ?? '');
  const [nrHabitat, setNrHabitat] = useState('Pawilon Tropikalny · Strefa B');
  const [nrChip, setNrChip] = useState(`616093900${String(Date.now()).slice(-6)}`);
  const [nrCites, setNrCites] = useState(`PL-CITES-2026-${String(crocodiles.length + 101)}`);
  const [nrSex, setNrSex] = useState<'M' | 'F'>('M');
  const [nrAge, setNrAge] = useState(8);
  const [nrWeight, setNrWeight] = useState(92);
  const [nrLength, setNrLength] = useState(240);
  const [nrTemp, setNrTemp] = useState(28.0);
  const [nrRarity, setNrRarity] = useState<CollectibleRarity>('rare');
  const [nrPrice, setNrPrice] = useState(290);
  const [nrShare, setNrShare] = useState(65);
  const [nrSlots, setNrSlots] = useState(40);
  const [nrVet, setNrVet] = useState('lek. wet. Tomasz Zieliński');
  const [nrNote, setNrNote] = useState('Rejestracja początkowa i skan transpondera ISO 11784/11785 FDX-B.');

  // Vet exam / telemetry form
  const [exWeight, setExWeight] = useState(35.0);
  const [exLength, setExLength] = useState(159);
  const [exTemp, setExTemp] = useState(27.5);
  const [exVet, setExVet] = useState('lek. wet. Tomasz Zieliński');
  const [exStatus, setExStatus] = useState<CrocodileExamLog['healthStatus']>('optimal');
  const [exSource, setExSource] = useState<CrocodileExamLog['sourceType']>('zoo_vet');
  const [exNote, setExNote] = useState('');

  // Guardian certificate purchase form
  const [gName, setGName] = useState('');
  const [gEmail, setGEmail] = useState('');
  const [gMode, setGMode] = useState<'card_purchase' | 'monthly_patron'>('card_purchase');

  const isReadOnly = session.mode === 'access_code' && !session.allowedMethods.includes('POST');

  const totalTransferredPln =
    zoos.reduce((s, z) => s + z.totalTransferredPln, 0) +
    certificates
      .filter((c) => c.transferStatus === 'transferred')
      .reduce((s, c) => s + c.zooTransferPln, 0);
  const pendingTransferPln = certificates
    .filter((c) => c.transferStatus === 'queued_for_zoo')
    .reduce((s, c) => s + c.zooTransferPln, 0);
  const totalAdoptedCards = crocodiles.reduce((s, c) => s + c.adoptedCount, 0);

  const openExamModal = (croc: CrocodileCard) => {
    setExamTarget(croc);
    setExWeight(croc.weightKg);
    setExLength(croc.lengthCm);
    setExTemp(croc.waterTempC);
    setExStatus(croc.healthStatus);
    setExNote('');
  };

  const downloadCertificateSvg = (cert: GuardianCertificate) => {
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="960" height="620" viewBox="0 0 960 620">
  <rect width="960" height="620" fill="#F8FAFC"/>
  <rect x="28" y="28" width="904" height="564" fill="#FFFFFF" stroke="#15803D" stroke-width="3"/>
  <rect x="40" y="40" width="880" height="540" fill="none" stroke="#CBD5E1" stroke-width="1"/>
  <text x="80" y="106" font-family="sans-serif" font-size="14" font-weight="700" fill="#15803D" letter-spacing="2">DILLOCROCODILLO · MICROTECHCORPO CONSERVATION REGISTRY</text>
  <text x="80" y="162" font-family="sans-serif" font-size="34" font-weight="700" fill="#0F172A">Cyfrowy Certyfikat Opiekuna Gada</text>
  <text x="80" y="192" font-family="sans-serif" font-size="15" fill="#475569">Digital Reptile Guardian &amp; Adoption Certificate · Auto-Synced with Zoo Monitoring</text>
  <line x1="80" y1="218" x2="880" y2="218" stroke="#E2E8F0" stroke-width="1.5"/>
  <text x="80" y="264" font-family="sans-serif" font-size="13" fill="#64748B">OPIEKUN / GUARDIAN</text>
  <text x="80" y="302" font-family="sans-serif" font-size="28" font-weight="700" fill="#0F172A">${cert.guardianName.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>
  <text x="80" y="358" font-family="sans-serif" font-size="13" fill="#64748B">PODOPIECZNY / MONITORED REPTILE</text>
  <text x="80" y="392" font-family="sans-serif" font-size="24" font-weight="700" fill="#15803D">${cert.crocodileName} (${cert.scientificName})</text>
  <text x="80" y="420" font-family="sans-serif" font-size="14" fill="#334155">Instytucja / ZOO: ${cert.zooName.replace(/&/g, '&amp;')}</text>
  <rect x="80" y="454" width="800" height="72" fill="#F1F5F9" stroke="#CBD5E1"/>
  <text x="104" y="484" font-family="monospace" font-size="13" fill="#0F172A">Nr: ${cert.certificateNo}   |   Wersja karty: v${cert.cardVersionSynced}   |   Wsparcie: ${cert.amountPln.toFixed(2)} PLN</text>
  <text x="104" y="508" font-family="monospace" font-size="12" fill="#15803D">Przekazano dla ZOO / Instytutu: ${cert.zooSharePct}% (${cert.zooTransferPln.toFixed(2)} PLN)   |   Hash: ${cert.verificationHash.slice(0, 20)}</text>
  <text x="80" y="560" font-family="monospace" font-size="11" fill="#64748B">Issued: ${cert.issuedAt} · Verified by MTC OS Reptile Vault</text>
</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cert.certificateNo}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadCollectibleCardSvg = (croc: CrocodileCard) => {
    const safe = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rarityLabel = (croc.rarityTier ?? 'classic').replace('_', ' ').toUpperCase();
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="840" viewBox="0 0 600 840">
  <rect width="600" height="840" rx="24" fill="#0F172A"/>
  <rect x="18" y="18" width="564" height="804" rx="18" fill="#111827" stroke="${croc.accentHex || '#15803D'}" stroke-width="4"/>
  <text x="44" y="68" font-family="monospace" font-size="13" font-weight="700" fill="#34D399" letter-spacing="2">DILLOCROCODILLO · COLLECTIBLE CARD</text>
  <text x="556" y="68" text-anchor="end" font-family="monospace" font-size="13" font-weight="700" fill="#E2E8F0">${rarityLabel}</text>
  <rect x="44" y="96" width="512" height="290" rx="12" fill="#064E3B" stroke="#10B981" stroke-opacity="0.4"/>
  <text x="300" y="228" text-anchor="middle" font-family="sans-serif" font-size="44" font-weight="700" fill="#FFFFFF">${safe(croc.name)}</text>
  <text x="300" y="268" text-anchor="middle" font-family="sans-serif" font-style="italic" font-size="18" fill="#A7F3D0">${safe(croc.scientificName)}</text>
  <text x="300" y="302" text-anchor="middle" font-family="monospace" font-size="13" fill="#CBD5E1">${safe(croc.cardSerial)} · REV v${croc.cardVersion}</text>
  <text x="44" y="438" font-family="sans-serif" font-size="13" fill="#94A3B8">GATUNEK / OŚRODEK</text>
  <text x="44" y="466" font-family="sans-serif" font-size="20" font-weight="700" fill="#F8FAFC">${safe(croc.speciesCommonPl)}</text>
  <text x="44" y="492" font-family="sans-serif" font-size="14" fill="#CBD5E1">${safe(croc.zooName)} · ${safe(croc.habitat)}</text>
  <rect x="44" y="524" width="512" height="106" rx="10" fill="#0F172A" stroke="#334155"/>
  <text x="80" y="562" font-family="monospace" font-size="12" fill="#94A3B8">MASA</text>
  <text x="80" y="592" font-family="monospace" font-size="20" font-weight="700" fill="#FFFFFF">${croc.weightKg} kg</text>
  <text x="220" y="562" font-family="monospace" font-size="12" fill="#94A3B8">DŁUGOŚĆ</text>
  <text x="220" y="592" font-family="monospace" font-size="20" font-weight="700" fill="#FFFFFF">${croc.lengthCm} cm</text>
  <text x="370" y="562" font-family="monospace" font-size="12" fill="#94A3B8">WODA</text>
  <text x="370" y="592" font-family="monospace" font-size="20" font-weight="700" fill="#FFFFFF">${croc.waterTempC}°C</text>
  <text x="480" y="562" font-family="monospace" font-size="12" fill="#94A3B8">PŁEĆ</text>
  <text x="480" y="592" font-family="monospace" font-size="20" font-weight="700" fill="#FFFFFF">${croc.sex}</text>
  <text x="44" y="676" font-family="monospace" font-size="13" fill="#CBD5E1">ISO CHIP: ${safe(croc.microchipId)}</text>
  <text x="44" y="702" font-family="monospace" font-size="13" fill="#CBD5E1">CITES ID: ${safe(croc.citesId)} · STATUS: ${croc.healthStatus.toUpperCase()}</text>
  <text x="44" y="728" font-family="monospace" font-size="13" fill="#34D399">UDZIAŁ DLA ZOO: ${croc.zooSharePct}% (${croc.cardPricePln} PLN)</text>
  <line x1="44" y1="756" x2="556" y2="756" stroke="#334155"/>
  <text x="44" y="786" font-family="monospace" font-size="11" fill="#64748B">SHA-256: ${safe(croc.verificationHash.slice(0, 32))}</text>
  <text x="556" y="786" text-anchor="end" font-family="monospace" font-size="11" fill="#64748B">MTC OS AUTO-CARD</text>
</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${croc.cardSerial}-v${croc.cardVersion}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            {tx(
              locale,
              'DilloCrocodillo — Digital Crocodile Cards',
              'DilloCrocodillo — Cyfrowe Karty Krokodyli',
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {crocodiles.length} {tx(locale, 'auto-cards', 'auto-kart')} · {totalAdoptedCards}{' '}
            {tx(locale, 'guardians', 'opiekunów')} · {zoos.length}{' '}
            {tx(locale, 'partner institutions', 'instytucji i klinik ISO')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isReadOnly || zoos.length === 0}
            onClick={() => {
              const target = zoos[0];
              if (target) openAgentDraftModal(target, 'loi');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 hover:bg-blue-100/80 disabled:opacity-45"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {tx(locale, 'AI Draft: Letter / LOI / App', 'Agent AI: Wniosek / Pismo / LOI')}
          </button>
          {onOpenZooAgent && (
            <button
              type="button"
              onClick={onOpenZooAgent}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Search className="w-3.5 h-3.5" />
              {tx(locale, 'AI Zoo & Microchip Scout', 'Agent ZOO i czipowanie')}
            </button>
          )}
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => {
              setNrChip(`616093900${String(Date.now()).slice(-6)}`);
              setNrCites(`PL-CITES-2026-${String(crocodiles.length + 101)}`);
              if (!nrZooId && zoos[0]) setNrZooId(zoos[0].id);
              setShowAddReptile(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
          >
            <Plus className="w-3.5 h-3.5" />
            {tx(locale, 'Add reptile (auto-card)', 'Dodaj gada (auto-karta)')}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Digitized Crocodiles', 'Zcyfryzowane krokodyle')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {crocodiles.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'auto-synced vet & IoT cards', 'karty z auto-aktualizacją badań')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Active Adopted Cards', 'Nabyte karty opiekunów')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {totalAdoptedCards}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {certificates.length} {tx(locale, 'recent certificates', 'ostatnich certyfikatów')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Transferred to Zoos / Institutes', 'Przekazano do ZOO i instytutów')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatPln(totalTransferredPln, locale)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, '60%–70% transparent split', 'przejrzysty udział 60%–70%')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(locale, 'Queued Zoo Payout', 'Do przelewu dla ZOO')}
          </p>
          <p className="mt-1.5 text-xl font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
            {formatPln(pendingTransferPln, locale)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {zoos.filter((z) => z.agreementStatus === 'connected').length} / {zoos.length}{' '}
            {tx(locale, 'institutes live', 'instytucji podłączonych')}
          </p>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
        {(
          [
            {
              id: 'cards',
              pl: `Cyfrowe karty krokodyli (${crocodiles.length})`,
              en: `Digital Crocodile Cards (${crocodiles.length})`,
            },
            {
              id: 'certificates',
              pl: `Certyfikaty opiekunów (${certificates.length})`,
              en: `Guardian Certificates (${certificates.length})`,
            },
            {
              id: 'dillo_orgs',
              pl: `Organizacje wpięte do DilloCrocodillo (${connectedOrgs.length})`,
              en: `Connected DilloCrocodillo Orgs (${connectedOrgs.length})`,
            },
            {
              id: 'zoo_directory',
              pl: `Ogrody ZOO, Instytuty i Fundacje (${zoos.length})`,
              en: `All Zoos, Institutes & Foundations (${zoos.length})`,
            },
            {
              id: 'dillomem',
              pl: `Generator DilloMem & MemCollectionWear (${dilloMemes.length})`,
              en: `DilloMem Generator & MemCollectionWear (${dilloMemes.length})`,
            },
          ] as { id: ReptileTab; pl: string; en: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
              subTab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tx(locale, t.en, t.pl)}
          </button>
        ))}
      </div>

      {/* TAB 1: DIGITAL CROCODILE CARDS */}
      {subTab === 'cards' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {crocodiles.map((croc) => {
            const latestExam = croc.examHistory[0];
            const zooTransferSample = Math.round(croc.cardPricePln * (croc.zooSharePct / 100));
            return (
              <article
                key={croc.id}
                className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden flex flex-col"
              >
                {/* Visual header */}
                {croc.imageUrl ? (
                  <div className="relative aspect-[16/9] bg-slate-900 overflow-hidden">
                    <img
                      src={croc.imageUrl}
                      alt={`${croc.name} — ${croc.scientificName}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/15 to-transparent" />
                    <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between text-white">
                      <div>
                        <div className="text-[11px] font-mono text-emerald-300">
                          {croc.cardSerial} · v{croc.cardVersion} · {croc.citesId}
                        </div>
                        <h2 className="text-xl font-semibold tracking-tight">{croc.name}</h2>
                        <div className="text-xs text-slate-200 italic">{croc.scientificName}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-semibold">{formatPln(croc.cardPricePln, locale)}</div>
                        <div className="text-[11px] text-emerald-300">
                          {croc.zooSharePct}% → ZOO
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-5 bg-slate-900 text-white border-b border-slate-800 flex items-end justify-between gap-4">
                    <div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {croc.cardSerial} · v{croc.cardVersion} · {croc.citesId}
                      </div>
                      <h2 className="text-xl font-semibold tracking-tight mt-0.5 flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-[2px]"
                          style={{ backgroundColor: croc.accentHex }}
                        />
                        {croc.name}
                      </h2>
                      <div className="text-xs text-slate-300 italic">{croc.scientificName}</div>
                      <div className="text-xs text-slate-400 mt-1">
                        {locale === 'pl' ? croc.speciesCommonPl : croc.speciesCommonEn}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <div className="text-base font-semibold">{formatPln(croc.cardPricePln, locale)}</div>
                      <div className="text-[11px] text-emerald-400">
                        {croc.zooSharePct}% → ZOO ({zooTransferSample} PLN)
                      </div>
                    </div>
                  </div>
                )}

                {/* Biometrics & Monitoring */}
                <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {croc.zooName} · <span className="text-slate-500 font-normal">{croc.habitat}</span>
                      </span>
                      <span
                        className={`font-mono font-semibold uppercase text-[11px] ${
                          croc.healthStatus === 'optimal'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {croc.healthStatus}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-center border border-slate-200 dark:border-slate-800 rounded-md p-2.5 bg-slate-50/70 dark:bg-slate-950/40 font-mono tabular-nums">
                      <div>
                        <div className="text-[10px] font-sans text-slate-500">{tx(locale, 'Weight', 'Masa')}</div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">{croc.weightKg} kg</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-slate-500">{tx(locale, 'Length', 'Długość')}</div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">{croc.lengthCm} cm</div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-slate-500">{tx(locale, 'Water', 'Woda')}</div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-0.5">
                          <Thermometer className="w-3 h-3 text-blue-600" />
                          {croc.waterTempC}°C
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-sans text-slate-500">{tx(locale, 'Age / Sex', 'Wiek/Płeć')}</div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {croc.ageYears}y · {croc.sex}
                        </div>
                      </div>
                    </div>

                    {latestExam && (
                      <div className="text-xs border-t border-slate-200 dark:border-slate-800 pt-2.5 space-y-0.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                          <span className="inline-flex items-center gap-1">
                            <Activity className="w-3 h-3 text-emerald-600" />
                            {latestExam.date} · {latestExam.veterinarian}
                          </span>
                          <span>chip {croc.microchipId.slice(-6)}</span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">{latestExam.note}</p>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {croc.adoptedCount}/{croc.availableSlots} {tx(locale, 'guardians', 'opiekunów')} · hash{' '}
                      {croc.verificationHash.slice(0, 10)}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => downloadCollectibleCardSvg(croc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {tx(locale, 'Card SVG', 'Karta SVG')}
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => openExamModal(croc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                      >
                        <Stethoscope className="w-3.5 h-3.5" />
                        {tx(locale, 'Update exam', 'Aktualizuj badanie')}
                      </button>
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          setAdoptTarget(croc);
                          setGName('');
                          setGEmail('');
                          setGMode('card_purchase');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
                      >
                        <Award className="w-3.5 h-3.5" />
                        {tx(locale, 'Acquire & Certify', 'Wystaw certyfikat')}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* TAB 2: GUARDIAN CERTIFICATES & ZOO REVENUE SPLIT LEDGER */}
      {subTab === 'certificates' && (
        <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-2.5 px-5 font-medium">{tx(locale, 'Certificate #', 'Nr certyfikatu')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Guardian', 'Opiekun')}</th>
                  <th className="py-2.5 px-4 font-medium">{tx(locale, 'Crocodile & Zoo', 'Podopieczny i ZOO')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Amount', 'Wpłata')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{tx(locale, 'Zoo Transfer', 'Dla ZOO')}</th>
                  <th className="py-2.5 px-5 font-medium text-right">{tx(locale, 'Actions', 'Akcje')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {certificates.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-5 font-mono text-xs whitespace-nowrap">
                      <div className="font-semibold text-slate-900 dark:text-white">{cert.certificateNo}</div>
                      <div className="text-[11px] text-slate-400">
                        v{cert.cardVersionSynced} · {formatShortTime(cert.issuedAt).slice(0, 10)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-900 dark:text-white">{cert.guardianName}</div>
                      <div className="font-mono text-[11px] text-slate-400">{cert.guardianEmail}</div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="font-medium text-slate-900 dark:text-white">{cert.crocodileName}</div>
                      <div className="text-slate-500">{cert.zooName}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatPln(cert.amountPln, locale)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {formatPln(cert.zooTransferPln, locale)} ({cert.zooSharePct}%)
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {cert.transferStatus === 'transferred'
                          ? tx(locale, 'transferred', 'przelano')
                          : tx(locale, 'queued', 'do przelewu')}
                      </div>
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewCert(cert)}
                        className="px-2.5 py-1 text-xs font-medium rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {tx(locale, 'View', 'Podgląd')}
                      </button>
                      {cert.transferStatus === 'queued_for_zoo' && (
                        <button
                          type="button"
                          disabled={isReadOnly}
                          onClick={() => onMarkTransferSent(cert.id)}
                          className="px-2.5 py-1 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800"
                        >
                          {tx(locale, 'Mark paid', 'Przelano ZOO')}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 3: ORGANIZATIONS CURRENTLY CONNECTED TO DILLOCROCODILLO (CENTRAL MTC OS ONLY) */}
      {subTab === 'dillo_orgs' && (
        <div className="space-y-4">
          <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                {tx(
                  locale,
                  'Organizations Currently Plugged into DilloCrocodillo (Central MTC OS Registry)',
                  'Organizacje aktualnie wpięte do DilloCrocodillo w systemie MTC OS',
                )}
              </div>
              <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                {tx(
                  locale,
                  'Internal registry inside central MTC OS — not published as a catalog on the public DilloCrocodillo website. Manage live API connections or generate official letters via AI.',
                  'Rejestr wewnętrzny w centrali MTC OS (niepublikowany jako katalog na oficjalnej stronie DilloCrocodillo). Zarządzaj podłączeniem API oraz generuj wnioski i pisma przez Agenta AI.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1 p-0.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md text-xs">
                {(
                  [
                    { id: 'all', labelPl: 'Wszystkie wpięte', labelEn: 'All plugged' },
                    { id: 'connected', labelPl: 'Aktywne', labelEn: 'Live API' },
                    { id: 'application_pending', labelPl: 'W trakcie', labelEn: 'Pending' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDilloOrgFilter(f.id)}
                    className={`px-2.5 py-1 rounded text-xs font-medium ${
                      dilloOrgFilter === f.id
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {tx(locale, f.labelEn, f.labelPl)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSubTab('zoo_directory')}
                className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {tx(locale, 'Browse full directory →', 'Pełny spis ZOO i fundacji →')}
              </button>
            </div>
          </div>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
            {filteredDilloOrgs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {tx(locale, 'No organizations match the active filter.', 'Brak organizacji spełniających wybrane kryterium.')}
              </div>
            ) : (
              filteredDilloOrgs.map((z) => (
                <div key={z.id} className="p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="text-xs font-mono text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Building className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{zooTypeLabel(z.type, locale)}</span>
                      <span>·</span>
                      <span>
                        {z.city}, {z.country}
                      </span>
                      {z.accreditedBy && (
                        <>
                          <span>·</span>
                          <span>{z.accreditedBy}</span>
                        </>
                      )}
                      <span>·</span>
                      <span
                        className={
                          z.agreementStatus === 'connected'
                            ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-amber-700 dark:text-amber-400 font-semibold'
                        }
                      >
                        {z.agreementStatus === 'connected'
                          ? tx(locale, 'connected', 'wpięte aktywnie')
                          : tx(locale, 'application_pending', 'wniosek w toku')}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">{z.name}</h3>
                    {z.crocodileSpeciesFocus && (
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {tx(locale, 'Species focus:', 'Gatunki / fokus:')} {z.crocodileSpeciesFocus}
                      </div>
                    )}
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-1">
                      <span>{z.contactEmail}</span>
                      <span>·</span>
                      <span>
                        {tx(locale, 'Share', 'Udział')}: {z.revenueSharePct}%
                      </span>
                      <span>·</span>
                      <span>
                        {z.monitoredReptiles} {tx(locale, 'monitored reptiles', 'monitorowanych gadów')}
                      </span>
                      <span>·</span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                        {tx(locale, 'Transferred', 'Przekazano')}: {formatPln(z.totalTransferredPln, locale)}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate max-w-2xl">
                      API: {z.apiFeedUrl}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => openAgentDraftModal(z, 'loi')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {tx(locale, 'AI: Application / Letter / LOI', 'Agent AI: Wniosek / Pismo / LOI')}
                    </button>
                    {z.agreementStatus !== 'connected' ? (
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => onToggleZooConnection(z.id, true, 'connected')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 disabled:opacity-45"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {tx(locale, 'Mark API live', 'Aktywuj pełne API')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => onToggleZooConnection(z.id, false, 'draft')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                        {tx(locale, 'Unplug', 'Odepnij')}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {/* TAB 4: FULL CENTRAL CATALOG OF ZOOS, RESEARCH INSTITUTES & CROCODILE FOUNDATIONS */}
      {subTab === 'zoo_directory' && (
        <div className="space-y-4">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-blue-700" />
                  {tx(
                    locale,
                    'Central MTC OS Directory: Zoos, Herpetological Institutes & Crocodile Foundations',
                    'Centralny Katalog MTC OS: Ogrody Zoologiczne, Instytuty Badawcze i Fundacje (Krokodyle)',
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tx(
                    locale,
                    'Maintained strictly inside central MTC OS (NOT published on the official DilloCrocodillo website). Use the AI Agent to prepare applications, official letters, and Letters of Intent.',
                    'Spis utrzymywany wyłącznie w aplikacji centralnej MTC OS (niepublikowany na oficjalnej stronie DilloCrocodillo). Twórz wnioski, pisma i listy intencyjne przez Agenta AI.',
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={isReadOnly}
                onClick={() => setShowAddZooModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 shrink-0 disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5" />
                {tx(locale, 'Add Zoo / Institute / Foundation', 'Dodaj ZOO / Instytut / Fundację')}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-1">
              <div className="md:col-span-5 relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder={tx(
                    locale,
                    'Search zoo, institute, foundation, city, species…',
                    'Szukaj ZOO, instytutu, fundacji, miasta, gatunku krokodyla…',
                  )}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="md:col-span-4">
                <select
                  value={dirTypeFilter}
                  onChange={(e) => setDirTypeFilter(e.target.value as 'all' | ZooInstitution['type'])}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="all">{tx(locale, 'All institution types', 'Wszystkie typy podmiotów')}</option>
                  <option value="zoo">{tx(locale, 'Zoological Gardens (ZOO)', 'Ogrody Zoologiczne (ZOO)')}</option>
                  <option value="research_institute">{tx(locale, 'Research Institutes', 'Instytuty Badawcze')}</option>
                  <option value="ngo_foundation">{tx(locale, 'Foundations & NGOs', 'Fundacje i NGO (krokodyle)')}</option>
                  <option value="sanctuary">{tx(locale, 'Crocodile Sanctuaries', 'Sanktuaria i Rezerwaty')}</option>
                  <option value="microchip_clinic">{tx(locale, 'ISO Microchip Clinics', 'Kliniki Czipowania ISO')}</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <select
                  value={dirRegionFilter}
                  onChange={(e) => setDirRegionFilter(e.target.value as 'all' | 'PL' | 'EU' | 'GLOBAL')}
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="all">{tx(locale, 'All regions (PL/EU/Global)', 'Wszystkie regiony (PL/EU/Świat)')}</option>
                  <option value="PL">{tx(locale, 'Poland (PL)', 'Polska (PL)')}</option>
                  <option value="EU">{tx(locale, 'Europe (EU)', 'Europa (EU)')}</option>
                  <option value="GLOBAL">{tx(locale, 'Global (IUCN/US/AU)', 'Świat (IUCN/US/AU)')}</option>
                </select>
              </div>
            </div>
          </div>

          <section className="border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-lg divide-y divide-slate-200 dark:divide-slate-800">
            {filteredDirectoryZoos.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {tx(locale, 'No zoological institutions found for this filter.', 'Brak podmiotów spełniających wybrane filtry.')}
              </div>
            ) : (
              filteredDirectoryZoos.map((z) => {
                const plugged = isConnectedToDillo(z);
                return (
                  <div key={z.id} className="p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="text-xs font-mono text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Building className="w-3.5 h-3.5" />
                        <span>{zooTypeLabel(z.type, locale)}</span>
                        <span>·</span>
                        <span>
                          {z.city}, {z.country}
                        </span>
                        {z.accreditedBy && (
                          <>
                            <span>·</span>
                            <span>{z.accreditedBy}</span>
                          </>
                        )}
                        <span>·</span>
                        <span
                          className={
                            plugged
                              ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                              : 'text-slate-500 font-medium'
                          }
                        >
                          {plugged
                            ? tx(locale, 'Plugged into DilloCrocodillo', 'Wpięty w DilloCrocodillo')
                            : tx(locale, 'Directory Prospect', 'Katalog centralny (szkic)')}
                        </span>
                      </div>

                      <h3 className="text-base font-semibold text-slate-900 dark:text-white">{z.name}</h3>

                      {z.crocodileSpeciesFocus && (
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {tx(locale, 'Crocodile focus:', 'Gatunki / obszar:')} {z.crocodileSpeciesFocus}
                        </div>
                      )}

                      {z.notes && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">{z.notes}</p>
                      )}

                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-2.5 gap-y-1">
                        <span>{z.contactEmail}</span>
                        <span>·</span>
                        <span>
                          {tx(locale, 'Share', 'Udział')}: {z.revenueSharePct}%
                        </span>
                        {z.microchipStandard && (
                          <>
                            <span>·</span>
                            <span>{z.microchipStandard}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => openAgentDraftModal(z, 'application')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-45"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {tx(locale, 'AI: Application / Letter / LOI', 'Agent AI: Wniosek / Pismo / LOI')}
                      </button>

                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() =>
                          onToggleZooConnection(z.id, !plugged, !plugged ? 'application_pending' : 'draft')
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border disabled:opacity-45 ${
                          plugged
                            ? 'border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/30'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {plugged ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                        {plugged
                          ? tx(locale, 'Plugged in Dillo', 'Wpięty w Dillo')
                          : tx(locale, 'Plug into Dillo', 'Wepnij do DilloCrocodillo')}
                      </button>

                      <button
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => onSendZooDigitizationRequest(z)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {tx(locale, 'Quick queue', 'Szybko → Outbox')}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}

      {/* TAB 5: GENERATOR DILLOMEM & MEMCOLLECTIONWEAR STUDIO */}
      {subTab === 'dillomem' && (
        <DilloMemStudio
          locale={locale}
          session={session}
          memes={dilloMemes}
          quota={dilloQuota}
          onSaveMeme={onSaveDilloMeme}
          onUpdateMeme={onUpdateDilloMeme}
          onNotifyCreatorSelected={onNotifyMemeCreatorSelected}
          onUpgradeQuota={onUpgradeDilloQuota}
          onPublishWearToMarketplace={onPublishWearToMarketplace}
        />
      )}

      {/* MODAL: LOG VET EXAM / AUTO-UPDATE CARD */}
      {examTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setExamTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Log vet exam / monitoring update', 'Aktualizacja badań i monitoringu')} — {examTarget.name}
              </h3>
              <button type="button" onClick={() => setExamTarget(null)} className="text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                locale,
                `Saving bumps ${examTarget.cardSerial} to v${examTarget.cardVersion + 1}, recalculates the verification hash, and syncs all Guardian Certificates automatically.`,
                `Zapisanie automatycznie podniesie wersję karty ${examTarget.cardSerial} do v${examTarget.cardVersion + 1}, przeliczy hash i zaktualizuje certyfikaty wszystkich opiekunów.`,
              )}
            </p>
            <div className="grid grid-cols-3 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Weight (kg)', 'Masa (kg)')}</span>
                <input type="number" step="0.1" value={exWeight} onChange={(e) => setExWeight(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Length (cm)', 'Dł. (cm)')}</span>
                <input type="number" value={exLength} onChange={(e) => setExLength(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Water (°C)', 'Woda (°C)')}</span>
                <input type="number" step="0.1" value={exTemp} onChange={(e) => setExTemp(Number(e.target.value))} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Health state', 'Stan zdrowia')}</span>
                <select value={exStatus} onChange={(e) => setExStatus(e.target.value as CrocodileExamLog['healthStatus'])} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <option value="optimal">optimal</option>
                  <option value="monitoring">monitoring</option>
                  <option value="recovery">recovery</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Source', 'Źródło')}</span>
                <select value={exSource} onChange={(e) => setExSource(e.target.value as CrocodileExamLog['sourceType'])} className="w-full px-2 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                  <option value="zoo_vet">zoo_vet</option>
                  <option value="telemetry_sensor">telemetry_sensor</option>
                  <option value="institute_audit">institute_audit</option>
                </select>
              </label>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-slate-500">{tx(locale, 'Veterinarian / Sensor', 'Lekarz wet. / Instytut')}</span>
              <input value={exVet} onChange={(e) => setExVet(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-slate-500">{tx(locale, 'Clinical / monitoring note', 'Wynik badania / notatka')}</span>
              <textarea rows={2} value={exNote} onChange={(e) => setExNote(e.target.value)} placeholder={tx(locale, 'e.g. Blood panel normal, active thermoregulation…', 'np. Badanie kontrolne prawidłowe, świetna kondycja łusek…')} className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setExamTarget(null)} className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700">
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onLogExamUpdate(examTarget.id, {
                    date: new Date().toISOString().slice(0, 10),
                    veterinarian: exVet.trim() || 'ZOO Vet Desk',
                    institution: examTarget.zooName,
                    weightKg: exWeight,
                    lengthCm: exLength,
                    waterTempC: exTemp,
                    healthStatus: exStatus,
                    note: exNote.trim() || 'Okresowy odczyt monitoringu — parametry w normie.',
                    sourceType: exSource,
                  });
                  setExamTarget(null);
                }}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800"
              >
                <Plus className="w-3.5 h-3.5" />
                {tx(locale, 'Sync card update', 'Zapisz i zaktualizuj kartę')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ISSUE GUARDIAN CERTIFICATE */}
      {adoptTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
          onClick={() => setAdoptTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <HeartHandshake className="w-4 h-4 text-emerald-700" />
                {tx(locale, 'Issue Guardian Certificate', 'Wystaw Cyfrowy Certyfikat Opiekuna')}
              </h3>
              <button type="button" onClick={() => setAdoptTarget(null)} className="text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs space-y-0.5">
              <div className="font-semibold text-slate-900 dark:text-white">
                {adoptTarget.name} ({adoptTarget.scientificName})
              </div>
              <div className="text-slate-500">
                {adoptTarget.zooName} · {adoptTarget.cardSerial} v{adoptTarget.cardVersion}
              </div>
              <div className="text-emerald-700 dark:text-emerald-400 font-mono">
                {adoptTarget.zooSharePct}%{' '}
                {tx(locale, 'automatically allocated to Zoo/Institute', 'automatycznie przekazane dla ZOO / Instytutu')}
              </div>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-500">{tx(locale, 'Guardian full name / company / school', 'Imię i nazwisko / firma / szkoła opiekuna')}</span>
                <input value={gName} onChange={(e) => setGName(e.target.value)} placeholder="np. Jan Kowalski" className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">E-mail</span>
                <input type="email" value={gEmail} onChange={(e) => setGEmail(e.target.value)} placeholder="opiekun@example.pl" className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setGMode('card_purchase')}
                  className={`p-2.5 rounded border text-left ${
                    gMode === 'card_purchase'
                      ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="font-semibold">{tx(locale, 'Digital Card', 'Karta cyfrowa')}</div>
                  <div className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatPln(adoptTarget.cardPricePln, locale)}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setGMode('monthly_patron')}
                  className={`p-2.5 rounded border text-left ${
                    gMode === 'monthly_patron'
                      ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="font-semibold">{tx(locale, 'Monthly Patron', 'Opiekun miesięczny')}</div>
                  <div className="font-mono text-emerald-700 dark:text-emerald-400">
                    {formatPln(adoptTarget.monthlySupportPln, locale)}/m
                  </div>
                </button>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdoptTarget(null)} className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700">
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={!gName.trim()}
                onClick={() => {
                  const issued = onIssueCertificate({
                    crocodileId: adoptTarget.id,
                    guardianName: gName.trim(),
                    guardianEmail: gEmail.trim() || 'opiekun@dillocrocodillo.pl',
                    supportMode: gMode,
                  });
                  setAdoptTarget(null);
                  if (issued) setPreviewCert(issued);
                }}
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
              >
                {tx(locale, 'Issue certificate', 'Wystaw i pokaż certyfikat')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CERTIFICATE PREVIEW & SVG DOWNLOAD */}
      {previewCert && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setPreviewCert(null)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-slate-900 border-2 border-emerald-700 rounded-lg p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  DILLOCROCODILLO · MICROTECHCORPO REGISTRY
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                  {tx(locale, 'Digital Reptile Guardian Certificate', 'Cyfrowy Certyfikat Opiekuna Gada')}
                </h2>
              </div>
              <button type="button" onClick={() => setPreviewCert(null)} className="text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <div className="text-[11px] uppercase text-slate-500">{tx(locale, 'Guardian', 'Opiekun')}</div>
                <div className="text-2xl font-semibold text-slate-900 dark:text-white">
                  {previewCert.guardianName}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs pt-2">
                <div>
                  <div className="text-slate-500">{tx(locale, 'Monitored Reptile', 'Podopieczny')}</div>
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400 text-sm">
                    {previewCert.crocodileName}
                  </div>
                  <div className="italic text-slate-500">{previewCert.scientificName}</div>
                </div>
                <div>
                  <div className="text-slate-500">{tx(locale, 'Institution / Zoo', 'Ogród ZOO / Instytut')}</div>
                  <div className="font-medium text-slate-900 dark:text-white">{previewCert.zooName}</div>
                  <div className="font-mono text-slate-500">Card sync v{previewCert.cardVersionSynced}</div>
                </div>
              </div>
              <div className="p-3.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-xs space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-500">{tx(locale, 'Certificate No:', 'Nr certyfikatu:')}</span>
                  <span className="font-semibold">{previewCert.certificateNo}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">{tx(locale, 'Support paid:', 'Kwota wsparcia:')}</span>
                  <span>{formatPln(previewCert.amountPln, locale)}</span>
                </div>
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>{tx(locale, 'Direct Zoo Share:', 'Przekazanie dla ZOO:')}</span>
                  <span className="font-semibold">
                    {previewCert.zooSharePct}% ({formatPln(previewCert.zooTransferPln, locale)})
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">Hash:</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(previewCert.verificationHash);
                      setCopiedHash(previewCert.id);
                      window.setTimeout(() => setCopiedHash(null), 1600);
                    }}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    {previewCert.verificationHash.slice(0, 18)}
                    {copiedHash === previewCert.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => downloadCertificateSvg(previewCert)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
              >
                <Download className="w-3.5 h-3.5" />
                {tx(locale, 'Download Certificate (SVG)', 'Pobierz certyfikat (SVG)')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL: ADD REPTILE (AUTO COLLECTIBLE CARD) */}
      {showAddReptile && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(locale, 'Register Reptile — Auto Collectible Card', 'Dodaj gada — automatyczna karta kolekcjonerska')}
              </h2>
              <button type="button" onClick={() => setShowAddReptile(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Name', 'Imię gada')}</label>
                <input
                  type="text"
                  value={nrName}
                  onChange={(e) => setNrName(e.target.value)}
                  placeholder="np. Sobek III"
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Species (PL)', 'Gatunek (PL)')}</label>
                <input
                  type="text"
                  value={nrSpeciesPl}
                  onChange={(e) => setNrSpeciesPl(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Scientific name', 'Nazwa łacińska')}</label>
                <input
                  type="text"
                  value={nrSpeciesSci}
                  onChange={(e) => setNrSpeciesSci(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 italic"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Zoo / Institute', 'Ogród ZOO / Instytut')}</label>
                <select
                  value={nrZooId}
                  onChange={(e) => setNrZooId(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {zoos.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.city})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Rarity tier', 'Rzadkość karty')}</label>
                <select
                  value={nrRarity}
                  onChange={(e) => setNrRarity(e.target.value as CollectibleRarity)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="classic">Classic</option>
                  <option value="rare">Rare</option>
                  <option value="guardian_elite">Guardian Elite</option>
                  <option value="genesis">Genesis</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">ISO Microchip (15d)</label>
                <input
                  type="text"
                  value={nrChip}
                  onChange={(e) => setNrChip(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">CITES ID</label>
                <input
                  type="text"
                  value={nrCites}
                  onChange={(e) => setNrCites(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Habitat', 'Pawilon / strefa')}</label>
                <input
                  type="text"
                  value={nrHabitat}
                  onChange={(e) => setNrHabitat(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Weight (kg)', 'Masa (kg)')}</label>
                <input
                  type="number"
                  value={nrWeight}
                  onChange={(e) => setNrWeight(Number(e.target.value) || 1)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Length (cm)', 'Długość (cm)')}</label>
                <input
                  type="number"
                  value={nrLength}
                  onChange={(e) => setNrLength(Number(e.target.value) || 10)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Sex', 'Płeć')}</label>
                  <select
                    value={nrSex}
                    onChange={(e) => setNrSex(e.target.value as 'M' | 'F')}
                    className="w-full px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    <option value="M">M</option>
                    <option value="F">F</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Age', 'Wiek')}</label>
                  <input
                    type="number"
                    value={nrAge}
                    onChange={(e) => setNrAge(Number(e.target.value) || 1)}
                    className="w-full px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Water °C', 'Woda °C')}</label>
                <input
                  type="number"
                  step="0.1"
                  value={nrTemp}
                  onChange={(e) => setNrTemp(Number(e.target.value) || 26)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Card price PLN', 'Cena karty PLN')}</label>
                <input
                  type="number"
                  value={nrPrice}
                  onChange={(e) => setNrPrice(Number(e.target.value) || 100)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">ZOO %</label>
                  <input
                    type="number"
                    min={10}
                    max={90}
                    value={nrShare}
                    onChange={(e) => setNrShare(Number(e.target.value) || 65)}
                    className="w-full px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Slots', 'Limit')}</label>
                  <input
                    type="number"
                    min={1}
                    value={nrSlots}
                    onChange={(e) => setNrSlots(Number(e.target.value) || 25)}
                    className="w-full px-2 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Vet', 'Lekarz wet.')}</label>
                <input
                  type="text"
                  value={nrVet}
                  onChange={(e) => setNrVet(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-500 mb-1">{tx(locale, 'Admission note', 'Wpis przyjęcia')}</label>
                <input
                  type="text"
                  value={nrNote}
                  onChange={(e) => setNrNote(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddReptile(false)}
                className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={!nrName.trim() || !nrChip.trim()}
                onClick={() => {
                  onAddCrocodile({
                    name: nrName.trim(),
                    speciesCommonPl: nrSpeciesPl.trim() || 'Krokodyl',
                    speciesCommonEn: nrSpeciesSci.trim() || 'Crocodilian',
                    scientificName: nrSpeciesSci.trim() || 'Crocodylus sp.',
                    citesId: nrCites.trim() || `PL-CITES-${Date.now().toString().slice(-4)}`,
                    microchipId: nrChip.trim(),
                    zooId: nrZooId || zoos[0]?.id || 'zoo-wroclaw',
                    habitat: nrHabitat.trim() || 'Pawilon gadów',
                    sex: nrSex,
                    ageYears: nrAge,
                    weightKg: nrWeight,
                    lengthCm: nrLength,
                    waterTempC: nrTemp,
                    cardPricePln: nrPrice,
                    monthlySupportPln: Math.max(25, Math.round(nrPrice * 0.2)),
                    zooSharePct: nrShare,
                    availableSlots: nrSlots,
                    rarityTier: nrRarity,
                    veterinarian: nrVet.trim() || 'Zespół weterynaryjny',
                    admissionNote: nrNote.trim() || 'Karta wygenerowana automatycznie.',
                  });
                  setShowAddReptile(false);
                  setNrName('');
                }}
                className="px-3 py-1.5 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
              >
                {tx(locale, 'Generate digital card', 'Dodaj i wygeneruj kartę')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ADD ZOO / INSTITUTE / FOUNDATION TO CENTRAL MTC OS CATALOG */}
      {showAddZooModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowAddZooModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tx(
                  locale,
                  'Add Zoo, Research Institute or Foundation (Central MTC OS)',
                  'Dodaj Ogród ZOO, Instytut Badawczy lub Fundację (Centrala MTC OS)',
                )}
              </h2>
              <button type="button" onClick={() => setShowAddZooModal(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-500">{tx(locale, 'Institution Name', 'Nazwa instytucji / fundacji')}</span>
                <input
                  type="text"
                  value={nzName}
                  onChange={(e) => setNzName(e.target.value)}
                  placeholder="np. ZOO Chorzów / Fundacja CITES Polska"
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Type', 'Typ podmiotu')}</span>
                <select
                  value={nzType}
                  onChange={(e) => setNzType(e.target.value as ZooInstitution['type'])}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="zoo">{tx(locale, 'Zoological Garden', 'Ogród Zoologiczny (ZOO)')}</option>
                  <option value="research_institute">{tx(locale, 'Research Institute', 'Instytut Badawczy')}</option>
                  <option value="ngo_foundation">{tx(locale, 'Foundation / NGO', 'Fundacja / NGO')}</option>
                  <option value="sanctuary">{tx(locale, 'Crocodile Sanctuary', 'Sanktuarium / Rezerwat')}</option>
                  <option value="microchip_clinic">{tx(locale, 'ISO Microchip Clinic', 'Klinika Czipowania ISO')}</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Country code', 'Kraj')}</span>
                <input
                  type="text"
                  value={nzCountry}
                  onChange={(e) => setNzCountry(e.target.value.toUpperCase())}
                  placeholder="PL / DE / GLOBAL"
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'City', 'Miasto')}</span>
                <input
                  type="text"
                  value={nzCity}
                  onChange={(e) => setNzCity(e.target.value)}
                  placeholder="Chorzów"
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">E-mail</span>
                <input
                  type="email"
                  value={nzEmail}
                  onChange={(e) => setNzEmail(e.target.value)}
                  placeholder="kontakt@zoo.example"
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Accreditation', 'Akredytacja / Rejestr')}</span>
                <input
                  type="text"
                  value={nzAccreditation}
                  onChange={(e) => setNzAccreditation(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Revenue Share %', 'Udział z kart (%)')}</span>
                <input
                  type="number"
                  min={10}
                  max={90}
                  value={nzSharePct}
                  onChange={(e) => setNzSharePct(Number(e.target.value) || 65)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono"
                />
              </label>
              <label className="sm:col-span-2 space-y-1">
                <span className="text-slate-500">{tx(locale, 'Crocodile species focus', 'Gatunki krokodyli / obszar badań')}</span>
                <input
                  type="text"
                  value={nzSpecies}
                  onChange={(e) => setNzSpecies(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </label>
              <label className="sm:col-span-2 flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={nzConnectNow}
                  onChange={(e) => setNzConnectNow(e.target.checked)}
                />
                <span>
                  {tx(
                    locale,
                    'Mark as currently plugged into DilloCrocodillo',
                    'Oznacz od razu jako organizację wpiętą do DilloCrocodillo',
                  )}
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddZooModal(false)}
                className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={!nzName.trim() || !nzCity.trim()}
                onClick={() => {
                  const slug = nzName
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/(^-|-$)/g, '')
                    .slice(0, 28);
                  onAddZooInstitution({
                    name: nzName.trim(),
                    city: nzCity.trim(),
                    country: nzCountry.trim() || 'PL',
                    type: nzType,
                    contactEmail: nzEmail.trim() || `kontakt@${slug || 'partner'}.example`,
                    revenueSharePct: nzSharePct,
                    agreementStatus: nzConnectNow ? 'connected' : 'draft',
                    connectedToDillo: nzConnectNow,
                    apiFeedUrl: `https://feeds.dillocrocodillo.internal/${nzType}/${slug || 'entity'}/feed`,
                    microchipStandard: 'ISO 11784/11785',
                    services: ['monitoring', 'cites'],
                    accreditedBy: nzAccreditation.trim() || undefined,
                    crocodileSpeciesFocus: nzSpecies.trim() || undefined,
                  });
                  setShowAddZooModal(false);
                  setNzName('');
                  setNzCity('');
                  setNzEmail('');
                }}
                className="px-3.5 py-1.5 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
              >
                {tx(locale, 'Save in Central MTC OS', 'Zapisz w katalogu MTC OS')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AI AGENT DOCUMENT GENERATOR (WNIOSKI / PISMA / LISTY INTENCYJNE) */}
      {draftTargetZooId && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setDraftTargetZooId(null)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4 my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-blue-700" />
                  {tx(
                    locale,
                    'MTC OS AI Drafter — Applications, Official Letters & LOIs',
                    'Generator Agenta AI — Wnioski, Pisma i Listy Intencyjne do Podmiotów ZOO',
                  )}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tx(
                    locale,
                    'Prepares drafts in central MTC OS (Global Documents + Outbox for Chief approval).',
                    'Tworzy gotowe dokumenty w centrali MTC OS (Dokumenty Sieci AI dla Mecenasa + kolejka Outbox do autoryzacji Szefa).',
                  )}
                </p>
              </div>
              <button type="button" onClick={() => setDraftTargetZooId(null)} className="text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <label className="sm:col-span-3 space-y-1">
                <span className="text-slate-500">{tx(locale, 'Target Zoo / Institute / Foundation', 'Adresat (ZOO / Instytut / Fundacja)')}</span>
                <select
                  value={draftTargetZooId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setDraftTargetZooId(nextId);
                    const nextZoo = zoos.find((z) => z.id === nextId);
                    if (nextZoo) {
                      const preview = buildDeterministicZooDraft(nextZoo, draftDocType, draftPrompt, locale);
                      setDraftTitle(preview.title);
                      setDraftContent(preview.body);
                    }
                  }}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  {zoos.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name} ({z.city}, {z.country})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Document Type', 'Typ dokumentu')}</span>
                <select
                  value={draftDocType}
                  onChange={(e) => {
                    const nextType = e.target.value as Extract<
                      GlobalDocumentType,
                      'application' | 'offer' | 'loi' | 'partnership_application'
                    >;
                    setDraftDocType(nextType);
                    const z = zoos.find((item) => item.id === draftTargetZooId);
                    if (z) {
                      const preview = buildDeterministicZooDraft(z, nextType, draftPrompt, locale);
                      setDraftTitle(preview.title);
                      setDraftContent(preview.body);
                    }
                  }}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="loi">{tx(locale, 'Letter of Intent (LOI)', 'List intencyjny (LOI)')}</option>
                  <option value="application">{tx(locale, 'Application (Digitization / Grant)', 'Wniosek o współpracę / grant')}</option>
                  <option value="partnership_application">{tx(locale, 'DilloCrocodillo Integration App', 'Wniosek o wpięcie do Dillo')}</option>
                  <option value="offer">{tx(locale, 'Official Letter / Inquiry', 'Pismo oficjalne / zapytanie')}</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-500">{tx(locale, 'Assigned AI Agent', 'Agent AI wykonujący')}</span>
                <select
                  value={draftAgentId}
                  onChange={(e) => setDraftAgentId(e.target.value as GlobalAgentId)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="dillo_eco_partner_ai">Agent Partnerstw ZOO & NGO</option>
                  <option value="mtc_loi_ai">Agent Listów Intencyjnych (LOI AI)</option>
                  <option value="dillo_cites_vet_ai">Agent CITES & Weterynarii Gadów</option>
                </select>
              </label>

              <div className="flex items-end">
                <button
                  type="button"
                  disabled={draftBusy}
                  onClick={() => void handleGenerateAiDraft()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded bg-blue-700 text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {draftBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  {draftBusy
                    ? tx(locale, 'Generating…', 'Generowanie AI…')
                    : tx(locale, 'Generate via AI Agent', 'Generuj przez Agenta AI')}
                </button>
              </div>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="text-slate-500">
                {tx(
                  locale,
                  'Custom instructions for AI Agent (optional)',
                  'Dodatkowe wytyczne dla Agenta AI (opcjonalnie)',
                )}
              </span>
              <input
                type="text"
                value={draftPrompt}
                onChange={(e) => setDraftPrompt(e.target.value)}
                placeholder={tx(
                  locale,
                  'e.g. Highlight 65% zoo share, CITES ISO microchip telemetry, non-binding NDG pilot…',
                  'np. Podkreśl 65% udziału dla ZOO, etap pilotażu NDG bez zobowiązań, czipy ISO FDX-B…',
                )}
                className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </label>

            {draftError && (
              <div className="p-2.5 rounded border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] text-amber-800 dark:text-amber-300">
                {draftError}
              </div>
            )}

            <div className="space-y-2.5 text-xs">
              <label className="block space-y-1">
                <span className="text-slate-500">{tx(locale, 'Document Title / Subject', 'Tytuł dokumentu / Temat pisma')}</span>
                <input
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-medium"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-slate-500">{tx(locale, 'Draft Body (editable)', 'Treść wniosku / pisma / listu intencyjnego (edytowalna)')}</span>
                <textarea
                  rows={9}
                  value={draftContent}
                  onChange={(e) => setDraftContent(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] leading-relaxed"
                />
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftQueueOutbox}
                  onChange={(e) => setDraftQueueOutbox(e.target.checked)}
                />
                <span>
                  {tx(
                    locale,
                    'Also queue in Chief Outbox (awaiting_approval) alongside AI Network Documents',
                    'Dodaj również do kolejki Outbox Agenta Głównego (do autoryzacji Szefa) oraz do Dokumentów Sieci AI',
                  )}
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDraftTargetZooId(null)}
                className="px-3 py-1.5 text-xs rounded border border-slate-300 dark:border-slate-700"
              >
                {tx(locale, 'Cancel', 'Anuluj')}
              </button>
              <button
                type="button"
                disabled={!draftTitle.trim() || !draftContent.trim()}
                onClick={() => {
                  const targetZoo = zoos.find((z) => z.id === draftTargetZooId);
                  if (!targetZoo) return;
                  onSaveZooAgentDocument({
                    zoo: targetZoo,
                    docType: draftDocType,
                    agentId: draftAgentId,
                    title: draftTitle.trim(),
                    content: draftContent.trim(),
                    queueOutbox: draftQueueOutbox,
                  });
                  setDraftTargetZooId(null);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-45"
              >
                <Send className="w-3.5 h-3.5" />
                {tx(locale, 'Save Document in MTC OS', 'Zapisz pismo / wniosek w MTC OS')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
