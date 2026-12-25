// @vega-provider kmMovies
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

// providers/kmMovies/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});

var catalog = [
  { title: "Latest", filter: "" },
  { title: "Trending", filter: "trending/" },
  { title: "Movies", filter: "category/movies/" },
  { title: "TV Series", filter: "category/tv-series/" },
  { title: "Bollywood", filter: "category/bollywood/" },
  { title: "Hollywood", filter: "category/hollywood/" },
  { title: "South", filter: "category/south/" },
  { title: "Dual Audio", filter: "category/dual-audio/" },
  { title: "4K", filter: "category/4k/" },
  { title: "Anime", filter: "category/anime/" },
  { title: "KDrama", filter: "category/kdrama/" }
];
var genres = [
  { title: "Action", filter: "genre/action/" },
  { title: "Adventure", filter: "genre/adventure/" },
  { title: "Animation", filter: "genre/animation/" },
  { title: "Comedy", filter: "genre/comedy/" },
  { title: "Crime", filter: "genre/crime/" },
  { title: "Documentary", filter: "genre/documentary/" },
  { title: "Drama", filter: "genre/drama/" },
  { title: "Family", filter: "genre/family/" },
  { title: "Fantasy", filter: "genre/fantasy/" },
  { title: "Horror", filter: "genre/horror/" },
  { title: "Mystery", filter: "genre/mystery/" },
  { title: "Romance", filter: "genre/romance/" },
  { title: "Sci-Fi", filter: "genre/science-fiction/" },
  { title: "Thriller", filter: "genre/thriller/" },
  { title: "Hindi", filter: "category/hindi/" },
  { title: "English", filter: "category/english/" },
  { title: "Tamil", filter: "category/tamil/" },
  { title: "Telugu", filter: "category/telugu/" },
  { title: "Kannada", filter: "category/kannada/" }
];
exports.catalog = catalog;
exports.genres = genres;
// Annotate the CommonJS export names for ESM import in node:

