import { Post, ProviderContext } from "../types";
import {
  KV_KEYS,
  PAGE_SIZE,
  StremioCatalogDef,
  StremioMeta,
  catalogHasRequiredExtraWithoutValue,
  catalogMatchesGenre,
  catalogSupportsExtra,
  encodeItemLink,
  fetchCatalogMetas,
  fetchManifest,
  metaToPostImage,
  resolveGenreOption,
} from "./common";

function toPost(meta: StremioMeta): Post {
  const rating =
    meta.imdbRating !== undefined && meta.imdbRating !== null
      ? String(meta.imdbRating)
      : undefined;
  const tag =
    meta.releaseInfo && String(meta.releaseInfo).trim()
      ? String(meta.releaseInfo).trim()
      : undefined;

  return {
    title: String(meta.name || meta.id || "Untitled").trim(),
    link: encodeItemLink({
      type: meta.type || "movie",
      id: meta.id,
      title: meta.name,
      image: meta.poster || undefined,
      background: meta.background || undefined,
      logo: meta.logo || undefined,
      description: meta.description || undefined,
      releaseInfo: meta.releaseInfo || undefined,
      imdbRating: rating,
    }),
    image: metaToPostImage(meta),
    ...(tag ? { tag } : {}),
  };
}

function dedupePosts(metas: StremioMeta[]): Post[] {
  const seen = new Set<string>();
  const posts: Post[] = [];
  for (const meta of metas) {
    if (!meta || !meta.id) continue;
    const key = `${meta.type || "movie"}::${meta.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    posts.push(toPost(meta));
  }
  return posts;
}

function isLiveTvCatalog(cat: StremioCatalogDef): boolean {
  const t = (cat.type || "").toLowerCase();
  if (t === "tv" || t === "channel" || t === "channels" || t === "radio") {
    return true;
  }
  return /\b(?:live\s*tv|iptv|channels?|sports?|radio)\b/i.test(
    `${cat.id} ${cat.name}`,
  );
}

function isAnimeCatalog(cat: StremioCatalogDef): boolean {
  const t = (cat.type || "").toLowerCase();
  if (t === "anime") return true;
  return /\banime\b/i.test(`${cat.id} ${cat.name}`);
}

function selectCatalogsForFilter(
  catalogs: StremioCatalogDef[],
  filter: string,
  hideLiveTv: boolean,
  maxCatalogs: number,
): { selected: StremioCatalogDef[]; genre?: string } {
  const cleanFilter = (filter || "smart:all").trim();

  // Direct catalog filter: "catalog:<type>:<id>"
  if (cleanFilter.indexOf("catalog:") === 0) {
    const rest = cleanFilter.slice("catalog:".length);
    const sep = rest.indexOf(":");
    if (sep > 0) {
      const catType = rest.slice(0, sep);
      const catId = rest.slice(sep + 1);
      const exact = catalogs.find((c) => c.type === catType && c.id === catId);
      if (exact) return { selected: [exact] };
      return {
        selected: [{ type: catType, id: catId, name: catId }],
      };
    }
  }

  // Genre filter: "genre:<name>"
  if (cleanFilter.indexOf("genre:") === 0) {
    const genre = cleanFilter.slice("genre:".length).trim();
    const browsable = catalogs.filter(
      (c) =>
        !catalogHasRequiredExtraWithoutValue(c, ["genre"]) &&
        catalogMatchesGenre(c, genre),
    );
    const filtered = hideLiveTv
      ? browsable.filter((c) => !isLiveTvCatalog(c))
      : browsable;
    return {
      selected: filtered.slice(0, maxCatalogs),
      genre,
    };
  }

  // Browsable catalogs (must not require search or unprovided extras)
  const browsable = catalogs.filter(
    (c) => !catalogHasRequiredExtraWithoutValue(c, []),
  );

  let pool: StremioCatalogDef[] = [];
  switch (cleanFilter) {
    case "smart:movie":
      pool = browsable.filter((c) => (c.type || "").toLowerCase() === "movie");
      break;
    case "smart:series":
      pool = browsable.filter((c) => {
        const t = (c.type || "").toLowerCase();
        return t === "series" || t === "tvseries" || t === "show";
      });
      break;
    case "smart:anime":
      pool = browsable.filter(isAnimeCatalog);
      break;
    case "smart:tv":
      pool = browsable.filter(isLiveTvCatalog);
      break;
    case "smart:other":
      pool = browsable.filter((c) => {
        const t = (c.type || "").toLowerCase();
        return (
          t !== "movie" &&
          t !== "series" &&
          t !== "tvseries" &&
          t !== "show" &&
          !isAnimeCatalog(c) &&
          !isLiveTvCatalog(c)
        );
      });
      break;
    case "smart:all":
    default:
      pool = hideLiveTv
        ? browsable.filter((c) => !isLiveTvCatalog(c))
        : browsable;
      break;
  }

  // Prefer catalogs with movie/series first inside smart:all for a balanced home screen
  if (cleanFilter === "smart:all" && pool.length > maxCatalogs) {
    const movies = pool.filter((c) => (c.type || "").toLowerCase() === "movie");
    const series = pool.filter((c) => (c.type || "").toLowerCase() === "series");
    const others = pool.filter((c) => {
      const t = (c.type || "").toLowerCase();
      return t !== "movie" && t !== "series";
    });
    const interleaved: StremioCatalogDef[] = [];
    const maxLen = Math.max(movies.length, series.length, others.length);
    for (let i = 0; i < maxLen && interleaved.length < maxCatalogs; i++) {
      if (movies[i]) interleaved.push(movies[i]);
      if (series[i] && interleaved.length < maxCatalogs) {
        interleaved.push(series[i]);
      }
      if (others[i] && interleaved.length < maxCatalogs) {
        interleaved.push(others[i]);
      }
    }
    return { selected: interleaved };
  }

  return { selected: pool.slice(0, maxCatalogs) };
}

async function readFeedSettings(providerContext: ProviderContext): Promise<{
  hideLiveTv: boolean;
  maxCatalogs: number;
}> {
  let hideLiveTv = false;
  let maxCatalogs = 3;
  try {
    const storedHide = await providerContext.kvStore?.get<boolean>(
      KV_KEYS.hideLiveTv,
    );
    if (typeof storedHide === "boolean") hideLiveTv = storedHide;
    const storedMax = await providerContext.kvStore?.get<number>(
      KV_KEYS.maxCatalogsPerFeed,
    );
    if (typeof storedMax === "number" && Number.isFinite(storedMax)) {
      maxCatalogs = Math.min(8, Math.max(1, Math.floor(storedMax)));
    }
  } catch {
    // Use defaults
  }
  return { hideLiveTv, maxCatalogs };
}

export const getPosts = async function ({
  filter,
  page = 1,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * PAGE_SIZE;

  const { baseUrl, manifest } = await fetchManifest(providerContext, signal);
  const catalogs = Array.isArray(manifest.catalogs) ? manifest.catalogs : [];
  if (catalogs.length === 0) {
    return [];
  }

  const { hideLiveTv, maxCatalogs } = await readFeedSettings(providerContext);
  const { selected, genre } = selectCatalogsForFilter(
    catalogs,
    filter,
    hideLiveTv,
    maxCatalogs,
  );

  if (selected.length === 0) {
    return [];
  }

  const settled = await Promise.allSettled(
    selected.map(async (cat) => {
      const supportsSkip = catalogSupportsExtra(cat, "skip");
      const genreValue = genre ? resolveGenreOption(cat, genre) : undefined;

      // For catalogs that support `skip`, pass `skip` on page > 1.
      // For oversized catalogs without `skip` (e.g. huge Live TV playlists), fetch page 1 from cache and slice.
      const metas = await fetchCatalogMetas(
        baseUrl,
        cat,
        {
          genre: genreValue,
          skip: supportsSkip ? skip : 0,
        },
        providerContext,
        signal,
      );

      if (!supportsSkip || metas.length > PAGE_SIZE * 2) {
        return metas.slice(skip, skip + PAGE_SIZE);
      }
      return metas.slice(0, PAGE_SIZE * 2);
    }),
  );

  const collected: StremioMeta[] = [];
  let firstError: unknown;
  let successCount = 0;

  for (const res of settled) {
    if (res.status === "fulfilled") {
      successCount += 1;
      collected.push(...res.value);
    } else if (firstError === undefined) {
      firstError = res.reason;
    }
  }

  if (successCount === 0 && firstError !== undefined) {
    throw firstError instanceof Error
      ? firstError
      : new Error("Failed to load CNCVerse catalog.");
  }

  return dedupePosts(collected);
};

export const getSearchPosts = async function ({
  searchQuery,
  page = 1,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const query = (searchQuery || "").trim();
  if (!query) return [];

  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * PAGE_SIZE;

  const { baseUrl, manifest } = await fetchManifest(providerContext, signal);
  const catalogs = Array.isArray(manifest.catalogs) ? manifest.catalogs : [];

  const searchable = catalogs
    .filter(
      (c) =>
        catalogSupportsExtra(c, "search") &&
        !catalogHasRequiredExtraWithoutValue(c, ["search"]),
    )
    .slice(0, 6);

  if (searchable.length === 0) {
    return [];
  }

  const settled = await Promise.allSettled(
    searchable.map(async (cat) => {
      const supportsSkip = catalogSupportsExtra(cat, "skip");
      if (safePage > 1 && !supportsSkip) {
        return [] as StremioMeta[];
      }
      return fetchCatalogMetas(
        baseUrl,
        cat,
        {
          search: query,
          skip: supportsSkip ? skip : 0,
        },
        providerContext,
        signal,
      );
    }),
  );

  const collected: StremioMeta[] = [];
  let firstError: unknown;
  let successCount = 0;

  for (const res of settled) {
    if (res.status === "fulfilled") {
      successCount += 1;
      collected.push(...res.value);
    } else if (firstError === undefined) {
      firstError = res.reason;
    }
  }

  if (successCount === 0 && firstError !== undefined) {
    throw firstError instanceof Error
      ? firstError
      : new Error("CNCVerse search failed.");
  }

  return dedupePosts(collected);
};
