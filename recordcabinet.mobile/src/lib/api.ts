import * as tokenStore from './token-store';

export type RecordStatus = 'Owned' | 'Wantlist';
export type ShelfPrivacy = 'Public' | 'FriendsOnly' | 'Private';

export type User = {
  id: string;
  userName: string;
  email: string;
  displayName: string;
  shelfPrivacy: ShelfPrivacy;
};

export type CabinetRecord = {
  id: number;
  catalogAlbumId: number;
  artistId: number;
  artistName: string;
  title: string;
  releaseYear: number | null;
  format: string;
  pressing: string | null;
  status: RecordStatus;
  coverImageUrl: string | null;
  defaultCoverUrl: string | null;
  notes: string | null;
  dateAdded: string;
};

export type RecordInput = {
  artistName: string;
  title: string;
  releaseYear: number | null;
  format: string;
  pressing: string | null;
  status: RecordStatus;
  coverImageUrl: string | null;
  notes: string | null;
};

export type CatalogResult = {
  catalogAlbumId: number | null;
  discogsMasterId: number | null;
  artistName: string;
  title: string;
  releaseYear: number | null;
  defaultCoverUrl: string | null;
  source: 'Catalog' | 'Discogs';
};

type Tokens = { accessToken: string; refreshToken: string };

/** status is 0 when the server could not be reached. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

// The default works over USB, where `npm run usb` forwards this port to the PC
const BASE_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:5239').replace(/\/$/, '');
const TIMEOUT_MS = 20_000;

let accessToken: string | null = null;
let pendingRefresh: Promise<void> | null = null;
let onSessionExpired = () => {};

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

async function send(path: string, method: string, body?: unknown, token?: string | null) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(BASE_URL + path, {
      method,
      signal: controller.signal,
      // Tokens identify the user here, so never mix in a cookie
      credentials: 'omit',
      headers: {
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, ok: response.ok, text: await response.text() };
  } catch {
    throw new ApiError("Can't reach Record Cabinet. Check your connection and try again.", 0);
  } finally {
    clearTimeout(timer);
  }
}

function parse<T>({ status, ok, text }: Awaited<ReturnType<typeof send>>): T {
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON, for example a proxy's error page. Handled below.
    if (ok) throw new ApiError('The server sent an unexpected response.', status);
  }
  if (!ok) {
    const fieldErrors = data?.errors ? Object.values<string[]>(data.errors).flat() : [];
    throw new ApiError(fieldErrors[0] ?? data?.title ?? `Something went wrong (${status}).`, status);
  }
  return data as T;
}

async function saveTokens(tokens: Tokens) {
  accessToken = tokens.accessToken;
  await tokenStore.save(tokens.refreshToken);
}

async function clearTokens() {
  accessToken = null;
  await tokenStore.clear();
}

async function refresh() {
  const refreshToken = await tokenStore.load();
  if (!refreshToken) throw new ApiError('Please sign in.', 401);
  await saveTokens(parse<Tokens>(await send('/api/auth/token/refresh', 'POST', { refreshToken })));
}

/** Requests that fail together share one refresh. */
function refreshOnce() {
  pendingRefresh ??= refresh().finally(() => {
    pendingRefresh = null;
  });
  return pendingRefresh;
}

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  try {
    if (!accessToken) await refreshOnce();
    let response = await send(path, method, body, accessToken);
    if (response.status === 401) {
      await refreshOnce();
      response = await send(path, method, body, accessToken);
    }
    return parse<T>(response);
  } catch (error) {
    // Only a rejected session signs the user out. Being offline must not.
    if (error instanceof ApiError && error.status === 401) {
      await clearTokens();
      onSessionExpired();
    }
    throw error;
  }
}

export const auth = {
  async signIn(userNameOrEmail: string, password: string) {
    await saveTokens(parse(await send('/api/auth/token', 'POST', { userNameOrEmail, password })));
    return auth.me();
  },
  async register(input: { userName: string; displayName: string; email: string; password: string }) {
    await saveTokens(parse(await send('/api/auth/token/register', 'POST', input)));
    return auth.me();
  },
  hasSession: async () => (await tokenStore.load()) !== null,
  me: () => request<User>('/api/auth/me'),
  setPrivacy: (shelfPrivacy: ShelfPrivacy) =>
    request<User>('/api/auth/privacy', 'PATCH', { shelfPrivacy }),
  signOut: clearTokens,
};

export const cabinet = {
  list: () => request<CabinetRecord[]>('/api/records'),
  create: (input: RecordInput & { catalogAlbumId: number | null; discogsMasterId: number | null }) =>
    request<CabinetRecord>('/api/records', 'POST', input),
  update: (id: number, input: RecordInput) =>
    request<CabinetRecord>(`/api/records/${id}`, 'PUT', input),
  markOwned: (id: number) =>
    request<CabinetRecord>(`/api/records/${id}/acquire`, 'PATCH', { pressing: null, notes: null }),
  remove: (id: number) => request<null>(`/api/records/${id}`, 'DELETE'),
  search: (query: string, external: boolean) =>
    request<CatalogResult[]>(
      `/api/catalog/search?q=${encodeURIComponent(query)}&external=${external}`,
    ),
};
