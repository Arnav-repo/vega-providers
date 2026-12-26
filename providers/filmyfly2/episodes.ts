import { EpisodeLink, ProviderContext } from "../types";
import {
  BASE_URL,
  extractQualityItems,
  fetchWithVddos,
  formatQualityLabel,
  getQualityGroupName,
  qualitySortWeight,
  resolveUrl,
} from "./common";

export const getEpisodes = async function ({
  url,
  signal,
  providerContext,
}: {
  url: string;
  signal?: AbortSignal;
  providerContext?: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    const axiosInstance = providerContext?.axios;
    const raw = String(url || "").trim();
    if (!raw) return [];

    const pipeIdx = raw.indexOf("|");
    const targetRaw = pipeIdx === -1 ? raw : raw.slice(0, pipeIdx);
    const qualityFilter =
      pipeIdx === -1 ? "" : raw.slice(pipeIdx + 1).trim().toLowerCase();

    let pageUrl = resolveUrl(targetRaw, BASE_URL);
    let page = await fetchWithVddos(
      pageUrl,
      `${BASE_URL}/`,
      signal,
      axiosInstance,
    );

    const dlMatch = page.html.match(/<div class="dlbtn">\s*<a[^>]+href="([^"]+)"/i);
    if (dlMatch && dlMatch[1]) {
      const dlLink = resolveUrl(dlMatch[1], page.finalUrl || pageUrl);
      page = await fetchWithVddos(
        dlLink,
        page.finalUrl || pageUrl,
        signal,
        axiosInstance,
      );
    }

    let refererForItems = page.finalUrl || pageUrl;
    let items = extractQualityItems(page.html, refererForItems);

    const hasPrimary = items.some((c) => /filesdl|hubcloud/i.test(c.href));
    if (!hasPrimary) {
      const nestedLm = items.find((c) => /linkmake\.in\/view\//i.test(c.href));
      if (nestedLm) {
        const nested = await fetchWithVddos(
          nestedLm.href,
          refererForItems,
          signal,
          axiosInstance,
        );
        refererForItems = nested.finalUrl || nestedLm.href;
        items = extractQualityItems(nested.html, refererForItems);
      }
    }

    if (items.length === 0) return [];

    const filtered = qualityFilter
      ? items.filter(
          (it) =>
            getQualityGroupName(it.rawText, it.href).toLowerCase() ===
            qualityFilter,
        )
      : items;

    const activeItems = filtered.length > 0 ? filtered : items;
    const hasEpisodes = activeItems.some(
      (it) => typeof it.episode === "number",
    );

    if (hasEpisodes) {
      const epList = activeItems
        .map((it, idx) => {
          const label = formatQualityLabel(it.rawText, it.href, idx);
          const sizeMatch = label.match(/\[(\d+(?:\.\d+)?\s*(?:MB|GB))\]/i);
          const epNum = it.episode ?? idx + 1;
          const title = qualityFilter
            ? sizeMatch
              ? `Episode ${epNum} [${sizeMatch[1].toUpperCase()}]`
              : `Episode ${epNum}`
            : `Episode ${epNum} - ${label}`;
          return {
            epNum,
            weight: qualitySortWeight(label),
            title,
            link: `${it.href}|${refererForItems}|${label}`,
          };
        })
        .sort((a, b) => a.epNum - b.epNum || a.weight - b.weight);

      return epList.map(({ title, link }) => ({ title, link }));
    }

    return activeItems
      .map((it, idx) => {
        const label = formatQualityLabel(it.rawText, it.href, idx);
        return {
          weight: qualitySortWeight(label),
          title: label,
          link: `${it.href}|${refererForItems}|${label}`,
        };
      })
      .sort((a, b) => a.weight - b.weight)
      .map(({ title, link }) => ({ title, link }));
  } catch {
    return [];
  }
};
