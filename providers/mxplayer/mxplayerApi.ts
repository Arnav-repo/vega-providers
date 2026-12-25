import { ProviderContext } from "../types";

export const BASE_URL = "https://api.mxplayer.in/v1/web";
export const HOME_TAB_ID = "87c3ddc974dcf12294e9412bec44b097";
export const IMAGE_BASE = "https://d3sgzbosmwirao.cloudfront.net";

const USER_ID = "7f8e9d0c-1a2b-4c3d-8e9f-0a1b2c3d4e5f";

export const MX_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
  Referer: "https://www.mxplayer.in/",
  Origin: "https://www.mxplayer.in",
};

export function buildWebApiUrl(
  path: string,
  extraParams: Record<string, string> = {}
): string {
  const params: Record<string, string> = {
    "device-density": "2",
    platform: "com.mxplay.desktop",
    "content-languages": "hi,en",
    "kids-mode-enabled": "false",
    userid: USER_ID,
    ...extraParams,
  };
  const qs = Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  return `${BASE_URL}${path}?${qs}`;
}

export function resolveImageUrl(path?: string | null): string {
  if (!path) return "";
  const trimmed = path.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("http")) {
    return trimmed
      .replace("https://isa-1.mxplay.com", IMAGE_BASE)
      .replace("https://isa-2.mxplay.com", IMAGE_BASE)
      .replace("https://qqcdn.mxplay.com", IMAGE_BASE);
  }
  return `${IMAGE_BASE}/${trimmed.replace(/^\/+/, "")}`;
}

export function extractImages(item: any): { poster: string; backdrop: string } {
  const imageInfo: any[] = Array.isArray(item?.imageInfo) ? item.imageInfo : [];
  let portrait = "";
  let landscape = "";
  for (const img of imageInfo) {
    const type = String(img?.type || "").toLowerCase();
    const url = resolveImageUrl(img?.url);
    if (!url) continue;
    if (
      type === "portrait" ||
      type === "portrait_large" ||
      type.includes("portrait") ||
      url.includes("/2x3/")
    ) {
      if (!portrait || type === "portrait_large") portrait = url;
    } else if (
      type === "landscape" ||
      type === "bigpic" ||
      type.includes("landscape") ||
      url.includes("/16x9/")
    ) {
      if (!landscape || type === "bigpic") landscape = url;
    }
  }
  if (!portrait && imageInfo.length > 0) {
    portrait = resolveImageUrl(imageInfo[0]?.url);
  }
  if (!portrait) {
    portrait = resolveImageUrl(item?.image) || landscape;
  }
  return { poster: portrait, backdrop: landscape || portrait };
}

export function parseStreamUrls(streamObj: any): {
  hls: string | null;
  dash: string | null;
} {
  if (!streamObj) return { hls: null, dash: null };
  const hlsRaw = [
    streamObj.hls?.high,
    streamObj.hls?.base,
    streamObj.hls?.main,
    streamObj.thirdParty?.hlsUrl,
    streamObj.altBalaji?.hlsUrl,
    streamObj.mxplay?.hls?.high,
  ].find((u) => typeof u === "string" && u.trim() && u !== "null");

  const dashRaw = [
    streamObj.dash?.high,
    streamObj.dash?.base,
    streamObj.dash?.main,
    streamObj.thirdParty?.dashUrl,
    streamObj.altBalaji?.dashUrl,
    streamObj.mxplay?.dash?.high,
  ].find((u) => typeof u === "string" && u.trim() && u !== "null");

  const fixUrl = (u?: string) => {
    if (!u) return null;
    const t = u.trim();
    return t.startsWith("http") ? t : `${IMAGE_BASE}/${t.replace(/^\/+/, "")}`;
  };

  return { hls: fixUrl(hlsRaw), dash: fixUrl(dashRaw) };
}

export async function mxGetJson(
  providerContext: ProviderContext,
  url: string,
  signal?: AbortSignal
): Promise<any> {
  const { axios } = providerContext;
  const res = await axios.get(url, { headers: MX_HEADERS, signal });
  return typeof res.data === "string" ? JSON.parse(res.data) : res.data;
}

export async function mxPostJson(
  providerContext: ProviderContext,
  url: string,
  signal?: AbortSignal
): Promise<any> {
  const { axios } = providerContext;
  const res = await axios.post(
    url,
    "{}",
    {
      headers: { ...MX_HEADERS, "Content-Type": "application/json" },
      signal,
    }
  );
  return typeof res.data === "string" ? JSON.parse(res.data) : res.data;
}
