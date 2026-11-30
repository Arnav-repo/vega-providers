"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMeta = void 0;
const axios = require("axios");
const cheerio = require("cheerio");

const BASE_URL = "https://xprimehub.pics";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  Referer: BASE_URL + "/",
};

const getMeta = async function ({ link, signal }) {
  try {
    const res = await axios.get(link, { headers, signal });
    const $ = cheerio.load(res.data);

    const title = (
      $("h1.single-post-title").text() ||
      $("h1.entry-title").text() ||
      $('meta[property="og:title"]').attr("content") ||
      ""
    )
      .replace(/\|\s*Free Download$/i, "")
      .trim();

    const synopsis = (
      $(".xp-plot-box").text() ||
      $(".single-entry-body p").first().text() ||
      ""
    ).trim();

    const image =
      $('meta[property="og:image"]').attr("content") ||
      $(".single-entry-body img").first().attr("src") ||
      "";

    const linkList = [];
    const seen = new Set();
    const body = $(".single-entry-body, .entry-content").first();

    let anchors = body.find(
      "a.xp-download-btn, a.btn-download, a.post-download-btn"
    );
    if (!anchors.length) {
      anchors = body.find('a[href*="nexdrive"], a[href*="vcloud"]');
    }

    anchors.each((idx, el) => {
      const href = $(el).attr("href")?.trim();
      if (
        !href ||
        href.startsWith("#") ||
        href.includes("t.me/") ||
        href.includes("vglist") ||
        seen.has(href)
      ) {
        return;
      }
      seen.add(href);

      const prevHeading = $(el)
        .closest("div, p")
        .prevAll(".xp-download-title, h2, h3, h4")
        .first()
        .text()
        .trim();

      const btnText = $(el).text().trim() || `Download ${idx + 1}`;
      const label = prevHeading ? `${prevHeading} - ${btnText}` : btnText;
      const quality =
        (prevHeading + " " + btnText).match(/\b(480p|720p|1080p|4K)\b/i)?.[1] ||
        "720p";

      linkList.push({
        title: label,
        quality,
        episodesLink: "",
        directLinks: [
          {
            title: btnText,
            link: href,
            type: "movie",
          },
        ],
      });
    });

    return {
      title,
      synopsis,
      image,
      imdbId: "",
      type: "movie",
      linkList,
    };
  } catch (err) {
    console.error("XPrimeHub getMeta error:", err.message);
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
exports.getMeta = getMeta;
