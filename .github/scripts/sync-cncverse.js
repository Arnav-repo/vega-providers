const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..", "..");
const UPSTREAM_REPO = "Zenda-Cross/vega-providers";
const CNC_DIR = path.join(ROOT, "providers", "cncverse");
const DIST_DIR = path.join(ROOT, "dist", "cncverse");
const MANIFEST_PATH = path.join(ROOT, "manifest.json");
const README_PATH = path.join(ROOT, "README.md");
const TRACKING_PATH = path.join(ROOT, "providers", "tracking.ts");
const STATE_PATH = path.join(ROOT, ".github", "cncverse-upstream.json");

const DRY_RUN = process.argv.includes("--dry-run");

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

async function fetchRawBuffer(repoPath) {
  const url = `https://raw.githubusercontent.com/${UPSTREAM_REPO}/main/${repoPath}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "Arnav-repo-vega-providers-sync" },
  });
  if (!res.ok) {
    throw new Error(`GET ${url} failed: ${res.status} ${res.statusText}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function syncDirectory(remoteDir, localDir, filterFn, nextContents) {
  const items = await fetchJson(
    `https://api.github.com/repos/${UPSTREAM_REPO}/contents/${remoteDir}`,
  );
  const files = items.filter((f) => f.type === "file" && filterFn(f.name));
  let changed = false;

  for (const item of files) {
    const content = await fetchRawBuffer(`${remoteDir}/${item.name}`);
    const target = path.join(localDir, item.name);
    const current = fs.existsSync(target) ? fs.readFileSync(target) : null;
    if (!current || !current.equals(content)) {
      changed = true;
      nextContents.set(target, content);
      console.log(`Changed: ${path.relative(ROOT, target)}`);
    }
  }

  return changed;
}

async function main() {
  const state = fs.existsSync(STATE_PATH)
    ? JSON.parse(fs.readFileSync(STATE_PATH, "utf8"))
    : {};

  const commits = await fetchJson(
    `https://api.github.com/repos/${UPSTREAM_REPO}/commits?path=providers/cncverse&per_page=1`,
  );
  const latestSha = commits[0]?.sha || "";
  const upstreamManifestBuf = await fetchRawBuffer("manifest.json");
  const upstreamManifest = JSON.parse(upstreamManifestBuf.toString("utf8"));
  const upstreamEntry = upstreamManifest.find((e) => e.value === "cncverse");
  const upstreamVersion = upstreamEntry?.version || "";

  const nextContents = new Map();
  let changed = false;

  if (
    await syncDirectory(
      "providers/cncverse",
      CNC_DIR,
      (name) => name.endsWith(".ts"),
      nextContents,
    )
  ) {
    changed = true;
  }

  if (
    await syncDirectory(
      "dist/cncverse",
      DIST_DIR,
      (name) => name.endsWith(".js"),
      nextContents,
    )
  ) {
    changed = true;
  }

  const trackingBuf = await fetchRawBuffer("providers/tracking.ts");
  const currentTracking = fs.existsSync(TRACKING_PATH)
    ? fs.readFileSync(TRACKING_PATH)
    : null;
  if (!currentTracking || !currentTracking.equals(trackingBuf)) {
    changed = true;
    nextContents.set(TRACKING_PATH, trackingBuf);
    console.log("Changed: providers/tracking.ts");
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const localEntry = manifest.find((e) => e.value === "cncverse");
  const versionChanged =
    upstreamVersion &&
    (upstreamVersion !== state.upstreamVersion ||
      upstreamVersion !== localEntry?.version);

  if (!changed && !versionChanged) {
    console.log(
      `CNCVerse is already up to date with upstream (${latestSha.slice(0, 7)}, v${upstreamVersion}).`,
    );
    return;
  }

  if (DRY_RUN) {
    console.log(
      `[dry-run] Would sync verbatim CNCVerse from ${latestSha.slice(0, 7)} (upstream v${upstreamVersion}).`,
    );
    return;
  }

  for (const [target, content] of nextContents.entries()) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }

  if (!localEntry) {
    manifest.push(upstreamEntry);
  } else {
    Object.assign(localEntry, upstreamEntry);
  }
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);

  if (fs.existsSync(README_PATH) && upstreamVersion) {
    const readme = fs.readFileSync(README_PATH, "utf8");
    const updatedReadme = readme.replace(
      /(\| \*\*CNCVerse\*\* \| `cncverse` \| Global \| `)[^`]+(` \|)/,
      `$1${upstreamVersion}$2`,
    );
    if (updatedReadme !== readme) {
      fs.writeFileSync(README_PATH, updatedReadme, "utf8");
    }
  }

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
        localVersion: upstreamVersion,
        syncedAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );

  console.log(
    `Synced verbatim CNCVerse v${upstreamVersion} (upstream ${latestSha.slice(0, 7)}).`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
