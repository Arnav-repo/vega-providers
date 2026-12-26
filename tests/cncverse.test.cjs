const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const distDir = path.join(__dirname, "..", "dist", "cncverse");
const catalogMod = require(path.join(distDir, "catalog.js"));
const postsMod = require(path.join(distDir, "posts.js"));
const metaMod = require(path.join(distDir, "meta.js"));
const episodesMod = require(path.join(distDir, "episodes.js"));
const streamMod = require(path.join(distDir, "stream.js"));
const settingsMod = require(path.join(distDir, "settings.js"));

const DOMAINS_URL =
  "https://raw.githubusercontent.com/Arnav-repo/vega-providers/refs/heads/main/domains.json";
const DEFAULT_BASE = "https://cncverse.dpdns.org/u/p_jghukn3awebn";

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
        throw new Error("openWebView should never be triggered with pre-added link");
      },
    },
    requestedUrls,
    store,
  };
}

const sampleManifest = {
  id: "org.cncverse.bridge",
  version: "2.0.0",
  catalogs: [
    { type: "other", id: "cnc_VegaMovies_other", name: "VegaMovies (other)" },
    { type: "other", id: "cnc_Netflix_other", name: "Netflix (other)" },
    { type: "tv", id: "cnc_JioTvPlus_tv", name: "Jio Tv + (tv)" },
  ],
};

async function clearCache(ctx) {
  await settingsMod.onSettingsAction({
    key: "cncverse_refresh",
    providerContext: ctx,
  });
}

test("catalog loads directly from pre-configured domains.json without opening WebView", async () => {
  const { providerContext, requestedUrls } = createMockContext(async (url) => {
    if (url === DOMAINS_URL) {
      return { data: { cncverse: `${DEFAULT_BASE}/manifest.json` } };
    }
    if (url === `${DEFAULT_BASE}/manifest.json`) {
      return { data: sampleManifest };
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  await clearCache(providerContext);

  const cats = await catalogMod.catalog({ providerContext });
  assert.deepEqual(cats, [
    { title: "VegaMovies", filter: "other|cnc_VegaMovies_other" },
    { title: "Netflix", filter: "other|cnc_Netflix_other" },
    { title: "Jio Tv +", filter: "tv|cnc_JioTvPlus_tv" },
  ]);
  assert.ok(requestedUrls.some((r) => r.url === DOMAINS_URL));
  assert.ok(requestedUrls.some((r) => r.url === `${DEFAULT_BASE}/manifest.json`));
});

test("catalog falls back to built-in owner link when domains.json fails", async () => {
  const { providerContext } = createMockContext(async (url) => {
    if (url === DOMAINS_URL) {
      throw new Error("GitHub raw unavailable");
    }
    if (url === `${DEFAULT_BASE}/manifest.json`) {
      return { data: sampleManifest };
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  await clearCache(providerContext);

  const cats = await catalogMod.catalog({ providerContext });
  assert.equal(cats.length, 3);
  assert.equal(cats[0].title, "VegaMovies");
});

test("user cncverse_bridgeUrl setting overrides domains.json and accepts stremio://", async () => {
  const customBase = "https://custom.cnc.example/u/myown";
  const { providerContext, requestedUrls } = createMockContext(
    async (url) => {
      if (url === `${customBase}/manifest.json`) {
        return { data: sampleManifest };
      }
      throw new Error(`Should not hit ${url}`);
    },
    {
      cncverse_bridgeUrl: "stremio://custom.cnc.example/u/myown/manifest.json",
    },
  );
  await clearCache(providerContext);

  const cats = await catalogMod.catalog({ providerContext });
  assert.equal(cats.length, 3);
  assert.ok(!requestedUrls.some((r) => r.url === DOMAINS_URL));
});

test("getPosts handles blank TMDB titles, Live TV tags, and paging", async () => {
  const { providerContext } = createMockContext(async (url) => {
    if (url === DOMAINS_URL) return { data: { cncverse: `${DEFAULT_BASE}/manifest.json` } };
    if (url === `${DEFAULT_BASE}/catalog/other/cnc_Netflix_other.json`) {
      return {
        data: {
          metas: [
            { id: "cnc:blank1", name: "⠀", poster: "https://img.example.com/1.jpg" },
          ],
        },
      };
    }
    if (url === `${DEFAULT_BASE}/meta/other/cnc:blank1.json`) {
      return { data: { meta: { id: "cnc:blank1", name: "Resolved Title" } } };
    }
    if (url === `${DEFAULT_BASE}/catalog/tv/cnc_JioTvPlus_tv.json`) {
      return {
        data: {
          metas: Array.from({ length: 45 }, (_, i) => ({
            id: `cnc:ch${i + 1}`,
            name: `Channel ${i + 1}`,
            poster: `https://img.example.com/ch${i + 1}.png`,
          })),
        },
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  await clearCache(providerContext);

  const netflix = await postsMod.getPosts({
    filter: "other|cnc_Netflix_other",
    page: 1,
    providerContext,
  });
  assert.equal(netflix.length, 1);
  assert.equal(netflix[0].title, "Resolved Title");
  assert.equal(netflix[0].link, "other|cnc:blank1");

  const tv1 = await postsMod.getPosts({
    filter: "tv|cnc_JioTvPlus_tv",
    page: 1,
    providerContext,
  });
  const tv2 = await postsMod.getPosts({
    filter: "tv|cnc_JioTvPlus_tv",
    page: 2,
    providerContext,
  });
  assert.equal(tv1.length, 40);
  assert.equal(tv2.length, 5);
  assert.equal(tv1[0].tag, "LIVE");
});

test("getSearchPosts round-robins across non-hidden catalogs", async () => {
  const { providerContext } = createMockContext(
    async (url) => {
      if (url === DOMAINS_URL) return { data: { cncverse: `${DEFAULT_BASE}/manifest.json` } };
      if (url === `${DEFAULT_BASE}/manifest.json`) return { data: sampleManifest };
      if (url === `${DEFAULT_BASE}/catalog/other/cnc_VegaMovies_other/search=Dune.json`) {
        return {
          data: {
            metas: [{ id: "cnc:d1", name: "Dune", poster: "https://img.example.com/d1.jpg" }],
          },
        };
      }
      if (url === `${DEFAULT_BASE}/catalog/other/cnc_Netflix_other/search=Dune.json`) {
        return {
          data: {
            metas: [{ id: "cnc:d2", name: "Dune: Part Two", poster: "https://img.example.com/d2.jpg" }],
          },
        };
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
    {
      cncverse_hideCatalogs: ["tv|cnc_JioTvPlus_tv"],
    },
  );
  await clearCache(providerContext);

  const results = await postsMod.getSearchPosts({
    searchQuery: "Dune",
    page: 1,
    providerContext,
  });
  assert.equal(results.length, 2);
  assert.equal(results[0].title, "Dune");
  assert.equal(results[0].tag, "VegaMovies");
  assert.equal(results[1].title, "Dune: Part Two");
  assert.equal(results[1].tag, "Netflix");
});

test("getMeta & getEpisodes handle series tracking, lazy >60 episodes, and imdbId extraction", async () => {
  const manyVideos = Array.from({ length: 65 }, (_, i) => ({
    id: `ep:${i + 1}`,
    season: i < 40 ? 1 : 2,
    episode: i < 40 ? i + 1 : i - 39,
    title: `EpTitle ${i + 1}`,
  }));

  const { providerContext } = createMockContext(async (url) => {
    if (url === DOMAINS_URL) return { data: { cncverse: `${DEFAULT_BASE}/manifest.json` } };
    if (url === `${DEFAULT_BASE}/meta/other/cnc%3Ashow.json`) {
      return {
        data: {
          meta: {
            id: "cnc:show",
            name: "Big Show",
            logo: "https://images.metahub.space/logo/medium/tt1234567/img",
            poster: "https://img.example.com/show.jpg",
            genres: ["Action", "IN"],
            cast: "['Alice', 'Bob']",
            videos: manyVideos,
          },
        },
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  });
  await clearCache(providerContext);

  const info = await metaMod.getMeta({
    link: "other|cnc:show",
    providerContext,
  });
  assert.equal(info.type, "series");
  assert.equal(info.imdbId, "tt1234567");
  assert.deepEqual(info.cast, ["Alice", "Bob"]);
  assert.deepEqual(info.tags, ["Action"]);
  assert.equal(info.linkList.length, 2);
  assert.equal(info.linkList[0].episodesLink, "ep|other|cnc:show|1");

  const season2 = await episodesMod.getEpisodes({
    url: "ep|other|cnc:show|2",
    providerContext,
  });
  assert.equal(season2.length, 25);
  assert.equal(season2[0].seasonNumber, 2);
  assert.equal(season2[0].episodeNumber, 1);
  assert.equal(season2[0].link, "other|ep:41");
});

test("getStream handles Kotlin behaviorHints, resolution filter, ClearKey DRM, and download ranking", async () => {
  const kid = "00112233445566778899aabbccddeeff";
  const key = "ffeeddccbbaa99887766554433221100";

  const { providerContext } = createMockContext(async (url) => {
    if (url === DOMAINS_URL) return { data: { cncverse: `${DEFAULT_BASE}/manifest.json` } };
    if (url === `${DEFAULT_BASE}/stream/other/cnc%3Amovie.json`) {
      return {
        data: {
          streams: [
            { name: "Donate", externalUrl: "https://example.com/donate" },
            {
              name: "🎬FourKHDHub ❄️ 1080p • CNCVerse Bridge",
              url: "https://cdn.example.com/movie.mp4",
              behaviorHints:
                "{'filename': 'movie.1080p.mp4', 'proxyHeaders': {'request': {'Referer': 'https://origin.example/'}}}",
            },
            {
              name: "StreamPlay 720p",
              url: "https://cdn.example.com/master.m3u8",
            },
            {
              name: "Low 480p",
              url: "https://cdn.example.com/low.mp4",
            },
            {
              name: "DRM Live 1080p",
              url: "https://cdn.example.com/live.mpd",
              clearkey: `${kid}:${key}`,
            },
          ],
        },
      };
    }
    throw new Error(`Unexpected URL: ${url}`);
  }, { cncverse_resolutions: ["2160", "1080", "720"] });
  await clearCache(providerContext);

  const play = await streamMod.getStream({
    link: "other|cnc:movie",
    providerContext,
    isDownload: false,
  });
  // 480p filtered by default allowedResolutions [2160, 1080, 720]; Donate skipped
  assert.equal(play.length, 3);
  assert.equal(play[0].type, "m3u8");
  const mp4 = play.find((s) => s.type === "mp4");
  assert.equal(mp4.server, "FourKHDHub");
  assert.equal(mp4.headers.Referer, "https://origin.example/");
  const drm = play.find((s) => s.drm);
  assert.deepEqual(drm.drm, { type: "clearkey", clearKeys: { [kid]: key } });

  const dl = await streamMod.getStream({
    link: "other|cnc:movie",
    providerContext,
    isDownload: true,
  });
  // DRM omitted on download; mp4 ranked ahead of m3u8
  assert.equal(dl.length, 2);
  assert.ok(dl.every((s) => !s.drm));
  assert.equal(dl[0].type, "mp4");
});

test("settings schema keeps user preferences and cncverse_refresh clears remote URL cache", async () => {
  const { providerContext, store } = createMockContext(
    async (url) => {
      if (url === DOMAINS_URL) return { data: { cncverse: `${DEFAULT_BASE}/manifest.json` } };
      if (url === `${DEFAULT_BASE}/manifest.json`) return { data: sampleManifest };
      throw new Error(`Unexpected URL: ${url}`);
    },
    {
      cncverse_bridgeUrl: "",
      cncverse_cached_remote_url: DEFAULT_BASE,
      cncverse_manifest: { base: DEFAULT_BASE, t: Date.now(), list: [] },
    },
  );

  const schema = await settingsMod.getSettingsSchema({ providerContext });
  assert.ok(schema.some((f) => f.key === "cncverse_bridgeUrl"));
  assert.ok(schema.some((f) => f.key === "cncverse_hideCatalogs"));
  assert.ok(schema.some((f) => f.key === "cncverse_refresh"));

  await settingsMod.onSettingsAction({
    key: "cncverse_refresh",
    providerContext,
  });
  assert.equal(store.has("cncverse_cached_remote_url"), false);
  assert.equal(store.has("cncverse_manifest"), false);
  assert.equal(store.has("cncverse_bridgeUrl"), true);
});
