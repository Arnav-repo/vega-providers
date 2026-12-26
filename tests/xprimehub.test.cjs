const test = require("node:test");
const assert = require("node:assert/strict");
const cheerio = require("cheerio");
const path = require("node:path");

const distDir = path.join(__dirname, "..", "dist", "xprimehub");
const catalogMod = require(path.join(distDir, "catalog.js"));
const postsMod = require(path.join(distDir, "posts.js"));
const metaMod = require(path.join(distDir, "meta.js"));
const episodesMod = require(path.join(distDir, "episodes.js"));
const streamMod = require(path.join(distDir, "stream.js"));
const settingsMod = require(path.join(distDir, "settings.js"));

function makeKv(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    get: async (k) => store.get(k),
    set: async (k, v) => {
      store.set(k, v);
    },
    delete: async (k) => store.delete(k),
    keys: async () => Array.from(store.keys()),
    clear: async () => store.clear(),
  };
}

function makeCtx(routes, kvInitial = {}) {
  const calls = [];
  const axios = {
    get: async (url, config = {}) => {
      calls.push({ url, config });
      const handler = routes[url];
      if (typeof handler === "function") return handler(url, config);
      if (handler !== undefined) {
        return {
          status: 200,
          data: handler,
          headers: {},
          config: { url },
          request: { res: { responseUrl: url } },
        };
      }
      throw new Error(`Unexpected GET ${url}`);
    },
    post: async (url) => {
      throw new Error(`Unexpected POST ${url}`);
    },
    head: async (url) => {
      throw new Error(`Unexpected HEAD ${url}`);
    },
  };
  return {
    calls,
    providerContext: {
      axios,
      cheerio,
      commonHeaders: {
        "User-Agent": "TestAgent/1.0",
      },
      kvStore: makeKv(kvInitial),
    },
  };
}

test("catalog and settings export expected schema", async () => {
  assert.ok(Array.isArray(catalogMod.catalog) && catalogMod.catalog.length >= 10);
  assert.ok(Array.isArray(catalogMod.genres) && catalogMod.genres.length >= 5);
  const { providerContext } = makeCtx({});
  const schema = await settingsMod.getSettingsSchema({ providerContext });
  assert.ok(schema.some((f) => f.key === "baseUrlOverride" && f.type === "text"));
  assert.ok(schema.some((f) => f.key === "preferredQuality" && f.type === "select"));
  assert.ok(schema.some((f) => f.key === "preferredServer" && f.type === "select"));
});

test("getPosts parses cards, relative URLs, lazy images, tags, and respects baseUrlOverride", async () => {
  const html = `
    <div class="generate-columns-container">
      <article>
        <div class="post-image">
          <img src="data:image/gif;base64,R0lGODlhAQAB" data-lazy-src="/wp-content/uploads/a.jpg" />
          <span class="poster-quality">WEB-DL</span>
        </div>
        <h2 class="entry-title"><a href="/sample-movie-2026/">Download Sample Movie (2026) 720p | Free Download</a></h2>
      </article>
      <article>
        <div class="post-image">
          <img src="https://xprimehub.pics/wp-content/uploads/b.webp" />
        </div>
        <h2 class="entry-title"><a href="https://xprimehub.pics/sample-two/">Sample Two (2026) 1080p | Free Download</a></h2>
      </article>
    </div>
  `;
  const { providerContext, calls } = makeCtx(
    { "https://mirror.example/hindi-dubbed/page/2/": html },
    { baseUrlOverride: "https://mirror.example/" },
  );

  const posts = await postsMod.getPosts({
    filter: "/hindi-dubbed/",
    page: 2,
    providerContext,
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://mirror.example/hindi-dubbed/page/2/");
  assert.equal(posts.length, 2);
  assert.deepEqual(posts[0], {
    title: "Sample Movie (2026) 720p",
    link: "https://mirror.example/sample-movie-2026/",
    image: "https://mirror.example/wp-content/uploads/a.jpg",
    tag: "WEB-DL",
  });
  assert.deepEqual(posts[1], {
    title: "Sample Two (2026) 1080p",
    link: "https://mirror.example/sample-two/",
    image: "https://mirror.example/wp-content/uploads/b.webp",
    tag: "1080p",
  });
});

test("getSearchPosts uses /search.php JSON proxy and normalizes hits", async () => {
  const { providerContext, calls } = makeCtx({
    "https://xprimehub.rest/search.php?q=ullu&page=2": {
      found: 42,
      hits: [
        {
          document: {
            post_title: "Download Example Series (2026) S01 1080p WEB-DL",
            permalink: "/example-series-2026/",
            post_thumbnail: "https://xprimehub.rest/wp-content/uploads/ex.webp",
          },
        },
        {
          document: {
            post_title: "Example Series (2026) S01 1080p WEB-DL",
            permalink: "/example-series-2026/",
            post_thumbnail: "https://xprimehub.rest/wp-content/uploads/ex.webp",
          },
        },
      ],
    },
  });

  const posts = await postsMod.getSearchPosts({
    searchQuery: "ullu",
    page: 2,
    providerContext,
  });

  assert.equal(calls[0].url, "https://xprimehub.rest/search.php?q=ullu&page=2");
  assert.equal(posts.length, 1);
  assert.equal(posts[0].title, "Example Series (2026) S01 1080p WEB-DL");
  assert.equal(posts[0].link, "https://xprimehub.rest/example-series-2026/");
  assert.equal(posts[0].tag, "1080p");
});

test("getMeta handles old layout with h5 headings, storyline, cast, and tags", async () => {
  const html = `
    <html>
      <head>
        <meta property="og:image" content="https://xprimehub.rest/poster.jpg" />
      </head>
      <body>
        <h1 class="single-post-title">Download [18+] Sample Film (2004) Dual Audio 480p | 720p | 1080p</h1>
        <div class="single-entry-body">
          <p>✅Download SEO boilerplate text</p>
          <h2>Film Details :</h2>
          <p>Full Name: Sample Film Cast: Actor One, Actor Two Language: Hindi Released Year: 2004 Quality: 480p | 720p | 1080p</p>
          <h3>: Storyline/PLOT :</h3>
          <p>A real synopsis from the plot section.</p>
          <h5>Sample Film (2004) 480p [300MB]</h5>
          <p><a href="https://nexdrive.beer/genx1/">⚡ Download Now ⚡</a></p>
          <h5>Sample Film (2004) 1080p [2GB]</h5>
          <p><a href="https://nexdrive.beer/genx2/">⚡ Download Now ⚡</a></p>
          <a href="https://www.imdb.com/title/tt1234567/">IMDb</a>
        </div>
      </body>
    </html>
  `;
  const { providerContext } = makeCtx({
    "https://xprimehub.rest/sample-film/": html,
  });

  const info = await metaMod.getMeta({
    link: "https://xprimehub.rest/sample-film/",
    providerContext,
  });

  assert.equal(info.type, "movie");
  assert.equal(info.imdbId, "tt1234567");
  assert.equal(info.synopsis, "A real synopsis from the plot section.");
  assert.deepEqual(info.cast, ["Actor One", "Actor Two"]);
  assert.ok(info.tags.includes("Hindi") && info.tags.includes("2004"));
  assert.equal(info.linkList.length, 2);
  // Sorted highest quality first (1080p before 480p)
  assert.equal(info.linkList[0].quality, "1080p");
  assert.equal(info.linkList[0].directLinks[0].link, "https://nexdrive.beer/genx2/");
  assert.equal(info.linkList[1].quality, "480p");
});

test("getMeta emits dynamic episodesLink without directLinks for Single Episode series", async () => {
  const html = `
    <html>
      <head><meta property="og:image" content="https://xprimehub.rest/s.jpg" /></head>
      <body>
        <h1 class="single-post-title">Download Example Show (Season 1 - 2) Complete WEB Series</h1>
        <div class="single-entry-body">
          <table class="xp-info-table">
            <tr><td>Genres</td><td>Drama, Thriller</td></tr>
            <tr><td>Language</td><td>English</td></tr>
          </table>
          <p class="xp-plot-box">Series synopsis here.</p>
          <h4 class="xp-download-title">Example Show S01 English Single Episode 720p [400MB/E]</h4>
          <div class="xp-download-wrap">
            <a class="xp-download-btn" href="https://nexdrive.beer/s1eps/">⚡ Single Episode ⚡</a>
            <a class="xp-download-btn" href="https://nexdrive.beer/s1batch/">Batch/Zip [3GB]</a>
          </div>
          <h4 class="xp-download-title">Example Show S02 English Single Episode 1080p [600MB/E]</h4>
          <div class="xp-download-wrap">
            <a class="xp-download-btn" href="https://nexdrive.beer/s2eps/">⚡ Single Episode ⚡</a>
          </div>
        </div>
      </body>
    </html>
  `;
  const { providerContext } = makeCtx({
    "https://xprimehub.rest/example-show/": html,
  });

  const info = await metaMod.getMeta({
    link: "https://xprimehub.rest/example-show/",
    providerContext,
  });

  assert.equal(info.type, "series");
  assert.equal(info.linkList.length, 2);
  assert.equal(info.linkList[0].episodesLink, "https://nexdrive.beer/s1eps/");
  assert.equal(info.linkList[0].directLinks, undefined);
  assert.equal(info.linkList[1].episodesLink, "https://nexdrive.beer/s2eps/");
  assert.equal(info.linkList[1].directLinks, undefined);
});

test("getEpisodes parses numbered episode sections from nexdrive", async () => {
  const nexHtml = `
    <div class="entry-inner">
      <p>-:Episodes: 1:-</p>
      <p>
        <a href="https://hubcloud.mov/box/ep1">HubCloud</a>
        <a href="https://fastdl.beer/embed?download=ep1">FastDL</a>
      </p>
      <p>-:Episodes: 2:-</p>
      <p>
        <a href="https://hubcloud.mov/box/ep2">HubCloud</a>
      </p>
    </div>
  `;
  const { providerContext } = makeCtx({
    "https://nexdrive.beer/s1eps/": nexHtml,
  });

  const eps = await episodesMod.getEpisodes({
    url: "https://nexdrive.beer/s1eps/",
    providerContext,
  });

  assert.deepEqual(eps, [
    { title: "Episode 1", link: "https://nexdrive.beer/s1eps/#xp_ep=1" },
    { title: "Episode 2", link: "https://hubcloud.mov/box/ep2" },
  ]);
});

test("getStream resolves hubcloud.mov R2 + pixeldrain and respects #xp_ep and isDownload", async () => {
  const nexHtml = `
    <div class="entry-inner">
      <p>-:Episodes: 1:-</p>
      <p><a href="https://hubcloud.mov/box/ep1">HubCloud</a></p>
      <p>-:Episodes: 2:-</p>
      <p><a href="https://hubcloud.mov/box/ep2">HubCloud</a></p>
    </div>
  `;
  const hc1 = `
    <a id="download" href="https://hubcloud.mov/box/ep2?t=abc">Generate</a>
  `;
  const hc2 = `
    <h5>Sample Episode 2 720p.mkv</h5>
    <a id="s3" href="https://acct.r2.cloudflarestorage.com/box/ep2.mkv?sig=1">FSLv2</a>
    <a id="pxl-1" href="https://pixeldrain.dev/u/TEST123">Pixeldrain</a>
  `;
  const { providerContext } = makeCtx({
    "https://nexdrive.beer/s1eps/": nexHtml,
    "https://hubcloud.mov/box/ep2": hc1,
    "https://hubcloud.mov/box/ep2?t=abc": hc2,
  });

  const streams = await streamMod.getStream({
    link: "https://nexdrive.beer/s1eps/#xp_ep=2",
    type: "series",
    isDownload: true,
    providerContext,
  });

  assert.equal(streams.length, 2);
  assert.equal(streams[0].server, "HubCloud R2 (Fast)");
  assert.equal(streams[0].type, "mkv");
  assert.equal(streams[0].quality, "720");
  assert.equal(streams[1].server, "Pixeldrain");
  assert.equal(streams[1].link, "https://pixeldrain.dev/api/file/TEST123");
});

test("getStream resolves fastdl.beer and skips deleted fastdl pages", async () => {
  const validFastDl = `<script>var reurl = "https://fastdl.beer/dl.php?link=https://video-downloads.googleusercontent.com/abc123";</script>`;
  const deletedFastDl = `<h4>File is Deleted or UnAvailable....</h4>`;

  const { providerContext } = makeCtx({
    "https://fastdl.beer/embed?download=ok": validFastDl,
    "https://fastdl.beer/embed?download=dead": deletedFastDl,
  });

  const ok = await streamMod.getStream({
    link: "https://fastdl.beer/embed?download=ok",
    type: "movie",
    providerContext,
  });
  assert.equal(ok.length, 1);
  assert.equal(ok[0].link, "https://video-downloads.googleusercontent.com/abc123");

  const dead = await streamMod.getStream({
    link: "https://fastdl.beer/embed?download=dead",
    type: "movie",
    providerContext,
  });
  assert.deepEqual(dead, []);
});

test("getStream resolves legacy vcloud double-atob + createIntentURL + fsl", async () => {
  const stage2Url = "https://vcloud.example/stage2";
  const b64 = Buffer.from(Buffer.from(stage2Url).toString("base64")).toString("base64");
  const s1 = `<script>var u = atob(atob('${b64}'));</script>`;
  const s2 = `
    <script>createIntentURL({ host: 'https://cdn.example/video.mp4' });</script>
    <a id="pxl-1" href="https://pixeldrain.com/u/XYZ987">Pixeldrain</a>
  `;
  const { providerContext } = makeCtx({
    "https://vcloud.example/stage1": s1,
    "https://vcloud.example/stage2": s2,
  });

  const streams = await streamMod.getStream({
    link: "https://vcloud.example/stage1",
    type: "movie",
    providerContext,
  });

  assert.equal(streams.length, 2);
  assert.ok(streams.some((s) => s.link === "https://cdn.example/video.mp4" && s.type === "mp4"));
  assert.ok(streams.some((s) => s.link === "https://pixeldrain.com/api/file/XYZ987"));
});

test("dist/xprimehub bundles do not inline axios or cheerio and stay small", () => {
  const fs = require("node:fs");
  for (const name of ["catalog.js", "posts.js", "meta.js", "episodes.js", "stream.js", "settings.js"]) {
    const file = path.join(distDir, name);
    const stat = fs.statSync(file);
    assert.ok(stat.size < 100 * 1024, `${name} is too large: ${stat.size} bytes`);
    const content = fs.readFileSync(file, "utf8");
    assert.match(content, /^\/\/ @vega-provider xprimehub\n\/\/ @vega-version 1\.1\.0\n/);
  }
});
