import { ProviderContext, Stream } from "../types";
import { gofileExtractor } from "../extractors/gofile";
import { transferitExtractor } from "../extractors/transferit";
import { buzzheavierExtractor } from "../extractors/buzzheavier";
import { vegadriveExtractor } from "../extractors/vegadrive";
import {
  buildPixeldrainApiUrl,
  detectStreamType,
  extractNexdriveLinks,
  fetchPage,
  getBaseUrl,
  getHeaders,
  isDirectMediaUrl,
  isNexdriveUrl,
  resolveFastDl,
  resolveHubCloudOrVCloud,
  sortStreams,
} from "./common";

function parseEpisodeAnchor(url: string): {
  cleanUrl: string;
  episodeNumber?: number;
} {
  const match = String(url || "").match(/#xp_ep=(\d+)/i);
  const cleanUrl = String(url || "").split("#")[0].trim();
  if (!match) return { cleanUrl };
  const num = parseInt(match[1], 10);
  return {
    cleanUrl,
    episodeNumber: Number.isFinite(num) && num > 0 ? num : undefined,
  };
}

async function resolveMirrorLink(
  targetUrl: string,
  referer: string,
  signal: AbortSignal | undefined,
  providerContext: ProviderContext,
): Promise<Stream[]> {
  const lower = targetUrl.toLowerCase();

  if (isDirectMediaUrl(targetUrl)) {
    return [
      {
        server: "Direct",
        link: targetUrl,
        type: detectStreamType(targetUrl, "mp4"),
      },
    ];
  }

  if (lower.includes("hubcloud") || lower.includes("vcloud")) {
    return resolveHubCloudOrVCloud(
      targetUrl,
      referer,
      signal,
      providerContext,
    );
  }

  if (lower.includes("fastdl")) {
    return resolveFastDl(targetUrl, referer, signal, providerContext);
  }

  if (lower.includes("vegadrive")) {
    try {
      return await vegadriveExtractor(
        targetUrl,
        providerContext.axios,
        providerContext,
      );
    } catch {
      return [];
    }
  }

  if (lower.includes("pixeld")) {
    const apiUrl = buildPixeldrainApiUrl(targetUrl);
    if (!apiUrl) return [];
    return [{ server: "Pixeldrain", link: apiUrl, type: "mkv" }];
  }

  if (lower.includes("gofile.io/d/")) {
    const gfId = targetUrl.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1];
    if (!gfId) return [];
    try {
      const res = await gofileExtractor(
        gfId,
        providerContext.axios,
        providerContext,
      );
      if (!res?.link || !res?.token) return [];
      return [
        {
          server: "Gofile",
          link: res.link,
          type: detectStreamType(res.link, "mkv"),
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
            Referer: "https://gofile.io/",
            Cookie: `accountToken=${res.token}`,
          },
        },
      ];
    } catch {
      return [];
    }
  }

  if (lower.includes("transfer.it/t/")) {
    const trId = targetUrl.match(/\/t\/([a-zA-Z0-9_-]+)/)?.[1];
    if (!trId) return [];
    try {
      const ddl = await transferitExtractor(
        trId,
        providerContext.axios,
        getHeaders(providerContext)["User-Agent"],
      );
      if (!ddl) return [];
      return [
        {
          server: "Transfer.it",
          link: ddl,
          type: detectStreamType(ddl, "mp4"),
        },
      ];
    } catch {
      return [];
    }
  }

  if (lower.includes("buzzheavier.com/")) {
    try {
      const stream = await buzzheavierExtractor(
        targetUrl,
        providerContext.axios,
        providerContext,
      );
      return stream ? [stream] : [];
    } catch {
      return [];
    }
  }

  return [];
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
  isDownload,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    const { cheerio, kvStore } = providerContext;
    const baseUrl = await getBaseUrl(providerContext);
    const { cleanUrl, episodeNumber } = parseEpisodeAnchor(link);
    if (!cleanUrl) return [];

    if (isDirectMediaUrl(cleanUrl)) {
      return [
        {
          server: "Direct",
          link: cleanUrl,
          type: detectStreamType(cleanUrl, "mp4"),
        },
      ];
    }

    const [preferredQuality, preferredServer] = await Promise.all([
      kvStore?.get<string>("preferredQuality").catch(() => undefined),
      kvStore?.get<string>("preferredServer").catch(() => undefined),
    ]);

    let targetLinks = [cleanUrl];
    let mirrorReferer = `${baseUrl}/`;

    if (isNexdriveUrl(cleanUrl)) {
      const nexPage = await fetchPage(
        cleanUrl,
        {
          headers: getHeaders(providerContext, `${baseUrl}/`),
          signal,
          timeout: 15000,
        },
        providerContext,
      );
      mirrorReferer = nexPage.finalUrl || cleanUrl;
      const extracted = extractNexdriveLinks(
        nexPage.html,
        cheerio,
        mirrorReferer,
        episodeNumber,
      );
      if (extracted.length > 0) {
        targetLinks = extracted;
      }
    }

    const allStreams: Stream[] = [];
    for (const target of targetLinks) {
      if (signal?.aborted) break;
      try {
        const resolved = await resolveMirrorLink(
          target,
          mirrorReferer,
          signal,
          providerContext,
        );
        if (resolved.length > 0) {
          allStreams.push(...resolved);
          // HubCloud already yields multiple fast mirrors (R2, Pixeldrain, Gofile, Transfer.it),
          // so stop once we have at least 2 streams (or after a primary hubcloud/vcloud hit).
          const hasPrimary =
            allStreams.some((s) => /r2|pixeldrain|gofile/i.test(s.server)) &&
            allStreams.length >= 2;
          if (hasPrimary) break;
        }
      } catch {
        // Try next mirror link
      }
    }

    return sortStreams(allStreams, {
      isDownload,
      preferredQuality,
      preferredServer,
    });
  } catch (err: any) {
    console.error("XPrimeHub getStream error:", err?.message || err);
    return [];
  }
};
