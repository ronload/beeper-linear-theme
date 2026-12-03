#!/usr/bin/env node
// Generate Linear theme palettes by running Linear's own theme generator.
//
// Linear has no static color file: every color is computed at runtime by
// `generateTheme({ base, accent, contrast })` (LCH inputs). This script finds
// that generator inside Linear's `startup-entry.*.js` bundle, evaluates it in
// isolation, and writes one JSON palette per built-in preset.
//
// Usage:
//   node generate.js <startup-entry.js> [outDir] [--format RGB|LCH] [--no-retina]
//
// --format   color syntax of the output (default RGB, i.e. hex)
// --no-retina compute thin borders for 1x displays (default: Retina, like a Mac)

const fs = require("fs");
const path = require("path");

// Preset inputs, copied from the theme switch in Linear's startup-root bundle
// (December 2026). "ash" reuses "light" in Linear's source.
const purple = [47.917542332560124, 59.30267706856808, 288.42138382943733];
const magicBase = [9.471238550983063, 6.567551740110208, 282.86346318829925];
const magicAccent = [42.88728020688962, 62.44614553554432, 291.56738711442864];
const pureLightSidebar = { accent: [47, 59, 288], base: [100.00000139649632, 0, 139.08833708507368, 1] };
const PRESETS = {
  dark: { base: [5.52, 0.4, 272], accent: purple, contrast: 27 },
  darkHighContrast: { base: [8, 0.75, 272], accent: purple, contrast: 90 },
  classicDark: { base: "#1F2023", accent: "#5E6AD2", contrast: 30 },
  classicDarkHighContrast: { base: "#1F2023", accent: "#5E6AD2", contrast: 90 },
  light: { base: [97.94, 0.5, 282], accent: [53, 52.26, 286.91], contrast: 30 },
  lightHighContrast: { base: [98.7, 0.5, 282.86346318829925], accent: [53, 52.26, 286.91], contrast: 90 },
  magicBlue: { base: magicBase, accent: magicAccent, contrast: 30 },
  magicBlueHighContrast: { base: magicBase, accent: magicAccent, contrast: 90 },
  pureLight: { base: [100, 0, 142.924], accent: [47, 59, 288], contrast: 20, sidebarInput: { ...pureLightSidebar, contrast: 25 } },
  pureLightHighContrast: { base: [100, 0, 142.924], accent: [47, 59, 288], contrast: 90, sidebarInput: { ...pureLightSidebar, contrast: 90 } },
  dawn: { base: [14.554741404281213, 8.88793262250109, 312.93525972745067], accent: [43.99422980979955, 46.714115408283995, 350.9405627741938], contrast: 30 },
  midnight: { base: [4.337157466654503, 0.5256103743012398, 285.2475959268222], accent: [55.228979380723004, 51.14817017685705, 22.759793579137785], contrast: 30 },
  pale: { base: [18.655776444094656, 11.611499156128074, 279.05067828669837], accent: [45.12047456637126, 60.96995862526286, 303.5697382715362], contrast: 30 },
  harlequin: { base: [97.295, 6.534, 323.203], accent: [55.57, 83.824, 305.542], contrast: 15, sidebarInput: { base: [28.556, 36.043, 305.892], accent: [55.57, 83.824, 305.542], contrast: 100 } },
};

// Locate the color namespace and the generator by stable code shapes rather
// than by minified names, which change on every Linear release.
function loadGenerator(bundlePath, { retina = true } = {}) {
  const src = fs.readFileSync(bundlePath, "utf8");
  const startMatch = src.match(
    /function ([\w$]+)\(e,t,n\)\{return Math\.max\(t,Math\.min\(n,e\)\)\}var ([\w$]+);\(function\(e\)\{let t=e\.HEX_REGEX_LOOSE/,
  );
  const genMatch = src.match(/([\w$]+);\(function\(e\)\{let t=e\.generateTheme=/);
  if (!startMatch || !genMatch) throw new Error("theme generator not found in bundle");
  const start = startMatch.index;
  const colorNs = startMatch[2];
  const genNs = genMatch[1];
  const iifeEnd = src.indexOf(`})(${genNs}||={});`, genMatch.index);
  if (iifeEnd < 0) throw new Error("end of generator not found");

  // object-hash is pulled in through the bundler runtime: `var x=e(Foo(),1)`.
  const hashImport = src.slice(start, iifeEnd).match(/=([\w$]+)\(([\w$]+)\(\),1\)/);
  const params = hashImport ? [hashImport[1], hashImport[2]] : ["__unused1", "__unused2"];
  const args = [() => ({ default: (o) => JSON.stringify(o) }), () => null];

  globalThis.window = { matchMedia: () => ({ matches: retina }) };

  // The generator needs a few helpers declared after it. Grow the slice one
  // top-level declaration at a time until the generator runs.
  const decl = /(?<=[;}])(?:function [\w$]+\(|var [\w$]+=|let [\w$]+=|const [\w$]+=)/g;
  decl.lastIndex = iifeEnd;
  const probe = { base: PRESETS.dark.base, accent: PRESETS.dark.accent, contrast: 27, colorFormat: "RGB" };
  let lastError;
  for (let i = 0, m; i < 60 && (m = decl.exec(src)); i++) {
    try {
      const factory = new Function(...params, `${src.slice(start, m.index)};\nreturn { gen: ${genNs}, color: ${colorNs} };`);
      const lib = factory(...args);
      if (lib.gen.generateTheme(probe).color?.bgBase) return lib;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`could not isolate the theme generator: ${lastError}`);
}

function buildPalette(lib, name, format = "RGB") {
  const input = { ...PRESETS[name] };
  for (const key of ["base", "accent"]) {
    if (typeof input[key] === "string") input[key] = lib.color.fromCss(input[key]);
  }
  const theme = lib.gen.generateTheme({ ...input, colorFormat: format });
  return {
    preset: name,
    input: { base: input.base, accent: input.accent, contrast: input.contrast },
    isDark: theme.isDark,
    color: theme.color,
    sidebar: theme.sidebarTheme().color,
  };
}

const kebab = (s) => s.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();

function main() {
  const argv = process.argv.slice(2);
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const formatIdx = argv.indexOf("--format");
  const format = formatIdx >= 0 ? argv[formatIdx + 1].toUpperCase() : "RGB";
  const positional = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--format");
  const [bundlePath, outDir = path.join(__dirname, "..", "palettes")] = positional;
  if (!bundlePath) {
    console.error("usage: node generate.js <startup-entry.js> [outDir] [--format RGB|LCH] [--no-retina]");
    process.exit(1);
  }
  const lib = loadGenerator(bundlePath, { retina: !flags.has("--no-retina") });
  fs.mkdirSync(outDir, { recursive: true });
  for (const name of Object.keys(PRESETS)) {
    const file = path.join(outDir, `${kebab(name)}.json`);
    fs.writeFileSync(file, `${JSON.stringify(buildPalette(lib, name, format), null, 2)}\n`);
    console.log(file);
  }
}

module.exports = { PRESETS, loadGenerator, buildPalette };
if (require.main === module) main();
