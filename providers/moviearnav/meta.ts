import { Info, Link, ProviderContext } from "../types";
import { mobileRequest } from "./api";

function extractSubjectId(link: string): string {
  const clean = String(link || "").trim();
  if (clean.includes("subjectId=")) {
    const m = clean.match(/subjectId=([^&]+)/);
    if (m) return m[1];
  }
  if (clean.startsWith("http")) {
    const parts = clean.split("/").filter(Boolean);
    return parts[parts.length - 1] || clean;
  }
  return clean;
}

export const getMeta = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  provider?: string;
  providerContext: ProviderContext;
  signal?: AbortSignal;
}): Promise<Info> {
  try {
    const subjectId = extractSubjectId(link);
    const res = await mobileRequest(
      providerContext,
      "GET",
      `/wefeed-mobile-bff/subject-api/get?subjectId=${encodeURIComponent(subjectId)}`,
      undefined,
      signal
    );

    const data = res?.data || {};
    const title = String(data.title || "").trim();
    const synopsis = String(data.description || "").trim();
    const image = data.cover?.url || "";
    const detailPath = data.detailPath || "";
    const isSeries = Number(data.subjectType) === 2;
    const type = isSeries ? "series" : "movie";

    const tags = data.genre
      ? String(data.genre)
          .split(",")
          .map((g) => g.trim())
          .filter(Boolean)
      : undefined;

    const cast = Array.isArray(data.staffList)
      ? data.staffList
          .map((s: any) => s?.name)
          .filter(Boolean)
          .slice(0, 15)
      : undefined;

    const rating =
      data.imdbRatingValue && Number(data.imdbRatingValue) > 0
        ? String(data.imdbRatingValue)
        : undefined;

    const linkList: Link[] = [];

    if (isSeries) {
      const seasonRes = await mobileRequest(
        providerContext,
        "GET",
        `/wefeed-mobile-bff/subject-api/season-info?subjectId=${encodeURIComponent(subjectId)}`,
        undefined,
        signal
      );
      const seasons = Array.isArray(seasonRes?.data?.seasons)
        ? seasonRes.data.seasons
        : [];

      for (const s of seasons) {
        const se = Number(s?.se || 1);
        const maxEp = Number(s?.maxEp || 0);
        if (maxEp <= 0) continue;

        linkList.push({
          title: `Season ${se}`,
          episodesLink: JSON.stringify({
            subjectId,
            se,
            maxEp,
            detailPath,
          }),
        });
      }
    } else {
      const detectors = Array.isArray(data.resourceDetectors)
        ? data.resourceDetectors
        : [];

      const directLinks: NonNullable<Link["directLinks"]> = [
        {
          title: title || "Play Movie",
          link: JSON.stringify({
            subjectId,
            se: 0,
            ep: 0,
            detailPath,
          }),
          type: "movie",
        },
      ];

      for (const det of detectors) {
        if (det?.resourceId && det?.name) {
          directLinks.push({
            title: `${title || "Movie"} (${det.name})`,
            link: JSON.stringify({
              subjectId,
              se: 0,
              ep: 0,
              detailPath,
              resourceId: String(det.resourceId),
            }),
            type: "movie",
          });
        }
      }

      linkList.push({
        title: "Play Movie",
        directLinks,
      });
    }

    return {
      title,
      synopsis,
      image,
      poster: image || undefined,
      imdbId: "",
      type,
      tags,
      cast,
      rating,
      linkList,
    };
  } catch (err: any) {
    console.error("MovieBox getMeta error:", err?.message || err);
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
