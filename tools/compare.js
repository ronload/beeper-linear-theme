#!/usr/bin/env node
// Compare a live snapshot from probe.js with the generator output.
//
// Usage:
//   node compare.js <startup-entry.js> <live.json> <mappingDir> [preset]
//
// mappingDir holds Linear JS files that map semantic names to the hashed
// StyleX variables (e.g. bgBase -> --sx-1ubxoo9). The ThemeProvider.*.js
// chunks from the cache work:
//   python3 -I extract_cache.py <mappingDir> 'ThemeProvider[^/]*\.js$'

const fs = require("fs");
const path = require("path");
const { PRESETS, loadGenerator } = require("./generate.js");

const [bundlePath, livePath, mappingDir, preset = "dark"] = process.argv.slice(2);
if (!bundlePath || !livePath || !mappingDir) {
  console.error("usage: node compare.js <startup-entry.js> <live.json> <mappingDir> [preset]");
  process.exit(1);
}

const lib = loadGenerator(bundlePath);
const live = JSON.parse(fs.readFileSync(livePath, "utf8"));

const varToName = {};
for (const f of fs.readdirSync(mappingDir)) {
  const text = fs.readFileSync(path.join(mappingDir, f), "utf8");
  for (const m of text.matchAll(/([A-Za-z0-9_]+):`var\((--sx-[a-z0-9]+)\)`/g)) varToName[m[2]] ||= m[1];
}

const input = { ...PRESETS[preset] };
for (const key of ["base", "accent"]) {
  if (typeof input[key] === "string") input[key] = lib.color.fromCss(input[key]);
}
const themes = {
  RGB: lib.gen.generateTheme({ ...input, colorFormat: "RGB" }),
  LCH: lib.gen.generateTheme({ ...input, colorFormat: "LCH" }),
};

// Each nested theme-provider block corresponds to one derived theme.
const derivedOf = (t) => ({
  base: t,
  sidebar: t.sidebarTheme(),
  elevated: t.elevatedTheme(),
  sub: t.subTheme(),
  menu: t.menuTheme(),
  selected: t.selectedTheme(),
  focus: t.focusTheme(),
  "sidebar.elevated": t.sidebarTheme().elevatedTheme(),
  "sidebar.menu": t.sidebarTheme().menuTheme(),
  "elevated.elevated": t.elevatedTheme().elevatedTheme(),
});
const candidates = [];
for (const [format, t] of Object.entries(themes)) {
  for (const [name, d] of Object.entries(derivedOf(t))) candidates.push({ label: `${name} (${format})`, theme: d });
}

function score(vars, theme) {
  let same = 0, unmapped = 0, skipped = 0;
  const diffs = [];
  for (const [hash, value] of Object.entries(vars)) {
    const name = varToName[hash];
    if (!name) { unmapped++; continue; }
    const expected = theme.color[name] ?? (typeof theme[name] === "string" ? theme[name] : undefined);
    if (expected === undefined) { skipped++; continue; }
    if (expected === value) same++;
    else diffs.push(`  ${name}: live ${value}, generated ${expected}`);
  }
  return { same, unmapped, skipped, diffs };
}

const bgVar = Object.keys(varToName).find((k) => varToName[k] === "bgBase");
let failures = 0;
for (const rule of live.rules) {
  const liveBg = rule.vars[bgVar];
  // Only theme blocks set bgBase; the StyleX default blocks do not.
  if (!liveBg) continue;
  const where = rule.selector.slice(0, 40);
  // Several derived themes can share a bgBase, so keep the closest one.
  const best = candidates
    .filter((c) => c.theme.color.bgBase === liveBg)
    .map((c) => ({ ...c, result: score(rule.vars, c.theme) }))
    .sort((a, b) => b.result.same - a.result.same)[0];
  if (!best) {
    console.log(`${where}: no generated theme with bgBase ${liveBg}`);
    failures++;
    continue;
  }
  const { same, unmapped, skipped, diffs } = best.result;
  failures += diffs.length;
  console.log(`${where} vs ${best.label}: identical ${same}, different ${diffs.length}, unmapped ${unmapped}, not in generator ${skipped}`);
  if (diffs.length) console.log(diffs.join("\n"));
}
process.exit(failures ? 1 : 0);
