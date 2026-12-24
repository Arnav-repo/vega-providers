import { Info, Link, ProviderContext } from "../types";

const BASE_URL = "https://hicine.one";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: BASE_URL + "/",
};

function extractTitleId(link: string): string {
  const clean = String(link || "").trim();
  if (clean.includes("/title/")) {
    return clean.split("/title/").pop()?.split(/[?#]/)[0] || clean;
  }
  return clean;
}

function normalizeQuality(quality?: string | null): string | undefined {
  if (!quality) return undefined;
  const match = String(quality).match(/\b(2160|1080|720|480|360)p?\b/i);
  return match ? match[1] : undefined;
}

export const getMeta = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
  signal?: AbortSignal;
}): Promise<Info> {
  try {
    const { axios } = providerContext;
    const id = extractTitleId(link);
    const url = `${BASE_URL}/hapi/t?c=${encodeURIComponent(id)}`;
    const res = await axios.get(url, { headers, signal });
    const data = res.data || {};
    const meta = data.meta || {};

    const title = (data.title || meta.name || "").trim();
    const synopsis = (meta.description || data.plot || "").trim();
    const image = meta.background || meta.poster || "";
    const poster = meta.poster || "";
    const logo = meta.logo || "";
    const imdbId = data.imdb || "";
    const isSeries = data.kind === "series" || data.kind === "tv";
    const type = isSeries ? "series" : "movie";

    const linkList: Link[] = [];
    const groups = Array.isArray(data.groups) ? data.groups : [];

    for (const group of groups) {
      if (!group?.k) continue;
      const quality = normalizeQuality(group.quality);

      if (isSeries) {
        const label =
          group.head ||
          (group.season
            ? `Season ${group.season}${group.quality ? ` (${group.quality})` : ""}`
            : `Episodes${group.quality ? ` (${group.quality})` : ""}`);

        linkList.push({
          title: label,
          quality,
          episodesLink: group.k,
        });
      } else {
        const label =
          group.head ||
          `${title}${group.quality ? ` (${group.quality})` : ""}${group.size ? ` [${group.size}]` : ""}`;

        linkList.push({
          title: label,
          quality,
          directLinks: [
            {
              title: label,
              link: `group:${group.k}`,
              type: "movie",
            },
          ],
        });
      }
    }

    return {
      title,
      synopsis,
      image,
      poster: poster || undefined,
      logo: logo || undefined,
      imdbId,
      type,
      tags: Array.isArray(meta.genres) ? meta.genres : undefined,
      cast: Array.isArray(meta.cast) ? meta.cast : undefined,
      rating: meta.rating ? String(meta.rating) : undefined,
      linkList,
    };
  } catch (err: any) {
    console.error("Hicine getMeta error:", err?.message || err);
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
