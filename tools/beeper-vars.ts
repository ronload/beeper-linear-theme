// Extract the Beeper variables the chat list has to re-resolve.
//
// Beeper defines most colors on :root as chains of custom properties, e.g.
// --semantic-colors-text-primary: var(--appearance-color-text-primary).
// A custom property is resolved where it is declared and inherited as a
// computed value, so setting the sidebar colors on .left does not change
// --semantic-colors-text-primary there. The themes therefore repeat Beeper's
// own definition of every variable that depends on a themed variable inside
// .left. This script finds those definitions in Beeper's app bundle and writes
// them to beeper-vars.json, which build-themes.ts reads.
//
// Run it again after a Beeper update.
//
// Usage:
//   node beeper-vars.ts [app.asar]

import fs from "node:fs";
import path from "node:path";
import { KEEP_IN_PREF_ICONS, overriddenVars } from "./build-themes.ts";

const DEFAULT_ASAR = "/Applications/Beeper Desktop.app/Contents/Resources/app.asar";
type Mode = "light" | "dark";

// Read files out of an Electron asar archive.
function openAsar(asarPath: string) {
  const fd = fs.openSync(asarPath, "r");
  const head = Buffer.alloc(16);
  fs.readSync(fd, head, 0, 16, 0);
  const headerSize = head.readUInt32LE(4);
  const jsonSize = head.readUInt32LE(12);
  const json = Buffer.alloc(jsonSize);
  fs.readSync(fd, json, 0, jsonSize, 16);
  const header = JSON.parse(json.toString("utf8"));
  const dataOffset = 8 + headerSize;
  type Entry = { files?: Record<string, Entry>; size: number; offset: string; unpacked?: boolean };
  const files = new Map<string, Entry>();
  (function walk(node: Entry, prefix: string) {
    for (const [name, entry] of Object.entries(node.files ?? {})) {
      const p = prefix ? `${prefix}/${name}` : name;
      if (entry.files) walk(entry, p);
      else if (!entry.unpacked) files.set(p, entry);
    }
  })(header, "");
  const read = (p: string) => {
    const entry = files.get(p);
    if (!entry) throw new Error(`not in asar: ${p}`);
    const buf = Buffer.alloc(entry.size);
    fs.readSync(fd, buf, 0, entry.size, dataOffset + Number(entry.offset));
    return buf.toString("utf8");
  };
  return { paths: [...files.keys()], read };
}

// Custom properties declared directly on :root, per color scheme. Beeper's
// light colors are the plain :root values and dark mode overrides them inside
// @media (prefers-color-scheme: dark).
function rootDefinitions(css: string): Record<Mode, Record<string, string>> {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const light: Record<string, string> = {};
  const darkOnly: Record<string, string> = {};
  const stack: string[] = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (c === "{") {
      stack.push(css.slice(start, i).trim());
      start = i + 1;
    } else if (c === "}") {
      const selector = (stack.pop() ?? "").replace(/\s+/g, " ");
      const body = css.slice(start, i);
      start = i + 1;
      if (selector.startsWith("@") || !selector.startsWith(":root")) continue;
      const media = stack.filter((s) => s.startsWith("@")).join(" ");
      const isDark = /prefers-color-scheme:\s*dark/.test(media) && selector.startsWith(":root");
      const isLight = !media && selector === ":root";
      if (!isDark && !isLight) continue;
      for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]*)/g)) (isDark ? darkOnly : light)[m[1]] = m[2].trim();
    }
  }
  return { light, dark: { ...light, ...darkOnly } };
}

// Variables whose definition depends, directly or through other variables, on
// one the themes override.
function dependents(defs: Record<string, string>, overridden: Set<string>): Record<string, string> {
  const memo = new Map<string, boolean>();
  const depends = (name: string, seen: Set<string>): boolean => {
    if (overridden.has(name)) return true;
    if (memo.has(name)) return memo.get(name)!;
    if (seen.has(name) || !(name in defs)) return false;
    seen.add(name);
    const result = [...defs[name].matchAll(/var\(\s*(--[\w-]+)/g)].some((m) => depends(m[1], seen));
    memo.set(name, result);
    return result;
  };
  const out: Record<string, string> = {};
  for (const name of Object.keys(defs).sort()) {
    if (!overridden.has(name) && depends(name, new Set())) out[name] = defs[name];
  }
  return out;
}

function main(): void {
  const asarPath = process.argv[2] ?? DEFAULT_ASAR;
  const asar = openAsar(asarPath);
  const version = JSON.parse(asar.read("package.json")).version as string;
  const cssFiles = asar.paths.filter((p) => /^build\/renderer\/[^/]+\.css$/.test(p)).sort();
  const merged: Record<Mode, Record<string, string>> = { light: {}, dark: {} };
  for (const p of cssFiles) {
    const defs = rootDefinitions(asar.read(p));
    Object.assign(merged.light, defs.light);
    Object.assign(merged.dark, defs.dark);
  }
  if (!merged.light["--appearance-color-bg-primary"]) throw new Error("Beeper's color variables not found");

  const pick = (defs: Record<string, string>) => {
    const missing = KEEP_IN_PREF_ICONS.filter((name) => !(name in defs));
    if (missing.length) throw new Error(`not defined by Beeper: ${missing.join(", ")}`);
    return Object.fromEntries(KEEP_IN_PREF_ICONS.map((name) => [name, defs[name]]));
  };
  const out = {
    beeper: version,
    light: dependents(merged.light, new Set(overriddenVars("light"))),
    dark: dependents(merged.dark, new Set(overriddenVars("dark"))),
    originals: { light: pick(merged.light), dark: pick(merged.dark) },
  };
  const file = path.join(import.meta.dirname, "beeper-vars.json");
  fs.writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`${file}: Beeper ${version}, ${Object.keys(out.light).length} light and ${Object.keys(out.dark).length} dark variables`);
}

main();
