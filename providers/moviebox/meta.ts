import { Info, Link, ProviderContext } from "../types";
import { movieboxRequest } from "./movieboxApi";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const subjectId = link.replace(/^moviebox_/, "").trim();
    const [detailResp, seasonResp] = await Promise.all([
      movieboxRequest(providerContext, "GET", "/wefeed-mobile-bff/subject-api/get", {
        subjectId,
      }),
      movieboxRequest(
        providerContext,
        "GET",
        "/wefeed-mobile-bff/subject-api/season-info/v2",
        { subjectId }
      ),
    ]);

    const rawData = detailResp?.data || {};
    const subject = rawData.subject || rawData;
    const title = String(subject.title || subject.name || "Unknown").trim();
    const image =
      subject.cover?.url ||
      subject.poster?.url ||
      (typeof subject.cover === "string" ? subject.cover : "") ||
      "";
    const synopsis = subject.description || "";
    const subjectType = Number(subject.subjectType ?? 1);
    const seasons: any[] = Array.isArray(seasonResp?.data?.seasons)
      ? seasonResp.data.seasons.filter(
          (s: any) => Number(s.se ?? 0) > 0 && Number(s.maxEp ?? 0) > 0
        )
      : [];

    const isTv = subjectType === 2 || seasons.length > 0;
    const linkList: Link[] = [];

    if (isTv && seasons.length > 0) {
      for (const s of seasons) {
        const seNum = Number(s.se ?? s.season ?? 1);
        const maxEp = Math.max(1, Number(s.maxEp ?? s.episodeCount ?? 1));
        const directLinks = [];
        for (let ep = 1; ep <= maxEp; ep++) {
          directLinks.push({
            title: `Episode ${ep}`,
            link: JSON.stringify({ subjectId, se: seNum, ep, isMovie: false }),
            type: "series" as const,
          });
        }
        linkList.push({
          title: `Season ${seNum}`,
          directLinks,
        });
      }
    } else if (isTv) {
      linkList.push({
        title: "Season 1",
        directLinks: [
          {
            title: "Episode 1",
            link: JSON.stringify({ subjectId, se: 1, ep: 1, isMovie: false }),
            type: "series",
          },
        ],
      });
    } else {
      linkList.push({
        title: "Movie",
        directLinks: [
          {
            title,
            link: JSON.stringify({ subjectId, se: 0, ep: 0, isMovie: true }),
            type: "movie",
          },
        ],
      });
    }

    const tags =
      typeof subject.genre === "string"
        ? subject.genre
            .split(",")
            .map((g: string) => g.trim())
            .filter(Boolean)
        : Array.isArray(subject.genre)
          ? subject.genre
          : [];

    const stars: any[] = Array.isArray(rawData.stars) ? rawData.stars : [];
    const cast = stars
      .slice(0, 10)
      .map((s: any) => s?.name)
      .filter(Boolean);

    return {
      title,
      synopsis,
      image,
      poster: image,
      imdbId: "",
      type: isTv ? "series" : "movie",
      rating: subject.imdbRatingValue
        ? String(subject.imdbRatingValue)
        : undefined,
      tags,
      cast,
      linkList,
    };
  } catch (err) {
    console.error("MovieBox getMeta error:", err);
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
