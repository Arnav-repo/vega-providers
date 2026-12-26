import { Info, Link, ProviderContext } from "../types";
import {
  BASE_URL,
  cleanPosterUrl,
  decodeHtml,
  extractQualityItems,
  fetchWithVddos,
  formatQualityLabel,
  getQualityGroupName,
  qualitySortWeight,
  resolveUrl,
} from "./common";

export const getMeta = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext?: ProviderContext;
}): Promise<Info> {
  try {
    const axiosInstance = providerContext?.axios;
    const movieUrl = resolveUrl(link, BASE_URL);
    const { html } = await fetchWithVddos(
      movieUrl,
      `${BASE_URL}/`,
      signal,
      axiosInstance,
    );

    const nameMatch = html.match(
      /<strong>Name:<\/strong>\s*<span[^>]*>([\s\S]*?)<\/span>/i,
    );
    const h2Match = html.match(/<h2>([\s\S]*?)<\/h2>/i);
    const ogTitleMatch = html.match(
      /<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i,
    );
    const imgMatch =
      html.match(/class="movie-cover"[^>]+src="([^"]+)"/i) ||
      html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i);
    const descMatch =
      html.match(
        /<strong>Description:<\/strong>\s*<span[^>]*>([\s\S]*?)<\/span>/i,
      ) ||
      html.match(/<meta[^>]+name="description"[^>]+content="([^"]+)"/i);
    const dlMatch = html.match(/<div class="dlbtn">\s*<a[^>]+href="([^"]+)"/i);

    const rawTitle = nameMatch
      ? nameMatch[1]
      : h2Match
        ? h2Match[1]
        : ogTitleMatch
          ? ogTitleMatch[1].split("&raquo;")[0]
          : "";
    const title = rawTitle
      ? decodeHtml(rawTitle.replace(/<[^>]+>/g, " "))
      : "";
    const image = imgMatch ? cleanPosterUrl(imgMatch[1]) : "";
    const synopsis = descMatch
      ? decodeHtml(descMatch[1].replace(/<[^>]+>/g, " "))
      : "";
    const dlLink = dlMatch ? resolveUrl(dlMatch[1], movieUrl) : "";

    const isSeries = /\b(s\d{1,2}|season\s*\d+|web\s*series|episodes?)\b/i.test(
      title,
    );
    const linkList: Link[] = [];

    if (dlLink) {
      const lmPage = await fetchWithVddos(
        dlLink,
        movieUrl,
        signal,
        axiosInstance,
      );
      let items = extractQualityItems(lmPage.html, lmPage.finalUrl);
      let refererForItems = lmPage.finalUrl;

      const hasPrimary = items.some((c) => /filesdl|hubcloud/i.test(c.href));
      if (!hasPrimary) {
        const nestedLm = items.find((c) => /linkmake\.in\/view\//i.test(c.href));
        if (nestedLm) {
          const nested = await fetchWithVddos(
            nestedLm.href,
            lmPage.finalUrl,
            signal,
            axiosInstance,
          );
          items = extractQualityItems(nested.html, nested.finalUrl);
          refererForItems = nested.finalUrl;
        }
      }

      if (items.length > 0) {
        const distinctEpisodes = new Set(
          items
            .map((it) => it.episode)
            .filter((ep): ep is number => typeof ep === "number"),
        );

        if (isSeries && distinctEpisodes.size >= 2) {
          const qualityGroups = new Map<string, string>();
          for (const it of items) {
            const qName = getQualityGroupName(it.rawText, it.href);
            if (!qualityGroups.has(qName)) {
              qualityGroups.set(qName, `${refererForItems}|${qName}`);
            }
          }

          const sortedGroups = Array.from(qualityGroups.entries()).sort(
            (a, b) => qualitySortWeight(a[0]) - qualitySortWeight(b[0]),
          );

          for (const [qTitle, episodesLink] of sortedGroups) {
            linkList.push({
              title: qTitle,
              episodesLink,
            });
          }
        } else {
          const formatted = items
            .map((item, idx) => ({
              label: formatQualityLabel(item.rawText, item.href, idx),
              href: item.href,
            }))
            .sort(
              (a, b) =>
                qualitySortWeight(a.label) - qualitySortWeight(b.label),
            );

          const packed = formatted
            .slice(0, 6)
            .map((x) => `${x.href}::${x.label}`)
            .join(";;");

          linkList.push({
            title: "Select Quality",
            directLinks: [
              { title: "Auto ⚡", link: `auto|${refererForItems}|${packed}` },
              ...formatted.map((x) => ({
                title: x.label,
                link: `${x.href}|${refererForItems}|${x.label}`,
              })),
            ],
          });
        }
      } else {
        linkList.push({
          title: "Select Quality",
          directLinks: [
            { title: "Auto ⚡", link: `auto|${movieUrl}|${dlLink}` },
          ],
        });
      }
    }

    return {
      title,
      synopsis,
      image,
      imdbId: "",
      type: isSeries ? "series" : "movie",
      linkList,
    };
  } catch {
    return {
      title: "",
      synopsis: "",
      image: "",
      imdbId: "",
      type: "movie",
      linkList: [],
    };
  }
};
