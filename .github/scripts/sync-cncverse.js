const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..", "..");
const UPSTREAM_REPO = "Zenda-Cross/vega-providers";
const CNC_DIR = path.join(ROOT, "providers", "cncverse");
const DIST_DIR = path.join(ROOT, "dist", "cncverse");
const MANIFEST_PATH = path.join(ROOT, "manifest.json");
const DOMAINS_PATH = path.join(ROOT, "domains.json");
const README_PATH = path.join(ROOT, "README.md");
const TRACKING_PATH = path.join(ROOT, "providers", "tracking.ts");
const STATE_PATH = path.join(ROOT, ".github", "cncverse-upstream.json");

const DRY_RUN = process.argv.includes("--dry-run");
const FALLBACK_DEFAULT_URL =
  "https://cncverse.dpdns.org/u/p_jghukn3awebn/manifest.json";

function readHeaders() {
  const headers = {
    "User-Agent": "Arnav-repo-vega-providers-sync",
    Accept: "application/vnd.github+json",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: readHeaders() });
  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

async function fetchRaw(repoPath) {
  const url = `https://raw.githubusercontent.com/${UPSTREAM_REPO}/main/${repoPath}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Arnav-repo-vega-providers-sync" },
  });
  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  }
  return res.text();
}

function getConfiguredDefaultUrl() {
  try {
    const domains = JSON.parse(fs.readFileSync(DOMAINS_PATH, "utf8"));
    const val = String(domains.cncverse || "").trim();
    if (
      val &&
      /^https?:\/\//i.test(val) &&
      !val.includes("REPLACE_WITH_YOUR_PROFILE_ID")
    ) {
      return val;
    }
  } catch {
    // Fall back to hard-coded owner URL
  }
  return FALLBACK_DEFAULT_URL;
}

function patchBridge(source, defaultBridgeUrl) {
  const getBridgeRe =
    /\/\*\*[^*]*\*\/\s*export async function getBridge\(providerContext: ProviderContext\): Promise<string> \{[\s\S]*?\n\}/;

  if (!getBridgeRe.test(source)) {
    throw new Error(
      "Upstream bridge.ts changed getBridge() signature; refusing automatic patch.",
    );
  }

  const replacement = `const DOMAINS_CONFIG_URL =
  "https://raw.githubusercontent.com/Arnav-repo/vega-providers/refs/heads/main/domains.json";
const DEFAULT_BRIDGE_URL =
  ${JSON.stringify(defaultBridgeUrl)};
const REMOTE_URL_KEY = "cncverse_cached_remote_url";
const REMOTE_URL_TTL = 10 * 60 * 1000;
let remoteUrlCache: { t: number; url: string } | null = null;
let remoteUrlPromise: Promise<string> | null = null;

async function resolveDefaultBridge(providerContext: ProviderContext): Promise<string> {
  if (remoteUrlCache && Date.now() - remoteUrlCache.t < REMOTE_URL_TTL) {
    return remoteUrlCache.url;
  }
  if (remoteUrlPromise) return remoteUrlPromise;
  remoteUrlPromise = (async () => {
    try {
      const response = await providerContext.axios.get(DOMAINS_CONFIG_URL, {
        headers: { Accept: "application/json" },
        timeout: 4000,
      });
      const data = toObject(response?.data);
      const url = normalizeBridge(data?.cncverse);
      if (url && url.indexOf("REPLACE_WITH_YOUR_PROFILE_ID") === -1) {
        remoteUrlCache = { t: Date.now(), url };
        try {
          await providerContext.kvStore?.set(REMOTE_URL_KEY, url);
        } catch {
          // cache is optional
        }
        return url;
      }
    } catch {
      // fall through to cached URL or built-in default
    }
    try {
      const cached = normalizeBridge(await providerContext.kvStore?.get<string>(REMOTE_URL_KEY));
      if (cached && cached.indexOf("REPLACE_WITH_YOUR_PROFILE_ID") === -1) {
        remoteUrlCache = { t: Date.now(), url: cached };
        return cached;
      }
    } catch {
      // fall through to built-in default
    }
    const fallback = normalizeBridge(DEFAULT_BRIDGE_URL);
    remoteUrlCache = { t: Date.now(), url: fallback };
    return fallback;
  })().finally(() => {
    remoteUrlPromise = null;
  });
  return remoteUrlPromise;
}

/** User setting override, or owner-controlled domains.json / pre-added default URL. */
export async function getBridge(providerContext: ProviderContext): Promise<string> {
  let custom: unknown = "";
  try {
    custom = await providerContext.kvStore?.get<string>("cncverse_bridgeUrl");
  } catch {
    custom = "";
  }
  return normalizeBridge(custom) || resolveDefaultBridge(providerContext);
}`;

  let patched = source.replace(getBridgeRe, replacement);

  // Scope cached manifest by active base URL so domains.json/setting switches refresh immediately.
  const manifestBlockOld = `export async function bridgeCatalogs(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  timeout = 30000,
): Promise<BridgeCatalog[]> {
  try {
    const cached = await providerContext.kvStore?.get<{ t: number; list: BridgeCatalog[] }>(MANIFEST_KEY);
    if (cached?.list?.length && Date.now() - (cached.t || 0) < MANIFEST_TTL) return cached.list;
  } catch {
    // fall through to the network
  }
  const manifest = await getJson(providerContext, "/manifest.json", signal, timeout);
  const list: BridgeCatalog[] = (Array.isArray(manifest?.catalogs) ? manifest.catalogs : [])
    .filter((item: any) => item && typeof item.id === "string" && typeof item.type === "string")
    .map((item: any) => ({ type: item.type, id: item.id, name: String(item.name || item.id) }));
  if (!list.length) throw new Error("CNCVerse: the bridge answered but exposes no catalogs");
  try {
    await providerContext.kvStore?.set(MANIFEST_KEY, { t: Date.now(), list });
  } catch {
    // cache is optional
  }
  return list;
}`;

  const manifestBlockNew = `export async function bridgeCatalogs(
  providerContext: ProviderContext,
  signal?: AbortSignal,
  timeout = 30000,
): Promise<BridgeCatalog[]> {
  const base = await getBridge(providerContext);
  try {
    const cached = await providerContext.kvStore?.get<{ base?: string; t: number; list: BridgeCatalog[] }>(MANIFEST_KEY);
    if (cached?.base === base && cached?.list?.length && Date.now() - (cached.t || 0) < MANIFEST_TTL) return cached.list;
  } catch {
    // fall through to the network
  }
  const manifest = await getJson(providerContext, "/manifest.json", signal, timeout);
  const list: BridgeCatalog[] = (Array.isArray(manifest?.catalogs) ? manifest.catalogs : [])
    .filter((item: any) => item && typeof item.id === "string" && typeof item.type === "string")
    .map((item: any) => ({ type: item.type, id: item.id, name: String(item.name || item.id) }));
  if (!list.length) throw new Error("CNCVerse: the bridge answered but exposes no catalogs");
  try {
    await providerContext.kvStore?.set(MANIFEST_KEY, { base, t: Date.now(), list });
  } catch {
    // cache is optional
  }
  return list;
}`;

  if (patched.includes(manifestBlockOld)) {
    patched = patched.replace(manifestBlockOld, manifestBlockNew);
  }

  return patched;
}

function bumpPatchVersion(version) {
  const parts = String(version || "1.0.0").split(".");
  if (parts.length < 3) {
    return `${parts.join(".")}.1`;
  }
  const last = Number.parseInt(parts[parts.length - 1], 10);
  if (Number.isFinite(last)) {
    parts[parts.length - 1] = String(last + 1);
    return parts.join(".");
  }
  return `${version}.1`;
}

function nextVersion(currentVersion, prevUpstreamVersion, nextUpstreamVersion) {
  if (nextUpstreamVersion && nextUpstreamVersion !== prevUpstreamVersion) {
    const base = nextUpstreamVersion.split(".").length === 2
      ? `${nextUpstreamVersion}.0`
      : nextUpstreamVersion;
    if (base !== currentVersion) return base;
  }
  return bumpPatchVersion(currentVersion);
}

async function buildCncverse() {
  const esbuild = require("esbuild");
  const { minify } = require("terser");
  const { createProviderHeader } = require(
    path.join(ROOT, "provider-build-metadata.js"),
  );

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const header = createProviderHeader(
    manifest.find((e) => e.value === "cncverse"),
  );

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const modules = ["catalog", "posts", "meta", "stream", "episodes", "settings"];
  for (const moduleName of modules) {
    const modulePath = path.join(CNC_DIR, `${moduleName}.ts`);
    if (!fs.existsSync(modulePath)) continue;

    const result = await esbuild.build({
      entryPoints: [modulePath],
      bundle: true,
      platform: "node",
      format: "cjs",
      target: "es2015",
      write: false,
      external: [],
      minify: false,
      keepNames: true,
      treeShaking: true,
      outfile: `${moduleName}.js`,
    });

    let code = result.outputFiles[0].text.replace(
      /require\(['"]node:.*?['"]\)/g,
      "{}",
    );
    const exportMatch = code.match(/__export\((\w+),\s*\{([^}]+)\}\);/);
    if (exportMatch) {
      const entries = exportMatch[2]
        .split(",")
        .map((s) => {
          const m = s.trim().match(/(\w+):\s*\(\)\s*=>\s*(\w+)/);
          return m ? { exportName: m[1], localName: m[2] } : null;
        })
        .filter(Boolean);
      code = code.replace(/module\.exports\s*=\s*__toCommonJS\((\w+)\);/g, "");
      code +=
        "\n" +
        entries
          .map(
            ({ exportName, localName }) =>
              `exports.${exportName} = ${localName};`,
          )
          .join("\n");
    }
    code = code.replace(/0\s*&&\s*\(module\.exports\s*=\s*\{[^}]*\}\);?/g, "");

    const minified = await minify(code, {
      compress: {
        drop_console: false,
        passes: 2,
        unsafe: false,
        unsafe_arrows: false,
        unsafe_comps: false,
        unsafe_Function: false,
        unsafe_math: false,
        unsafe_symbols: false,
        unsafe_methods: false,
        unsafe_proto: false,
        unsafe_regexp: false,
        unsafe_undefined: false,
      },
      mangle: false,
      format: { comments: false },
    });
    if (minified.code) code = minified.code;
    code = header + code;
    fs.writeFileSync(path.join(DIST_DIR, `${moduleName}.js`), code);
    console.log(
      `✓ cncverse/${moduleName}.js (${(code.length / 1024).toFixed(1)}kb)`,
    );
  }
}

async function main() {
  const state = fs.existsSync(STATE_PATH)
    ? JSON.parse(fs.readFileSync(STATE_PATH, "utf8"))
    : {};

  const commits = await fetchJson(
    `https://api.github.com/repos/${UPSTREAM_REPO}/commits?path=providers/cncverse&per_page=1`,
  );
  const latestSha = commits[0]?.sha || "";
  const upstreamManifest = JSON.parse(await fetchRaw("manifest.json"));
  const upstreamEntry = upstreamManifest.find((e) => e.value === "cncverse");
  const upstreamVersion = upstreamEntry?.version || "";

  const upstreamFiles = await fetchJson(
    `https://api.github.com/repos/${UPSTREAM_REPO}/contents/providers/cncverse`,
  );
  const fileNames = upstreamFiles
    .filter((f) => f.type === "file" && f.name.endsWith(".ts"))
    .map((f) => f.name)
    .sort();

  const defaultBridgeUrl = getConfiguredDefaultUrl();
  const nextContents = new Map();
  let changed = false;

  for (const name of fileNames) {
    let content = await fetchRaw(`providers/cncverse/${name}`);
    if (name === "bridge.ts") {
      content = patchBridge(content, defaultBridgeUrl);
    }
    const target = path.join(CNC_DIR, name);
    const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : null;
    if (current !== content) {
      changed = true;
      nextContents.set(target, content);
      console.log(`Changed: providers/cncverse/${name}`);
    }
  }

  // Also keep providers/tracking.ts aligned with upstream.
  const trackingContent = await fetchRaw("providers/tracking.ts");
  const currentTracking = fs.existsSync(TRACKING_PATH)
    ? fs.readFileSync(TRACKING_PATH, "utf8")
    : null;
  if (currentTracking !== trackingContent) {
    changed = true;
    nextContents.set(TRACKING_PATH, trackingContent);
    console.log("Changed: providers/tracking.ts");
  }

  // Check for upstream manifest version bump even if source text happens to match.
  const versionChanged =
    upstreamVersion && upstreamVersion !== state.upstreamVersion;

  if (!changed && !versionChanged) {
    console.log(
      `CNCVerse is already up to date with upstream (${latestSha.slice(0, 7)}, v${upstreamVersion}).`,
    );
    return;
  }

  if (DRY_RUN) {
    console.log(
      `[dry-run] Would sync CNCVerse from ${latestSha.slice(0, 7)} (upstream v${upstreamVersion}).`,
    );
    return;
  }

  for (const [target, content] of nextContents.entries()) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, "utf8");
  }

  // Update manifest.json and README.md version
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const localEntry = manifest.find((e) => e.value === "cncverse");
  if (!localEntry) {
    throw new Error("cncverse entry missing from manifest.json");
  }
  const newVer = nextVersion(
    localEntry.version,
    state.upstreamVersion,
    upstreamVersion,
  );
  localEntry.version = newVer;
  if (upstreamEntry?.icon) localEntry.icon = upstreamEntry.icon;
  if (upstreamEntry?.hasSettings !== undefined) {
    localEntry.hasSettings = upstreamEntry.hasSettings;
  }
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);

  if (fs.existsSync(README_PATH)) {
    const readme = fs.readFileSync(README_PATH, "utf8");
    const updatedReadme = readme.replace(
      /(\| \*\*CNCVerse\*\* \| `cncverse` \| Global \| `)[^`]+(` \|)/,
      `$1${newVer}$2`,
    );
    if (updatedReadme !== readme) {
      fs.writeFileSync(README_PATH, updatedReadme, "utf8");
    }
  }

  // Rebuild dist/cncverse/ and run unit tests before saving state.
  await buildCncverse();
  execFileSync(process.execPath, ["--test", "tests/cncverse.test.cjs"], {
    cwd: ROOT,
    stdio: "inherit",
  });

  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  fs.writeFileSync(
    STATE_PATH,
    `${JSON.stringify(
      {
        upstreamRepo: UPSTREAM_REPO,
        upstreamCommit: latestSha,
        upstreamVersion,
        localVersion: newVer,
        syncedAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );

  console.log(
    `Synced CNCVerse to v${newVer} (upstream ${latestSha.slice(0, 7)}, v${upstreamVersion}).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
