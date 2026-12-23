const rawBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

/**
 * Optional external backend origin for static hosting (e.g. GitHub Pages).
 * Leave empty in AI Studio preview and full-stack Node/Cloud Run deployments
 * so requests use the same origin (`/api/...`).
 */
export const API_BASE_URL = rawBase.trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalized}` : normalized;
}

export function hasExternalApiBase(): boolean {
  return API_BASE_URL.length > 0;
}
