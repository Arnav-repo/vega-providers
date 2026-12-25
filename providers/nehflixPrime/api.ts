import { ProviderContext } from "../types";

export const ARETHA_NETFLIX_BASE =
  "https://api.aretha.cloud/api/v1/monkeytv/netmirror/netflix";
export const DEFAULT_NET11_URL = "https://net11.cc";
export const NEHFLIX_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";

interface ConfigKey {
  keyName: string;
  keyValue: string;
}

interface CachedConfig {
  baseUrl: string;
  keys: ConfigKey[];
  fetchedAt: number;
}

let cachedConfig: CachedConfig | null = null;
const CONFIG_TTL_MS = 10 * 60 * 1000;

export async function getNehflixPrimeConfig(
  providerContext: ProviderContext
): Promise<{
  baseUrl: string;
  cookie: string;
  headers: Record<string, string>;
}> {
  const { axios, kvStore } = providerContext;

  let baseUrlOverride = "";
  let userTHashP = "";
  try {
    if (kvStore) {
      baseUrlOverride =
        (await kvStore.get<string>("baseUrlOverride"))?.trim() || "";
      userTHashP = (await kvStore.get<string>("t_hash_p"))?.trim() || "";
    }
  } catch {}

  if (!cachedConfig || Date.now() - cachedConfig.fetchedAt > CONFIG_TTL_MS) {
    try {
      const res = await axios.get(`${ARETHA_NETFLIX_BASE}/config`, {
        timeout: 8000,
      });
      const entry = res.data?.data?.[0];
      if (entry) {
        cachedConfig = {
          baseUrl:
            typeof entry.baseUrl === "string" && entry.baseUrl.startsWith("http")
              ? entry.baseUrl.replace(/\/+$/, "")
              : DEFAULT_NET11_URL,
          keys: Array.isArray(entry.keys) ? entry.keys : [],
          fetchedAt: Date.now(),
        };
      }
    } catch {}
  }

  const baseUrl =
    baseUrlOverride && baseUrlOverride.startsWith("http")
      ? baseUrlOverride.replace(/\/+$/, "")
      : cachedConfig?.baseUrl || DEFAULT_NET11_URL;

  const keyMap = new Map<string, string>();
  for (const k of cachedConfig?.keys || []) {
    if (k?.keyName && k?.keyValue) {
      keyMap.set(k.keyName, k.keyValue);
    }
  }
  if (userTHashP) {
    keyMap.set("t_hash_p", userTHashP);
  }
  keyMap.set("ott", "pv");
  keyMap.set("hd", "on");

  const cookie = Array.from(keyMap.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");

  const headers: Record<string, string> = {
    "User-Agent": NEHFLIX_UA,
    Referer: `${baseUrl}/pv`,
    Origin: baseUrl,
    "X-Requested-With": "XMLHttpRequest",
    Accept: "application/json, text/plain, */*",
  };
  if (cookie) {
    headers["Cookie"] = cookie;
  }

  return { baseUrl, cookie, headers };
}

export function getPvPosterUrl(id: string): string {
  return `https://imgcdn.kim/pv/341/${id}.jpg`;
}

export function getPvBackdropUrl(id: string): string {
  return `https://imgcdn.kim/pv/v/${id}.jpg`;
}

export function parseLinkPayload(link: string): {
  id: string;
  title: string;
  image: string;
} {
  const parts = link.split("|");
  const id = parts[0] || "";
  let title = "";
  let image = "";
  if (parts[1]) {
    try {
      title = decodeURIComponent(parts[1]);
    } catch {
      title = parts[1];
    }
  }
  if (parts[2]) {
    try {
      image = decodeURIComponent(parts[2]);
    } catch {
      image = parts[2];
    }
  }
  return { id, title, image };
}
