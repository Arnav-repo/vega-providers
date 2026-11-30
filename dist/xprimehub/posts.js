"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSearchPosts = exports.getPosts = void 0;
const axios = require("axios");
const cheerio = require("cheerio");

const BASE_URL = "https://xprimehub.pics";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Cookie: "xla=s4t",
  Referer: BASE_URL + "/",
};

function parseHtmlPosts(html) {
  const $ = cheerio.load(html);
  const posts = [];
  const seen = new Set();

  $("article").each((_, el) => {
    const titleEl = $(el)
      .find("h2.entry-title a, .entry-title a, h2 a, h3 a, a[rel='bookmark']")
      .first();
    let link = (titleEl.attr("href") || "").trim();
    let title = titleEl.text().trim();

    if (!link || !title || seen.has(link)) return;
    if (link.startsWith("/")) link = BASE_URL + link;
    if (!link.startsWith(BASE_URL)) return;
    seen.add(link);

    title = title.replace(/\|\s*Free Download$/i, "").trim();

    const imgEl = $(el).find("img").first();
    let image =
      imgEl.attr("data-src") ||
      imgEl.attr("data-lazy-src") ||
      imgEl.attr("src") ||
      "";
    if (image && image.startsWith("/")) image = BASE_URL + image;

    posts.push({ title, link, image });
  });

  return posts;
}

async function fetchWpApiPosts(page = 1, searchQuery = "", signal) {
  const params = new URLSearchParams({
    per_page: "20",
    page: String(page || 1),
  });
  if (searchQuery) {
    params.set("search", searchQuery.trim());
  }

  const res = await axios.get(`${BASE_URL}/wp-json/wp/v2/posts?${params.toString()}`, {
    headers: { ...headers, Accept: "application/json" },
    signal,
    timeout: 15000,
  });

  if (!Array.isArray(res.data)) return [];

  return res.data
    .map((item) => {
      const title = String(item?.title?.rendered || "")
        .replace(/<[^>]+>/g, "")
        .replace(/&#8211;|&ndash;/g, "-")
        .replace(/&#038;|&amp;/g, "&")
        .replace(/\|\s*Free Download$/i, "")
        .trim();
      const link = String(item?.link || "").trim();
      if (!title || !link) return null;
      return {
        title,
        link,
        image: "",
      };
    })
    .filter(Boolean);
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

    const htmlPosts = parseHtmlPosts(res.data);
    if (htmlPosts.length > 0) return htmlPosts;
  } catch (_) {}

  try {
    return await fetchWpApiPosts(page, "", signal);
  } catch (_) {
    return [];
  }
};
exports.getPosts = getPosts;

const getSearchPosts = async function (params = {}) {
  const searchQuery = String(params.searchQuery || params.query || "").trim();
  const page = Number(params.page) || 1;
  const signal = params.signal;

  if (!searchQuery) return [];

  try {
    const query = encodeURIComponent(searchQuery);
    const url =
      page > 1
        ? `${BASE_URL}/page/${page}/?s=${query}`
        : `${BASE_URL}/?s=${query}`;

    const res = await axios.get(url, {
      headers,
      signal,
      timeout: 15000,
    });

    const htmlPosts = parseHtmlPosts(res.data);
    if (htmlPosts.length > 0) return htmlPosts;
  } catch (_) {}

  try {
    return await fetchWpApiPosts(page, searchQuery, signal);
  } catch (_) {
    return [];
  }
};
exports.getSearchPosts = getSearchPosts;
