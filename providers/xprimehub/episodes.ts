import { EpisodeLink, ProviderContext } from "../types";
import {
  extractNexdriveLinks,
  fetchPage,
  getBaseUrl,
  getHeaders,
  parseNexdriveEpisodes,
} from "./common";

export const getEpisodes = async function ({
  url,
  signal,
  providerContext,
}: {
  url: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    const { cheerio } = providerContext;
    const baseUrl = await getBaseUrl(providerContext);
    const cleanUrl = String(url || "").split("#")[0].trim();
    if (!cleanUrl) return [];

    const { html, finalUrl } = await fetchPage(
      cleanUrl,
      {
        headers: getHeaders(providerContext, `${baseUrl}/`),
        signal,
        timeout: 15000,
      },
      providerContext,
    );

    const episodes = parseNexdriveEpisodes(html, cheerio, finalUrl || cleanUrl);
    if (episodes.length > 0) {
      const pageBase = (finalUrl || cleanUrl).split("#")[0];
      return episodes.map((ep) => ({
        title: ep.title,
        // If there are multiple mirrors for this episode, preserve the nexdrive
        // page with an #xp_ep= fragment so getStream can try fallbacks in order.
        link:
          ep.links.length === 1
            ? ep.links[0]
            : `${pageBase}#xp_ep=${ep.number}`,
      }));
    }

    // Fallback: if no numbered episode headers were detected, expose raw mirrors
    const links = extractNexdriveLinks(html, cheerio, finalUrl || cleanUrl);
    return links.map((link, idx) => ({
      title: `Episode ${idx + 1}`,
      link,
    }));
  } catch (err: any) {
    console.error("XPrimeHub getEpisodes error:", err?.message || err);
    return [];
  }
};
