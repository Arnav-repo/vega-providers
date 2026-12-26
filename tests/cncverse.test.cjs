const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const distDir = path.join(__dirname, "..", "dist", "cncverse");
const catalogMod = require(path.join(distDir, "catalog.js"));
const postsMod = require(path.join(distDir, "posts.js"));
const metaMod = require(path.join(distDir, "meta.js"));
const streamMod = require(path.join(distDir, "stream.js"));
const settingsMod = require(path.join(distDir, "settings.js"));

const DOMAINS_URL =
  "https://raw.githubusercontent.com/Arnav-repo/vega-providers/refs/heads/main/domains.json";
const TEST_BASE = "https://cncverse.dpdns.org/u/testprofile123";

function createMockContext(routeHandler, initialKv = {}) {
  const store = new Map(Object.entries(initialKv));
  const requestedUrls = [];

  const kvStore = {
    get: async (k) => (store.has(k) ? store.get(k) : undefined),
    set: async (k, v) => {
      store.set(k, v);
    },
    delete: async (k) => store.delete(k),
    keys: async () => Array.from(store.keys()),
    clear: async () => {
      store.clear();
    },
  };

  const axios = {
    get: async (url, config) => {
      requestedUrls.push({ url, config });
      return routeHandler(url, config);
    },
  };

  return {
    providerContext: {
      axios,
      cheerio: null,
      commonHeaders: { "User-Agent": "VegaTest/1.0" },
      kvStore,
      openWebView: async () => {
        throw new Error("openWebView not supported in unit test");
      },
    },
    requestedUrls,
    store,
  };
}

const sampleManifest = {
  id: "org.cncverse.bridge",
  version: "2.0.0",
  name: "CNCVerse Bridge",
  catalogs: [
    {
      type: "movie",
      id: "cnc_StreamPlay_movie",
      name: "StreamPlay Movies",
      extra: [
        { name: "skip" },
        { name: "search" },
        { name: "genre", options: ["Action", "Comedy", "Drama"] },
      ],
    },
    {
      type: "series",
      id: "cnc_MovieBox_series",
      name: "MovieBox Series",
      extra: [{ name: "skip" }, { name: "search" }],
    },
    {
      type: "anime",
      id: "cnc_AniWorld_anime",
      name: "AniWorld",
      extra: [{ name: "skip" }, { name: "search" }],
    },
    {
      type: "tv",
      id: "cnc_JioTV_tv",
      name: "JioTV Live",
      extra: [],
    },
    {
      type: "other",
      id: "cnc_Search_other",
      name: "Global Search",
      extra: [{ name: "search", isRequired: true }],
    },
    {
      type: "other",
      id: "cnc_Extras_other",
      name: "Documentaries",
      extra: [],
    },
  ],
};

function makeStandardRouter(overrides = {}) {
  return async (url) => {
    if (overrides[url]) return overrides[url]();
    if (url === DOMAINS_URL) {
      return {
        data: {
          cncverse: `${TEST_BASE}/manifest.json`,
        },
      };
    }
    if (url === `${TEST_BASE}/manifest.json`) {
      return { data: sampleManifest };
    }
    if (url === `${TEST_BASE}/catalog/movie/cnc_StreamPlay_movie.json`) {
      return {
        data: {
          metas: [
            {
              id: "tt1234567",
              type: "movie",
              name: "Inception",
              poster: "https://img.example.com/inception.jpg",
              releaseInfo: "2010",
              imdbRating: "8.8",
            },
            {
              id: "cnc:dupItem",
              type: "movie",
              name: "No Poster Movie",
              poster: "",
            },
          ],
        },
      };
    }
    if (url === `${TEST_BASE}/catalog/series/cnc_MovieBox_series.json`) {
      return {
        data: {
          metas: [
            {
              id: "cnc:series1",
              type: "series",
              name: "Dark",
              poster: "https://img.example.com/dark.jpg",
            },
          ],
        },
      };
    }
    if (url === `${TEST_BASE}/catalog/anime/cnc_AniWorld_anime.json`) {
      return {
        data: {
          metas: [
            {
              id: "cnc:anime1",
              type: "anime",
              name: "Frieren",
              poster: "https://img.example.com/frieren.jpg",
            },
          ],
        },
      };
    }
    if (url === `${TEST_BASE}/catalog/tv/cnc_JioTV_tv.json`) {
      return {
        data: {
          metas: Array.from({ length: 45 }, (_, idx) => ({
            id: `cnc:tv${idx + 1}`,
            type: "tv",
            name: `Channel ${idx + 1}`,
            poster: `https://img.example.com/ch${idx + 1}.png`,
          })),
        },
      };
    }
    if (url === `${TEST_BASE}/catalog/other/cnc_Extras_other.json`) {
      return {
        data: {
          metas: [
            {
              id: "cnc:doc1",
              type: "other",
              name: "Planet Earth",
              poster: "https://img.example.com/earth.jpg",
            },
          ],
        },
      };
    }
    throw new Error(`Unexpected URL in mock router: ${url}`);
  };
}

test("catalog.ts exports non-empty catalog and genres arrays", () => {
  assert.ok(Array.isArray(catalogMod.catalog));
  assert.ok(catalogMod.catalog.length >= 5);
  assert.ok(Array.isArray(catalogMod.genres));
  assert.ok(catalogMod.genres.length >= 10);
});

test("resolves addon URL from domains.json and fails clearly on placeholder", async () => {
  await settingsMod.onSettingsAction({
    key: "refresh",
    providerContext: createMockContext(async () => ({})).providerContext,
  });

  const placeholderCtx = createMockContext(async (url) => {
    if (url === DOMAINS_URL) {
      return {
        data: {
          cncverse:
            "https://cncverse.dpdns.org/u/REPLACE_WITH_YOUR_PROFILE_ID/manifest.json",
        },
      };
    }
    throw new Error(`Unexpected ${url}`);
  });

  await assert.rejects(
    () =>
      postsMod.getPosts({
        filter: "smart:movie",
        page: 1,
        providerContext: placeholderCtx.providerContext,
      }),
    /not configured yet/i,
  );
});

test("settings manifestUrlOverride accepts stremio:// URLs and overrides domains.json", async () => {
  const overrideBase = "https://custom.cnc.example/u/owner99";
  const { providerContext, requestedUrls } = createMockContext(
    async (url) => {
      if (url === `${overrideBase}/manifest.json`) {
        return { data: sampleManifest };
      }
      if (url === `${overrideBase}/catalog/movie/cnc_StreamPlay_movie.json`) {
        return {
          data: {
            metas: [
              {
                id: "tt7654321",
                type: "movie",
                name: "Override Movie",
                poster: "https://img.example.com/override.jpg",
              },
            ],
          },
        };
      }
      throw new Error(`Should not hit ${url}`);
    },
    {
      manifestUrlOverride: "stremio://custom.cnc.example/u/owner99/manifest.json",
    },
  );

  const posts = await postsMod.getPosts({
    filter: "smart:movie",
    page: 1,
    providerContext,
  });

  assert.equal(posts.length, 1);
  assert.equal(posts[0].title, "Override Movie");
  assert.ok(!requestedUrls.some((r) => r.url === DOMAINS_URL));
});

test("getPosts handles smart feeds, deduplication, fallback poster, genres, and pagination", async () => {
  const { providerContext } = createMockContext(
    makeStandardRouter({
      [`${TEST_BASE}/catalog/movie/cnc_StreamPlay_movie/genre=Action.json`]:
        async () => ({
          data: {
            metas: [
              {
                id: "tt0001",
                type: "movie",
                name: "Mad Max",
                poster: "https://img.example.com/madmax.jpg",
              },
            ],
          },
        }),
      [`${TEST_BASE}/catalog/movie/cnc_StreamPlay_movie/skip=20.json`]:
        async () => ({
          data: {
            metas: [
              {
                id: "tt0021",
                type: "movie",
                name: "Page Two Movie",
                poster: "https://img.example.com/p2.jpg",
              },
            ],
          },
        }),
    }),
  );

  // Clear any leftover memory cache between tests
  await settingsMod.onSettingsAction({ key: "refresh", providerContext });

  const movies = await postsMod.getPosts({
    filter: "smart:movie",
    page: 1,
    providerContext,
  });
  assert.equal(movies.length, 2);
  assert.equal(movies[0].title, "Inception");
  assert.equal(movies[0].tag, "2010");
  assert.ok(movies[1].image.startsWith("https://"));

  const genrePosts = await postsMod.getPosts({
    filter: "genre:action",
    page: 1,
    providerContext,
  });
  assert.equal(genrePosts.length, 1);
  assert.equal(genrePosts[0].title, "Mad Max");

  const page2Movies = await postsMod.getPosts({
    filter: "smart:movie",
    page: 2,
    providerContext,
  });
  assert.equal(page2Movies.length, 1);
  assert.equal(page2Movies[0].title, "Page Two Movie");

  // Large Live TV catalog without skip should slice into pages of 20
  const tvPage1 = await postsMod.getPosts({
    filter: "smart:tv",
    page: 1,
    providerContext,
  });
  const tvPage2 = await postsMod.getPosts({
    filter: "smart:tv",
    page: 2,
    providerContext,
  });
  const tvPage3 = await postsMod.getPosts({
    filter: "smart:tv",
    page: 3,
    providerContext,
  });
  assert.equal(tvPage1.length, 20);
  assert.equal(tvPage2.length, 20);
  assert.equal(tvPage3.length, 5);
  assert.equal(tvPage1[0].title, "Channel 1");
  assert.equal(tvPage2[0].title, "Channel 21");

  const featured = await postsMod.getPosts({
    filter: "smart:all",
    page: 1,
    providerContext,
  });
  assert.ok(featured.some((p) => p.title === "Inception"));
  assert.ok(featured.some((p) => p.title === "Dark"));
  assert.ok(featured.some((p) => p.title === "Frieren"));
});

test("getPosts respects hideLiveTv and partial catalog errors", async () => {
  const { providerContext } = createMockContext(
    makeStandardRouter({
      [`${TEST_BASE}/catalog/series/cnc_MovieBox_series.json`]: async () => {
        throw new Error("Upstream timeout");
      },
    }),
    {
      hideLiveTv: true,
      maxCatalogsPerFeed: 3,
    },
  );
  await settingsMod.onSettingsAction({ key: "refresh", providerContext });

  const posts = await postsMod.getPosts({
    filter: "smart:all",
    page: 1,
    providerContext,
  });
  assert.ok(posts.length >= 1);
  assert.ok(!posts.some((p) => p.title.startsWith("Channel ")));
});

test("getSearchPosts queries searchable catalogs including type=other and deduplicates", async () => {
  const { providerContext } = createMockContext(
    makeStandardRouter({
      [`${TEST_BASE}/catalog/movie/cnc_StreamPlay_movie/search=Dune.json`]:
        async () => ({
          data: {
            metas: [
              {
                id: "tt1160419",
                type: "movie",
                name: "Dune",
                poster: "https://img.example.com/dune.jpg",
              },
            ],
          },
        }),
      [`${TEST_BASE}/catalog/other/cnc_Search_other/search=Dune.json`]:
        async () => ({
          data: {
            metas: [
              {
                id: "tt1160419",
                type: "movie",
                name: "Dune",
                poster: "https://img.example.com/dune.jpg",
              },
              {
                id: "tt15239678",
                type: "movie",
                name: "Dune: Part Two",
                poster: "https://img.example.com/dune2.jpg",
              },
            ],
          },
        }),
      [`${TEST_BASE}/catalog/series/cnc_MovieBox_series/search=Dune.json`]:
        async () => ({ data: { metas: [] } }),
      [`${TEST_BASE}/catalog/anime/cnc_AniWorld_anime/search=Dune.json`]:
        async () => ({ data: { metas: [] } }),
    }),
  );
  await settingsMod.onSettingsAction({ key: "refresh", providerContext });

  const empty = await postsMod.getSearchPosts({
    searchQuery: "   ",
    page: 1,
    providerContext,
  });
  assert.deepEqual(empty, []);

  const results = await postsMod.getSearchPosts({
    searchQuery: "Dune",
    page: 1,
    providerContext,
  });
  assert.equal(results.length, 2);
  assert.equal(results[0].title, "Dune");
  assert.equal(results[1].title, "Dune: Part Two");
});

test("getMeta handles series seasons, movies with imdbId, and Live TV 404 fallback", async () => {
  const { providerContext } = createMockContext(
    makeStandardRouter({
      [`${TEST_BASE}/meta/series/cnc%3Aseries1.json`]: async () => ({
        data: {
          meta: {
            id: "cnc:series1",
            type: "series",
            name: "Dark",
            poster: "https://img.example.com/dark.jpg",
            description: "Time travel mystery.",
            genres: ["Sci-Fi", "Thriller"],
            imdbRating: "8.7",
            videos: [
              { id: "ep:s2e1", season: 2, episode: 1, title: "Beginnings" },
              { id: "ep:sp1", season: 0, episode: 1, title: "Behind the Scenes" },
              { id: "ep:s1e2", season: 1, episode: 2, title: "Lies" },
              { id: "ep:s1e1", season: 1, episode: 1, title: "Secrets" },
            ],
          },
        },
      }),
      [`${TEST_BASE}/meta/movie/tt1234567.json`]: async () => ({
        data: {
          meta: {
            id: "tt1234567",
            type: "movie",
            name: "Inception",
            poster: "https://img.example.com/inception.jpg",
            description: "Dream heist.",
            behaviorHints: { defaultVideoId: "tt1234567:main" },
          },
        },
      }),
      [`${TEST_BASE}/meta/tv/cnc%3Atv1.json`]: async () => {
        throw new Error("404 Not Found");
      },
    }),
  );
  await settingsMod.onSettingsAction({ key: "refresh", providerContext });

  const seriesMeta = await metaMod.getMeta({
    link: `cncv:${JSON.stringify({ type: "series", id: "cnc:series1", title: "Dark" })}`,
    providerContext,
  });
  assert.equal(seriesMeta.type, "series");
  assert.equal(seriesMeta.linkList.length, 3);
  assert.equal(seriesMeta.linkList[0].title, "Season 1");
  assert.equal(seriesMeta.linkList[0].directLinks[0].title, "Episode 1 - Secrets");
  assert.equal(seriesMeta.linkList[1].title, "Season 2");
  assert.equal(seriesMeta.linkList[2].title, "Specials");

  const movieMeta = await metaMod.getMeta({
    link: `cncv:${JSON.stringify({ type: "movie", id: "tt1234567", title: "Inception" })}`,
    providerContext,
  });
  assert.equal(movieMeta.type, "movie");
  assert.equal(movieMeta.imdbId, "tt1234567");
  assert.ok(movieMeta.linkList[0].directLinks[0].link.includes("tt1234567:main"));

  const liveMeta = await metaMod.getMeta({
    link: `cncv:${JSON.stringify({
      type: "tv",
      id: "cnc:tv1",
      title: "Channel 1",
      image: "https://img.example.com/ch1.png",
    })}`,
    providerContext,
  });
  assert.equal(liveMeta.title, "Channel 1");
  assert.equal(liveMeta.type, "movie");
  assert.equal(liveMeta.linkList[0].directLinks.length, 1);
});

test("getStream maps proxyHeaders, subtitles, ClearKey DRM, skips donation links, and honors isDownload", async () => {
  const kid = "00112233445566778899aabbccddeeff";
  const key = "ffeeddccbbaa99887766554433221100";

  const { providerContext } = createMockContext(
    makeStandardRouter({
      [`${TEST_BASE}/stream/movie/tt1234567.json`]: async () => ({
        data: {
          streams: [
            {
              name: "✨ | support the project!",
              title: "Click to donate",
              externalUrl: "https://example.com/donate",
            },
            {
              name: "TorrentOnly",
              infoHash: "abcdef123456",
            },
            {
              name: "StreamPlay 720p",
              title: "720p Hindi\n1.2 GB",
              url: "https://cdn.example.com/movie-720.m3u8",
              behaviorHints: {
                proxyHeaders: { request: { Referer: "https://origin.example/" } },
              },
              subtitles: [
                {
                  id: "en",
                  lang: "eng",
                  url: "https://subs.example.com/en.vtt",
                },
                {
                  id: "hi",
                  lang: "hin",
                  url: "https://subs.example.com/hi.srt",
                },
              ],
            },
            {
              name: "MovieBox 1080p",
              title: "1080p WEB-DL",
              url: "https://cdn.example.com/movie-1080.mp4",
            },
            {
              name: "LiveTV DRM",
              title: "1080p ClearKey",
              url: "https://cdn.example.com/live/manifest.mpd",
              clearkey: `${kid}:${key}`,
            },
          ],
        },
      }),
    }),
    {
      preferredQuality: "720",
    },
  );
  await settingsMod.onSettingsAction({ key: "refresh", providerContext });

  const playbackStreams = await streamMod.getStream({
    link: `cncv:${JSON.stringify({ type: "movie", id: "tt1234567" })}`,
    type: "movie",
    providerContext,
    isDownload: false,
  });

  // External donation & infoHash-only skipped -> 3 valid streams
  assert.equal(playbackStreams.length, 3);
  // Preferred quality 720 comes first
  assert.equal(playbackStreams[0].quality, "720");
  assert.equal(playbackStreams[0].type, "m3u8");
  assert.equal(playbackStreams[0].headers.Referer, "https://origin.example/");
  assert.equal(playbackStreams[0].subtitles.length, 2);
  assert.equal(playbackStreams[0].subtitles[0].type, "text/vtt");
  assert.equal(playbackStreams[0].subtitles[1].type, "application/x-subrip");

  const drmStream = playbackStreams.find((s) => s.drm);
  assert.ok(drmStream);
  assert.equal(drmStream.type, "mpd");
  assert.deepEqual(drmStream.drm, {
    type: "clearkey",
    clearKeys: { [kid]: key },
  });

  const downloadStreams = await streamMod.getStream({
    link: `cncv:${JSON.stringify({ type: "movie", id: "tt1234567" })}`,
    type: "movie",
    providerContext,
    isDownload: true,
  });
  // DRM stream must be omitted for downloads; progressive mp4 sorted before m3u8
  assert.equal(downloadStreams.length, 2);
  assert.ok(downloadStreams.every((s) => !s.drm));
  assert.equal(downloadStreams[0].type, "mp4");
  assert.equal(downloadStreams[1].type, "m3u8");
});

test("settings.ts exposes schema and refresh clears kvStore caches", async () => {
  const { providerContext, store } = createMockContext(async () => ({}), {
    cncverse_cached_remote_url: TEST_BASE,
    cncverse_cached_manifest: { baseUrl: TEST_BASE, expiresAt: 9999999999999, manifest: sampleManifest },
  });

  const schema = await settingsMod.getSettingsSchema({ providerContext });
  assert.ok(schema.some((f) => f.key === "manifestUrlOverride" && f.type === "text"));
  assert.ok(schema.some((f) => f.key === "refresh" && f.type === "button"));

  await settingsMod.onSettingsAction({ key: "refresh", providerContext });
  assert.equal(store.has("cncverse_cached_remote_url"), false);
  assert.equal(store.has("cncverse_cached_manifest"), false);
});
