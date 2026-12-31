import * as tokenStore from './token-store';

export type RecordStatus = 'Owned' | 'Wantlist' | 'Interested';
export type ShelfPrivacy = 'Public' | 'FriendsOnly' | 'Private';

export type User = {
  id: string;
  userName: string;
  email: string;
  displayName: string;
  shelfPrivacy: ShelfPrivacy;
};

export type VinylPattern = 'Solid' | 'Liquid' | 'Splatter' | 'Glitter' | 'Swirl' | 'Zoetrope';

export type VinylShape = 'Round' | 'Heart';

/** How the owner has chosen to draw a record. Colours are "#rrggbb". */
export type VinylLook = {
  pattern: VinylPattern;
  shape: VinylShape;
  color: string;
  accent: string;
  /** Null shows the cover art in the middle. */
  labelColor: string | null;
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
  /** Null is plain black vinyl. */
  look: VinylLook | null;
  /** One to five stars. */
  rating: number | null;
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
  /** When editing, null leaves the rating as it is and 0 removes it. */
  rating: number | null;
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

export type Friend = { userId: string; userName: string; displayName: string; since: string };

export type FriendsOverview = {
  friends: Friend[];
  incomingRequests: Friend[];
  outgoingRequests: Friend[];
};

export type UserSearchResult = {
  userId: string;
  userName: string;
  displayName: string;
  relationStatus: 'None' | 'PendingSent' | 'PendingReceived' | 'Friends';
  canViewShelf: boolean;
};

export type FriendRecord = Omit<
  CabinetRecord,
  'catalogAlbumId' | 'artistId' | 'defaultCoverUrl' | 'notes' | 'look' | 'rating'
>;

export type FriendShelf = {
  userName: string;
  displayName: string;
  totalOwned: number;
  totalWantlist: number;
  records: FriendRecord[];
};

export type Listen = {
  id: number;
  artistName: string;
  title: string;
  coverImageUrl: string | null;
  /** Like "2026-12-31". */
  listenedOn: string;
  /** Not a new album, so it doesn't count towards the weekly goal. */
  heardBefore: boolean;
  rating: number | null;
  notes: string | null;
};

export type Listening = {
  weeklyGoal: number;
  thisWeek: number;
  /** In weeks. */
  streak: number;
  bestStreak: number;
  totalAlbums: number;
  /** Oldest first, ending with this week. */
  weeks: { startsOn: string; albums: number; goalMet: boolean }[];
  recent: Listen[];
};

export type ListenInput = {
  /** Like "2026-12-31", and never in the future. */
  listenedOn: string;
  heardBefore: boolean;
  /** A record in the cabinet, or else an album. */
  recordId: number | null;
  album: Omit<CatalogResult, 'defaultCoverUrl' | 'source'> & { coverImageUrl: string | null } | null;
  rating: number | null;
  notes: string | null;
  /** Remove takes it off the interested list. */
  outcome: 'Keep' | 'Wantlist' | 'Remove';
};

export type Suggestion = { album: CatalogResult & { discogsMasterId: number }; styles: string[]; reason: string; critics: CriticScore | null };

/** Out of 100. Without a number of reviews, it is Metacritic's. */
export type CriticScore = { score: number; reviews: number | null };

/** Shares run from 0 to 1. */
export type TasteShare = { name: string; share: number };

export type Taste = {
  albums: number;
  /** Albums whose genres are still to be looked up. Asking again continues. */
  pending: number;
  genres: TasteShare[];
  styles: TasteShare[];
  decades: TasteShare[];
  matches: { userName: string; displayName: string; match: number; sharedAlbums: number; sharedStyles: string[] }[];
};

export type DiscogsStatus = { connected: boolean; discogsUserName: string | null };

export type DiscogsImportResult = {
  importedOwned: number;
  importedWantlist: number;
  skippedDuplicates: number;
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
// Long enough for the free hosted database to wake up after a quiet spell
const TIMEOUT_MS = 90_000;
// The server fetches large Discogs collections slowly, to stay within Discogs' limits
const IMPORT_TIMEOUT_MS = 5 * 60_000;

let accessToken: string | null = null;
let pendingRefresh: Promise<void> | null = null;
let onSessionExpired = () => {};

export function setSessionExpiredHandler(handler: () => void) {
  onSessionExpired = handler;
}

async function send(
  path: string,
  method: string,
  body?: unknown,
  token?: string | null,
  timeout = TIMEOUT_MS,
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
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

async function request<T>(path: string, method = 'GET', body?: unknown, timeout?: number): Promise<T> {
  try {
    if (!accessToken) await refreshOnce();
    let response = await send(path, method, body, accessToken, timeout);
    if (response.status === 401) {
      await refreshOnce();
      response = await send(path, method, body, accessToken, timeout);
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
  setLook: (id: number, look: VinylLook | null) =>
    request<CabinetRecord>(`/api/records/${id}/look`, 'PUT', { look }),
  remove: (id: number) => request<null>(`/api/records/${id}`, 'DELETE'),
  search: (query: string, external: boolean) =>
    request<CatalogResult[]>(
      `/api/catalog/search?q=${encodeURIComponent(query)}&external=${external}`,
    ),
  searchBarcode: (barcode: string) => request<CatalogResult[]>(`/api/catalog/barcode/${barcode}`),
};

/** The date where the user is, like "2026-12-31". */
/** The date where the user is, like "2026-12-31". */
export function dateKey(date = new Date()) {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export const listening = {
  get: () => request<Listening>(`/api/listening?today=${dateKey()}`),
  log: (input: ListenInput) =>
    request<{ listening: Listening; record: CabinetRecord | null }>('/api/listening', 'POST', {
      ...input,
      today: dateKey(),
    }),
  /** Everything heard between two dates, latest first. At most a month. */
  between: (from: string, to: string) => request<Listen[]>(`/api/listening/log?from=${from}&to=${to}`),
  setGoal: (weeklyGoal: number) =>
    request<Listening>('/api/listening/goal', 'PUT', { weeklyGoal, today: dateKey() }),
  remove: (id: number) => request<null>(`/api/listening/${id}`, 'DELETE'),
};

export const discover = {
  suggestions: () => request<Suggestion[]>('/api/discover'),
  taste: () => request<Taste>('/api/discover/taste'),
  skip: (discogsMasterId: number) => request<null>(`/api/discover/skips/${discogsMasterId}`, 'PUT'),
  undoSkip: (discogsMasterId: number) => request<null>(`/api/discover/skips/${discogsMasterId}`, 'DELETE'),
};

export const friends = {
  overview: () => request<FriendsOverview>('/api/friends'),
  search: (query: string) =>
    request<UserSearchResult[]>(`/api/friends/search?q=${encodeURIComponent(query)}`),
  shelf: (userName: string) =>
    request<FriendShelf>(`/api/friends/${encodeURIComponent(userName)}/shelf`),
  request: (userName: string) =>
    request<null>(`/api/friends/request/${encodeURIComponent(userName)}`, 'POST'),
  accept: (userId: string) => request<null>(`/api/friends/accept/${userId}`, 'POST'),
  /** Also declines or cancels a request. */
  remove: (userId: string) => request<null>(`/api/friends/${userId}`, 'DELETE'),
};

export const discogs = {
  status: () => request<DiscogsStatus>('/api/discogs/status'),
  start: (returnUrl: string) =>
    request<{ authorizeUrl: string }>('/api/discogs/mobile/start', 'POST', { returnUrl }),
  complete: (oauthToken: string, oauthVerifier: string) =>
    request<DiscogsStatus>('/api/discogs/mobile/complete', 'POST', { oauthToken, oauthVerifier }),
  import: (importCollection: boolean, importWantlist: boolean) =>
    request<DiscogsImportResult>(
      '/api/discogs/import',
      'POST',
      { importCollection, importWantlist },
      IMPORT_TIMEOUT_MS,
    ),
  disconnect: () => request<null>('/api/discogs/disconnect', 'DELETE'),
};
