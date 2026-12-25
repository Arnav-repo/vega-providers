// @vega-provider hicine
// @vega-version 1.0.1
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

// providers/hicine/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});

var catalog = [
  { title: "Latest Hollywood", filter: "list:src=v&cat=latest" },
  { title: "Latest Bollywood", filter: "list:src=r&cat=latest" },
  { title: "Netflix", filter: "list:src=v&cat=netflix" },
  { title: "Prime Video", filter: "list:src=v&cat=prime" },
  { title: "JioHotstar", filter: "list:src=v&cat=hotstar" },
  { title: "Anime", filter: "list:src=v&cat=anime" },
  { title: "K-Drama", filter: "list:src=v&cat=korean" },
  { title: "MX Player", filter: "list:src=r&cat=mx" },
  { title: "Movies", filter: "browse:type=movie" },
  { title: "Series", filter: "browse:type=series" }
];
var genres = [
  { title: "Action", filter: "browse:genre=action" },
  { title: "Adventure", filter: "browse:genre=adventure" },
  { title: "Comedy", filter: "browse:genre=comedy" },
  { title: "Drama", filter: "browse:genre=drama" },
  { title: "Thriller", filter: "browse:genre=thriller" },
  { title: "Horror", filter: "browse:genre=horror" },
  { title: "Romance", filter: "browse:genre=romance" },
  { title: "Sci-Fi", filter: "browse:genre=sci-fi" },
  { title: "Fantasy", filter: "browse:genre=fantasy" },
  { title: "Crime", filter: "browse:genre=crime" },
  { title: "Mystery", filter: "browse:genre=mystery" },
  { title: "Animation", filter: "browse:genre=animation" },
  { title: "Family", filter: "browse:genre=family" },
  { title: "Documentary", filter: "browse:genre=documentary" },
  { title: "Hindi", filter: "browse:lang=hindi" },
  { title: "Dual Audio", filter: "browse:lang=dual-audio" },
  { title: "Tamil", filter: "browse:lang=tamil" },
  { title: "Telugu", filter: "browse:lang=telugu" },
  { title: "Korean", filter: "browse:lang=korean" },
  { title: "Hollywood", filter: "browse:industry=hollywood" },
  { title: "Bollywood", filter: "browse:industry=bollywood" }
];
exports.catalog = catalog;
exports.genres = genres;
// Annotate the CommonJS export names for ESM import in node:

