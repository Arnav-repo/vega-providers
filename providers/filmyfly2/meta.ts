import { Info, Link, ProviderContext } from "../types";
import {
  BASE_URL,
  cleanPosterUrl,
  decodeHtml,
  fetchWithVddos,
  resolveUrl,
} from "./common";

interface QualityItem {
  href: string;
  rawText: string;
}

function qualitySortWeight(label: string): number {
  const s = String(label || "").toLowerCase();
  if (s.includes("360p")) return 10;
  if (s.includes("480p")) return 20;
  if (s.includes("720p")) return 30 + (s.includes("hevc") ? 0 : 1);
  if (s.includes("1080p")) return 40 + (s.includes("hevc") ? 0 : 1);
  if (s.includes("2160p") || s.includes("4k")) return 50;
  return 60;
}

function formatQualityLabel(
  rawText: string,
  href: string,
  index: number,
): string {
  let label = decodeHtml(rawText)
    .replace(/[{}]/g, "")
    .replace(/download\s*(now|link|file|here)?/gi, "")
    .replace(/(\d{3,4}p|4k)-([a-z0-9]+)/gi, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();

  const sizeMatch = label.match(
    /[\[\(]?\s*(\d+(?:\.\d+)?\s*(?:MB|GB))\s*[\]\)]?/i,
  );
  if (sizeMatch) {
    const cleanSize = sizeMatch[1].replace(/\s+/g, "").toUpperCase();
    label = label.replace(sizeMatch[0], "").replace(/\s+/g, " ").trim();
    label = label
      ? `${label} [${cleanSize}]`
      : `Stream ${index + 1} [${cleanSize}]`;
  }

  if (!label) {
    label = /hubcloud/i.test(href)
      ? `HubCloud ${index + 1}`
      : `Stream ${index + 1}`;
  }
  return label;
}

function extractQualityItems(html: string, currentUrl: string): QualityItem[] {
  const hrefMatches = [
    ...String(html || "").matchAll(
      /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    ),
  ];

  const primary: QualityItem[] = [];
  const secondary: QualityItem[] = [];
  const seen = new Set<string>();

  for (const m of hrefMatches) {
    const href = m[1].replace(/&amp;/g, "&").trim();
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

    if (
      !href ||
      seen.has(href) ||
      href === currentUrl ||
      /fffast\.filesdl\.in|zdownload\.php|t\.me|telegram|whatsapp|instagram|facebook|youtube|twitter|login\.html|policy\.html|dmca\.html|contact\.html/i.test(
        href,
      )
    ) {
      continue;
    }

    if (/filesdl|hubcloud/i.test(href)) {
      seen.add(href);
      primary.push({ href, rawText: text });
    } else if (
      /linkmake\.in\/view\//i.test(href) ||
      /drive|gdflix|filepress/i.test(href)
    ) {
      seen.add(href);
      secondary.push({ href, rawText: text });
    }
  }

  return [...primary, ...secondary];
}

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
        const epRegex = /\b(?:ep(?:isode)?|e)\s*0*(\d{1,3})\b/i;
        const epItems = items.filter((it) => epRegex.test(it.rawText));

        if (isSeries && epItems.length >= 2) {
          const grouped = new Map<string, QualityItem[]>();
          for (const it of items) {
            const m = it.rawText.match(epRegex);
            const epKey = m ? `Episode ${parseInt(m[1], 10)}` : "Complete Pack";
            if (!grouped.has(epKey)) grouped.set(epKey, []);
            grouped.get(epKey)!.push(it);
          }

          for (const [epTitle, epList] of grouped.entries()) {
            const formatted = epList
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
              title: epTitle,
              directLinks: [
                {
                  title: "Auto ⚡",
                  link: `auto|${refererForItems}|${packed}`,
                },
                ...formatted.map((x) => ({
                  title: x.label,
                  link: `${x.href}|${refererForItems}|${x.label}`,
                })),
              ],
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
