import { Info, Link, ProviderContext } from "../types";
import {
  cleanText,
  cleanTitle,
  extractFileSize,
  extractQualityLabel,
  getBaseUrl,
  getHeaders,
  isNexdriveUrl,
  qualitySortWeight,
  resolveUrl,
} from "./common";

interface RawDownloadEntry {
  heading: string;
  btnText: string;
  href: string;
  quality: string;
  size: string;
  isSingleEpisode: boolean;
  isBatch: boolean;
  partNumber: number | null;
  seasonNumber: number | null;
}

function parseDetailsFromTable(
  $: any,
  body: any,
): { cast: string[]; tags: string[]; rating: string; isSeriesHint: boolean } {
  const cast: string[] = [];
  const tags: string[] = [];
  let rating = "";
  let isSeriesHint = false;

  body.find("table.xp-info-table tr").each((_: number, tr: any) => {
    const cells = $(tr)
      .find("th, td")
      .map((__: number, c: any) => cleanText($(c).text()))
      .get();
    if (cells.length < 2) return;

    const label = cells[0].toLowerCase();
    const value = cells.slice(1).join(" ").trim();
    if (!value) return;

    if (label.includes("genre")) {
      value
        .split(/[,/|]/)
        .map((s: string) => cleanText(s))
        .filter(Boolean)
        .forEach((g: string) => {
          if (!tags.includes(g)) tags.push(g);
        });
    } else if (label.includes("language")) {
      value
        .split(/[,/|]/)
        .map((s: string) => cleanText(s))
        .filter(Boolean)
        .forEach((l: string) => {
          if (!tags.includes(l)) tags.push(l);
        });
    } else if (label.includes("year")) {
      const y = value.match(/\b(19|20)\d{2}\b/)?.[0];
      if (y && !tags.includes(y)) tags.push(y);
    } else if (label.includes("cast") || label.includes("star")) {
      value
        .split(",")
        .map((s: string) => cleanText(s))
        .filter(Boolean)
        .forEach((c: string) => {
          if (!cast.includes(c)) cast.push(c);
        });
    } else if (label.includes("rating") || label.includes("imdb")) {
      const r = value.match(/\b(\d(?:\.\d)?)\s*(?:\/\s*10)?\b/)?.[1];
      if (r) rating = r;
    } else if (label.includes("type") || label.includes("full name")) {
      if (/\b(series|season|episode)\b/i.test(value)) isSeriesHint = true;
    }
  });

  if (/\bseries details\b/i.test(body.find(".xp-section-heading").text())) {
    isSeriesHint = true;
  }

  return { cast, tags, rating, isSeriesHint };
}

function parseDetailsFromText(
  $: any,
  body: any,
): { cast: string[]; tags: string[]; rating: string } {
  const cast: string[] = [];
  const tags: string[] = [];
  let rating = "";

  body.find("p").each((_: number, el: any) => {
    const text = cleanText($(el).text());
    if (!/(Full Name|Language|Released Year|Cast)\s*:/i.test(text)) return;

    const castMatch = text.match(/Cast\s*:\s*(.+?)(?=\s+(?:Language|Released|Release|Quality|Size|Subtitle|Format|Genre|Storyline|$))/i);
    if (castMatch?.[1]) {
      castMatch[1]
        .split(",")
        .map((s) => cleanText(s))
        .filter(Boolean)
        .forEach((c) => {
          if (!cast.includes(c)) cast.push(c);
        });
    }

    const langMatch = text.match(/Language\s*:\s*(.+?)(?=\s+(?:Released|Release|Quality|Size|Subtitle|Format|Genre|Cast|$))/i);
    if (langMatch?.[1]) {
      langMatch[1]
        .split(/[,/|]/)
        .map((s) => cleanText(s))
        .filter(Boolean)
        .forEach((l) => {
          if (!tags.includes(l)) tags.push(l);
        });
    }

    const yearMatch = text.match(/Released\s*Year\s*:\s*((?:19|20)\d{2})/i);
    if (yearMatch?.[1] && !tags.includes(yearMatch[1])) {
      tags.push(yearMatch[1]);
    }

    const ratingMatch = text.match(/IMDb\s*Rating\s*:\s*(\d(?:\.\d)?)/i);
    if (ratingMatch?.[1] && !rating) {
      rating = ratingMatch[1];
    }
  });

  return { cast, tags, rating };
}

function extractSynopsis($: any, body: any): string {
  const plotBox = cleanText(body.find(".xp-plot-box").first().text());
  if (plotBox) return plotBox;

  // Old layout: heading containing "Storyline" or "PLOT" followed by a <p>
  let headingSynopsis = "";
  body.find("h2, h3, h4, h5").each((_: number, el: any) => {
    if (headingSynopsis) return;
    const txt = cleanText($(el).text());
    if (/storyline|plot|synopsis/i.test(txt)) {
      const nextP = $(el).nextAll("p").first();
      const pTxt = cleanText(nextP.text());
      if (pTxt && !/^✅|^Download\s+/i.test(pTxt)) {
        headingSynopsis = pTxt;
      }
    }
  });
  if (headingSynopsis) return headingSynopsis;

  // Fallback: first substantive <p> that isn't boilerplate SEO intro or footer
  let fallback = "";
  body.find("p").each((_: number, el: any) => {
    if (fallback) return;
    const cls = String($(el).attr("class") || "");
    if (/xp-intro|xp-site-banner|xp-footer-msg/i.test(cls)) return;
    const txt = cleanText($(el).text());
    if (!txt || txt.length < 25) return;
    if (
      /^✅|Winding Up|Thank You For Visiting|Best Website For Free|Full Name:/i.test(
        txt,
      )
    ) {
      return;
    }
    fallback = txt;
  });

  return fallback;
}

function extractHeadingBeforeAnchor($: any, anchorEl: any): string {
  const $a = $(anchorEl);
  const block = $a.closest("div.xp-download-wrap, div, p");
  const target = block.length ? block : $a;

  const heading = target
    .prevAll(".xp-download-title, h2, h3, h4, h5")
    .first();
  if (heading.length) {
    const hText = cleanText(heading.text());
    if (hText && !/storyline|screenshots|winding up|details/i.test(hText)) {
      return hText;
    }
  }

  // Fallback: check immediate previous sibling text if it holds quality info
  const prevP = target.prev("p, strong");
  const prevText = cleanText(prevP.text());
  if (
    prevText &&
    prevText.length < 160 &&
    !prevText.includes("Download Now") &&
    /\b(480p|720p|1080p|4K|S\d{1,2}|Season|Part|Episode)\b/i.test(prevText)
  ) {
    return prevText;
  }

  return "";
}

function parsePartNumber(text: string): number | null {
  const m = String(text || "").match(/\bPart\s*0*(\d{1,2})\b/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

function parseSeasonNumber(text: string): number | null {
  const m =
    String(text || "").match(/\bS0*(\d{1,2})(?!\d)/i) ||
    String(text || "").match(/\bSeason\s*0*(\d{1,2})\b/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
}

function formatEntryLabel(
  entry: RawDownloadEntry,
  index: number,
  isSeries: boolean,
): string {
  const parts: string[] = [];
  if (isSeries && entry.seasonNumber !== null && !entry.partNumber) {
    parts.push(`Season ${entry.seasonNumber}`);
  }
  if (entry.partNumber !== null) {
    parts.push(`Part ${String(entry.partNumber).padStart(2, "0")}`);
  }
  if (entry.quality) {
    parts.push(entry.quality);
  }
  if (entry.size) {
    parts.push(`[${entry.size}]`);
  }
  if (parts.length > 0) {
    return parts.join(" ");
  }
  const cleanBtn = cleanText(entry.btnText.replace(/⚡/g, ""));
  return entry.heading || cleanBtn || `Link ${index + 1}`;
}

export const getMeta = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  provider?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const { axios, cheerio, kvStore } = providerContext;
    const baseUrl = await getBaseUrl(providerContext);
    const pageUrl = resolveUrl(link, baseUrl);
    const preferredQuality = await kvStore
      ?.get<string>("preferredQuality")
      .catch(() => undefined);

    const res = await axios.get(pageUrl, {
      headers: getHeaders(providerContext, `${baseUrl}/`),
      signal,
      timeout: 15000,
    });
    const html = typeof res.data === "string" ? res.data : String(res.data || "");
    const $ = cheerio.load(html);

    const rawTitle =
      $("h1.single-post-title").first().text() ||
      $("h1.entry-title").first().text() ||
      $('meta[property="og:title"]').attr("content") ||
      "";
    const title = cleanTitle(rawTitle);

    const body = $(".single-entry-body, .entry-content").first();
    const synopsis = extractSynopsis($, body);

    const rawImage =
      $('meta[property="og:image"]').attr("content") ||
      body.find("img").first().attr("data-src") ||
      body.find("img").first().attr("src") ||
      "";
    const image = resolveUrl(rawImage, baseUrl);

    const imdbMatch = html.match(/imdb\.com\/title\/(tt\d+)/i);
    const imdbId = imdbMatch?.[1] || "";

    const tableMeta = parseDetailsFromTable($, body);
    const textMeta = parseDetailsFromText($, body);
    const cast = tableMeta.cast.length ? tableMeta.cast : textMeta.cast;
    const tags = Array.from(new Set([...tableMeta.tags, ...textMeta.tags]));
    const rating = tableMeta.rating || textMeta.rating;

    let anchors = body.find(
      "a.xp-download-btn, a.btn-download, a.post-download-btn",
    );
    if (!anchors.length) {
      anchors = body.find(
        'a[href*="nexdrive"], a[href*="hubcloud"], a[href*="vcloud"], a[href*="fastdl"], a[href*="vegadrive"]',
      );
    }

    const rawEntries: RawDownloadEntry[] = [];
    const seen = new Set<string>();

    anchors.each((_, el) => {
      const rawHref = $(el).attr("href")?.trim() || "";
      const href = resolveUrl(rawHref, baseUrl);
      if (
        !href ||
        !/^https?:\/\//i.test(href) ||
        href.includes("t.me/") ||
        href.includes("vglist") ||
        seen.has(href)
      ) {
        return;
      }
      seen.add(href);

      const heading = extractHeadingBeforeAnchor($, el);
      const btnText = cleanText($(el).text());
      const combined = `${heading} ${btnText}`;
      const quality = extractQualityLabel(combined);
      const size = extractFileSize(combined);
      const isSingleEpisode = /single\s*episode/i.test(combined);
      const isBatch = /\bbatch\b|\bzip\b/i.test(btnText);
      const partNumber = parsePartNumber(combined);
      const seasonNumber = parseSeasonNumber(heading) ?? parseSeasonNumber(btnText);

      rawEntries.push({
        heading,
        btnText,
        href,
        quality,
        size,
        isSingleEpisode,
        isBatch,
        partNumber,
        seasonNumber,
      });
    });

    const hasSingleEpisodeLinks = rawEntries.some(
      (e) => e.isSingleEpisode && isNexdriveUrl(e.href) && !e.isBatch,
    );
    const hasMultiParts =
      new Set(
        rawEntries
          .map((e) => e.partNumber)
          .filter((n): n is number => n !== null),
      ).size >= 2;
    const isSeries =
      tableMeta.isSeriesHint ||
      hasSingleEpisodeLinks ||
      hasMultiParts ||
      /\b(s\d{1,2}\s*e?\d{0,2}|season\s*\d+|web\s*series|complete\s*series)\b/i.test(
        title,
      );

    const linkList: Link[] = [];

    if (hasSingleEpisodeLinks) {
      // Dynamic series: omit directLinks and let episodes.ts load per-episode links
      const epEntries = rawEntries
        .filter((e) => e.isSingleEpisode && !e.isBatch && isNexdriveUrl(e.href))
        .sort((a, b) => {
          const sa = a.seasonNumber ?? 99;
          const sb = b.seasonNumber ?? 99;
          if (sa !== sb) return sa - sb;
          return (
            qualitySortWeight(a.quality, preferredQuality) -
            qualitySortWeight(b.quality, preferredQuality)
          );
        });

      epEntries.forEach((entry, idx) => {
        const label = formatEntryLabel(entry, idx, true);
        linkList.push({
          title: label,
          quality: entry.quality || "720p",
          episodesLink: entry.href,
        });
      });
    } else {
      const filtered = rawEntries.filter(
        (e) => !(e.isBatch && rawEntries.some((o) => !o.isBatch)),
      );
      const sorted = filtered.sort((a, b) => {
        if (a.partNumber !== null && b.partNumber !== null && a.partNumber !== b.partNumber) {
          return a.partNumber - b.partNumber;
        }
        return (
          qualitySortWeight(a.quality, preferredQuality) -
          qualitySortWeight(b.quality, preferredQuality)
        );
      });

      sorted.forEach((entry, idx) => {
        const label = formatEntryLabel(entry, idx, isSeries);
        const btnLabel =
          entry.size && entry.quality
            ? `${entry.quality} [${entry.size}]`
            : entry.quality || label;
        linkList.push({
          title: label,
          quality: entry.quality || "720p",
          directLinks: [
            {
              title: btnLabel,
              link: entry.href,
              type: isSeries ? "series" : "movie",
            },
          ],
        });
      });
    }

    return {
      title,
      synopsis,
      image,
      imdbId,
      type: isSeries ? "series" : "movie",
      ...(cast.length ? { cast } : {}),
      ...(tags.length ? { tags } : {}),
      ...(rating ? { rating } : {}),
      webUrl: pageUrl,
      linkList,
    };
  } catch (err: any) {
    console.error("XPrimeHub getMeta error:", err?.message || err);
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
