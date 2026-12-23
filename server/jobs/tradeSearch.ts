const TRADE_SYNONYMS: Array<{ triggers: string[]; euresKeyword: string; terms: string[] }> = [
  {
    triggers: ['malarz', 'malowanie', 'painter', 'schilder', 'maler'],
    euresKeyword: 'painter',
    terms: ['malarz', 'malow', 'painter', 'painting', 'schilder', 'maler', 'lackierer'],
  },
  {
    triggers: ['stolarz', 'ciesla', 'cieśla', 'carpenter', 'timmerman', 'tischler', 'schreiner'],
    euresKeyword: 'carpenter',
    terms: ['stolarz', 'stolar', 'ciesl', 'cieśl', 'carpenter', 'joiner', 'timmerman', 'tischler', 'schreiner', 'snekker', 'wood'],
  },
  {
    triggers: ['pomocnik', 'helper', 'assistant', 'helfer', 'medewerker'],
    euresKeyword: 'assistant',
    terms: ['pomocnik', 'pomoc', 'helper', 'assistant', 'helfer', 'medewerker', 'hjelper', 'worker', 'arbeider', 'mitarbeiter'],
  },
  {
    triggers: ['magazyn', 'magazynier', 'logistyka', 'warehouse', 'orderpicker', 'lager'],
    euresKeyword: 'warehouse',
    terms: ['magazyn', 'logisty', 'pakow', 'skaner', 'wozek', 'wózek', 'warehouse', 'orderpicker', 'magazijn', 'lager', 'kommissionierer'],
  },
  {
    triggers: ['elektryk', 'elektrik', 'electrician', 'elektr'],
    euresKeyword: 'electrician',
    terms: ['elektryk', 'elektro', 'electrician', 'elektricien', 'elektriker', 'monteur'],
  },
  {
    triggers: ['spawacz', 'welder', 'lasser', 'schweisser', 'mig', 'mag', 'tig'],
    euresKeyword: 'welder',
    terms: ['spawacz', 'spawal', 'mig', 'mag', 'tig', 'welder', 'lasser', 'schweisser'],
  },
  {
    triggers: ['kierowca', 'driver', 'chauffeur', 'fahrer', 'c+e'],
    euresKeyword: 'driver',
    terms: ['kierowca', 'driver', 'chauffeur', 'fahrer', 'transport', 'kurier', 'c+e'],
  },
  {
    triggers: ['hydraulik', 'plumber', 'loodgieter', 'sanitar', 'installateur'],
    euresKeyword: 'plumber',
    terms: ['hydraulik', 'sanitar', 'plumber', 'loodgieter', 'installateur', 'pipe'],
  },
  {
    triggers: ['mechanik', 'mechanic', 'monteur', 'mechatronik'],
    euresKeyword: 'mechanic',
    terms: ['mechanik', 'mechanic', 'monteur', 'mechatron', 'serwis'],
  },
  {
    triggers: ['budowl', 'murarz', 'monter', 'construction', 'bouw', 'bau'],
    euresKeyword: 'construction',
    terms: ['budow', 'murarz', 'monter', 'construction', 'bouw', 'bau', 'remont'],
  },
  {
    triggers: ['sprzat', 'sprząt', 'clean', 'schoonmaak', 'reinigung'],
    euresKeyword: 'cleaner',
    terms: ['sprzat', 'sprząt', 'clean', 'schoonmaak', 'reinigung', 'porzadk'],
  },
];

function stripPl(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .trim();
}

export function expandTradeSearch(rawQuery: string | undefined): {
  cleaned: string;
  euresKeyword?: string;
  matchTerms: string[];
} {
  const cleaned = (rawQuery ?? '').trim();
  if (!cleaned) return { cleaned: '', matchTerms: [] };
  const norm = stripPl(cleaned);
  const tokens = norm.split(/\s+/).filter(Boolean);
  const matchSet = new Set<string>([norm, ...tokens]);
  let euresKeyword = cleaned;

  for (const group of TRADE_SYNONYMS) {
    if (group.triggers.some((tr) => norm.includes(stripPl(tr)))) {
      euresKeyword = group.euresKeyword;
      for (const term of group.terms) {
        matchSet.add(stripPl(term));
      }
    }
  }

  return {
    cleaned,
    euresKeyword,
    matchTerms: Array.from(matchSet),
  };
}

export function matchesTradeQuery(
  haystackParts: Array<string | undefined | null>,
  rawQuery: string | undefined,
): boolean {
  const { cleaned, matchTerms } = expandTradeSearch(rawQuery);
  if (!cleaned) return true;
  const hay = stripPl(haystackParts.filter(Boolean).join(' '));
  return matchTerms.some((term) => hay.includes(term));
}
