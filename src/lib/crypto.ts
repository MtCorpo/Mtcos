import type { AccessCodeType, EntityScope } from '../types/mtc';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomChunk(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

const ENTITY_PREFIX: Record<EntityScope, string> = {
  all: 'CORE',
  dillocrocodillo: 'DILLO',
  'rec-global-eco': 'RECG',
  'mikro-kropelka': 'KROP',
  'micro-med': 'MMED',
  'ghost-drive': 'GHOST',
};

export function generateFormattedAccessCode(
  entityScope: EntityScope,
  type: AccessCodeType,
): string {
  const prefix = ENTITY_PREFIX[entityScope] ?? 'MTC';
  const kind = type === 'temporary' ? 'TMP' : 'PRM';
  return `MTC-${prefix}-${kind}-${randomChunk(4)}-${randomChunk(4)}`;
}

export function maskAccessCode(secretCode: string): string {
  const parts = secretCode.split('-');
  if (parts.length < 2) return '****';
  return `${parts.slice(0, -1).join('-')}-****`;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Deterministic synchronous fallback hash used strictly for initial synchronous seed state before async updates. */
export function syncChecksumHex(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const a = (h1 >>> 0).toString(16).padStart(8, '0');
  const b = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${a}${b}${(h1 ^ h2 >>> 0).toString(16).padStart(8, '0')}`.slice(0, 24);
}
