const DOMAINS_URL =
  "https://raw.githubusercontent.com/Arnav-repo/vega-providers/main/domains.json";
const DEFAULT_BASE_URL = "https://kmmovies.homes";
const CACHE_TTL = 60 * 60 * 1000;

let cachedUrl: string | undefined;
let expiresAt = 0;

export async function getKmBaseUrl(): Promise<string> {
  if (cachedUrl && Date.now() < expiresAt) {
    return cachedUrl;
  }

  try {
    const res = await fetch(DOMAINS_URL);
    if (res.ok) {
      const data = (await res.json()) as Record<string, unknown>;
      const url = typeof data?.kmmovies === "string" ? data.kmmovies.trim() : "";
      if (url) {
        cachedUrl = url.replace(/\/+$/, "");
        expiresAt = Date.now() + CACHE_TTL;
        return cachedUrl;
      }
    }
  } catch (err) {
    console.warn("KMMovies: failed to fetch domains.json, using fallback", err);
  }

  return cachedUrl || DEFAULT_BASE_URL;
}
