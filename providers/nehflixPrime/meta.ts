import { Info, Link, ProviderContext } from "../types";
import { netMirrorGetMeta } from "../netMirrorCommon";
import {
  getNehflixPrimeConfig,
  getPvBackdropUrl,
  getPvPosterUrl,
  parseLinkPayload,
} from "./api";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios, kvStore } = providerContext;
  const parts = link.split("|");
  const id = parts[0] || "";
  const linkTitle = parts[2] ? decodeURIComponent(parts[2]) : "";
  const linkImage = parts[3] ? decodeURIComponent(parts[3]) : "";

  const fallbackMeta: Info = {
    title: linkTitle || "Unknown",
    synopsis: "",
    image: linkImage || getPvPosterUrl(id),
    poster: getPvBackdropUrl(id),
    imdbId: "",
    type: "movie",
    linkList: [
      {
        title: linkTitle || "Movie",
        directLinks: [
          {
            title: linkTitle || "Movie",
            link: `${id}|pv|${encodeURIComponent(linkTitle || "")}`,
            type: "movie",
          },
        ],
      },
    ],
  };

  if (!id) return fallbackMeta;

  try {
    const { baseUrl, headers } = await getNehflixPrimeConfig(providerContext);
    const t = Math.floor(Date.now() / 1000);
    const res = await axios.get(`${baseUrl}/pv/post.php?id=${id}&t=${t}`, {
      headers,
      timeout: 10000,
    });
    const data = res.data;

    if (data && data.status !== "n" && data.title) {
      const title = String(data.title || linkTitle || "");
      const synopsis = String(data.desc || "");
      const tags: string[] = [];
      if (data.year) tags.push(String(data.year));
      if (typeof data.genre === "string") {
        data.genre.split(",").forEach((g: string) => {
          const trimmed = g.trim();
          if (trimmed) tags.push(trimmed);
        });
      }
      const cast =
        typeof data.cast === "string"
          ? data.cast
              .split(",")
              .map((c: string) => c.trim())
              .filter(Boolean)
          : [];

      const linkList: Link[] = [];
      let type: "movie" | "series" = "movie";

      if (Array.isArray(data.season) && data.season.length > 0) {
        type = "series";
        for (const s of data.season) {
          const sId = s?.id;
          if (!sId) continue;
          const sLabel = s.s ? `Season ${s.s}` : `Season ${linkList.length + 1}`;
          linkList.push({
            title: sLabel,
            episodesLink: `${sId}|pv|${encodeURIComponent(title)}`,
          });
        }
      } else if (
        Array.isArray(data.episodes) &&
        data.episodes.length > 0 &&
        data.episodes[0]
      ) {
        type = "series";
        linkList.push({
          title: "Season 1",
          directLinks: data.episodes
            .filter((ep: any) => ep && ep.id)
            .map((ep: any, idx: number) => ({
              title: ep.t ? `E${ep.ep || idx + 1} - ${ep.t}` : `Episode ${idx + 1}`,
              link: `${ep.id}|pv|${encodeURIComponent(title)}`,
              type: "series" as const,
            })),
        });
      } else {
        type = "movie";
        linkList.push({
          title: title || "Movie",
          directLinks: [
            {
              title: title || "Movie",
              link: `${id}|pv|${encodeURIComponent(title)}`,
              type: "movie",
            },
          ],
        });
      }

      return {
        title,
        synopsis,
        image: linkImage || getPvPosterUrl(id),
        poster: getPvBackdropUrl(id),
        imdbId: "",
        type,
        tags,
        cast,
        linkList,
      };
    }

    const allowFallback =
      (await kvStore?.get<boolean>("fallbackToNetMirror")) ?? true;
    if (allowFallback) {
      const nmMeta = await netMirrorGetMeta({
        link: `${id}|pv|${encodeURIComponent(linkTitle)}`,
        prefix: "pv",
        providerContext,
      });
      if (nmMeta && nmMeta.title) {
        return {
          ...nmMeta,
          title:
            nmMeta.title !== "Unknown Title"
              ? nmMeta.title
              : linkTitle || nmMeta.title,
          image: linkImage || nmMeta.image,
        };
      }
    }
  } catch (err) {
    console.error("nehflixPrime getMeta error:", err);
  }

  return fallbackMeta;
};
