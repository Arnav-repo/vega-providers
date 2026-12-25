// @vega-provider nehflix
// @vega-version 1.0.0
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// providers/nehflix/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});

var catalog = [
  {
    title: "Trending Now",
    filter: "home-categories"
  },
  {
    title: "Movies",
    filter: "movies"
  },
  {
    title: "TV Shows",
    filter: "tv"
  },
  {
    title: "Anime",
    filter: "anime"
  },
  {
    title: "K-Dramas",
    filter: "kdrama"
  },
  {
    title: "Explore",
    filter: "explore"
  }
];
var genres = [
  { title: "Action Thrillers", filter: "genre:43048" },
  { title: "Sci-Fi Movies", filter: "genre:3276033" },
  { title: "Horror Movies", filter: "genre:8711" },
  { title: "US TV Shows", filter: "genre:72404" },
  { title: "TV Comedies", filter: "genre:10375" },
  { title: "Made in India", filter: "genre:100381" },
  { title: "Documentaries", filter: "genre:6839" },
  { title: "Exciting Movies", filter: "genre:5343" }
];
exports.catalog = catalog;
exports.genres = genres;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  catalog,
  genres
});
