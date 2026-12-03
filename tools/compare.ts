// Compare a live snapshot from probe.ts with the generator output.
//
// Usage:
//   node compare.ts <startup-entry.js> <live.json> <mappingDir> [preset]
//
// mappingDir holds Linear JS files that map semantic names to the hashed
// StyleX variables (e.g. bgBase -> --sx-1ubxoo9). The ThemeProvider.*.js
// chunks from the cache work:
//   node extract-cache.ts <mappingDir> 'ThemeProvider[^/]*\.js$'

import fs from "node:fs";
import path from "node:path";
import { loadGenerator, resolveInput, type Theme } from "./generate.ts";

interface LiveRule {
  selector: string;
  vars: Record<string, string>;
}

interface Candidate {
  label: string;
  theme: Theme;
}

interface Score {
  same: number;
  unmapped: number;
  skipped: number;
  diffs: string[];
}

const [bundlePath, livePath, mappingDir, preset = "dark"] = process.argv.slice(2);
if (!bundlePath || !livePath || !mappingDir) {
  console.error("usage: node compare.ts <startup-entry.js> <live.json> <mappingDir> [preset]");
  process.exit(1);
}

const lib = loadGenerator(bundlePath);
const live = JSON.parse(fs.readFileSync(livePath, "utf8")) as { rules: LiveRule[] };

const varToName: Record<string, string> = {};
for (const f of fs.readdirSync(mappingDir)) {
  const text = fs.readFileSync(path.join(mappingDir, f), "utf8");
  for (const m of text.matchAll(/([A-Za-z0-9_]+):`var\((--sx-[a-z0-9]+)\)`/g)) varToName[m[2]] ||= m[1];
}

const input = resolveInput(lib, preset);
const themes: Record<string, Theme> = {
  RGB: lib.gen.generateTheme({ ...input, colorFormat: "RGB" }),
  LCH: lib.gen.generateTheme({ ...input, colorFormat: "LCH" }),
};

// Each nested theme-provider block corresponds to one derived theme.
const derivedOf = (t: Theme): Record<string, Theme> => ({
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
const candidates: Candidate[] = [];
for (const [format, t] of Object.entries(themes)) {
  for (const [name, d] of Object.entries(derivedOf(t))) candidates.push({ label: `${name} (${format})`, theme: d });
}

function score(vars: Record<string, string>, theme: Theme): Score {
  let same = 0, unmapped = 0, skipped = 0;
  const diffs: string[] = [];
  for (const [hash, value] of Object.entries(vars)) {
    const name = varToName[hash];
    if (!name) { unmapped++; continue; }
    const own = theme[name];
    const expected = theme.color[name] ?? (typeof own === "string" ? own : undefined);
    if (expected === undefined) { skipped++; continue; }
    if (expected === value) same++;
    else diffs.push(`  ${name}: live ${value}, generated ${expected}`);
  }
  return { same, unmapped, skipped, diffs };
}

const bgVar = Object.keys(varToName).find((k) => varToName[k] === "bgBase");
if (!bgVar) {
  console.error(`no bgBase mapping found in ${mappingDir}`);
  process.exit(1);
}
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
