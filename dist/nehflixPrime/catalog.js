// @vega-provider nehflixPrime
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

// providers/nehflixPrime/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});

var catalog = [
  {
    title: "Home",
    filter: "all"
  },
  {
    title: "Top 10 Movies in Prime",
    filter: "Top 10 Movies in Prime"
  },
  {
    title: "Top 10 Series in Prime",
    filter: "Top 10 Series in Prime"
  },
  {
    title: "Featured Originals: Movies",
    filter: "Featured Originals: Movies"
  },
  {
    title: "Featured Originals: Series",
    filter: "Featured Originals: Series"
  },
  {
    title: "Top Movies",
    filter: "Top Movies"
  }
];
var genres = [
  { title: "Horror Movies", filter: "Horror Movies" },
  { title: "Drama Movies", filter: "Drama Movies" },
  { title: "Binge-worthy TV", filter: "Binge-worthy TV" },
  { title: "TV Shows To Suit You", filter: "TV Shows To Suit You" },
  { title: "Movie Gallery", filter: "Movie Gallery" }
];
exports.catalog = catalog;
exports.genres = genres;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  catalog,
  genres
});
