import { ProviderContext, Stream, StreamDrm, TextTracks } from "../types";

export const PROVIDER_NAME = "cncverse";
export const DOMAINS_CONFIG_URL =
  "https://raw.githubusercontent.com/Arnav-repo/vega-providers/refs/heads/main/domains.json";
export const PLACEHOLDER_PROFILE_ID = "REPLACE_WITH_YOUR_PROFILE_ID";
export const FALLBACK_POSTER = "https://cncverse.dpdns.org/icon-192.png";
export const PAGE_SIZE = 20;

const REMOTE_CONFIG_TTL_MS = 10 * 60 * 1000;
const MANIFEST_TTL_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;
const CONFIG_TIMEOUT_MS = 8000;

export const KV_KEYS = {
  manifestUrlOverride: "manifestUrlOverride",
  preferredQuality: "preferredQuality",
  hideLiveTv: "hideLiveTv",
  maxCatalogsPerFeed: "maxCatalogsPerFeed",
  cachedRemoteManifestUrl: "cncverse_cached_remote_url",
  cachedManifest: "cncverse_cached_manifest",
} as const;

export interface StremioExtraEntry {
  name: string;
  isRequired?: boolean;
  options?: string[] | null;
}

export interface StremioCatalogDef {
  type: string;
  id: string;
  name: string;
  extra?: StremioExtraEntry[];
}

export interface StremioManifest {
  id?: string;
  version?: string;
  name?: string;
  description?: string;
  logo?: string;
  resources?: unknown[];
  types?: string[];
  catalogs?: StremioCatalogDef[];
}

export interface StremioMeta {
  id: string;
  type: string;
  name: string;
  poster?: string | null;
  posterShape?: string;
  background?: string | null;
  logo?: string | null;
  description?: string | null;
  releaseInfo?: string | null;
  year?: number | string | null;
  imdbRating?: string | number | null;
  runtime?: string | null;
  genres?: string[] | null;
  cast?: string[] | null;
  videos?: StremioVideo[] | null;
  behaviorHints?: {
    defaultVideoId?: string | null;
  } | null;
}

export interface StremioVideo {
  id: string;
  title?: string;
  name?: string;
  released?: string | null;
  season?: number | null;
  episode?: number | null;
  number?: number | null;
  thumbnail?: string | null;
  overview?: string | null;
  description?: string | null;
}

export interface StremioSubtitle {
  id?: string;
  lang?: string;
  url?: string;
}

export interface StremioStream {
  title?: string | null;
  description?: string | null;
  name?: string | null;
  url?: string | null;
  ytId?: string | null;
  infoHash?: string | null;
  clearkey?: string | null;
  externalUrl?: string | null;
  subtitles?: StremioSubtitle[] | null;
  behaviorHints?: {
    bingeGroup?: string | null;
    notWebReady?: boolean | null;
    filename?: string | null;
    videoSize?: number | null;
    proxyHeaders?: {
      request?: Record<string, string> | null;
    } | null;
  } | null;
}

export interface EncodedItemLink {
  type: string;
  id: string;
  title?: string;
  image?: string;
  background?: string;
  logo?: string;
  description?: string;
  releaseInfo?: string;
  imdbRating?: string;
}

type CachedEntry<T> = {
  value: T;
  expiresAt: number;
  key?: string;
};

type ProviderCacheState = {
  __vegaCncverseCache__?: {
    remoteUrl?: CachedEntry<string>;
    manifest?: CachedEntry<StremioManifest>;
    catalogItems: Record<string, CachedEntry<StremioMeta[]>>;
  };
};

declare const providerGlobal: ProviderCacheState | undefined;

function getMemoryCache() {
  const root =
    typeof providerGlobal !== "undefined" && providerGlobal
      ? providerGlobal
      : (globalThis as typeof globalThis & ProviderCacheState);
  if (!root.__vegaCncverseCache__) {
    root.__vegaCncverseCache__ = {
      catalogItems: {},
    };
  }
  return root.__vegaCncverseCache__;
}

export function clearCncverseMemoryCache(): void {
  const cache = getMemoryCache();
  cache.remoteUrl = undefined;
  cache.manifest = undefined;
  cache.catalogItems = {};
}

export function isPlaceholderUrl(raw: string): boolean {
  return raw.indexOf(PLACEHOLDER_PROFILE_ID) !== -1;
}

export function isSafeHttpUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
}

/**
 * Normalizes a Stremio / CNCVerse manifest URL to its base path (no trailing /manifest.json or /).
 * Accepts https://..., http://..., or stremio://... URLs.
 */
export function normalizeAddonBaseUrl(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  let url = raw.trim();
  if (!url) return "";

  if (/^stremio:\/\//i.test(url)) {
    url = url.replace(/^stremio:\/\//i, "https://");
  }

  // Drop query string and hash fragment if pasted from a browser
  const hashIdx = url.indexOf("#");
  if (hashIdx !== -1) url = url.slice(0, hashIdx);
  const queryIdx = url.indexOf("?");
  if (queryIdx !== -1) url = url.slice(0, queryIdx);

  url = url.replace(/\/manifest\.json$/i, "").replace(/\/+$/, "");

  if (!isSafeHttpUrl(url)) return "";
  return url;
}

async function kvGet<T>(
  providerContext: ProviderContext,
  key: string,
): Promise<T | undefined> {
  try {
    return await providerContext.kvStore?.get<T>(key);
  } catch {
    return undefined;
  }
}

async function kvSet(
  providerContext: ProviderContext,
  key: string,
  value: unknown,
): Promise<void> {
  try {
    await providerContext.kvStore?.set(key, value);
  } catch {
    // Non-fatal in sandboxes without persistent storage
  }
}

async function fetchRemoteConfiguredBaseUrl(
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<string> {
  const mem = getMemoryCache();
  if (mem.remoteUrl && Date.now() < mem.remoteUrl.expiresAt) {
    return mem.remoteUrl.value;
  }

  try {
    const response = await providerContext.axios.get(DOMAINS_CONFIG_URL, {
      timeout: CONFIG_TIMEOUT_MS,
      signal,
      headers: {
        Accept: "application/json",
      },
    });

    const data =
      typeof response.data === "string"
        ? JSON.parse(response.data)
        : response.data;
    const rawCandidate =
      data && typeof data === "object" ? (data as Record<string, unknown>).cncverse : "";
    const normalized =
      typeof rawCandidate === "string" && !isPlaceholderUrl(rawCandidate)
        ? normalizeAddonBaseUrl(rawCandidate)
        : "";

    if (normalized) {
      mem.remoteUrl = {
        value: normalized,
        expiresAt: Date.now() + REMOTE_CONFIG_TTL_MS,
      };
      await kvSet(providerContext, KV_KEYS.cachedRemoteManifestUrl, normalized);
      return normalized;
    }
  } catch {
    // Fall back to cached URL below
  }

  const cached = await kvGet<string>(
    providerContext,
    KV_KEYS.cachedRemoteManifestUrl,
  );
  if (cached && !isPlaceholderUrl(cached)) {
    const normalized = normalizeAddonBaseUrl(cached);
    if (normalized) {
      mem.remoteUrl = {
        value: normalized,
        expiresAt: Date.now() + 2 * 60 * 1000,
      };
      return normalized;
    }
  }

  return "";
}

/**
 * Resolves the active CNCVerse Bridge addon base URL:
 * 1) User override in Provider Settings (manifestUrlOverride)
 * 2) Owner-controlled `cncverse` field in Arnav-repo/vega-providers domains.json
 * 3) Last cached remote URL in kvStore
 */
export async function getAddonBaseUrl(
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<string> {
  const overrideRaw = await kvGet<string>(
    providerContext,
    KV_KEYS.manifestUrlOverride,
  );
  if (overrideRaw && overrideRaw.trim()) {
    const normalizedOverride = normalizeAddonBaseUrl(overrideRaw);
    if (!normalizedOverride) {
      throw new Error(
        "Invalid CNCVerse manifest URL in provider settings. Use https://cncverse.dpdns.org/u/<profileId>/manifest.json",
      );
    }
    return normalizedOverride;
  }

  const remoteUrl = await fetchRemoteConfiguredBaseUrl(providerContext, signal);
  if (remoteUrl) {
    return remoteUrl;
  }

  throw new Error(
    "CNCVerse addon URL is not configured yet. Set the 'cncverse' field in domains.json or paste your manifest URL in CNCVerse provider settings.",
  );
}

export function buildRequestHeaders(
  providerContext: ProviderContext,
  extra?: Record<string, string>,
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(providerContext.commonHeaders || {}),
    ...(extra || {}),
  };
  return headers;
}

export async function fetchManifest(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  forceRefresh = false,
): Promise<{ baseUrl: string; manifest: StremioManifest }> {
  const baseUrl = await getAddonBaseUrl(providerContext, signal);
  const mem = getMemoryCache();

  if (
    !forceRefresh &&
    mem.manifest &&
    mem.manifest.key === baseUrl &&
    Date.now() < mem.manifest.expiresAt
  ) {
    return { baseUrl, manifest: mem.manifest.value };
  }

  if (!forceRefresh) {
    const persisted = await kvGet<{
      baseUrl: string;
      expiresAt: number;
      manifest: StremioManifest;
    }>(providerContext, KV_KEYS.cachedManifest);
    if (
      persisted &&
      persisted.baseUrl === baseUrl &&
      persisted.manifest &&
      Date.now() < persisted.expiresAt
    ) {
      mem.manifest = {
        key: baseUrl,
        value: persisted.manifest,
        expiresAt: persisted.expiresAt,
      };
      return { baseUrl, manifest: persisted.manifest };
    }
  }

  const manifestUrl = `${baseUrl}/manifest.json`;
  const response = await providerContext.axios.get(manifestUrl, {
    timeout: REQUEST_TIMEOUT_MS,
    signal,
    headers: buildRequestHeaders(providerContext),
  });

  const data =
    typeof response.data === "string"
      ? (JSON.parse(response.data) as StremioManifest)
      : (response.data as StremioManifest);

  if (!data || typeof data !== "object") {
    throw new Error("CNCVerse returned an invalid manifest response.");
  }

  const expiresAt = Date.now() + MANIFEST_TTL_MS;
  mem.manifest = {
    key: baseUrl,
    value: data,
    expiresAt,
  };
  await kvSet(providerContext, KV_KEYS.cachedManifest, {
    baseUrl,
    expiresAt,
    manifest: data,
  });

  return { baseUrl, manifest: data };
}

export function buildCatalogUrl(
  baseUrl: string,
  type: string,
  id: string,
  extras?: { genre?: string; search?: string; skip?: number },
): string {
  const encodedType = encodeURIComponent(type);
  const encodedId = encodeURIComponent(id);
  const parts: string[] = [];

  if (extras?.genre) {
    parts.push(`genre=${encodeURIComponent(extras.genre)}`);
  }
  if (extras?.search) {
    parts.push(`search=${encodeURIComponent(extras.search)}`);
  }
  if (typeof extras?.skip === "number" && extras.skip > 0) {
    parts.push(`skip=${extras.skip}`);
  }

  if (parts.length === 0) {
    return `${baseUrl}/catalog/${encodedType}/${encodedId}.json`;
  }
  return `${baseUrl}/catalog/${encodedType}/${encodedId}/${parts.join("&")}.json`;
}

export async function fetchCatalogMetas(
  baseUrl: string,
  def: { type: string; id: string },
  extras: { genre?: string; search?: string; skip?: number },
  providerContext: ProviderContext,
  signal?: AbortSignal,
): Promise<StremioMeta[]> {
  const url = buildCatalogUrl(baseUrl, def.type, def.id, extras);
  const isCacheable = !extras.search && (!extras.skip || extras.skip === 0);
  const mem = getMemoryCache();

  if (isCacheable) {
    const cached = mem.catalogItems[url];
    if (cached && Date.now() < cached.expiresAt) {
      return cached.value;
    }
  }

  const response = await providerContext.axios.get(url, {
    timeout: REQUEST_TIMEOUT_MS,
    signal,
    headers: buildRequestHeaders(providerContext),
  });

  const data =
    typeof response.data === "string"
      ? JSON.parse(response.data)
      : response.data;
  const metas: StremioMeta[] = Array.isArray(data?.metas) ? data.metas : [];

  if (isCacheable && metas.length > 0) {
    // Keep memory bounded if a provider exposes many large Live TV playlists
    if (Object.keys(mem.catalogItems).length > 20) {
      mem.catalogItems = {};
    }
    mem.catalogItems[url] = {
      value: metas,
      expiresAt: Date.now() + 5 * 60 * 1000,
    };
  }

  return metas;
}

export function catalogSupportsExtra(
  cat: StremioCatalogDef,
  extraName: string,
): boolean {
  return Boolean(cat.extra?.some((e) => e.name === extraName));
}

export function catalogHasRequiredExtraWithoutValue(
  cat: StremioCatalogDef,
  provided: string[],
): boolean {
  if (!cat.extra || cat.extra.length === 0) return false;
  return cat.extra.some(
    (e) => e.isRequired && provided.indexOf(e.name) === -1,
  );
}

export function catalogMatchesGenre(
  cat: StremioCatalogDef,
  genre: string,
): boolean {
  const genreExtra = cat.extra?.find((e) => e.name === "genre");
  if (!genreExtra) return false;
  if (!genreExtra.options || genreExtra.options.length === 0) return true;
  const target = genre.trim().toLowerCase();
  return genreExtra.options.some((opt) => opt.trim().toLowerCase() === target);
}

export function resolveGenreOption(
  cat: StremioCatalogDef,
  genre: string,
): string {
  const genreExtra = cat.extra?.find((e) => e.name === "genre");
  if (genreExtra?.options && genreExtra.options.length > 0) {
    const target = genre.trim().toLowerCase();
    const matched = genreExtra.options.find(
      (opt) => opt.trim().toLowerCase() === target,
    );
    if (matched) return matched;
  }
  return genre;
}

export function encodeItemLink(payload: EncodedItemLink): string {
  return `cncv:${JSON.stringify(payload)}`;
}

export function decodeItemLink(raw: string): EncodedItemLink | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();

  if (trimmed.indexOf("cncv:") === 0) {
    try {
      const parsed = JSON.parse(trimmed.slice(5)) as EncodedItemLink;
      if (parsed && typeof parsed.id === "string" && parsed.id.length > 0) {
        return {
          ...parsed,
          type: parsed.type || "movie",
        };
      }
    } catch {
      return null;
    }
  }

  // Fallback for plain "type::id" links
  const sep = trimmed.indexOf("::");
  if (sep > 0) {
    const type = trimmed.slice(0, sep).trim();
    const id = trimmed.slice(sep + 2).trim();
    if (type && id) {
      return { type, id };
    }
  }

  return null;
}

export function metaToPostImage(meta: StremioMeta): string {
  if (isSafeHttpUrl(meta.poster)) return String(meta.poster).trim();
  if (isSafeHttpUrl(meta.background)) return String(meta.background).trim();
  if (isSafeHttpUrl(meta.logo)) return String(meta.logo).trim();
  return FALLBACK_POSTER;
}

export function normalizeHexKey(raw: string): string {
  return raw.trim().replace(/-/g, "").toLowerCase();
}

export function isValidHex32(raw: string): boolean {
  return /^[0-9a-f]{32}$/.test(raw);
}

/**
 * Parses CNCVerse Bridge's `clearkey` string into a Vega StreamDrm clearKeys map.
 * Supports either JSON object format `{"kid":"key"}` or comma-separated `kid:key` pairs.
 * Never logs key material.
 */
export function parseClearKeys(raw?: string | null): Record<string, string> | undefined {
  if (!raw || typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  const result: Record<string, string> = {};

  if (trimmed.charAt(0) === "{") {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      for (const key of Object.keys(parsed)) {
        const val = parsed[key];
        if (typeof val !== "string") continue;
        const kid = normalizeHexKey(key);
        const k = normalizeHexKey(val);
        if (isValidHex32(kid) && isValidHex32(k)) {
          result[kid] = k;
        }
      }
      return Object.keys(result).length > 0 ? result : undefined;
    } catch {
      return undefined;
    }
  }

  const pairs = trimmed.split(/[,;\s]+/);
  for (const pair of pairs) {
    const idx = pair.indexOf(":");
    if (idx <= 0) continue;
    const kid = normalizeHexKey(pair.slice(0, idx));
    const k = normalizeHexKey(pair.slice(idx + 1));
    if (isValidHex32(kid) && isValidHex32(k)) {
      result[kid] = k;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

export function detectStreamType(url: string, stream?: StremioStream): string {
  const lower = url.toLowerCase();
  if (/\.mpd(?:[?#]|$)/i.test(lower) || lower.indexOf("/proxy/mpd") !== -1 || stream?.clearkey) {
    return "mpd";
  }
  if (
    /\.m3u8(?:[?#]|$)/i.test(lower) ||
    /\/hls(?:\/|[?#]|$)/i.test(lower) ||
    lower.indexOf("master.m3u8") !== -1 ||
    lower.indexOf("/proxy/bound") !== -1 ||
    lower.indexOf("/proxy/local") !== -1
  ) {
    return "m3u8";
  }
  if (/\.mkv(?:[?#]|$)/i.test(lower)) {
    return "mkv";
  }
  if (/\.mp4(?:[?#]|$)/i.test(lower)) {
    return "mp4";
  }
  if (/\.webm(?:[?#]|$)/i.test(lower)) {
    return "webm";
  }
  return "mp4";
}

export function detectStreamQuality(stream: StremioStream): string {
  const combined = `${stream.name || ""} ${stream.title || ""} ${stream.description || ""} ${stream.behaviorHints?.filename || ""}`;
  if (/\b(?:2160p?|4k|uhd)\b/i.test(combined)) return "2160";
  if (/\b(?:1440p?|2k|qhd)\b/i.test(combined)) return "1440";
  if (/\b(?:1080p?|fhd|full\s*hd)\b/i.test(combined)) return "1080";
  if (/\b(?:720p?|hd)\b/i.test(combined)) return "720";
  if (/\b480p?\b/i.test(combined)) return "480";
  if (/\b360p?\b/i.test(combined)) return "360";
  return "auto";
}

export function mapSubtitles(subs?: StremioSubtitle[] | null): TextTracks | undefined {
  if (!Array.isArray(subs) || subs.length === 0) return undefined;
  const tracks: TextTracks = [];
  for (const sub of subs) {
    if (!sub || !isSafeHttpUrl(sub.url)) continue;
    const uri = String(sub.url).trim();
    const lang = (sub.lang || sub.id || "und").trim();
    let mimeType: TextTracks[number]["type"] = "application/x-subrip";
    if (/\.vtt(?:[?#]|$)/i.test(uri)) {
      mimeType = "text/vtt";
    } else if (/\.(?:ttml|xml|dfxp)(?:[?#]|$)/i.test(uri)) {
      mimeType = "application/ttml+xml";
    }
    tracks.push({
      title: lang.toUpperCase(),
      language: lang,
      type: mimeType,
      uri,
    });
  }
  return tracks.length > 0 ? tracks : undefined;
}

export function extractStreamHeaders(
  stream: StremioStream,
): Record<string, string> | undefined {
  const reqHeaders = stream.behaviorHints?.proxyHeaders?.request;
  if (!reqHeaders || typeof reqHeaders !== "object") return undefined;
  const result: Record<string, string> = {};
  for (const key of Object.keys(reqHeaders)) {
    const val = reqHeaders[key];
    if (val !== undefined && val !== null && String(val).length > 0) {
      result[key] = String(val);
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export function formatServerLabel(stream: StremioStream, index: number): string {
  const rawName = (stream.name || "").replace(/\s+/g, " ").trim();
  const rawTitle = (stream.title || stream.description || "").trim();
  const firstLine = rawTitle
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .find((line) => line.length > 0);

  if (rawName && firstLine) {
    const label = `${rawName} • ${firstLine}`;
    return label.length > 80 ? `${label.slice(0, 77)}...` : label;
  }
  if (rawName) return rawName;
  if (firstLine) {
    return firstLine.length > 80 ? `${firstLine.slice(0, 77)}...` : firstLine;
  }
  return `CNCVerse Server ${index + 1}`;
}

export function buildStreamDrm(stream: StremioStream): StreamDrm | undefined {
  const clearKeys = parseClearKeys(stream.clearkey);
  if (!clearKeys) return undefined;
  return {
    type: "clearkey",
    clearKeys,
  };
}

function qualityRank(q?: string): number {
  switch (q) {
    case "2160":
      return 2160;
    case "1440":
      return 1440;
    case "1080":
      return 1080;
    case "720":
      return 720;
    case "480":
      return 480;
    case "360":
      return 360;
    default:
      return 0;
  }
}

export function sortStreams(
  streams: Stream[],
  preferredQuality?: string,
  isDownload?: boolean,
): Stream[] {
  const pref = (preferredQuality || "auto").trim();
  const downloadRank = (s: Stream) => {
    const t = s.type.toLowerCase();
    if (t === "mp4" || t === "mkv" || t === "webm") return 2;
    if (t === "m3u8") return 1;
    return 0;
  };

  return streams.slice().sort((a, b) => {
    if (isDownload) {
      const drDiff = downloadRank(b) - downloadRank(a);
      if (drDiff !== 0) return drDiff;
    }

    if (pref !== "auto") {
      const aMatch = a.quality === pref ? 1 : 0;
      const bMatch = b.quality === pref ? 1 : 0;
      if (bMatch !== aMatch) return bMatch - aMatch;
    }

    return qualityRank(b.quality) - qualityRank(a.quality);
  });
}
