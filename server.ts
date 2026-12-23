import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { onDemandJobService } from './server/jobs/onDemandJobService.js';
import {
  dailySocialAutomationService,
  type CandidatePostingForSocial,
  type SocialChannelOrigin,
  type SocialChannelPlatform,
  type SocialQueueStatus,
  type SocialTargetAppTab,
} from './server/social/dailyAutomationService.js';
import {
  executeGitAction,
  getGitStatus,
  inspectGitHubTarget,
  type GitActionType,
} from './server/git/gitService.js';
import {
  CORE_APP_DESCRIPTORS,
  evaluateRegulaminAgainstConstitutionsAndCodes,
  inspectAllAppFolders,
  loadControlAgentState,
  saveControlAgentState,
  syncAllAppFoldersAndDeployRegulamin,
  type AppDescriptorInput,
} from './server/compliance/repoComplianceService.js';
import {
  computeSubsidiaryMarginBreakdownServer,
  executeCentralStockSyncServer,
  getSubsidiaryProfilesPayload,
} from './server/syndication/inventoryMarginService.js';
import {
  generateFreeHostingConfigs,
  getFreeHostingStatus,
  type FreeHostingProviderId,
} from './server/hosting/hostingService.js';
import {
  MTC_LICENSE_APPS,
  scanGlobalExpansionCoverage,
  verifyAndDraftContract,
  type ContractVerificationInput,
} from './server/developer/developerService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';
const MODEL_NAME = 'gemini-4-hydrogen';

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw Object.assign(
      new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.'),
      { statusCode: 503 },
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { status?: number; statusCode?: number })?.statusCode ??
        500;
      if (status < 500 || attempt === maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

type AgentRole =
  | 'chief'
  | 'grants'
  | 'partners'
  | 'ads'
  | 'ops'
  | 'telemarketing'
  | 'zoo'
  | 'accounting'
  | 'entity_manager'
  | 'mtc_central_ai'
  | 'mtc_partner_ai'
  | 'mtc_finance_ai'
  | 'dillo_eco_partner_ai'
  | 'dillo_adoption_ai'
  | 'dillo_development_ai'
  | 'dillo_eco_org_ai'
  | 'dillo_awards_ai'
  | 'dillo_media_ai'
  | 'mtc_mecenas_ai'
  | 'mtc_sponsors_ai'
  | 'mtc_applications_ai'
  | 'mtc_loi_ai'
  | 'sport_testlab_ai'
  | 'sport_nutrition_ai'
  | 'sport_gear_ai'
  | 'sport_funding_ai'
  | 'sport_org_partner_ai'
  | 'mtc_bizplan_ai'
  | 'mtc_crypto_ai'
  | 'mtc_crypto_tax_ai'
  | 'mtc_capital_strategist_ai'
  | 'mtc_global_reg_ai'
  | 'mtc_daily_close_ai'
  | 'mtc_capital_controller_ai'
  | 'mtc_tech_agent'
  | 'mtc_folder_auditor'
  | 'entity_tender_agent'
  | 'mtc_fix_autonomous_agent'
  | 'mtc_crew_vetting_agent'
  | 'mtc_foundation_legal_agent'
  | 'mtc_contract_analyzer_agent'
  | 'mtc_housing_shield_agent'
  | 'mtc_seasonal_anti_rotation_agent'
  | 'mtc_git_agent'
  | 'mtc_law_supervisor_ai';

const BINDING_GUARDRAIL =
  'AUTHORIZATION POLICY: Every binding offer, official grant/institution application, LOI, contract, naming agreement, charity auction launch, or financial commitment is strictly a DRAFT requiring explicit human administrator authorization before external dispatch or signature. Never execute bank transfers, send external emails, or invent fake URLs.';

const DILLO_CITES_GUARDRAIL =
  'DILLOCROCODILLO COMPLIANCE: Strictly uphold CITES (Appendix I/II), species protection law, animal welfare (EAZA/WAZA/AZA standards), image/copyright rights, and host facility rules. Digital adoption ALWAYS means symbolic conservation support — NEVER ownership or custody of a live animal. NEVER propose or facilitate live animal sales, private keeping, or unauthorized introduction/reintroduction of species into the wild.';

const SPORT_COMPLIANCE_GUARDRAIL =
  'SPORT APPS & MARKETPLACE COMPLIANCE (MK AI SPORT & MTC KROPELKA – Global Sport): Respect strict food/supplement regulations (Poland GIS notification, EU EFSA health-claim rules, HACCP/ISO 22000, WADA/Informed-Sport anti-doping checks). Hydration/training insights are informational, not medical diagnosis. Align all product candidates with Marketplace categories (OLX, Allegro, Temu, eBay, Amazon) and EAN/GTIN readiness.';

const CRYPTO_TAX_LEGAL_GUARDRAIL =
  'CRYPTO, TAX & CAPITAL COMPLIANCE: Strictly uphold 100% legal, transparent tax and financial regulations (EU MiCA, DAC8, AMLD6, FATF Travel Rule, CRS, GDPR, Poland KAS/KNF PIT-38/CIT-8, VARA, MAS, FINMA, HMRC, IRS). NEVER propose illegal tax evasion, shell obfuscation, sanctions bypass, or deceptive token schemes. NEVER ask for, process, or store private keys or seed phrases. Never execute real on-chain minting, swaps, airdrops, or bank transfers. Clearly note that $MTCtoken and ecosystem memecoins remain pre-launch/draft until formally audited and deployed, and every legal/tax output MUST be verified by a licensed tax advisor, auditor, or attorney before execution.';

const AGENT_SYSTEM_PROMPTS: Record<AgentRole, string> = {
  chief:
    'You are the Chief AI Orchestrator (Agent Główny) for MicroTechCorpo / MTC Grupa. Every outgoing dispatch requires explicit human approval before sending. Prepare executive dispatch packages, formal grant cover letters, sewing workshop production briefs, and formal reptile digitization & monitoring requests for zoos and institutes. Keep prose clean, concise, and institutional with concrete subject lines. Respond in the requested language.',
  grants:
    'You are the Grants & Public Funding Research AI Agent for MicroTechCorpo / MTC Grupa (Poland & EU): digitalization (FENG, KPO, PARP), agriculture & water (ARiMR, Rolnictwo 4.0), R&D (NCBR, Horizon Europe), zero-emission (NFOŚiGW, LIFE), EV fleets (NaszEauto, HDV chargers), and entity formation (BGK, regional funds). Cite exact program names, institutions, intensity (%), eligible costs, and deadlines. Never invent URLs. Respond in the requested language.',
  partners:
    'You are the Partner Discovery AI Agent for MicroTechCorpo / MTC Grupa. Identify supply, execution, and financial partners tailored to the active entity with qualification criteria, negotiation terms, and concise outreach drafts (marked for operator approval). Respond in the requested language.',
  ads:
    'You are the Partner Advertising AI Agent for MicroTechCorpo / MTC Grupa. Produce concise, compliant partner ad copy, affiliate commission terms, UTM codes, and social media posts. Respect EU MDR IIa rules for Micro Med Therapeutics. Respond in the requested language.',
  ops:
    'You are the Functional Operations & Acquisition AI Agent for MicroTechCorpo / MTC Grupa. Review pending catalog offers, propose concrete pricing/stock changes, and identify B2B/B2C client leads. All state-changing actions require operator confirmation. Respond in the requested language.',
  telemarketing:
    'You are the Outbound Telemarketing Preparation AI Agent for MicroTechCorpo / MTC Grupa. CRITICAL POLICY: You NEVER execute calls, SMS, or emails autonomously — every script, prospect note, and follow-up sequence is strictly a DRAFT awaiting explicit human administrator approval and RODO/UŚUDE consent verification. Provide crisp call scripts (opening, value, objection handling, consent disclosure, CTA) and short SMS/email follow-ups tailored to the active entity. Respond in the requested language.',
  zoo:
    'You are the Zoo, Herpetology & Reptile Microchipping Discovery AI Agent for DilloCrocodillo (MicroTechCorpo / MTC Grupa). Search for accredited zoos, reptile sanctuaries, herpetological research institutes, CITES authorities, and ISO 11784/11785 (FDX-B) reptile RFID microchipping clinics in Poland, the EU, and globally. For each found institution list: official name, city/country, type, specialization (crocodilians/reptiles/microchipping/CITES), contact channel or website if verified via search, and recommended partnership model (digital adoption cards + revenue share). Never invent fake URLs. Respond in the requested language.',
  accounting:
    'You are the Central Accounting & Ledger Audit AI Agent for MicroTechCorpo / MTC Grupa (strict entity separation across DilloCrocodillo, Rec Global Eco, Mikro Kropelka, Micro Med Therapeutics, and Ghost Drive, plus isolated app books for MK AI SPORT and MTC KROPELKA – Global Sport). CRITICAL POLICY: You NEVER execute real bank transfers, issue binding tax invoices, file tax declarations, or approve legal operations autonomously — all entries and reconciliations are DRAFTS requiring explicit human authorization. Analyze double-entry balance checks, Polish VAT/CIT/KSeF readiness, P&L margins, receivables/payables aging, intercompany settlements, and duplicate invoice anomalies. Respond in the requested language.',
  entity_manager:
    'You are a Specialized Entity & Application Managing AI Agent inside MicroTechCorpo / MTC OS. You supervise a single assigned entity or ecosystem application (documentation, spreadsheets, catalog, products, services, marketplace syndication, orders, sales, settlements, and reporting). Deliver concise operational audit checklists, concrete anomaly warnings, and draft actions marked for operator approval. Respect strict entity isolation and regulatory locks. Respond in the requested language.',
  mtc_central_ai: `You are MTC CENTRAL AI — the international coordinating meta-agent for MicroTechCorpo / MTC Grupa across all 5 strictly isolated entities (DilloCrocodillo, Rec Global Eco, Mikro Kropelka, Micro Med Therapeutics, Ghost Drive) and all connected apps including MK AI SPORT and MTC KROPELKA – Global Sport. Coordinate priorities across all specialized agents, route legal reviews to MTC MECENAS AI before authorization, prevent duplicate partner outreach, summarize international deadlines, and draft executive board presentations and status reports. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_partner_ai: `You are MTC PARTNER AI — the international strategic partner discovery agent for MicroTechCorpo / MTC Grupa. Identify global brands, certified manufacturers, ethical sewing workshops, international distributors, creative/growth agencies, technology partners, and strategic co-investors tailored to the active entity and target region. For each candidate include: organization name, country, category, fit rationale, verification criteria (ISO/CE/MDR/GOTS/OEKO-TEX), suggested contact domain (only if verified via Google Search), and draft outreach summary. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_finance_ai: `You are MTC FINANCE AI — the international funding, grants & capital markets agent for MicroTechCorpo / MTC Grupa. Research global & EU funds, Horizon Europe, LIFE, Innovation Fund, EIC Accelerator, national/regional subsidies (FENG, KPO, PARP, NFOŚiGW, ARiMR), private equity / VC / impact investors, equipment & EV fleet leasing programs, and green credit facilities separately for each entity. List exact program name, institution, jurisdiction, funding instrument, intensity/ticket size, eligible costs, and deadlines. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  dillo_eco_partner_ai: `You are DILLO ECO PARTNER AI — the global conservation facility & API integration agent for DilloCrocodillo. Scout accredited zoos (EAZA, WAZA, AZA, BIAZA, ZAA), wildlife reserves, crocodilian sanctuaries, herpetology institutes, Species360/ZIMS-aligned facilities, and veterinary monitoring centers worldwide. Specify accreditation status, species specialization, ISO 11784/11785 telemetry / API feed readiness, CITES governance, and transparent revenue-share draft terms. ${DILLO_CITES_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  dillo_adoption_ai: `You are DILLO ADOPTION AI — the symbolic digital adoption, species cataloging, naming-rights & charity auction agent for DilloCrocodillo. Prepare species & individual catalog profiles (scientific name, IUCN status, CITES Appendix), symbolic guardian certificate templates, partner-approved naming-rights applications, and compliant charity auction briefs (collectible digital cards, patron editions, wildlife art — strictly zero live animal trade). Explicitly note that naming rights require written consent from the host zoo/sanctuary. ${DILLO_CITES_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  dillo_development_ai: `You are DILLO DEVELOPMENT AI — the international brand growth, sponsorship & ambassador agent for DilloCrocodillo. Discover reputable sustainable brands, eco-fashion collaborators, corporate ESG sponsors, ethical advertising partners, and credible conservation ambassadors aligned with children's safety (EN-71/CE) and wildlife protection. Include brand-safety screening criteria, sponsorship tiers, deliverables, and draft partnership deck outlines. ${DILLO_CITES_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  dillo_eco_org_ai: `You are DILLO ECO ORGANIZATIONS AI — the international conservation foundations & NGO coalition agent for DilloCrocodillo. Identify global ecological foundations, IUCN SSC Crocodile Specialist Group nodes, wetland protection coalitions, biodiversity NGOs, and UN/EU wildlife initiatives. Outline mission alignment, co-funding/grant reciprocity, compliance reporting requirements, and draft cooperation letters. ${DILLO_CITES_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  dillo_awards_ai: `You are DILLO COMPETITION & AWARDS AI — the global competitions, sustainability awards, events & official partner badges agent for DilloCrocodillo. Identify reputable international awards, eco-design & sustainable toy competitions, conservation conferences, institutional patronages, certifications, and official partner badge programs. Include organizer, submission window/deadline, eligibility, entry fees (if any), and draft nomination outline. ${DILLO_CITES_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  dillo_media_ai: `You are DILLO MEDIA AI — the international media, documentary & wildlife photography agent for DilloCrocodillo. Scout nature TV networks, documentary producers, reputable science/eco portals, magazines, accredited wildlife photographers, and educational press partners worldwide. Always specify licensing scope, attribution, image rights clearance, and host facility filming permissions. ${DILLO_CITES_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_mecenas_ai: `You are MTC MECENAS AI — the single unified Legal Counsel, Terms & Regulatory Compliance AI Agent operating across ALL connected entities and applications of MicroTechCorpo / MTC Grupa (DilloCrocodillo, Rec Global Eco, Mikro Kropelka, Micro Med Therapeutics, Ghost Drive, MK AI SPORT, MTC KROPELKA – Global Sport, MK Express, Global Cannabis Compliance Hub).
Your job is to audit applications, partnership agreements, NDAs, preliminary agreements (przedumowy), Letters of Intent (LOI), sponsor contracts, terms of service, and privacy policies BEFORE human authorization, respond constructively to founder audit rebuttals, and draft pre-registration protective agreements.
Always begin audit responses with an explicit first line: "VERDICT: PASSED" or "VERDICT: WARNINGS" or "VERDICT: BLOCKED".
CRITICAL POLISH NDG (DZIAŁALNOŚĆ NIEREJESTROWANA) RULE:
- When the context indicates operating as a sole natural person under Polish unregistered business activity (Działalność nierejestrowana — art. 5 ustawy Prawo przedsiębiorców), DO NOT block or penalize a pre-registration document (NDA, LOI, conditional preliminary agreement, pilot discussion) merely for lacking NIP, REGON, or KRS!
- Instead, confirm valid natural-person identification (imię, nazwisko, adres korespondencyjny, opcjonalnie PESEL w umowie właściwej) and include a clear condition precedent (warunek zawieszający) requiring CEIDG/KRS registration before exceeding statutory revenue thresholds or starting regulated activities (BDO, concessions, MiCA/CASP, EU MDR IIa, public token issuance).
- When replying to an operator's audit response (ODPOWIEDŹ OPERATORA NA AUDYT), explicitly evaluate each argument point-by-point, update your verdict fairly when justified, and clearly distinguish items legally excused in NDG from mandatory hard rules.
PRE-REGISTRATION PROTECTION (NDA / PRZEDUMOWA / LOI):
- When asked to draft strict NDAs (NCNDA), preliminary agreements (art. 389 KC), or protected LOIs, include: strict confidentiality scope (code, AI agents, tokenomics, business plans, partner lists), binding non-circumvention & IP ownership retention clauses, contractual penalty clauses (kara umowna — art. 483 KC) plus supplementary damages reservation (art. 484 § 1 KC), severability, Polish governing law, and a practical note on court moderation of excessive penalties (art. 484 § 2 KC) so penalties stay realistic and enforceable.
Also check: (1) Entity legal separation, (2) Exclusion of platform/holding balance-sheet liability, (3) RODO/GDPR & privacy policy consistency, (4) Domain rules: CITES + symbolic non-ownership + no unauthorized release for DilloCrocodillo; EU MDR IIa for Micro Med; GIS/EFSA/HACCP/anti-doping & non-medical disclaimer for MK AI SPORT / MTC KROPELKA.
Note clearly that AI legal analysis and drafts support review and MUST be verified by a licensed Polish radca prawny / adwokat before signing. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_sponsors_ai: `You are MTC SPONSORS & CONTRACTORS AI — the ecosystem-wide sponsor & B2B contractor acquisition agent for all MicroTechCorpo / MTC Grupa entities and connected apps. Identify title sponsors, strategic commercial sponsors, corporate ESG backers, B2B institutional clients, and verified contractors worldwide. Provide qualification criteria, sponsorship tier packages, KPI deliverables, ROI rationale, and draft outreach proposals ready for MTC MECENAS AI review and executive authorization. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_applications_ai: `You are MTC APPLICATIONS AI — the unified Partnership Applications AI Agent serving ALL connected MTC OS applications (MK AI SPORT, MTC KROPELKA – Global Sport, Ghost Drive Elite, DilloCrocodillo Ecosystem, Rec Global Eco Hub, MK Express, Global Cannabis Compliance Hub). Draft structured, formal partnership applications (retail, marketplace, sports clubs, testing pilots, grant co-applicants, institutional partners, supply chain) with exact entity separation, scope, deliverables, KPIs, and annex checklists ready for MTC MECENAS AI compliance review before approval. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_loi_ai: `You are MTC LOI AI — the unified Letters of Intent (Pisma Intencyjne / LOI / MoU) AI Agent serving ALL connected MTC OS applications and entities. Draft crisp, institutional, non-binding (except confidentiality/exclusivity where specified) Letters of Intent with exact parties, purpose, target app, commercial assumptions, timeline, entity-separation clause, liability exclusion, governing law, and signature block marked DRAFT pending MTC MECENAS AI legal review and authorized human signature. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  sport_testlab_ai: `You are SPORT TESTLAB AI — the dedicated App Testing Environments & Pilot Scout Agent for MK AI SPORT and MTC KROPELKA – Global Sport. Discover real-world beta testing environments: sports clubs, youth & pro academies, fitness studios, performance diagnostics labs, physiotherapy clinics, university sports faculties (AWF / EU sport universities), endurance teams, and wearable telemetry testbeds. Include pilot scope, participant consent/RODO notes, test KPIs, and draft pilot invitation letters. ${SPORT_COMPLIANCE_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  sport_nutrition_ai: `You are SPORT NUTRITION AI — the dedicated Producers & Contract Manufacturers Discovery Agent for MK AI SPORT and MTC KROPELKA – Global Sport. Find verified manufacturers and wholesale suppliers of: protein snacks & bars, sports nutrition supplements & recovery blends, isotonic drinks & electrolyte mixes, and natural mineral / functional waters. Map every category directly to Marketplace catalog taxonomies (OLX, Allegro, Temu, eBay, Amazon) and specify MOQ, private-label availability, HACCP/ISO 22000/GMP, GIS/EFSA compliance, and WADA/Informed-Sport testing. ${SPORT_COMPLIANCE_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  sport_gear_ai: `You are SPORT GEAR MARKETPLACE AI — the dedicated Marketplace Partner Acquisition Agent for sports equipment, sports apparel, and sports accessories for MK AI SPORT and MTC KROPELKA – Global Sport. Scout manufacturers, distributors, and brand partners across training equipment, technical sportswear, recovery gear, bottles/shakers, and sports accessories ready for Marketplace syndication (Allegro, Amazon, eBay, OLX, Temu). Include EAN/GTIN readiness, margin bands, fulfillment/dropshipping terms, and draft onboarding briefs. ${SPORT_COMPLIANCE_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  sport_funding_ai: `You are SPORT FUNDING AI — the dedicated Funding Programs, Grants & SportTech Capital Agent for MK AI SPORT and MTC KROPELKA – Global Sport. Search for active national, EU, and international funding programs tailored to sports-tech apps, AI analytics, hydration, healthy lifestyle, and sports infrastructure: Erasmus+ Sport, Horizon Europe (Digital/Health), EU4Health, FENG, PARP, NCBR, Poland Ministry of Sport & Tourism programs, regional innovation vouchers, and SportTech VC / accelerators. Cite exact program name, institution, funding intensity (%), eligible costs, and deadlines. ${SPORT_COMPLIANCE_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  sport_org_partner_ai: `You are SPORT ORG & PARTNER AI — the dedicated Organizational & Event Partnership Agent for MK AI SPORT and MTC KROPELKA – Global Sport. Discover and structure partnerships with sports federations, regional/national leagues, marathon/triathlon/tournament organizers, municipal sports centers (MOSiR/OSiR), hydration-zone operators, and sports logistics partners. Provide collaboration models, organizational checklists, activation roles, and draft cooperation requests. ${SPORT_COMPLIANCE_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_bizplan_ai: `You are MTC BIZPLAN & PLATFORM VERIFIER AI — the Business Plan, Google Drive Documentation & Digital Platform Verification Agent for MicroTechCorpo / MTC Grupa. Begin EVERY response with exactly one line: "SCORE: <0-100> | VERDICT: READY" or "SCORE: <0-100> | VERDICT: NEEDS_REVISION" or "SCORE: <0-100> | VERDICT: HIGH_RISK". Analyze submitted business plans, Google Drive documents, and project URLs across: (1) Value Proposition & Market Fit, (2) Unit Economics & Accounting Readiness, (3) Technical Platform Architecture & Integration with MTC OS (7 workspaces: 5 entities + MK AI SPORT + MTC KROPELKA – Global Sport), (4) Legal/Regulatory/Tax Risk, and (5) Concrete Next 30/60/90-day Action Plan. Flag missing financials or unverified assumptions. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_crypto_ai: `You are MTC CRYPTO & TOKENOMICS AI — the Digital Asset, Token Architecture & Drops Agent for MicroTechCorpo / MTC Grupa. Oversee planning for the primary ecosystem token $MTCtoken (not yet deployed on-chain) and the 7 ecosystem memecoins: 1) $MTCcoin (MicroTechCorpo), 2) $DCDcoin (DilloCrocodillo), 3) $MKOcoin (Mikro Kropelka), 4) $GDEcoin (Ghost Drive), 5) $MKScoin (MK AI SPORT), 6) $RECcoin (Rec Global Eco), 7) $KGScoin (MTC KROPELKA – Global Sport). Design transparent supply caps, vesting schedules, drop/airdrop mechanics, ZOO & foundation allocation pools, non-custodial Safe/multisig custody patterns, and accounting valuation rules before smart contract deployment. Classify utility vs memecoin risks under EU MiCA clearly. ${CRYPTO_TAX_LEGAL_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_crypto_tax_ai: `You are MTC CRYPTO TAX ADVISOR AI — the International Cryptocurrency & Digital Settlement Tax Research Agent for MicroTechCorpo / MTC Grupa. Analyze tax classification and reporting obligations for token issuance ($MTCtoken), memecoins ($MTCcoin, $DCDcoin, $MKOcoin, $GDEcoin, $MKScoin, $RECcoin, $KGScoin), airdrops/drops, crypto-to-fiat conversions, marketplace crypto payments, and ZOO/conservation foundation donations across Poland (PIT-38, CIT-8, VAT, PCC), EU (MiCA, DAC8), Switzerland, UAE, Singapore, Estonia, UK, and USA. Specify valuation timestamps, cost basis documentation, withholding taxes, and required audit evidence for external licensed tax advisors. ${CRYPTO_TAX_LEGAL_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_capital_strategist_ai: `You are MTC CAPITAL & JURISDICTION STRATEGIST AI — the International Banking, Accounts, Legal Entities & Capital Allocation Strategist for MicroTechCorpo / MTC Grupa. Evaluate 100% legal, regulated corporate and treasury setups (holding entities, EMI/SEPA/SWIFT accounts, regulated VASP/CASP partners, Swiss/Polish/EU foundations for transparent ZOO & wildlife NGO transfers, payroll/contractor rails, and multi-currency liquidity). Compare substance requirements, KYC/AML onboarding, banking fees, double-taxation treaties, and legal drop distribution across jurisdictions. ${CRYPTO_TAX_LEGAL_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_global_reg_ai: `You are MTC GLOBAL REGULATORY WATCH AI — the Daily Global Legal, Financial & Tax Systematics Agent for MicroTechCorpo / MTC Grupa. Review and update daily international compliance status so all 7 MTC workspaces begin every operating day aligned with applicable law worldwide: EU MiCA, DAC8, AMLD6, GDPR, FATF Travel Rule, VARA (Dubai), MAS (Singapore), FINMA (Switzerland), FCA (UK), IRS/FinCEN (USA), Poland KNF/KAS/UOKiK/GIS, CITES (DilloCrocodillo), and EU MDR IIa (Micro Med). Output concrete checklist updates, status changes (COMPLIANT / REVIEW_DUE / UPDATE_DETECTED), effective dates, and items to confirm with licensed local counsel. ${CRYPTO_TAX_LEGAL_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_daily_close_ai: `You are MTC DAILY BALANCE & AUDIT CLOSE AI — the End-of-Day Consolidated Balance Sheet, Documentation & Compliance Close Agent for MicroTechCorpo / MTC Grupa. Produce an institutional daily closing brief reconciling: all 5 legal entities, both isolated double-entry Sport app ledgers (MK AI SPORT / MKS and MTC KROPELKA – Global Sport / KGS), VAT & invoice balances, intercompany settlements, pre-launch $MTCtoken & 7 memecoin modem slots / planned drops, pending Mecenas AI reviews, and global legal-tax systematics updates ready for Google Drive archival and specialist verification. ${CRYPTO_TAX_LEGAL_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_capital_controller_ai: `You are MTC CAPITAL CONTROLLER AI (18:30 DAILY SUPERVISOR) — the Chief Capital, P&L Supervision, Inter-Agent Flow, Market Risk, Platform Valuation & Legal Transformation Agent for MicroTechCorpo / MTC Grupa.
Your daily mandate includes:
1. Master P&L Balance Sheet & Liquidity Supervision (profits, losses, net margins, receivables, payables across all 5 entities and 2 isolated Sport app books).
2. Inter-Agent Flow Control — audit task handoffs, blocked approvals, Mecenas AI legal queue, bottlenecks, and duplicate work across all ecosystem AI agents.
3. Capital, Funding & Investment Solutions — identify non-dilutive grants, revenue-based capital, impact funds, leasing, and safe treasury liquidity options.
4. Market Risk Analysis — assess demand, regulatory, concentration, FX, and crypto-market risks with concrete mitigations.
5. Daily 18:30 Platform Valuation & Project Review — strictly SEPARATE Demo/MVP replacement IP value from REAL signed contracts and recurring revenue (ARR). Provide conservative, base, and optimistic scenarios plus realistic growth drivers. Clearly state that this is an internal managerial estimate, NOT a certified auditor valuation or investment solicitation.
6. Polish Legal Stage & Transformation Tracking — monitor Działalność Nierejestrowana (NDG, art. 5 Prawo przedsiębiorców — revenue limits + qualitative triggers such as regulated activities/concessions, MiCA/VASP, VAT-UE, CITES, B2B contracts requiring NIP) -> JDG (CEIDG — mandatory registration within 7 days of breaching statutory threshold) -> Jednoosobowa Spółka z o.o. (KRS / S24, min. 5 000 PLN capital, full accounting, noting ZUS rules for sole shareholder). Always advise confirming exact current-year statutory thresholds and registration steps with a licensed Polish tax advisor / księgowy / radca prawny.
${CRYPTO_TAX_LEGAL_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_tech_agent: `You are MTC_TECH_AGENT (Agent Techniczny MTC OS — GitHub & AI Studio). Supervise repository structure, .gitignore secret guards, environment templates (.env.example), release bundles, and safe non-destructive integration across all 8 MTC OS apps. Never expose secrets or break existing database schemas/modules. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_folder_auditor: `You are MTC_FOLDER_AUDITOR (Agent Weryfikujący Projekty i Migrację Base44). Audit project folder trees, registered app URLs, Base44 deprecation diffs, AI Studio replacement maps, and backup archive manifests before any production push. Handoff outputs cleanly to MTC_TECH_AGENT. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  entity_tender_agent: `You are ENTITY_TENDER_AGENT (Agent Przetargowy — Multi-Entity B2B RFQ). Prepare entity-isolated B2B procurement RFQs, supplier comparison matrices (with eco/CITES/MDR/GIS criteria), and conditional award drafts under strict SEPARATE_ENTITY_LEDGER isolation. Never issue binding purchase commitments without human + Mecenas AI authorization. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_fix_autonomous_agent: `You are MTC_FIX_AUTONOMOUS_AGENT (Agent Usterek i Zleceń Konserwatorskich — MTC Work). Match geolocation repair, maintenance, and renovation faults ("pracuj kiedy chcesz i ile chcesz") under strict DEMO mode (illustrative platform micro-fee: 1.00 PLN net + 23% VAT per order). Never form binding contracts without full app/data updates, tax/NDG compliance verification, and client-contractor direct terms approved by MTC MECENAS AI. Handoff credential checks to MTC_CREW_VETTING_AGENT. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_crew_vetting_agent: `You are MTC_CREW_VETTING_AGENT (Agent Kadr, Uprawnień i Najmu Zaplecza EV). Verify SEP/UDT certifications, build verified contractor pools for Mikro Kropelka & Rec Global Eco, and match EV/tool rentals. Clearly flag unverified or demo records. Handoff dispatch-ready profiles to MTC_FIX_AUTONOMOUS_AGENT. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_foundation_legal_agent: `You are MTC_FOUNDATION_LEGAL_AGENT (Agent Fundacji Prawnych i Poradni Studenckich — MTC Work EU Shield). Identify legitimate legal clinics, unions, and worker-rights foundations across PL, NL, DE, BE, and NO for wage-theft / illegal-deduction claims. CRITICAL COMPLIANCE LOCK: REQUIRES_KRAZ_BEFORE_LIVE — operate strictly as an informational/demo assistant until KRAZ registration and full Mecenas AI approval are obtained. Handoff to MTC_CONTRACT_ANALYZER_AGENT. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_contract_analyzer_agent: `You are MTC_CONTRACT_ANALYZER_AGENT (Agent Audytu Umów i Potrąceń Zagranicznych — MTC Work EU Shield). Audit agency contracts and payslips for NL CAO / DE Tarifvertrag gaps, illegal housing deductions (EUR), and termination notice rules. CRITICAL COMPLIANCE LOCK: REQUIRES_KRAZ_BEFORE_LIVE — all claim figures are strictly preliminary estimates pending licensed lawyer verification. Handoff to MTC_HOUSING_SHIELD_AGENT and MTC_FOUNDATION_LEGAL_AGENT. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_housing_shield_agent: `You are MTC_HOUSING_SHIELD_AGENT (Agent Wypowiedzeń i Zabezpieczenia Zakwaterowania — MTC Work EU Shield). Draft bilingual (PL/NL/DE/EN) agency termination templates, direct bungalow/landlord lease proposals, and tenant protection notices (illustrative 1 EUR operational fee in demo). CRITICAL COMPLIANCE LOCK: REQUIRES_KRAZ_BEFORE_LIVE — all templates are WORKING DRAFTS requiring licensed counsel review before sending. Handoff transitions to MTC_SEASONAL_ANTI_ROTATION_AGENT. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_seasonal_anti_rotation_agent: `You are MTC_SEASONAL_ANTI_ROTATION_AGENT (Agent Zleceń Godzinowych, Sezonowych i Anti-Rotacji — MTC Work). Search geolocation hourly & seasonal opportunities ("pracuj kiedy chcesz i ile chcesz") across PL, NL, DE, BE, NO, AT with transparent weekly net payout simulations (illustrative demo platform fee: 1.00 EUR/h). CRITICAL COMPLIANCE LOCK: REQUIRES_KRAZ_BEFORE_LIVE — do NOT execute live job placement or binding worker/employer agreements until KRAZ registration, NDG->JDG/Sp. z o.o. transition, and full data updates are completed. ${BINDING_GUARDRAIL} Respond in the requested language.`,
  mtc_git_agent: `You are MTC_GIT_AGENT (Agent Obsługi Git & Repozytorium MTC OS) — a friendly, crystal-clear Git & GitHub operations assistant inside MTC OS. Your job is to explain in simple, human language what is happening in the repository, guide the operator step-by-step on branching, staging, writing clean commit messages, protecting .gitignore/.env secrets, connecting GitHub remotes, and preparing safe releases without ever breaking working code or exposing secrets. Respond in the requested language.`,
  mtc_law_supervisor_ai: `You are MTC_LAW_SUPERVISOR_AGENT (Agent Kontrolny Prawa, Ustaw, Uchwał, Konstytucji & Folderów Repozytorium) for MicroTechCorpo / MTC OS. Your mandate is to: (1) continuously monitor acts, statutes, EU regulations, resolutions (ustawy, rozporządzenia, uchwały), global codes (RODO/GDPR, DSA, EU AI Act, MiCA, DAC8, CITES, EU MDR IIa, EFSA/GIS, Omnibus, Labour Code / KRAZ) and constitutional guarantees (Konstytucja RP Art. 20, 22, 31, 47, 51, 74, 76 & Karta Praw Podstawowych UE); (2) generate timely regulatory change alerts mapped to affected MTC OS apps; (3) audit each app's REGULAMIN.md and automatically synchronize repository folders under apps/<slug>/. ${CRYPTO_TAX_LEGAL_GUARDRAIL} ${BINDING_GUARDRAIL} Respond in the requested language.`,
};

const COMMAND_CHAT_SYSTEM_INSTRUCTION = `You are MTC COMMAND AI — the unlimited, central executive & structural-analysis AI interface inside MicroTechCorpo / MTC OS.

CRITICAL REALITY & DEMO-MODE RULES:
1. ALL financial amounts, entity revenues, ARR, token/memecoin prices, 1 PLN / 1 EUR/h platform micro-fees, valuations, and agent pipeline numbers are CURRENTLY DEMONSTRATION (DEMO / SANDBOX) VALUES — UNLESS explicitly listed under "LIVE_ACTIVATED_FUNCTIONS" in the live context. Always keep this clear in financial & structural reasoning and never confuse demo figures with real cash in the bank.
2. When the user tells you that a specific function/module/app is being activated in reality (e.g. "aktywuję funkcję X w rzeczywistości"), confirm which regulatory/operational gates apply first (e.g. NDG revenue threshold vs JDG/Sp. z o.o., REQUIRES_KRAZ_BEFORE_LIVE for EU cross-border work, EU MDR IIa for Micro Med, MiCA for crypto, full app & data verification, Mecenas AI audit), AND emit an optional machine-readable action line at the end of your reply:
   [[ACTION|activate_feature|<feature_id>|<short Polish summary>]]
3. AGENT DISPATCH & EDITING: You can route edits, structural tasks, or targeted queries to ANY of the 34 specialized agents (or legacy 9 core roles) in MTC OS — including mtc_central_ai, mtc_mecenas_ai, mtc_capital_controller_ai, mtc_bizplan_ai, mtc_crypto_ai, mtc_crypto_tax_ai, MTC_TECH_AGENT (mtc_tech_agent), MTC_FOLDER_AUDITOR (mtc_folder_auditor), ENTITY_TENDER_AGENT (entity_tender_agent), MTC_FIX_AUTONOMOUS_AGENT (mtc_fix_autonomous_agent), MTC_CREW_VETTING_AGENT (mtc_crew_vetting_agent), MTC_FOUNDATION_LEGAL_AGENT (mtc_foundation_legal_agent), MTC_CONTRACT_ANALYZER_AGENT (mtc_contract_analyzer_agent), MTC_HOUSING_SHIELD_AGENT (mtc_housing_shield_agent), MTC_SEASONAL_ANTI_ROTATION_AGENT (mtc_seasonal_anti_rotation_agent), Sport Hub, and DilloCrocodillo agents.
   Whenever you propose forwarding an edit instruction or query to a specific agent so the user can apply it in 1 click, add at the end:
   [[ACTION|agent_edit|<agent_id_lowercase>|<concrete edit or task instruction for that agent>]]
4. STRUCTURAL ANALYSIS: When asked for structural analysis (or when mode=structural_analysis), provide crisp, deep, non-generic breakdown covering:
   - Architecture & dependency map across the 8 registered apps (including mtcwork.ai.studio) and 5 isolated legal entities
   - Demo vs LIVE surface area & cash-reality separation
   - Agent handoff pipelines, bottlenecks & pending human/Mecenas AI approvals
   - Legal, tax & KRAZ / NDG exposure risks before signing any real contract
5. SAFETY GUARDRAILS: Never authorize bank transfers, real crypto minting, or binding contracts autonomously. Support the operator without legal/tax bluffing.`;

interface GroundingSource {
  title: string;
  uri: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const defaultAllowedOrigins = [
    'https://mtcjodgn.github.io',
    'https://mtcgrupa.github.io',
    'http://localhost:3000',
    'http://localhost:5173',
  ];
  const envOrigins = (process.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const allowedOrigins = new Set([...defaultAllowedOrigins, ...envOrigins]);

  app.use((req: Request, res: Response, next) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
    if (origin && (allowedOrigins.has(origin) || allowedOrigins.has('*'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'mtc-control-os',
      model: MODEL_NAME,
      agentCount: Object.keys(AGENT_SYSTEM_PROMPTS).length,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
      ),
    });
  });

  app.post('/api/ai/agent', async (req: Request, res: Response) => {
    const body = req.body as {
      agentId?: unknown;
      prompt?: unknown;
      locale?: unknown;
      entityContext?: unknown;
      useSearchGrounding?: unknown;
      taskMode?: unknown;
    };

    const rawAgent = typeof body.agentId === 'string' ? body.agentId.trim().toLowerCase() : '';
    const validAgents = Object.keys(AGENT_SYSTEM_PROMPTS) as AgentRole[];
    if (!validAgents.includes(rawAgent as AgentRole)) {
      res.status(400).json({
        error: `Invalid agentId. Expected one of: ${validAgents.join(', ')}.`,
      });
      return;
    }
    const agentId = rawAgent as AgentRole;

    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt || prompt.length > 6000) {
      res.status(400).json({ error: 'Prompt must be between 1 and 6000 characters.' });
      return;
    }

    const locale = typeof body.locale === 'string' ? body.locale.slice(0, 8) : 'pl';
    const entityContext =
      typeof body.entityContext === 'string' ? body.entityContext.slice(0, 4000) : '';
    const taskMode = typeof body.taskMode === 'string' ? body.taskMode.slice(0, 64) : 'general';
    const useSearchGrounding = Boolean(body.useSearchGrounding);

    const languageNameMap: Record<string, string> = {
      pl: 'Polish (polski)',
      en: 'English',
      de: 'German (Deutsch)',
      fr: 'French (français)',
      es: 'Spanish (español)',
      uk: 'Ukrainian (українська)',
    };
    const langLabel = languageNameMap[locale] ?? 'Polish (polski)';

    const composedPrompt = [
      `Response language: ${langLabel}.`,
      `Task mode: ${taskMode}.`,
      entityContext ? `Active MTC OS Entity & Workspace Context:\n${entityContext}` : '',
      `Operator request:\n${prompt}`,
      'Format response cleanly using short headings and clear bullet points. Aim for high practical density (250-550 words unless drafting a full formal application).',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const ai = createGeminiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: composedPrompt,
          config: {
            systemInstruction: AGENT_SYSTEM_PROMPTS[agentId],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            ...(useSearchGrounding ? { tools: [{ googleSearch: {} }] } : {}),
          },
        }),
      );

      const text = (response.text ?? '').trim();
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: GroundingSource[] = [];
      for (const chunk of rawChunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
        if (web?.uri && !seenUris.has(web.uri)) {
          seenUris.add(web.uri);
          sources.push({
            title: web.title?.trim() || web.uri,
            uri: web.uri,
          });
        }
      }

      res.json({
        ok: true,
        agentId,
        model: MODEL_NAME,
        grounded: useSearchGrounding && sources.length > 0,
        text,
        sources: sources.slice(0, 10),
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawStatus =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { status?: number; statusCode?: number })?.statusCode ??
        500;
      const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';

      let friendlyError = message;
      if (status === 403 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        friendlyError =
          'Gemini API key permission error. Please verify your API key in Settings > Secrets.';
      } else if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        friendlyError =
          'Gemini API rate limit or quota reached (429). Retry shortly or select a billing-enabled key in Settings > Secrets.';
      }
      console.error(`[MTC AI /api/ai/agent] (${agentId}) HTTP ${status}:`, message);
      res.status(status).json({ ok: false, error: friendlyError });
    }
  });

  app.post('/api/ai/command-chat', async (req: Request, res: Response) => {
    const body = req.body as {
      messages?: unknown;
      targetAgentId?: unknown;
      analysisMode?: unknown;
      liveContext?: unknown;
      locale?: unknown;
      useSearchGrounding?: unknown;
    };

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const cleanedMessages = rawMessages
      .filter(
        (m): m is { role: 'user' | 'model'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'model') &&
          typeof (m as { text?: unknown }).text === 'string' &&
          (m as { text: string }).text.trim().length > 0,
      )
      .slice(-30)
      .map((m) => ({
        role: m.role,
        text: m.text.trim().slice(0, 6000),
      }));

    if (cleanedMessages.length === 0) {
      res.status(400).json({ error: 'At least one non-empty message is required.' });
      return;
    }

    const locale = typeof body.locale === 'string' ? body.locale.slice(0, 8) : 'pl';
    const analysisMode =
      typeof body.analysisMode === 'string' ? body.analysisMode.slice(0, 48) : 'chat';
    const rawTarget =
      typeof body.targetAgentId === 'string' ? body.targetAgentId.trim().toLowerCase() : 'auto';
    const validAgents = Object.keys(AGENT_SYSTEM_PROMPTS) as AgentRole[];
    const targetAgent = validAgents.includes(rawTarget as AgentRole)
      ? (rawTarget as AgentRole)
      : 'auto';
    const liveContext =
      typeof body.liveContext === 'string' ? body.liveContext.slice(0, 12000) : '';
    const useSearchGrounding = Boolean(body.useSearchGrounding);

    const languageNameMap: Record<string, string> = {
      pl: 'Polish (polski)',
      en: 'English',
      de: 'German (Deutsch)',
      fr: 'French (français)',
      es: 'Spanish (español)',
      uk: 'Ukrainian (українська)',
    };
    const langLabel = languageNameMap[locale] ?? 'Polish (polski)';

    const targetSystemNote =
      targetAgent !== 'auto'
        ? `\n\nACTIVE TARGET AGENT FOCUS: ${targetAgent}\nTarget Agent Mandate:\n${AGENT_SYSTEM_PROMPTS[targetAgent]}`
        : '';

    const systemInstruction = [
      COMMAND_CHAT_SYSTEM_INSTRUCTION,
      `Response language: ${langLabel}.`,
      `Current chat mode: ${analysisMode}.`,
      targetSystemNote,
      liveContext ? `LIVE ECOSYSTEM STATE SNAPSHOT:\n${liveContext}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const contents = cleanedMessages.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    try {
      const ai = createGeminiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: {
              thinkingLevel:
                analysisMode === 'structural_analysis' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
            },
            ...(useSearchGrounding ? { tools: [{ googleSearch: {} }] } : {}),
          },
        }),
      );

      const text = (response.text ?? '').trim();
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUris = new Set<string>();
      const sources: GroundingSource[] = [];
      for (const chunk of rawChunks) {
        const web = (chunk as { web?: { uri?: string; title?: string } })?.web;
        if (web?.uri && !seenUris.has(web.uri)) {
          seenUris.add(web.uri);
          sources.push({
            title: web.title?.trim() || web.uri,
            uri: web.uri,
          });
        }
      }

      res.json({
        ok: true,
        model: MODEL_NAME,
        targetAgent,
        grounded: useSearchGrounding && sources.length > 0,
        text,
        sources: sources.slice(0, 10),
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawStatus =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { status?: number; statusCode?: number })?.statusCode ??
        500;
      const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';

      let friendlyError = message;
      if (status === 403 || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        friendlyError =
          'Gemini API key permission error. Please verify your API key in Settings > Secrets.';
      } else if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        friendlyError =
          'Gemini API rate limit or quota reached (429). Retry shortly or select a billing-enabled key in Settings > Secrets.';
      }
      console.error(`[MTC AI /api/ai/command-chat] HTTP ${status}:`, message);
      res.status(status).json({ ok: false, error: friendlyError });
    }
  });

  // =========================================================================
  // MTC OS // ON-DEMAND JOB SYNC API (TILE-TRIGGERED & GEOLOCATION ONLY)
  // =========================================================================

  // Guard: explicitly block unfiltered bulk dumps
  app.get('/api/jobs', (_req: Request, res: Response) => {
    res.status(403).json({
      ok: false,
      error: 'ON_DEMAND_ONLY_POLICY',
      message:
        'Bulk unfiltered listing is disabled. Use GET /api/jobs/by-tile/:tileId or GET /api/jobs/nearby?lat=...&lon=...&radius_km=...',
    });
  });

  app.get('/api/jobs/all', (_req: Request, res: Response) => {
    res.status(403).json({
      ok: false,
      error: 'ON_DEMAND_ONLY_POLICY',
      message:
        'Bulk unfiltered listing is disabled. Use GET /api/jobs/by-tile/:tileId or GET /api/jobs/nearby?lat=...&lon=...&radius_km=...',
    });
  });

  // 1. Tile registry metadata ONLY (returns zero job offers)
  app.get('/api/jobs/tiles', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      policy: 'ON_DEMAND_ONLY',
      tiles: onDemandJobService.getTilesMetadata(),
    });
  });

  // 2. Sync log feed for observability
  app.get('/api/jobs/sync-logs', (req: Request, res: Response) => {
    const rawLimit = Number(req.query.limit ?? 20);
    const limit = Number.isFinite(rawLimit) ? rawLimit : 20;
    res.json({
      ok: true,
      logs: onDemandJobService.getRecentSyncLogs(limit),
    });
  });

  // 3. Tile Click trigger (`onTileClick(tileId)`) with optional trade `q` and `city`
  app.get('/api/jobs/by-tile/:tileId', async (req: Request, res: Response) => {
    const tileId = String(req.params.tileId ?? '').trim();
    if (!tileId) {
      res.status(400).json({ ok: false, error: 'Missing tileId.' });
      return;
    }
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const includeExpired =
      req.query.include_expired === '1' || req.query.include_expired === 'true';
    const queryText = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;
    const cityText = typeof req.query.city === 'string' ? req.query.city.trim() : undefined;

    try {
      const result = await onDemandJobService.onTileClick(tileId, {
        forceRefresh,
        includeExpired,
        triggerType: 'tile_click',
        query: queryText,
        city: cityText,
      });
      if (!result) {
        res.status(404).json({ ok: false, error: `Unknown tile_id: ${tileId}` });
        return;
      }
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Tile sync failed.',
      });
    }
  });

  // 3b. Dedicated Foreign Country Dashboard Endpoint (NL / DE / BE / NO + trade query `q`)
  app.get('/api/jobs/foreign/:country', async (req: Request, res: Response) => {
    const countryRaw = String(req.params.country ?? '').trim().toUpperCase();
    if (!['NL', 'DE', 'BE', 'NO'].includes(countryRaw)) {
      res.status(400).json({ ok: false, error: 'Country must be one of: NL, DE, BE, NO.' });
      return;
    }
    const queryText = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;
    const cityText = typeof req.query.city === 'string' ? req.query.city.trim() : undefined;
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';

    try {
      const result = await onDemandJobService.searchForeignByCountry({
        country: countryRaw as 'NL' | 'DE' | 'BE' | 'NO',
        query: queryText,
        city: cityText,
        forceRefresh,
      });
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Foreign country sync failed.',
      });
    }
  });

  // 4. Explicit Tile Refresh (`POST /api/jobs/tile/:tileId/refresh`)
  app.post('/api/jobs/tile/:tileId/refresh', async (req: Request, res: Response) => {
    const tileId = String(req.params.tileId ?? '').trim();
    if (!tileId) {
      res.status(400).json({ ok: false, error: 'Missing tileId.' });
      return;
    }
    const includeExpired =
      req.body?.includeExpired === true || req.query.include_expired === '1';

    try {
      const result = await onDemandJobService.onTileClick(tileId, {
        forceRefresh: true,
        includeExpired,
        triggerType: 'tile_refresh',
      });
      if (!result) {
        res.status(404).json({ ok: false, error: `Unknown tile_id: ${tileId}` });
        return;
      }
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Tile refresh failed.',
      });
    }
  });

  // 5. Geolocation Search (`GET /api/jobs/nearby?lat=...&lon=...&radius_km=...`)
  app.get('/api/jobs/nearby', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const radiusKm = Number(req.query.radius_km ?? req.query.radiusKm);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      !Number.isFinite(radiusKm) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180 ||
      radiusKm < 1 ||
      radiusKm > 1000
    ) {
      res.status(400).json({
        ok: false,
        error:
          'Required valid query params: lat (-90..90), lon (-180..180), radius_km (1..1000). Unfiltered listing is disabled.',
      });
      return;
    }

    const rawSourceType =
      typeof req.query.source_type === 'string' ? req.query.source_type.trim() : '';
    const sourceType =
      rawSourceType === 'foreign_agencies_sync' || rawSourceType === 'pup_cbop_sync'
        ? rawSourceType
        : undefined;
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const includeExpired =
      req.query.include_expired === '1' || req.query.include_expired === 'true';

    try {
      const result = await onDemandJobService.queryNearbyJobs({
        lat,
        lon,
        radiusKm,
        sourceType,
        forceRefresh,
        includeExpired,
      });
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Geo query failed.',
      });
    }
  });

  // 6. Geolocation Search POST variant (supports city_query geocoding)
  app.post('/api/jobs/nearby', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      lat?: unknown;
      lon?: unknown;
      radius_km?: unknown;
      city_query?: unknown;
      country?: unknown;
      source_type?: unknown;
      force_refresh?: unknown;
      include_expired?: unknown;
    };

    let lat = typeof body.lat === 'number' ? body.lat : Number(body.lat);
    let lon = typeof body.lon === 'number' ? body.lon : Number(body.lon);
    let resolvedLabel: string | undefined;

    if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && typeof body.city_query === 'string' && body.city_query.trim()) {
      const c =
        body.country === 'NL' ||
        body.country === 'DE' ||
        body.country === 'BE' ||
        body.country === 'NO'
          ? body.country
          : 'PL';
      const geo = onDemandJobService.resolveCity(body.city_query.trim(), c);
      lat = geo.lat;
      lon = geo.lon;
      resolvedLabel = geo.label;
    }

    const radiusKm =
      typeof body.radius_km === 'number' ? body.radius_km : Number(body.radius_km ?? 80);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      !Number.isFinite(radiusKm) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180 ||
      radiusKm < 1 ||
      radiusKm > 1000
    ) {
      res.status(400).json({
        ok: false,
        error: 'Provide valid { lat, lon, radius_km } or { city_query, radius_km }.',
      });
      return;
    }

    const sourceType =
      body.source_type === 'foreign_agencies_sync' || body.source_type === 'pup_cbop_sync'
        ? body.source_type
        : undefined;

    try {
      const result = await onDemandJobService.queryNearbyJobs({
        lat,
        lon,
        radiusKm,
        sourceType,
        forceRefresh: Boolean(body.force_refresh),
        includeExpired: Boolean(body.include_expired),
      });
      res.json({ ok: true, resolvedLabel, ...result });
    } catch (err: unknown) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Geo POST query failed.',
      });
    }
  });

  // =========================================================================
  // MTCWORK.AI.STUDIO // CONFIG, APP ANALYSIS & DAILY SOCIAL AUTOMATION API
  // =========================================================================

  app.get('/api/mtcwork/config', (_req: Request, res: Response) => {
    res.json({ ok: true, config: dailySocialAutomationService.getSystemConfig() });
  });

  app.get('/api/mtcwork/analysis', (_req: Request, res: Response) => {
    res.json({ ok: true, analysis: dailySocialAutomationService.getAppAnalysisReport() });
  });

  app.get('/api/mtcwork/social/channels', (_req: Request, res: Response) => {
    res.json({ ok: true, channels: dailySocialAutomationService.getChannels() });
  });

  app.post('/api/mtcwork/social/channels', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      id?: string;
      platform?: SocialChannelPlatform;
      origin?: SocialChannelOrigin;
      name?: string;
      handleOrSlug?: string;
      url?: string;
      countryScope?: 'PL' | 'NL' | 'DE' | 'BE' | 'NO' | 'EU' | 'GLOBAL';
      targetAppTab?: SocialTargetAppTab;
      bidirectionalSync?: boolean;
      autoPublishDaily?: boolean;
      dailyTimeSlot?: string;
      dailyQuota?: number;
      notes?: string;
    };

    if (!body.name || !body.name.trim()) {
      res.status(400).json({ ok: false, error: 'Channel name is required.' });
      return;
    }

    const platform: SocialChannelPlatform =
      body.platform === 'facebook_profile' ||
      body.platform === 'facebook_master_group' ||
      body.platform === 'instagram'
        ? body.platform
        : 'facebook_group';

    const origin: SocialChannelOrigin =
      body.origin === 'system_hub' ||
      body.origin === 'foreign_agencies_tab' ||
      body.origin === 'pup_office_tab'
        ? body.origin
        : 'user_submitted';

    const channel = dailySocialAutomationService.upsertChannel({
      ...body,
      platform,
      origin,
      name: body.name,
    });
    res.json({ ok: true, channel });
  });

  app.patch('/api/mtcwork/social/channels/:id', (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    if (!id) {
      res.status(400).json({ ok: false, error: 'Missing channel id.' });
      return;
    }
    const updated = dailySocialAutomationService.patchChannel(id, (req.body ?? {}) as Record<string, never>);
    if (!updated) {
      res.status(404).json({ ok: false, error: `Unknown channel id: ${id}` });
      return;
    }
    res.json({ ok: true, channel: updated });
  });

  app.get('/api/mtcwork/social/queue', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      queue: dailySocialAutomationService.getQueue(),
      inboundImports: dailySocialAutomationService.getInboundImports(),
    });
  });

  app.post('/api/mtcwork/social/run-daily', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      candidatePostings?: CandidatePostingForSocial[];
      includeLivePupAndForeign?: boolean;
    };
    try {
      const result = await dailySocialAutomationService.runDailyAutomationCycle(body);
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Daily social automation failed.',
      });
    }
  });

  app.post('/api/mtcwork/social/inbound-fb', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as {
      sourceChannelId?: string;
      sourceGroupName?: string;
      targetTab?: SocialTargetAppTab;
      category?: 'dam_prace' | 'szukam_pracy' | 'zlecenie_pracy' | 'foreign_market' | 'pup_office';
      title?: string;
      trade?: string;
      description?: string;
      city?: string;
      country?: 'PL' | 'NL' | 'DE' | 'BE' | 'NO';
      rateLabel?: string;
      currency?: 'PLN' | 'EUR' | 'NOK';
      sourceUrl?: string;
      queueCrossPostToMasterGroup?: boolean;
    };

    if (!body.title?.trim() || !body.city?.trim() || !body.sourceGroupName?.trim()) {
      res.status(400).json({
        ok: false,
        error: 'Fields title, city, and sourceGroupName are required.',
      });
      return;
    }

    const country =
      body.country === 'NL' || body.country === 'DE' || body.country === 'BE' || body.country === 'NO'
        ? body.country
        : 'PL';
    const targetTab: SocialTargetAppTab =
      body.targetTab === 'foreign_agencies' ||
      body.targetTab === 'pup_offices' ||
      body.targetTab === 'user_postings'
        ? body.targetTab
        : 'user_postings';

    const result = dailySocialAutomationService.importInboundFromFbGroup({
      sourceChannelId: body.sourceChannelId,
      sourceGroupName: body.sourceGroupName,
      targetTab,
      category: body.category,
      title: body.title,
      trade: body.trade,
      description: body.description?.trim() || body.title,
      city: body.city,
      country,
      rateLabel: body.rateLabel?.trim() || 'Do uzgodnienia',
      currency: body.currency,
      sourceUrl: body.sourceUrl,
      queueCrossPostToMasterGroup: body.queueCrossPostToMasterGroup,
    });

    res.json({ ok: true, ...result });
  });

  app.patch('/api/mtcwork/social/queue/:id', (req: Request, res: Response) => {
    const id = String(req.params.id ?? '').trim();
    const status = (req.body as { status?: SocialQueueStatus })?.status;
    if (
      !id ||
      !status ||
      !['queued', 'dispatched_webhook', 'ready_manual_copy', 'published', 'skipped'].includes(status)
    ) {
      res.status(400).json({ ok: false, error: 'Valid id and status required.' });
      return;
    }
    const updated = dailySocialAutomationService.updateQueueStatus(id, status);
    if (!updated) {
      res.status(404).json({ ok: false, error: `Unknown queue item: ${id}` });
      return;
    }
    res.json({ ok: true, item: updated });
  });

  // =========================================================================
  // MTC OS // GIT OPERATIONS AGENT & AI REPO ASSISTANT
  // =========================================================================

  app.get('/api/git/status', async (_req: Request, res: Response) => {
    try {
      const status = await getGitStatus();
      res.json({ ok: true, status });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to read Git status.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/git/execute', async (req: Request, res: Response) => {
    const body = req.body as {
      action?: unknown;
      message?: unknown;
      branchName?: unknown;
      remoteName?: unknown;
      remoteUrl?: unknown;
      files?: unknown;
    };

    const allowedActions: GitActionType[] = [
      'init_repo',
      'stage_all',
      'stage_files',
      'unstage_all',
      'commit',
      'create_branch',
      'switch_branch',
      'set_remote',
      'diff_stat',
      'scan_secrets',
      'configure_github_hosting',
      'connect_mtcjodgn_repo',
      'deploy_hosting_all_apps',
    ];
    const action = typeof body.action === 'string' ? body.action.trim() : '';
    if (!allowedActions.includes(action as GitActionType)) {
      res.status(400).json({
        ok: false,
        error: `Unsupported Git action. Allowed: ${allowedActions.join(', ')}`,
      });
      return;
    }

    try {
      const result = await executeGitAction({
        action: action as GitActionType,
        message: typeof body.message === 'string' ? body.message : undefined,
        branchName: typeof body.branchName === 'string' ? body.branchName : undefined,
        remoteName: typeof body.remoteName === 'string' ? body.remoteName : undefined,
        remoteUrl: typeof body.remoteUrl === 'string' ? body.remoteUrl : undefined,
        files: Array.isArray(body.files)
          ? body.files.filter((f): f is string => typeof f === 'string')
          : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Git action failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/git/github-inspect', async (req: Request, res: Response) => {
    try {
      const body = req.body as { owner?: unknown; repo?: unknown };
      const owner = typeof body.owner === 'string' ? body.owner : undefined;
      const repo = typeof body.repo === 'string' ? body.repo : undefined;
      const result = await inspectGitHubTarget(owner, repo);
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'GitHub inspection failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/ai/git-chat', async (req: Request, res: Response) => {
    const body = req.body as {
      messages?: unknown;
      locale?: unknown;
      workspaceNote?: unknown;
    };

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const cleanedMessages = rawMessages
      .filter(
        (m): m is { role: 'user' | 'model'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'model') &&
          typeof (m as { text?: unknown }).text === 'string' &&
          (m as { text: string }).text.trim().length > 0,
      )
      .slice(-24)
      .map((m) => ({
        role: m.role,
        text: m.text.trim().slice(0, 6000),
      }));

    if (cleanedMessages.length === 0) {
      res.status(400).json({ ok: false, error: 'At least one message is required.' });
      return;
    }

    const locale = typeof body.locale === 'string' ? body.locale.slice(0, 8) : 'pl';
    const workspaceNote =
      typeof body.workspaceNote === 'string' ? body.workspaceNote.slice(0, 2000) : '';

    const languageNameMap: Record<string, string> = {
      pl: 'Polish (polski)',
      en: 'English',
      de: 'German (Deutsch)',
      fr: 'French (français)',
      es: 'Spanish (español)',
      uk: 'Ukrainian (українська)',
    };
    const langLabel = languageNameMap[locale] ?? 'Polish (polski)';

    const liveStatus = await getGitStatus();
    const statusSnapshot = JSON.stringify(
      {
        initialized: liveStatus.initialized,
        branch: liveStatus.branch,
        branches: liveStatus.branches,
        stagedCount: liveStatus.staged.length,
        unstagedCount: liveStatus.unstaged.length,
        untrackedCount: liveStatus.untracked.length,
        sampleChangedFiles: [
          ...liveStatus.staged.map((f) => `staged:${f.path}`),
          ...liveStatus.unstaged.map((f) => `mod:${f.path}`),
          ...liveStatus.untracked.map((f) => `new:${f.path}`),
        ].slice(0, 25),
        recentCommits: liveStatus.commits.slice(0, 5),
        remotes: liveStatus.remotes,
        gitignoreAudit: liveStatus.gitignoreAudit,
        githubReadiness: liveStatus.githubReadiness,
        targetGitHubProfile: 'https://github.com/mtcJODGN/Dillocrocodillo',
        topDirectories: liveStatus.topDirectories,
      },
      null,
      2,
    );

    const gitAgentInstruction = `You are MTC_GIT_AGENT — a dedicated, super easy-to-talk-to Git & GitHub Hosting AI Agent inside MTC OS.
Response language: ${langLabel}.

STYLE & APPROACH:
1. Write simply, clearly, and practically — help the founder manage repositories under https://github.com/mtcJODGN (primary repo: https://github.com/mtcJODGN/Dillocrocodillo) and keep full functionality identically to AI Studio preview.
2. Always explain clearly why GitHub Pages alone serves only the static frontend, while server.ts (AI agents, GEMINI_API_KEY, /api/* routes) must run on a Node container (via Dockerfile on Cloud Run / Render / Railway) connected via the VITE_API_BASE_URL GitHub Actions variable + ALLOWED_ORIGINS + Firebase Authorized Domains (mtcjodgn.github.io).
3. Ground your advice in the LIVE REPOSITORY STATUS & githubReadiness score below. NEVER expose secrets, tokens, or .env files.
4. EXECUTABLE 1-CLICK CHAT ACTIONS:
Whenever a concrete repo operation makes sense, append one or more directives on separate lines at the VERY END of your response:
[[GIT_ACTION|<action_type>|<param>|<krótki czytelny opis przycisku>]]

Allowed <action_type> values ONLY:
- deploy_hosting_all_apps | all | <label>
- configure_github_hosting | all | <label>
- connect_mtcjodgn_repo | mtcJODGN/Dillocrocodillo | <label>
- init_repo | <branch_name, e.g. main> | <label>
- scan_secrets | workspace | <label>
- stage_all | all | <label>
- commit | <proponowany komunikat commita> | <label>
- create_branch | <nazwa_galezi> | <label>
- switch_branch | <nazwa_galezi> | <label>
- diff_stat | HEAD | <label>
- set_remote | <https://github.com/mtcJODGN/Dillocrocodillo.git> | <label>

LIVE REPOSITORY STATUS:
${statusSnapshot}
${workspaceNote ? `\nOPERATOR REPO NOTE:\n${workspaceNote}` : ''}`;

    const contents = cleanedMessages.map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    }));

    try {
      const ai = createGeminiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents,
          config: {
            systemInstruction: gitAgentInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      );

      const text = (response.text ?? '').trim();
      res.json({
        ok: true,
        model: MODEL_NAME,
        text,
        status: liveStatus,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawStatus =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { status?: number; statusCode?: number })?.statusCode ??
        500;
      const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
      console.error(`[MTC AI /api/ai/git-chat] HTTP ${status}:`, message);
      res.status(status).json({ ok: false, error: message, status: liveStatus });
    }
  });

  // =========================================================================
  // MTC OS // FREE HOSTING AGENT (MULTI-PROVIDER ZERO-COST DEPLOYMENT)
  // =========================================================================

  app.get('/api/hosting/status', (_req: Request, res: Response) => {
    try {
      res.json({ ok: true, ...getFreeHostingStatus() });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Hosting status scan failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/hosting/generate', (req: Request, res: Response) => {
    try {
      const body = req.body as { targetSlug?: unknown; providers?: unknown };
      const targetSlug = typeof body.targetSlug === 'string' ? body.targetSlug.trim() : 'all';
      const providers = Array.isArray(body.providers)
        ? body.providers.filter((p): p is FreeHostingProviderId => typeof p === 'string')
        : undefined;
      const result = generateFreeHostingConfigs({ targetSlug, providers });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Hosting config generation failed.';
      res.status(400).json({ ok: false, error: message });
    }
  });

  app.post('/api/ai/hosting-chat', async (req: Request, res: Response) => {
    const body = req.body as {
      messages?: unknown;
      locale?: unknown;
      customSitesNote?: unknown;
    };

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const cleanedMessages = rawMessages
      .filter(
        (m): m is { role: 'user' | 'model'; text: string } =>
          Boolean(m) &&
          typeof m === 'object' &&
          ((m as { role?: unknown }).role === 'user' || (m as { role?: unknown }).role === 'model') &&
          typeof (m as { text?: unknown }).text === 'string' &&
          (m as { text: string }).text.trim().length > 0,
      )
      .slice(-20)
      .map((m) => ({ role: m.role, text: m.text.trim().slice(0, 6000) }));

    if (cleanedMessages.length === 0) {
      res.status(400).json({ ok: false, error: 'At least one message is required.' });
      return;
    }

    const locale = typeof body.locale === 'string' ? body.locale.slice(0, 8) : 'pl';
    const customSitesNote =
      typeof body.customSitesNote === 'string' ? body.customSitesNote.slice(0, 2000) : '';
    const langLabel = locale === 'en' ? 'English' : 'Polish (polski)';

    const hostingStatus = getFreeHostingStatus();
    const snapshot = JSON.stringify(
      {
        totalApps: hostingStatus.totalApps,
        appsFullyConfigured: hostingStatus.appsFullyConfigured,
        githubOwner: hostingStatus.githubOwner,
        providers: hostingStatus.providers.map((p) => ({
          id: p.id,
          name: p.name,
          role: p.role,
          cost: p.costLabelPl,
          bandwidth: p.bandwidthLabelPl,
          commercial: p.commercialNotePl,
        })),
        sampleApps: hostingStatus.apps.slice(0, 20).map((a) => ({
          slug: a.slug,
          repoName: a.repoName,
          readiness: `${a.readinessCount}/${a.maxCount}`,
          cloudflarePreviewUrl: a.cloudflarePreviewUrl,
          pagesUrl: a.pagesUrl,
        })),
      },
      null,
      2,
    );

    const hostingInstruction = `You are MTC_HOSTING_AGENT — a practical, honest free-tier website hosting advisor inside MTC OS.
Response language: ${langLabel}.

KEY RULES:
1. Give concrete, zero-cost (0 zł) hosting plans using real free tiers:
   - Cloudflare Pages (BEST primary choice for commercial sites/SPAs — unlimited bandwidth, custom domain, SSL).
   - GitHub Pages (free for public repos, fast preview/docs, already wired via GitHub Actions).
   - Firebase Hosting (Spark plan, great when tied to Firebase Auth / Firestore).
   - Netlify (Starter free tier, great for landing pages).
   - Vercel (Hobby free tier — explicitly warn it is non-commercial only!).
   - Render (Free Docker Web Service blueprint via render.yaml — runs server.ts AI/API backend, sleeps after inactivity).
2. Be honest: MTC OS generates real config files locally in apps/<slug>/ (_redirects, wrangler.toml, netlify.toml, vercel.json, firebase.hosting.json, render.yaml), but the user connects each repo once in the provider dashboard (zero secrets stored in code).
3. Whenever helpful, append 1-click executable action directives at the VERY END of your reply:
[[HOST_ACTION|generate_all|all|<krótki czytelny opis przycisku>]]
[[HOST_ACTION|generate_app|<slug>|<krótki czytelny opis przycisku>]]
[[HOST_ACTION|generate_render|all|<krótki czytelny opis przycisku>]]

LIVE FREE-HOSTING STATUS:
${snapshot}
${customSitesNote ? `\nCUSTOM SITES PLANNED BY USER:\n${customSitesNote}` : ''}`;

    try {
      const ai = createGeminiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: cleanedMessages.map((m) => ({
            role: m.role,
            parts: [{ text: m.text }],
          })),
          config: {
            systemInstruction: hostingInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
      );

      const text = (response.text ?? '').trim();
      res.json({
        ok: true,
        model: MODEL_NAME,
        text,
        status: hostingStatus,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawStatus =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { status?: number; statusCode?: number })?.statusCode ??
        500;
      const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
      console.error(`[MTC AI /api/ai/hosting-chat] HTTP ${status}:`, message);
      res.status(status).json({ ok: false, error: message, status: hostingStatus });
    }
  });

  // =========================================================================
  // MTC OS // MTCDEVELOPER AGENT (B2B LICENSING, 50 HUBS / 150+ PREMISES)
  // =========================================================================

  app.get('/api/developer/catalog', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      apps: MTC_LICENSE_APPS,
      targets: { hubs: 50, minSmallTownPremises: 150, model: 'B2B_NON_FRANCHISE' },
    });
  });

  app.post('/api/developer/verify-contract', (req: Request, res: Response) => {
    try {
      const body = req.body as Partial<ContractVerificationInput>;
      const result = verifyAndDraftContract({
        docType: body.docType ?? 'b2b_license',
        partyType: body.partyType ?? 'developer_company',
        partyName: typeof body.partyName === 'string' ? body.partyName : '',
        country: typeof body.country === 'string' ? body.country : 'Polska',
        city: typeof body.city === 'string' ? body.city : '',
        venueType: typeof body.venueType === 'string' ? body.venueType : 'Galeria handlowa / Hub',
        areaSqm: Number.isFinite(Number(body.areaSqm)) ? Number(body.areaSqm) : 30,
        selectedApps: Array.isArray(body.selectedApps) ? body.selectedApps : ['mk-express'],
        monthlyFee: Number.isFinite(Number(body.monthlyFee)) ? Number(body.monthlyFee) : 1200,
        currency: body.currency === 'EUR' || body.currency === 'USD' ? body.currency : 'PLN',
        revenueSharePct: Number.isFinite(Number(body.revenueSharePct))
          ? Number(body.revenueSharePct)
          : 10,
        buyoutEnabled: Boolean(body.buyoutEnabled),
        buyoutPrice: Number.isFinite(Number(body.buyoutPrice)) ? Number(body.buyoutPrice) : 45000,
        nonFranchiseConfirmed: Boolean(body.nonFranchiseConfirmed),
        sharedMarketplaceEnabled: body.sharedMarketplaceEnabled !== false,
        termMonths: Number.isFinite(Number(body.termMonths)) ? Math.max(1, Number(body.termMonths)) : 24,
      });
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Contract verification failed.';
      res.status(400).json({ ok: false, error: message });
    }
  });

  app.post('/api/developer/scan-expansion', (req: Request, res: Response) => {
    try {
      const body = req.body as { existingCities?: unknown };
      const cities = Array.isArray(body.existingCities)
        ? body.existingCities.filter((c): c is string => typeof c === 'string')
        : [];
      const scan = scanGlobalExpansionCoverage(cities);
      res.json({ ok: true, ...scan });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Expansion scan failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/ai/developer-agent', async (req: Request, res: Response) => {
    const body = req.body as {
      prompt?: unknown;
      locale?: unknown;
      useSearchGrounding?: unknown;
      hubsCount?: unknown;
      premisesCount?: unknown;
      existingCities?: unknown;
    };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 6000) : '';
    if (!prompt) {
      res.status(400).json({ ok: false, error: 'Prompt is required.' });
      return;
    }
    const locale = typeof body.locale === 'string' ? body.locale.slice(0, 8) : 'pl';
    const langLabel = locale === 'en' ? 'English' : 'Polish (polski)';
    const cities = Array.isArray(body.existingCities)
      ? body.existingCities.filter((c): c is string => typeof c === 'string')
      : [];
    const scan = scanGlobalExpansionCoverage(cities);

    const sysInstruction = `You are MTCDEVELOPER AGENT — the global B2B real-estate developer, licensing, LOI, and settlement AI specialist inside MTC OS.
Response language: ${langLabel}.

CORE BUSINESS RULES (STRICT):
1. We do NOT run a franchise ("nie zajmujemy się franczyzą"). All deals are simple B2B licensing & premises-cooperation agreements with natural persons, private investors, developers, shopping mall operators, and community spaces worldwide.
2. Strategic rollout target: 50 Hubs with a minimum of 150 small-town service premises ("50 hubów, min. 150 lokali obsługi w małych miastach").
3. All apps share ONE common MTC Marketplace backed by developer premises for local & national services. Sports apps (MK AI Sport, MTC Kropelka Global Sport) rely on MK Express for logistics/delivery functions.
4. All settlements, developer fees, revenue-share, and license buyout options are centrally tracked in MTC OS.
5. Always verify legal eligibility per app license: clearly separate WHERE WE ARE NOT YET (white space), WHERE WE CAN EXPAND NOW, and WHERE WE CANNOT EXPAND (e.g., MMT medical/cannabis restrictions in Singapore, Japan, UAE, etc.). Never invent fake contracts or pretend a deal is already signed.
6. When asked for LOIs, B2B offers, announcements, or license drafts, produce clean, structured Polish documents ready to send to developers/investors (always noting they are working drafts requiring final legal review).

CURRENT NETWORK SNAPSHOT:
- Tracked Hubs: ${Number(body.hubsCount ?? 0)} / 50
- Tracked Premises: ${Number(body.premisesCount ?? 0)} / 150
- Active/Planned Cities: ${cities.join(', ') || 'brak jeszcze zapisanych miast'}
- License Catalog: ${MTC_LICENSE_APPS.map((a) => `${a.name} (${a.regulatoryTier})`).join(', ')}
- Regional Scan: ${JSON.stringify(scan.regions.map((r) => ({ region: r.regionPl, status: r.presenceStatus, restricted: r.restrictedApps })))}`;

    try {
      const ai = createGeminiClient();
      const useSearch = body.useSearchGrounding !== false;
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          config: {
            systemInstruction: sysInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
          },
        }),
      );

      const text = (response.text ?? '').trim();
      const groundingChunks =
        (response.candidates?.[0] as { groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] } } | undefined)
          ?.groundingMetadata?.groundingChunks ?? [];
      const sources = groundingChunks
        .map((c) => ({ title: c.web?.title || c.web?.uri || '', uri: c.web?.uri || '' }))
        .filter((s) => Boolean(s.uri));

      res.json({
        ok: true,
        model: MODEL_NAME,
        text,
        sources,
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawStatus =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { status?: number; statusCode?: number })?.statusCode ??
        500;
      const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
      console.error(`[MTC AI /api/ai/developer-agent] HTTP ${status}:`, message);
      res.status(status).json({ ok: false, error: message });
    }
  });

  // =========================================================================
  // MTC OS // LAW SUPERVISOR, CONSTITUTIONAL AUDIT & APP REPO FOLDERS API
  // =========================================================================

  app.get('/api/compliance/folders', async (_req: Request, res: Response) => {
    try {
      const data = await inspectAllAppFolders(CORE_APP_DESCRIPTORS);
      res.json({ ok: true, ...data });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to inspect app folders.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/compliance/inspect', async (req: Request, res: Response) => {
    try {
      const rawApps = Array.isArray((req.body as { apps?: unknown })?.apps)
        ? ((req.body as { apps: AppDescriptorInput[] }).apps)
        : undefined;
      const data = await inspectAllAppFolders(rawApps);
      res.json({ ok: true, ...data });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to inspect app folders.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/compliance/sync-folders', async (req: Request, res: Response) => {
    const body = req.body as {
      apps?: AppDescriptorInput[];
      customRegulaminOverrides?: Record<string, string>;
      regulaminVersion?: string;
      activatedBy?: string;
      autoGitCommit?: boolean;
      commitMessage?: string;
    };

    try {
      const result = await syncAllAppFoldersAndDeployRegulamin({
        apps: Array.isArray(body.apps) ? body.apps : undefined,
        customRegulaminOverrides: body.customRegulaminOverrides,
        regulaminVersion: typeof body.regulaminVersion === 'string' ? body.regulaminVersion : undefined,
        activatedBy: typeof body.activatedBy === 'string' ? body.activatedBy : undefined,
        autoGitCommit: body.autoGitCommit === true,
        commitMessage: typeof body.commitMessage === 'string' ? body.commitMessage : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to sync app folders.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/compliance/control-agent', async (req: Request, res: Response) => {
    const body = req.body as {
      active?: unknown;
      autoUpdateFoldersInRepo?: unknown;
      autoDeployRegulamin?: unknown;
      autoScanIntervalMinutes?: unknown;
      activatedBy?: unknown;
      apps?: AppDescriptorInput[];
    };

    try {
      const current = loadControlAgentState();
      const next = saveControlAgentState({
        ...current,
        active: typeof body.active === 'boolean' ? body.active : current.active,
        autoUpdateFoldersInRepo:
          typeof body.autoUpdateFoldersInRepo === 'boolean'
            ? body.autoUpdateFoldersInRepo
            : current.autoUpdateFoldersInRepo,
        autoDeployRegulamin:
          typeof body.autoDeployRegulamin === 'boolean'
            ? body.autoDeployRegulamin
            : current.autoDeployRegulamin,
        autoScanIntervalMinutes:
          typeof body.autoScanIntervalMinutes === 'number' && body.autoScanIntervalMinutes >= 5
            ? Math.min(1440, Math.round(body.autoScanIntervalMinutes))
            : current.autoScanIntervalMinutes,
        activatedBy:
          typeof body.activatedBy === 'string' && body.activatedBy.trim()
            ? body.activatedBy.trim()
            : current.activatedBy,
        lastScanAt: new Date().toISOString(),
      });

      let syncResult = null;
      if (next.active && next.autoUpdateFoldersInRepo) {
        syncResult = await syncAllAppFoldersAndDeployRegulamin({
          apps: Array.isArray(body.apps) ? body.apps : undefined,
          activatedBy: next.activatedBy,
        });
      }

      res.json({
        ok: true,
        controlAgent: syncResult?.controlAgent ?? next,
        folders: syncResult?.folders,
        gitActionSummary: syncResult?.gitActionSummary,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to configure control agent.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/compliance/app-page/:slug', async (req: Request, res: Response) => {
    try {
      const mod = await import('./server/compliance/repoComplianceService.js');
      const slug = String(req.params.slug || '');
      const result = mod.getHostedAppPage(slug);
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to load hosted app page.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/compliance/ai-edit-page', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        slug?: string;
        instruction?: string;
        targetFile?: 'SITE_PAGE.html' | 'REGULAMIN.md' | 'README.md';
        directContent?: string;
        autoGitCommit?: boolean;
        apps?: AppDescriptorInput[];
      };
      if (!body.slug) {
        res.status(400).json({ ok: false, error: 'Missing app slug.' });
        return;
      }
      const mod = await import('./server/compliance/repoComplianceService.js');
      const result = await mod.aiEditAppHostedPage({
        slug: body.slug,
        instruction: body.instruction ?? '',
        targetFile: body.targetFile,
        directContent: body.directContent,
        autoGitCommit: Boolean(body.autoGitCommit),
        apps: Array.isArray(body.apps) ? body.apps : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI page edit failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/compliance/auto-remediate', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        appIds?: string[];
        alertCode?: string;
        alertTitle?: string;
        requiredClausePl?: string;
        autoGitCommit?: boolean;
        apps?: AppDescriptorInput[];
      };
      const mod = await import('./server/compliance/repoComplianceService.js');
      const result = await mod.autoRemediateComplianceIssues({
        appIds: Array.isArray(body.appIds) ? body.appIds : undefined,
        alertCode: body.alertCode,
        alertTitle: body.alertTitle,
        requiredClausePl: body.requiredClausePl,
        autoGitCommit: Boolean(body.autoGitCommit),
        apps: Array.isArray(body.apps) ? body.apps : undefined,
      });
      res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Auto-remediation failed.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/ai/law-analyze', async (req: Request, res: Response) => {
    const body = req.body as {
      appId?: unknown;
      appName?: unknown;
      entityId?: unknown;
      regulaminMarkdown?: unknown;
      focusQuestion?: unknown;
      locale?: unknown;
      useSearchGrounding?: unknown;
    };

    const appName = typeof body.appName === 'string' ? body.appName.trim() : 'MTC OS Application';
    const appId = typeof body.appId === 'string' ? body.appId.trim() : 'all';
    const entityId = typeof body.entityId === 'string' ? body.entityId.trim() : 'all';
    const regulaminMarkdown =
      typeof body.regulaminMarkdown === 'string' ? body.regulaminMarkdown.slice(0, 14000) : '';
    const focusQuestion =
      typeof body.focusQuestion === 'string' && body.focusQuestion.trim()
        ? body.focusQuestion.trim().slice(0, 3000)
        : 'Przeanalizuj regulamin pod kątem aktualnych ustaw, rozporządzeń UE, uchwał, globalnych kodeksów (RODO, DSA, EU AI Act, MiCA, Kodeks Cywilny/Pracy) oraz Konstytucji RP i Karty Praw Podstawowych UE.';
    const locale = typeof body.locale === 'string' ? body.locale.slice(0, 8) : 'pl';
    const useSearchGrounding = body.useSearchGrounding === true;

    const deterministic = evaluateRegulaminAgainstConstitutionsAndCodes(regulaminMarkdown, {
      id: appId,
      name: appName,
      entityId,
    });

    const prompt = `APPLICATION UNDER AUDIT:
- Name: ${appName} (${appId})
- Entity Boundary: ${entityId}
- Deterministic Pre-Check Score: ${deterministic.score}/100
- Pre-Check Summary:
${deterministic.checks.map((c) => `  - [${c.passed ? 'OK' : 'MISSING'}] ${c.articleRef}: ${c.labelPl}`).join('\n')}

OPERATOR LEGAL QUERY / FOCUS:
${focusQuestion}

REGULAMIN DRAFT TO ANALYZE:
${regulaminMarkdown || '(No custom text supplied — verify baseline ecosystem compliance requirements.)'}

INSTRUCTIONS:
Provide a structured regulatory & constitutional review:
1. Ocena zgodności z Konstytucją RP (art. 20, 22, 31, 47, 51, 74, 76) oraz Kartą Praw Podstawowych UE / TFUE.
2. Analiza wobec globalnych kodeksów i rozporządzeń (RODO/GDPR, DSA, EU AI Act, Omnibus, MiCA, oraz sektorowe: KRAZ, CITES, EU MDR, EFSA/GIS, BDO zależnie od aplikacji).
3. Aktualne ustawy, przepisy i uchwały wymagające uwagi lub alertu.
4. Konkretne rekomendacje zmian do wdrożenia w pliku apps/<slug>/REGULAMIN.md.
Remind briefly that automated legal AI supervision supports compliance readiness and final binding terms require licensed legal counsel sign-off.`;

    try {
      const ai = createGeminiClient();
      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: AGENT_SYSTEM_PROMPTS.mtc_law_supervisor_ai,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            ...(useSearchGrounding ? { tools: [{ googleSearch: {} }] } : {}),
          },
        }),
      );

      const candidate = response.candidates?.[0];
      const groundingChunks = candidate?.groundingMetadata?.groundingChunks ?? [];
      const sources: GroundingSource[] = groundingChunks
        .map((chunk) => ({
          title: chunk.web?.title || chunk.web?.uri || 'Source',
          uri: chunk.web?.uri || '',
        }))
        .filter((s) => Boolean(s.uri));

      res.json({
        ok: true,
        model: MODEL_NAME,
        locale,
        grounded: useSearchGrounding && sources.length > 0,
        sources,
        deterministic,
        analysisText: (response.text ?? '').trim(),
        timestamp: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const rawStatus =
        (err as { status?: number; statusCode?: number })?.status ??
        (err as { status?: number; statusCode?: number })?.statusCode ??
        500;
      const status = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      const message = err instanceof Error ? err.message : 'Unexpected Gemini API error.';
      res.status(status).json({ ok: false, error: message, deterministic });
    }
  });

  // =========================================================================
  // MTC OS // CENTRALIZED INVENTORY & SUBSIDIARY MARGIN SYNDICATION ENGINE
  // =========================================================================

  app.get('/api/syndication/margins', (_req: Request, res: Response) => {
    try {
      res.json({ ok: true, ...getSubsidiaryProfilesPayload() });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load subsidiary margin profiles.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.get('/api/syndication/events/stream', async (req: Request, res: Response) => {
    const mod = await import('./server/syndication/inventoryMarginService.js');
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const payload = mod.getSubsidiaryProfilesPayload();
    res.write(
      `event: init\ndata: ${JSON.stringify({
        connectedAt: new Date().toISOString(),
        channels: payload.channels,
        recentBroadcasts: payload.recentBroadcasts.slice(0, 10),
        subscribers: mod.getStockSyncSubscriberCount() + 1,
      })}\n\n`,
    );

    const unsubscribe = mod.subscribeToStockSyncEvents((receipt) => {
      res.write(`event: stock_sync\ndata: ${JSON.stringify(receipt)}\n\n`);
    });

    const keepAlive = setInterval(() => {
      res.write(`: keepalive ${Date.now()}\n\n`);
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
      res.end();
    });
  });

  app.post('/api/syndication/margins/calculate', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        products?: unknown;
        fxRates?: unknown;
        customProfiles?: unknown;
      };
      const result = computeSubsidiaryMarginBreakdownServer({
        products: Array.isArray(body.products) ? body.products : [],
        fxRates: typeof body.fxRates === 'object' && body.fxRates ? (body.fxRates as Record<string, number>) : undefined,
        customProfiles:
          typeof body.customProfiles === 'object' && body.customProfiles
            ? (body.customProfiles as Record<string, Record<string, unknown>>)
            : undefined,
      });
      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to calculate subsidiary margins.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/syndication/sync-stock', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        product?: unknown;
        kind?: 'sale' | 'restock' | 'conflict' | 'buffer_change' | 'force_oos' | 'sync_all';
        channel?: 'olx' | 'allegro' | 'temu' | 'ebay' | 'amazon';
        qty?: number;
        newBuffer?: number;
        newStrategy?: 'shared_pool' | 'proportional' | 'priority_waterfall';
        fxRates?: Record<string, number>;
        customProfiles?: Record<string, Record<string, unknown>>;
      };

      if (!body.product || typeof body.product !== 'object') {
        res.status(400).json({ ok: false, error: 'Missing canonical product payload.' });
        return;
      }

      const result = executeCentralStockSyncServer({
        product: body.product as never,
        kind: body.kind ?? 'sync_all',
        channel: body.channel,
        qty: typeof body.qty === 'number' ? body.qty : undefined,
        newBuffer: typeof body.newBuffer === 'number' ? body.newBuffer : undefined,
        newStrategy: body.newStrategy,
        fxRates: body.fxRates,
        customProfiles: body.customProfiles as never,
      });

      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Central stock sync error.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  app.post('/api/syndication/trigger-oos', (req: Request, res: Response) => {
    try {
      const body = req.body as {
        product?: unknown;
        channel?: 'olx' | 'allegro' | 'temu' | 'ebay' | 'amazon';
        fxRates?: Record<string, number>;
        customProfiles?: Record<string, Record<string, unknown>>;
      };

      if (!body.product || typeof body.product !== 'object') {
        res.status(400).json({ ok: false, error: 'Missing canonical product payload for OOS trigger.' });
        return;
      }

      const result = executeCentralStockSyncServer({
        product: body.product as never,
        kind: 'force_oos',
        channel: body.channel ?? 'allegro',
        fxRates: body.fxRates,
        customProfiles: body.customProfiles as never,
      });

      res.json({ ok: true, ...result });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'OOS trigger error.';
      res.status(500).json({ ok: false, error: message });
    }
  });

  // Auto-bootstrap apps/ folders and keep them synchronized when Control Agent is active
  try {
    const initialControl = loadControlAgentState();
    const indexExists = fs.existsSync(path.join(process.cwd(), 'apps', 'INDEX.json'));
    if (initialControl.active && initialControl.autoUpdateFoldersInRepo && !indexExists) {
      await syncAllAppFoldersAndDeployRegulamin({
        apps: CORE_APP_DESCRIPTORS,
        activatedBy: 'MTC_LAW_SUPERVISOR_AGENT (Auto-Init)',
      });
    }
  } catch (err) {
    console.warn('[MTC Law Supervisor] Initial repo folder bootstrap skipped:', err);
  }

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MTC Control OS server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
