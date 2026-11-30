"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSearchPosts = exports.getPosts = void 0;
const axios = require("axios");
const cheerio = require("cheerio");

const BASE_URL = "https://xprimehub.pics";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  Referer: BASE_URL + "/",
};

function parsePosts(html) {
  const $ = cheerio.load(html);
  const posts = [];
  const seen = new Set();

  $(".generate-columns-container article").each((_, el) => {
    const titleEl = $(el).find("h2.entry-title a").first();
    let link = titleEl.attr("href")?.trim();
    let title = titleEl.text().trim();

    if (!link || !title || seen.has(link)) return;
    if (link.startsWith("/")) link = BASE_URL + link;
    seen.add(link);

    title = title.replace(/\|\s*Free Download$/i, "").trim();

    const imgEl = $(el).find(".post-image img").first();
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

const getPosts = async function ({ filter = "/", page = 1, signal }) {
  try {
    let path = filter || "/";
    if (!path.startsWith("/")) path = "/" + path;
    if (!path.endsWith("/")) path += "/";

    const url =
      page > 1 ? `${BASE_URL}${path}page/${page}/` : `${BASE_URL}${path}`;

    const res = await axios.get(url, { headers, signal });
    return parsePosts(res.data);
  } catch (err) {
    console.error("XPrimeHub getPosts error:", err.message);
    return [];
  }
};
exports.getPosts = getPosts;

const getSearchPosts = async function ({ searchQuery, page = 1, signal }) {
  try {
    const query = encodeURIComponent(String(searchQuery || "").trim());
    const url =
      page > 1
        ? `${BASE_URL}/page/${page}/?s=${query}`
        : `${BASE_URL}/?s=${query}`;

    const res = await axios.get(url, { headers, signal });
    return parsePosts(res.data);
  } catch (err) {
    console.error("XPrimeHub getSearchPosts error:", err.message);
    return [];
  }
};
exports.getSearchPosts = getSearchPosts;
