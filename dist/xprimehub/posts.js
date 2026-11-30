"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSearchPosts = exports.getPosts = void 0;
const axios = require("axios");
const cheerio = require("cheerio");

const BASE_URL = "https://xprimehub.pics";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Cookie: "xla=s4t",
  Referer: BASE_URL + "/",
};

function parsePosts(html) {
  const $ = cheerio.load(html);
  const posts = [];
  const seen = new Set();

  let articles = $(".generate-columns-container article");
  if (!articles.length) {
    articles = $("main article, article.post");
  }

  articles.each((_, el) => {
    const titleEl = $(el)
      .find("h2.entry-title a, .entry-title a, h2 a")
      .first();
    let link = (titleEl.attr("href") || "").trim();
    let title = titleEl.text().trim();

    if (!link || !title || seen.has(link)) return;
    if (link.startsWith("/")) link = BASE_URL + link;
    seen.add(link);

    title = title.replace(/\|\s*Free Download$/i, "").trim();

    const imgEl = $(el).find(".post-image img, img").first();
    let image =
      imgEl.attr("data-src") ||
      imgEl.attr("data-lazy-src") ||
      imgEl.attr("src") ||
      "";
    if (image && image.startsWith("/")) image = BASE_URL + image;

    posts.push({
      title,
      link,
      image,
    });
  });

  return posts;
}

const getPosts = async function (params = {}) {
  const filter = params.filter || params.url || "/";
  const page = Number(params.page) || 1;
  const signal = params.signal;

  try {
    let path = String(filter || "/");
    if (!path.startsWith("/")) path = "/" + path;
    if (!path.endsWith("/")) path += "/";

    const url =
      page > 1 ? `${BASE_URL}${path}page/${page}/` : `${BASE_URL}${path}`;

    const res = await axios.get(url, {
      headers,
      signal,
      timeout: 15000,
    });

    const posts = parsePosts(res.data);
    if (posts.length) return posts;

    throw new Error(
      `0 cards parsed (status ${res.status}, len ${String(res.data).length})`
    );
  } catch (err) {
    throw new Error(`XPrimeHub getPosts failed: ${err.message}`);
  }
};
exports.getPosts = getPosts;

const getSearchPosts = async function (params = {}) {
  const searchQuery = params.searchQuery || params.query || "";
  const page = Number(params.page) || 1;
  const signal = params.signal;

  try {
    const query = encodeURIComponent(String(searchQuery).trim());
    const url =
      page > 1
        ? `${BASE_URL}/page/${page}/?s=${query}`
        : `${BASE_URL}/?s=${query}`;

    const res = await axios.get(url, {
      headers,
      signal,
      timeout: 15000,
    });

    return parsePosts(res.data);
  } catch (err) {
    throw new Error(`XPrimeHub getSearchPosts failed: ${err.message}`);
  }
};
exports.getSearchPosts = getSearchPosts;
