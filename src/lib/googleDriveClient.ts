import { signInWithPopup, GoogleAuthProvider, type User } from 'firebase/auth';
import {
  auth,
  clearDriveAccessToken,
  getDriveAccessToken,
  googleProvider,
  setDriveAccessToken,
} from './firebase';

export interface GoogleDriveItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  parents?: string[];
  owners?: { displayName?: string; emailAddress?: string }[];
  isFolder: boolean;
}

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';

/** Sign in with Google via existing Firebase Auth app and cache Workspace access token in memory. */
export async function signInWithGoogleDrive(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error(
      'Google nie zwrócił tokena dostępu do Dysku Google. Zaloguj się ponownie i zaakceptuj dostęp do Google Drive.',
    );
  }
  setDriveAccessToken(credential.accessToken);
  return { user: result.user, accessToken: credential.accessToken };
}

/** Extract Google Drive folder or file ID from a full URL or raw ID string. */
export function parseGoogleDriveId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{12,120}$/.test(trimmed)) return trimmed;

  const patterns = [
    /\/folders\/([a-zA-Z0-9_-]{10,})/,
    /\/file\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/document\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,})/,
    /\/presentation\/d\/([a-zA-Z0-9_-]{10,})/,
    /[?&]id=([a-zA-Z0-9_-]{10,})/,
  ];
  for (const re of patterns) {
    const match = trimmed.match(re);
    if (match?.[1]) return match[1];
  }
  return null;
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function requireToken(explicitToken?: string | null): string {
  const token = explicitToken ?? getDriveAccessToken();
  if (!token) {
    throw new Error('Brak aktywnej sesji Google Drive. Połącz konto Google, aby kontynuować.');
  }
  return token;
}

async function handleDriveResponse(res: Response): Promise<unknown> {
  if (res.status === 401) {
    clearDriveAccessToken();
    throw new Error('Sesja Google Drive wygasła (401). Zaloguj się ponownie przez Google.');
  }
  const text = await res.text();
  if (!res.ok) {
    let msg = `Google Drive HTTP ${res.status}`;
    try {
      const parsed = JSON.parse(text) as { error?: { message?: string } };
      if (parsed.error?.message) msg = parsed.error.message;
    } catch {
      if (text.trim()) msg = text.slice(0, 240);
    }
    throw new Error(msg);
  }
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function normalizeItem(raw: Record<string, unknown>): GoogleDriveItem {
  const mimeType = String(raw.mimeType ?? '');
  return {
    id: String(raw.id ?? ''),
    name: String(raw.name ?? 'Bez nazwy'),
    mimeType,
    size: typeof raw.size === 'string' ? raw.size : undefined,
    modifiedTime: typeof raw.modifiedTime === 'string' ? raw.modifiedTime : undefined,
    webViewLink: typeof raw.webViewLink === 'string' ? raw.webViewLink : undefined,
    parents: Array.isArray(raw.parents) ? raw.parents.map(String) : undefined,
    owners: Array.isArray(raw.owners)
      ? (raw.owners as { displayName?: string; emailAddress?: string }[])
      : undefined,
    isFolder: mimeType === 'application/vnd.google-apps.folder',
  };
}

/** Fetch metadata for a single Google Drive folder or file. */
export async function getDriveItemMetadata(
  itemId: string,
  accessToken?: string | null,
): Promise<GoogleDriveItem> {
  const token = requireToken(accessToken);
  const fields = 'id,name,mimeType,size,modifiedTime,webViewLink,parents,owners';
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(itemId)}?fields=${encodeURIComponent(fields)}&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const data = (await handleDriveResponse(res)) as Record<string, unknown>;
  return normalizeItem(data);
}

/** List top-level or searched folders from the user's Google Drive. */
export async function listDriveFolders(
  search = '',
  accessToken?: string | null,
): Promise<GoogleDriveItem[]> {
  const token = requireToken(accessToken);
  const parts = ["mimeType = 'application/vnd.google-apps.folder'", 'trashed = false'];
  if (search.trim()) {
    parts.push(`name contains '${escapeDriveQuery(search.trim())}'`);
  }
  const params = new URLSearchParams({
    q: parts.join(' and '),
    pageSize: '30',
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,modifiedTime,webViewLink,parents)',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const res = await fetch(`${DRIVE_API}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await handleDriveResponse(res)) as { files?: Record<string, unknown>[] };
  return (data.files ?? []).map(normalizeItem);
}

/** List files and subfolders inside a specific Google Drive folder (or root if 'root'). */
export async function listDriveFolderContents(
  folderId: string,
  search = '',
  accessToken?: string | null,
): Promise<GoogleDriveItem[]> {
  const token = requireToken(accessToken);
  const safeId = escapeDriveQuery(folderId);
  const parts = [`'${safeId}' in parents`, 'trashed = false'];
  if (search.trim()) {
    parts.push(`name contains '${escapeDriveQuery(search.trim())}'`);
  }
  const params = new URLSearchParams({
    q: parts.join(' and '),
    pageSize: '60',
    orderBy: 'folder,modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,parents,owners)',
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });
  const res = await fetch(`${DRIVE_API}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = (await handleDriveResponse(res)) as { files?: Record<string, unknown>[] };
  return (data.files ?? []).map(normalizeItem);
}

/** Read a text excerpt from Google Docs / Sheets / Slides / plain text / JSON / CSV / Markdown for AI analysis. */
export async function readDriveFileTextExcerpt(
  item: GoogleDriveItem,
  maxChars = 4500,
  accessToken?: string | null,
): Promise<{ text: string; note?: string }> {
  const token = requireToken(accessToken);

  const exportMap: Record<string, string> = {
    'application/vnd.google-apps.document': 'text/plain',
    'application/vnd.google-apps.spreadsheet': 'text/csv',
    'application/vnd.google-apps.presentation': 'text/plain',
  };

  const exportMime = exportMap[item.mimeType];
  if (exportMime) {
    const res = await fetch(
      `${DRIVE_API}/files/${encodeURIComponent(item.id)}/export?mimeType=${encodeURIComponent(exportMime)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (res.status === 401) {
      clearDriveAccessToken();
      throw new Error('Sesja Google Drive wygasła (401). Zaloguj się ponownie.');
    }
    if (!res.ok) {
      throw new Error(`Nie udało się wyeksportować pliku Google (${res.status}).`);
    }
    const raw = await res.text();
    return { text: raw.slice(0, maxChars) };
  }

  const isTextLike =
    item.mimeType.startsWith('text/') ||
    item.mimeType === 'application/json' ||
    item.mimeType === 'application/xml' ||
    /\.(md|txt|csv|json|yaml|yml|xml|html)$/i.test(item.name);

  if (isTextLike) {
    const res = await fetch(
      `${DRIVE_API}/files/${encodeURIComponent(item.id)}?alt=media&supportsAllDrives=true`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    if (res.status === 401) {
      clearDriveAccessToken();
      throw new Error('Sesja Google Drive wygasła (401). Zaloguj się ponownie.');
    }
    if (!res.ok) {
      throw new Error(`Nie udało się pobrać zawartości pliku (${res.status}).`);
    }
    const raw = await res.text();
    return { text: raw.slice(0, maxChars) };
  }

  return {
    text: `Plik binarny na Dysku Google: ${item.name} (${item.mimeType}, rozmiar: ${item.size ?? 'nieznany'} B, zmodyfikowany: ${item.modifiedTime ?? '—'}). Link: ${item.webViewLink ?? '—'}`,
    note: 'Plik binarny (np. PDF/DOCX/obraz) — podłączono metadane. Wklej streszczenie lub przekonwertuj do Google Docs, aby AI przeanalizowało pełną treść.',
  };
}

/** Create a new folder on Google Drive (requires drive.file scope + explicit UI confirmation). */
export async function createDriveFolder(
  name: string,
  parentFolderId?: string | null,
  accessToken?: string | null,
): Promise<GoogleDriveItem> {
  const token = requireToken(accessToken);
  const metadata: Record<string, unknown> = {
    name: name.trim(),
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentFolderId && parentFolderId !== 'root') {
    metadata.parents = [parentFolderId];
  }
  const res = await fetch(
    `${DRIVE_API}/files?fields=id,name,mimeType,modifiedTime,webViewLink,parents&supportsAllDrives=true`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(metadata),
    },
  );
  const data = (await handleDriveResponse(res)) as Record<string, unknown>;
  return normalizeItem(data);
}

/** Upload a Markdown/JSON/CSV/text report directly to Google Drive (requires explicit UI confirmation). */
export async function uploadTextFileToDrive(params: {
  name: string;
  content: string;
  mimeType?: string;
  folderId?: string | null;
  accessToken?: string | null;
}): Promise<GoogleDriveItem> {
  const token = requireToken(params.accessToken);
  const mimeType = params.mimeType ?? 'text/markdown; charset=UTF-8';
  const metadata: Record<string, unknown> = {
    name: params.name.trim(),
    mimeType: mimeType.split(';')[0].trim(),
  };
  if (params.folderId && params.folderId !== 'root') {
    metadata.parents = [params.folderId];
  }

  const boundary = `mtc_drive_boundary_${Date.now().toString(36)}`;
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}\r\n\r\n` +
    `${params.content}\r\n` +
    `--${boundary}--`;

  const res = await fetch(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink,parents&supportsAllDrives=true`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );
  const data = (await handleDriveResponse(res)) as Record<string, unknown>;
  return normalizeItem(data);
}

/** Move an app-created file to Google Drive trash (requires explicit UI confirmation). */
export async function trashDriveFile(
  fileId: string,
  accessToken?: string | null,
): Promise<void> {
  const token = requireToken(accessToken);
  const res = await fetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trashed: true }),
    },
  );
  await handleDriveResponse(res);
}

export function formatDriveFileSize(sizeStr?: string): string {
  if (!sizeStr) return '—';
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function friendlyDriveMime(mimeType: string): string {
  if (mimeType === 'application/vnd.google-apps.folder') return 'Folder';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Docs';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheets';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.includes('markdown')) return 'Markdown';
  if (mimeType.includes('json')) return 'JSON';
  if (mimeType.includes('csv')) return 'CSV';
  if (mimeType.startsWith('text/')) return 'Tekst';
  if (mimeType.startsWith('image/')) return 'Obraz';
  return 'Plik';
}
