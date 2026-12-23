import type {
  CharityAuctionLot,
  DilloComplianceChecklist,
  EntityId,
  EntityScope,
  GlobalAgentId,
  GlobalAgentProfile,
  GlobalAgentTask,
  GlobalPartnerRecord,
  GrantOpportunity,
  PartnerRecord,
  ZooInstitution,
} from '../types/mtc';

const LEGAL_STOPWORDS = new Set([
  'sp',
  'z',
  'oo',
  'zoo',
  'o',
  'sa',
  'sc',
  'spolka',
  'ltd',
  'limited',
  'llc',
  'inc',
  'corp',
  'corporation',
  'gmbh',
  'ag',
  'bv',
  'nv',
  'sarl',
  'sas',
  'srl',
  'plc',
  'co',
  'company',
  'group',
  'grupa',
  'the',
  'of',
  'and',
  'for',
  'international',
  'global',
  'foundation',
  'fundacja',
  'association',
  'stowarzyszenie',
  'institute',
  'instytut',
]);

export function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/Ł/g, 'L');
}

export function normalizeOrgKey(name: string): string {
  const clean = stripDiacritics(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = clean.split(' ').filter((t) => t.length > 1 && !LEGAL_STOPWORDS.has(t));
  return (tokens.length > 0 ? tokens : clean.split(' ').filter(Boolean)).sort().join('_');
}

export function extractDomain(rawUrlOrEmail: string): string {
  const trimmed = (rawUrlOrEmail || '').trim().toLowerCase();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    const dom = trimmed.split('@')[1] ?? '';
    const generic = new Set(['gmail.com', 'outlook.com', 'hotmail.com', 'wp.pl', 'o2.pl', 'interia.pl', 'yahoo.com', 'proton.me']);
    return generic.has(dom) ? '' : dom.replace(/^www\./, '');
  }
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const host = new URL(withProto).hostname.toLowerCase().replace(/^www\./, '');
    return host.includes('.') ? host : '';
  } catch {
    return trimmed
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./, '')
      .split('/')[0]
      .trim();
  }
}

function getBigrams(str: string): Set<string> {
  const s = stripDiacritics(str).toLowerCase().replace(/[^a-z0-9]/g, '');
  const set = new Set<string>();
  for (let i = 0; i < s.length - 1; i += 1) {
    set.add(s.slice(i, i + 2));
  }
  return set;
}

export function computeNameSimilarity(a: string, b: string): number {
  const keyA = normalizeOrgKey(a);
  const keyB = normalizeOrgKey(b);
  if (!keyA || !keyB) return 0;
  if (keyA === keyB) return 1;

  const tokensA = new Set(keyA.split('_'));
  const tokensB = new Set(keyB.split('_'));
  let overlap = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) overlap += 1;
  });
  const jaccard = overlap / Math.max(1, tokensA.size + tokensB.size - overlap);

  const biA = getBigrams(keyA.replace(/_/g, ''));
  const biB = getBigrams(keyB.replace(/_/g, ''));
  let biOverlap = 0;
  biA.forEach((bg) => {
    if (biB.has(bg)) biOverlap += 1;
  });
  const dice = biA.size + biB.size > 0 ? (2 * biOverlap) / (biA.size + biB.size) : 0;

  return Math.round(Math.max(jaccard, dice) * 100) / 100;
}

export interface DuplicateMatch {
  source: 'global_registry' | 'legacy_partners' | 'zoo_registry';
  id: string;
  name: string;
  reasonPl: string;
  reasonEn: string;
  score: number;
  entityScopes: string[];
  ownerAgentId?: GlobalAgentId;
}

export function findPartnerDuplicates(
  candidate: { name: string; contactEmail?: string; website?: string; excludeId?: string },
  globalPartners: GlobalPartnerRecord[],
  legacyPartners: PartnerRecord[] = [],
  zoos: ZooInstitution[] = [],
): DuplicateMatch[] {
  const matches: DuplicateMatch[] = [];
  const candEmail = (candidate.contactEmail || '').trim().toLowerCase();
  const candDomain = extractDomain(candidate.website || '') || extractDomain(candEmail);
  const candKey = normalizeOrgKey(candidate.name);

  for (const p of globalPartners) {
    if (candidate.excludeId && p.id === candidate.excludeId) continue;
    const pEmail = p.contactEmail.trim().toLowerCase();
    const pDomain = p.websiteDomain || extractDomain(p.website) || extractDomain(pEmail);
    const sim = computeNameSimilarity(candidate.name, p.name);

    if (candEmail && pEmail && candEmail === pEmail) {
      matches.push({
        source: 'global_registry',
        id: p.id,
        name: p.name,
        reasonPl: `Identyczny e-mail (${pEmail})`,
        reasonEn: `Exact email match (${pEmail})`,
        score: 1,
        entityScopes: p.entityScopes,
        ownerAgentId: p.ownerAgentId,
      });
    } else if (candDomain && pDomain && candDomain === pDomain) {
      matches.push({
        source: 'global_registry',
        id: p.id,
        name: p.name,
        reasonPl: `Ta sama domena (${pDomain})`,
        reasonEn: `Same domain (${pDomain})`,
        score: 0.95,
        entityScopes: p.entityScopes,
        ownerAgentId: p.ownerAgentId,
      });
    } else if ((candKey && p.normalizedKey === candKey) || sim >= 0.72) {
      matches.push({
        source: 'global_registry',
        id: p.id,
        name: p.name,
        reasonPl: `Podobna nazwa (${Math.round(sim * 100)}%)`,
        reasonEn: `Similar name (${Math.round(sim * 100)}%)`,
        score: sim || 1,
        entityScopes: p.entityScopes,
        ownerAgentId: p.ownerAgentId,
      });
    }
  }

  for (const lp of legacyPartners) {
    const sim = computeNameSimilarity(candidate.name, lp.name);
    const sameEmail = candEmail && lp.contactEmail.trim().toLowerCase() === candEmail;
    if (sameEmail || sim >= 0.78) {
      matches.push({
        source: 'legacy_partners',
        id: lp.id,
        name: lp.name,
        reasonPl: sameEmail
          ? 'Istnieje w bazie Partnerów AI (ten sam e-mail)'
          : `Istnieje w bazie Partnerów AI (${Math.round(sim * 100)}%)`,
        reasonEn: sameEmail
          ? 'Exists in AI Brain partners (exact email)'
          : `Exists in AI Brain partners (${Math.round(sim * 100)}%)`,
        score: sameEmail ? 1 : sim,
        entityScopes: lp.entityScopes,
      });
    }
  }

  for (const z of zoos) {
    const sim = computeNameSimilarity(candidate.name, z.name);
    const sameEmail = candEmail && z.contactEmail.trim().toLowerCase() === candEmail;
    const zDom = extractDomain(z.websiteUrl || z.contactEmail);
    const sameDom = candDomain && zDom && candDomain === zDom;
    if (sameEmail || sameDom || sim >= 0.78) {
      matches.push({
        source: 'zoo_registry',
        id: z.id,
        name: z.name,
        reasonPl: 'Istnieje w rejestrze ZOO / placówek DilloCrocodillo',
        reasonEn: 'Exists in DilloCrocodillo ZOO registry',
        score: sameEmail || sameDom ? 0.98 : sim,
        entityScopes: ['dillocrocodillo'],
      });
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}

export interface DuplicatePair {
  primary: GlobalPartnerRecord;
  duplicate: GlobalPartnerRecord;
  score: number;
  reasonPl: string;
  reasonEn: string;
}

export function scanRegistryDuplicates(partners: GlobalPartnerRecord[]): DuplicatePair[] {
  const pairs: DuplicatePair[] = [];
  for (let i = 0; i < partners.length; i += 1) {
    for (let j = i + 1; j < partners.length; j += 1) {
      const a = partners[i];
      const b = partners[j];
      const emailMatch =
        a.contactEmail && b.contactEmail && a.contactEmail.trim().toLowerCase() === b.contactEmail.trim().toLowerCase();
      const domA = a.websiteDomain || extractDomain(a.website);
      const domB = b.websiteDomain || extractDomain(b.website);
      const domainMatch = domA && domB && domA === domB;
      const sim = computeNameSimilarity(a.name, b.name);

      if (emailMatch) {
        pairs.push({
          primary: a,
          duplicate: b,
          score: 1,
          reasonPl: `Identyczny e-mail (${a.contactEmail})`,
          reasonEn: `Exact email (${a.contactEmail})`,
        });
      } else if (domainMatch) {
        pairs.push({
          primary: a,
          duplicate: b,
          score: 0.95,
          reasonPl: `Wspólna domena (${domA})`,
          reasonEn: `Shared domain (${domA})`,
        });
      } else if (sim >= 0.72) {
        pairs.push({
          primary: a,
          duplicate: b,
          score: sim,
          reasonPl: `Podobieństwo nazw ${Math.round(sim * 100)}%`,
          reasonEn: `Name similarity ${Math.round(sim * 100)}%`,
        });
      }
    }
  }
  return pairs.sort((a, b) => b.score - a.score);
}

export function mergePartnerRecords(
  primary: GlobalPartnerRecord,
  incoming: Partial<GlobalPartnerRecord> & { id?: string; ownerAgentId?: GlobalAgentId; entityScopes?: EntityId[] },
): GlobalPartnerRecord {
  const mergedEntities = Array.from(
    new Set<EntityId>([...primary.entityScopes, ...(incoming.entityScopes ?? [])]),
  );
  const mergedAgents = Array.from(
    new Set<GlobalAgentId>([
      primary.ownerAgentId,
      ...primary.contributingAgents,
      ...(incoming.ownerAgentId ? [incoming.ownerAgentId] : []),
      ...(incoming.contributingAgents ?? []),
    ]),
  );
  const extraNote =
    incoming.notes && incoming.notes.trim() && !primary.notes.includes(incoming.notes.trim())
      ? `${primary.notes}\n[Połączono ${new Date().toISOString().slice(0, 10)}] ${incoming.notes.trim()}`.trim()
      : primary.notes;

  return {
    ...primary,
    entityScopes: mergedEntities,
    contributingAgents: mergedAgents,
    website: primary.website || incoming.website || '',
    websiteDomain: primary.websiteDomain || extractDomain(incoming.website || incoming.contactEmail || ''),
    contactPerson: primary.contactPerson || incoming.contactPerson || '',
    contactEmail: primary.contactEmail || incoming.contactEmail || '',
    contactPhone: primary.contactPhone || incoming.contactPhone,
    accreditation: primary.accreditation || incoming.accreditation,
    citesVerified: primary.citesVerified || Boolean(incoming.citesVerified),
    imageRightsCleared: primary.imageRightsCleared || Boolean(incoming.imageRightsCleared),
    notes: extraNote,
    mergedFromIds: incoming.id
      ? Array.from(new Set([...(primary.mergedFromIds ?? []), incoming.id]))
      : primary.mergedFromIds,
    updatedAt: new Date().toISOString(),
  };
}

export function isDilloChecklistComplete(checklist?: DilloComplianceChecklist): boolean {
  if (!checklist) return false;
  return Boolean(
    checklist.citesSpeciesVerified &&
      checklist.symbolicAdoptionNotOwnership &&
      checklist.noUnauthorizedRelease &&
      checklist.animalWelfareFacilityRules &&
      checklist.imageRightsAndNamingConsent,
  );
}

export interface DeadlineReminderItem {
  id: string;
  kind: 'partner_followup' | 'partner_deadline' | 'agent_task' | 'schedule' | 'grant' | 'auction';
  urgency: 'overdue' | 'urgent_7d' | 'upcoming_30d' | 'scheduled';
  daysRemaining: number;
  date: string;
  title: string;
  subtitle: string;
  entityId: EntityScope;
  agentId?: GlobalAgentId;
}

export function buildDeadlineReminders(params: {
  agents: GlobalAgentProfile[];
  partners: GlobalPartnerRecord[];
  tasks: GlobalAgentTask[];
  grants: GrantOpportunity[];
  auctions: CharityAuctionLot[];
  dismissedIds: string[];
  now?: Date;
}): DeadlineReminderItem[] {
  const nowDate = params.now ?? new Date();
  const todayMs = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate());
  const dismissed = new Set(params.dismissedIds);
  const items: DeadlineReminderItem[] = [];

  const classify = (isoDate: string): { days: number; urgency: DeadlineReminderItem['urgency'] } | null => {
    const clean = (isoDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
    const [y, m, d] = clean.split('-').map(Number);
    const targetMs = Date.UTC(y, m - 1, d);
    const days = Math.round((targetMs - todayMs) / 86400000);
    const urgency: DeadlineReminderItem['urgency'] =
      days < 0 ? 'overdue' : days <= 7 ? 'urgent_7d' : days <= 30 ? 'upcoming_30d' : 'scheduled';
    return { days, urgency };
  };

  for (const p of params.partners) {
    if (p.stage === 'rejected' || p.stage === 'paused') continue;
    const fId = `rem-pf-${p.id}-${p.nextFollowUpDate}`;
    if (!dismissed.has(fId)) {
      const c = classify(p.nextFollowUpDate);
      if (c && c.days <= 45) {
        items.push({
          id: fId,
          kind: 'partner_followup',
          urgency: c.urgency,
          daysRemaining: c.days,
          date: p.nextFollowUpDate.slice(0, 10),
          title: `Follow-up: ${p.name}`,
          subtitle: `${p.country} · ${p.stage} · ${p.contactPerson || p.contactEmail}`,
          entityId: p.entityScopes.length === 1 ? p.entityScopes[0] : 'all',
          agentId: p.ownerAgentId,
        });
      }
    }
    if (p.deadlineDate) {
      const dId = `rem-pd-${p.id}-${p.deadlineDate}`;
      if (!dismissed.has(dId)) {
        const c = classify(p.deadlineDate);
        if (c && c.days <= 60) {
          items.push({
            id: dId,
            kind: 'partner_deadline',
            urgency: c.urgency,
            daysRemaining: c.days,
            date: p.deadlineDate.slice(0, 10),
            title: `Termin naboru / umowy: ${p.name}`,
            subtitle: `${p.fundingOrValueNote || p.category} · ${p.country}`,
            entityId: p.entityScopes.length === 1 ? p.entityScopes[0] : 'all',
            agentId: p.ownerAgentId,
          });
        }
      }
    }
  }

  for (const t of params.tasks) {
    if (t.status === 'done') continue;
    const id = `rem-tk-${t.id}`;
    if (dismissed.has(id)) continue;
    const c = classify(t.dueDate);
    if (c) {
      items.push({
        id,
        kind: 'agent_task',
        urgency: c.urgency,
        daysRemaining: c.days,
        date: t.dueDate.slice(0, 10),
        title: t.title,
        subtitle: `${t.requiresAuthorization ? 'Wymaga autoryzacji · ' : ''}${t.priority.toUpperCase()}`,
        entityId: t.entityId,
        agentId: t.agentId,
      });
    }
  }

  for (const ag of params.agents) {
    if (ag.status !== 'active') continue;
    for (const sc of ag.schedules) {
      if (!sc.active) continue;
      const id = `rem-sc-${ag.id}-${sc.id}-${sc.nextRunDate}`;
      if (dismissed.has(id)) continue;
      const c = classify(sc.nextRunDate);
      if (c && c.days <= 14) {
        items.push({
          id,
          kind: 'schedule',
          urgency: c.urgency,
          daysRemaining: c.days,
          date: sc.nextRunDate.slice(0, 10),
          title: `${ag.codeName}: ${sc.labelPl}`,
          subtitle: `${sc.cadence} · ${sc.region} · ${sc.dayTimeLabel}`,
          entityId: ag.defaultEntityScope,
          agentId: ag.id,
        });
      }
    }
  }

  for (const g of params.grants) {
    if (g.status === 'submitted' || g.status === 'awarded') continue;
    const id = `rem-gr-${g.id}`;
    if (dismissed.has(id)) continue;
    const c = classify(g.deadline);
    if (c && c.days <= 60) {
      items.push({
        id,
        kind: 'grant',
        urgency: c.urgency,
        daysRemaining: c.days,
        date: g.deadline.slice(0, 10),
        title: `Grant ${g.code}: ${g.title}`,
        subtitle: `${g.institution} · do ${g.fundingIntensityPct}%`,
        entityId: g.entityScopes.length === 1 ? g.entityScopes[0] : 'all',
        agentId: 'mtc_finance_ai',
      });
    }
  }

  for (const lot of params.auctions) {
    if (lot.status === 'closed') continue;
    const id = `rem-au-${lot.id}`;
    if (dismissed.has(id)) continue;
    const c = classify(lot.endDate);
    if (c && c.days <= 60) {
      items.push({
        id,
        kind: 'auction',
        urgency: c.urgency,
        daysRemaining: c.days,
        date: lot.endDate.slice(0, 10),
        title: `Aukcja charytatywna ${lot.lotCode}: ${lot.title}`,
        subtitle: `${lot.beneficiaryZooName} · ${lot.conservationSharePct}% na ochronę`,
        entityId: 'dillocrocodillo',
        agentId: 'dillo_adoption_ai',
      });
    }
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}
