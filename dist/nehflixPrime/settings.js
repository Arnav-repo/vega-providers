// @vega-provider nehflixPrime
// @vega-version 1.0.0
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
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
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// providers/nehflixPrime/settings.ts
var settings_exports = {};
__export(settings_exports, {
  getSettingsSchema: () => getSettingsSchema
});

var getSettingsSchema = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    providerContext
  }) {
    return [
      {
        key: "t_hash_p",
        type: "text",
        label: "Prime Video Session Cookie (t_hash_p)",
        description: "Optional: Override the t_hash_p cookie used with net11.cc/pv if the remote config token expires.",
        placeholder: "e.g. ea005344...",
        defaultValue: ""
      },
      {
        key: "baseUrlOverride",
        type: "text",
        label: "Custom Mirror Domain",
        description: "Custom domain override (default: https://net11.cc)",
        placeholder: "https://net11.cc",
        defaultValue: ""
      },
      {
        key: "fallbackToNetMirror",
        type: "toggle",
        label: "Auto-fallback to NetMirror Mobile",
        description: "If net11.cc/pv rejects the session cookie, automatically fall back to NetMirror mobile auto-unlock.",
        defaultValue: true
      }
    ];
  });
}, "getSettingsSchema");
exports.getSettingsSchema = getSettingsSchema;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  getSettingsSchema
});
