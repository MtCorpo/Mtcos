export interface GeoPoint {
  lat: number;
  lon: number;
  label: string;
}

const GEO_GAZETTEER: Record<string, GeoPoint> = {
  // Mazowieckie
  warszawa: { lat: 52.2297, lon: 21.0122, label: 'Warszawa' },
  piaseczno: { lat: 52.0736, lon: 21.0269, label: 'Piaseczno' },
  pruszkow: { lat: 52.1704, lon: 20.8124, label: 'Pruszków' },
  radom: { lat: 51.4027, lon: 21.1471, label: 'Radom' },
  plock: { lat: 52.5463, lon: 19.7065, label: 'Płock' },
  siedlce: { lat: 52.1676, lon: 22.2901, label: 'Siedlce' },
  ostroleka: { lat: 53.0842, lon: 21.5754, label: 'Ostrołęka' },
  // Dolnośląskie
  wroclaw: { lat: 51.1079, lon: 17.0385, label: 'Wrocław' },
  olawa: { lat: 50.9457, lon: 17.2925, label: 'Oława' },
  legnica: { lat: 51.207, lon: 16.1553, label: 'Legnica' },
  walbrzych: { lat: 50.7714, lon: 16.2843, label: 'Wałbrzych' },
  jelenia_gora: { lat: 50.9044, lon: 15.7194, label: 'Jelenia Góra' },
  // Kujawsko-Pomorskie
  bydgoszcz: { lat: 53.1235, lon: 18.0084, label: 'Bydgoszcz' },
  torun: { lat: 53.0138, lon: 18.5984, label: 'Toruń' },
  wloclawek: { lat: 52.6483, lon: 19.0677, label: 'Włocławek' },
  grudziadz: { lat: 53.4837, lon: 18.7536, label: 'Grudziądz' },
  // Lubelskie
  lublin: { lat: 51.2465, lon: 22.5684, label: 'Lublin' },
  zamosc: { lat: 50.7231, lon: 23.252, label: 'Zamość' },
  chelm: { lat: 51.1431, lon: 23.4712, label: 'Chełm' },
  biala_podlaska: { lat: 52.0324, lon: 23.1165, label: 'Biała Podlaska' },
  // Lubuskie
  zielona_gora: { lat: 51.9356, lon: 15.5062, label: 'Zielona Góra' },
  gorzow_wielkopolski: { lat: 52.7325, lon: 15.2369, label: 'Gorzów Wielkopolski' },
  // Łódzkie
  lodz: { lat: 51.7592, lon: 19.456, label: 'Łódź' },
  piotrkow_trybunalski: { lat: 51.4052, lon: 19.703, label: 'Piotrków Trybunalski' },
  pabianice: { lat: 51.6645, lon: 19.3547, label: 'Pabianice' },
  // Małopolskie
  krakow: { lat: 50.0647, lon: 19.945, label: 'Kraków' },
  niepolomice: { lat: 50.0339, lon: 20.2173, label: 'Niepołomice' },
  tarnow: { lat: 50.0121, lon: 20.9858, label: 'Tarnów' },
  nowy_sacz: { lat: 49.625, lon: 20.697, label: 'Nowy Sącz' },
  oswiecim: { lat: 50.0344, lon: 19.2104, label: 'Oświęcim' },
  // Opolskie
  opole: { lat: 50.6751, lon: 17.9213, label: 'Opole' },
  kedzierzyn_kozle: { lat: 50.3498, lon: 18.226, label: 'Kędzierzyn-Koźle' },
  nysa: { lat: 50.4738, lon: 17.3344, label: 'Nysa' },
  // Podkarpackie
  rzeszow: { lat: 50.0412, lon: 21.9991, label: 'Rzeszów' },
  przemysl: { lat: 49.7839, lon: 22.7678, label: 'Przemyśl' },
  stalowa_wola: { lat: 50.5826, lon: 22.0536, label: 'Stalowa Wola' },
  krosno: { lat: 49.6887, lon: 21.7706, label: 'Krosno' },
  // Podlaskie
  bialystok: { lat: 53.1325, lon: 23.1688, label: 'Białystok' },
  suwalki: { lat: 54.1115, lon: 22.9308, label: 'Suwałki' },
  lomza: { lat: 53.1781, lon: 22.059, label: 'Łomża' },
  // Pomorskie
  gdansk: { lat: 54.352, lon: 18.6466, label: 'Gdańsk' },
  gdynia: { lat: 54.5189, lon: 18.5305, label: 'Gdynia' },
  sopot: { lat: 54.4416, lon: 18.5601, label: 'Sopot' },
  slupsk: { lat: 54.4641, lon: 17.0285, label: 'Słupsk' },
  tczew: { lat: 54.0924, lon: 18.7779, label: 'Tczew' },
  // Śląskie
  katowice: { lat: 50.2649, lon: 19.0238, label: 'Katowice' },
  gliwice: { lat: 50.2945, lon: 18.6714, label: 'Gliwice' },
  tychy: { lat: 50.1372, lon: 18.9664, label: 'Tychy' },
  czestochowa: { lat: 50.8118, lon: 19.1203, label: 'Częstochowa' },
  sosnowiec: { lat: 50.2863, lon: 19.1041, label: 'Sosnowiec' },
  bielsko_biala: { lat: 49.8224, lon: 19.0444, label: 'Bielsko-Biała' },
  rybnik: { lat: 50.1022, lon: 18.5463, label: 'Rybnik' },
  // Świętokrzyskie
  kielce: { lat: 50.8661, lon: 20.6286, label: 'Kielce' },
  ostrowiec_swietokrzyski: { lat: 50.9293, lon: 21.3852, label: 'Ostrowiec Świętokrzyski' },
  // Warmińsko-Mazurskie
  olsztyn: { lat: 53.7784, lon: 20.4801, label: 'Olsztyn' },
  elblag: { lat: 54.1522, lon: 19.4088, label: 'Elbląg' },
  elk: { lat: 53.8281, lon: 22.3647, label: 'Ełk' },
  // Wielkopolskie
  poznan: { lat: 52.4064, lon: 16.9252, label: 'Poznań' },
  swarzedz: { lat: 52.4112, lon: 17.0789, label: 'Swarzędz' },
  kalisz: { lat: 51.7611, lon: 18.091, label: 'Kalisz' },
  konin: { lat: 52.223, lon: 18.2512, label: 'Konin' },
  pila: { lat: 53.1514, lon: 16.7378, label: 'Piła' },
  // Zachodniopomorskie
  szczecin: { lat: 53.4285, lon: 14.5528, label: 'Szczecin' },
  koszalin: { lat: 54.1944, lon: 16.1722, label: 'Koszalin' },
  stargard: { lat: 53.3367, lon: 15.0504, label: 'Stargard' },
  // NL / DE / BE / NO
  venlo: { lat: 51.3704, lon: 6.1724, label: 'Venlo' },
  eindhoven: { lat: 51.4416, lon: 5.4697, label: 'Eindhoven' },
  horst: { lat: 51.4547, lon: 6.0544, label: 'Horst aan de Maas' },
  rotterdam: { lat: 51.9244, lon: 4.4777, label: 'Rotterdam' },
  tilburg: { lat: 51.5606, lon: 5.0919, label: 'Tilburg' },
  maastricht: { lat: 50.8514, lon: 5.691, label: 'Maastricht' },
  roermond: { lat: 51.1942, lon: 5.9875, label: 'Roermond' },
  heerlen: { lat: 50.8882, lon: 5.9795, label: 'Heerlen' },
  den_haag: { lat: 52.0705, lon: 4.3007, label: 'Den Haag' },
  leiden: { lat: 52.1601, lon: 4.497, label: 'Leiden' },
  delft: { lat: 52.0116, lon: 4.3571, label: 'Delft' },
  dordrecht: { lat: 51.8133, lon: 4.6901, label: 'Dordrecht' },
  amsterdam: { lat: 52.3676, lon: 4.9041, label: 'Amsterdam' },
  utrecht: { lat: 52.0907, lon: 5.1214, label: 'Utrecht' },
  berlin: { lat: 52.52, lon: 13.405, label: 'Berlin' },
  potsdam: { lat: 52.3906, lon: 13.0645, label: 'Potsdam' },
  hamburg: { lat: 53.5511, lon: 9.9937, label: 'Hamburg' },
  frankfurt_oder: { lat: 52.3471, lon: 14.5506, label: 'Frankfurt (Oder)' },
  delmenhorst: { lat: 53.0506, lon: 8.6317, label: 'Delmenhorst' },
  munich: { lat: 48.1351, lon: 11.582, label: 'München' },
  munchen: { lat: 48.1351, lon: 11.582, label: 'München' },
  cologne: { lat: 50.9375, lon: 6.9603, label: 'Köln' },
  koln: { lat: 50.9375, lon: 6.9603, label: 'Köln' },
  antwerpia: { lat: 51.2194, lon: 4.4025, label: 'Antwerpia' },
  antwerp: { lat: 51.2194, lon: 4.4025, label: 'Antwerp' },
  ghent: { lat: 51.0543, lon: 3.7174, label: 'Gent' },
  gent: { lat: 51.0543, lon: 3.7174, label: 'Gent' },
  brussels: { lat: 50.8503, lon: 4.3517, label: 'Bruksela' },
  oslo: { lat: 59.9139, lon: 10.7522, label: 'Oslo' },
  drammen: { lat: 59.744, lon: 10.2045, label: 'Drammen' },
  bergen: { lat: 60.3913, lon: 5.3221, label: 'Bergen' },
  stavanger: { lat: 58.97, lon: 5.7331, label: 'Stavanger' },
  // NUTS codes
  pl51: { lat: 51.1079, lon: 17.0385, label: 'Dolny Śląsk (PL51)' },
  pl61: { lat: 53.1235, lon: 18.0084, label: 'Kujawsko-Pomorskie (PL61)' },
  pl81: { lat: 51.2465, lon: 22.5684, label: 'Lubelskie (PL81)' },
  pl43: { lat: 51.9356, lon: 15.5062, label: 'Lubuskie (PL43)' },
  pl71: { lat: 51.7592, lon: 19.456, label: 'Łódzkie (PL71)' },
  pl21: { lat: 50.0647, lon: 19.945, label: 'Małopolska (PL21)' },
  pl91: { lat: 52.2297, lon: 21.0122, label: 'Warszawa (PL91)' },
  pl92: { lat: 51.4027, lon: 21.1471, label: 'Mazowieckie (PL92)' },
  pl52: { lat: 50.6751, lon: 17.9213, label: 'Opolskie (PL52)' },
  pl82: { lat: 50.0412, lon: 21.9991, label: 'Podkarpackie (PL82)' },
  pl84: { lat: 53.1325, lon: 23.1688, label: 'Podlaskie (PL84)' },
  pl63: { lat: 54.352, lon: 18.6466, label: 'Pomorze (PL63)' },
  pl22: { lat: 50.2649, lon: 19.0238, label: 'Śląsk (PL22)' },
  pl72: { lat: 50.8661, lon: 20.6286, label: 'Świętokrzyskie (PL72)' },
  pl62: { lat: 53.7784, lon: 20.4801, label: 'Warmińsko-Mazurskie (PL62)' },
  pl41: { lat: 52.4064, lon: 16.9252, label: 'Wielkopolska (PL41)' },
  pl42: { lat: 53.4285, lon: 14.5528, label: 'Zachodniopomorskie (PL42)' },
  nl42: { lat: 51.3704, lon: 6.1724, label: 'Limburg (NL42)' },
  nl423: { lat: 50.8514, lon: 5.691, label: 'Zuid-Limburg (NL423)' },
  nl36: { lat: 51.9244, lon: 4.4777, label: 'Zuid-Holland (NL36)' },
  de3: { lat: 52.52, lon: 13.405, label: 'Berlin (DE3)' },
  no08: { lat: 59.9139, lon: 10.7522, label: 'Oslo & Viken (NO08)' },
};

const COUNTRY_FALLBACK: Record<'PL' | 'NL' | 'DE' | 'BE' | 'NO', GeoPoint> = {
  PL: { lat: 52.2297, lon: 21.0122, label: 'Polska (Warszawa)' },
  NL: { lat: 51.4416, lon: 5.4697, label: 'Nederland (Eindhoven)' },
  DE: { lat: 52.52, lon: 13.405, label: 'Deutschland (Berlin)' },
  BE: { lat: 51.2194, lon: 4.4025, label: 'België (Antwerpen)' },
  NO: { lat: 59.9139, lon: 10.7522, label: 'Norge (Oslo)' },
};

function normalizeGeoKey(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function geocodeLocation(
  city: string,
  powiat: string | undefined,
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO',
): GeoPoint {
  const candidates = [city, powiat ?? ''].map(normalizeGeoKey).filter(Boolean);

  for (const cand of candidates) {
    if (GEO_GAZETTEER[cand]) return GEO_GAZETTEER[cand];
    for (const [key, pt] of Object.entries(GEO_GAZETTEER)) {
      if (cand.includes(key) || key.includes(cand)) {
        return pt;
      }
    }
  }
  return COUNTRY_FALLBACK[country];
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const km = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(km * 10) / 10;
}

export function resolveOfferCoordinates(
  rawLat: number | null | undefined,
  rawLon: number | null | undefined,
  city: string,
  powiat: string | undefined,
  country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO',
): { lat: number; lon: number; geocodedAuto: boolean } {
  if (
    typeof rawLat === 'number' &&
    Number.isFinite(rawLat) &&
    typeof rawLon === 'number' &&
    Number.isFinite(rawLon)
  ) {
    return { lat: rawLat, lon: rawLon, geocodedAuto: false };
  }
  const pt = geocodeLocation(city, powiat, country);
  return { lat: pt.lat, lon: pt.lon, geocodedAuto: true };
}
