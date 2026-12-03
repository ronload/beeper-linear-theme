// Generate Linear theme palettes by running Linear's own theme generator.
//
// Linear has no static color file: every color is computed at runtime by
// `generateTheme({ base, accent, contrast })` (LCH inputs). This script finds
// that generator inside Linear's `startup-entry.*.js` bundle, evaluates it in
// isolation, and writes one JSON palette per built-in preset.
//
// Usage:
//   node generate.ts <startup-entry.js> [outDir] [--format RGB|LCH] [--no-retina]
//
// --format    color syntax of the output (default RGB, i.e. hex)
// --no-retina compute thin borders for 1x displays (default: Retina, like a Mac)

import fs from "node:fs";
import path from "node:path";

export type Lch = number[];
export type ColorFormat = "RGB" | "LCH";

interface ThemeInput {
  base: Lch;
  accent: Lch;
  contrast: number;
}

export interface Preset {
  // An LCH triple, or a CSS color that Linear converts with `fromCss`.
  base: Lch | string;
  accent: Lch | string;
  contrast: number;
  sidebarInput?: ThemeInput;
}

export interface GeneratorInput extends ThemeInput {
  colorFormat: ColorFormat;
  sidebarInput?: ThemeInput;
}

// The parts of Linear's theme object these tools use.
export interface Theme {
  isDark: boolean;
  color: Record<string, string>;
  sidebarTheme(): Theme;
  elevatedTheme(): Theme;
  subTheme(): Theme;
  menuTheme(): Theme;
  selectedTheme(): Theme;
  focusTheme(): Theme;
  [key: string]: unknown;
}

export interface ThemeLib {
  gen: { generateTheme(input: GeneratorInput): Theme };
  color: { fromCss(css: string): Lch };
}

export interface Palette {
  preset: string;
  input: ThemeInput;
  isDark: boolean;
  // Main content theme.
  color: Record<string, string>;
  // Sidebar theme (Linear's left navigation).
  sidebar: Record<string, string>;
  // Raised surfaces such as popovers and cards.
  elevated: Record<string, string>;
  // Menus and dialogs.
  menu: Record<string, string>;
}

// Preset inputs, copied from the theme switch in Linear's startup-root bundle
// (December 2026). "ash" reuses "light" in Linear's source.
const purple: Lch = [47.917542332560124, 59.30267706856808, 288.42138382943733];
const magicBase: Lch = [9.471238550983063, 6.567551740110208, 282.86346318829925];
const magicAccent: Lch = [42.88728020688962, 62.44614553554432, 291.56738711442864];
const pureLightSidebar = { accent: [47, 59, 288], base: [100.00000139649632, 0, 139.08833708507368, 1] };
export const PRESETS: Record<string, Preset> = {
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
export function loadGenerator(bundlePath: string, { retina = true }: { retina?: boolean } = {}): ThemeLib {
  const src = fs.readFileSync(bundlePath, "utf8");
  const startMatch = src.match(
    /function ([\w$]+)\(e,t,n\)\{return Math\.max\(t,Math\.min\(n,e\)\)\}var ([\w$]+);\(function\(e\)\{let t=e\.HEX_REGEX_LOOSE/,
  );
  const genMatch = src.match(/([\w$]+);\(function\(e\)\{let t=e\.generateTheme=/);
  if (startMatch?.index === undefined || genMatch?.index === undefined) {
    throw new Error("theme generator not found in bundle");
  }
  const start = startMatch.index;
  const colorNs = startMatch[2];
  const genNs = genMatch[1];
  const iifeEnd = src.indexOf(`})(${genNs}||={});`, genMatch.index);
  if (iifeEnd < 0) throw new Error("end of generator not found");

  // object-hash is pulled in through the bundler runtime: `var x=e(Foo(),1)`.
  const hashImport = src.slice(start, iifeEnd).match(/=([\w$]+)\(([\w$]+)\(\),1\)/);
  const params = hashImport ? [hashImport[1], hashImport[2]] : ["__unused1", "__unused2"];
  const args = [() => ({ default: (o: unknown) => JSON.stringify(o) }), () => null];

  (globalThis as Record<string, unknown>).window = { matchMedia: () => ({ matches: retina }) };

  // The generator needs a few helpers declared after it. Grow the slice one
  // top-level declaration at a time until the generator runs.
  const decl = /(?<=[;}])(?:function [\w$]+\(|var [\w$]+=|let [\w$]+=|const [\w$]+=)/g;
  decl.lastIndex = iifeEnd;
  const probe: GeneratorInput = { ...(PRESETS.dark as ThemeInput), colorFormat: "RGB" };
  let lastError: unknown;
  for (let i = 0, m: RegExpExecArray | null; i < 60 && (m = decl.exec(src)); i++) {
    try {
      const body = `${src.slice(start, m.index)};\nreturn { gen: ${genNs}, color: ${colorNs} };`;
      const lib = new Function(...params, body)(...args) as ThemeLib;
      if (lib.gen.generateTheme(probe).color?.bgBase) return lib;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(`could not isolate the theme generator: ${lastError}`);
}

// Generator input for a preset, with CSS colors converted to LCH.
export function resolveInput(lib: ThemeLib, name: string): Omit<GeneratorInput, "colorFormat"> {
  const preset = PRESETS[name];
  if (!preset) throw new Error(`unknown preset: ${name}`);
  const toLch = (c: Lch | string) => (typeof c === "string" ? lib.color.fromCss(c) : c);
  return { ...preset, base: toLch(preset.base), accent: toLch(preset.accent) };
}

export function buildPalette(lib: ThemeLib, name: string, format: ColorFormat = "RGB"): Palette {
  const input = resolveInput(lib, name);
  const theme = lib.gen.generateTheme({ ...input, colorFormat: format });
  return {
    preset: name,
    input: { base: input.base, accent: input.accent, contrast: input.contrast },
    isDark: theme.isDark,
    color: theme.color,
    sidebar: theme.sidebarTheme().color,
    elevated: theme.elevatedTheme().color,
    menu: theme.menuTheme().color,
  };
}

const kebab = (s: string) => s.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase();

function main(): void {
  const argv = process.argv.slice(2);
  const flags = new Set(argv.filter((a) => a.startsWith("--")));
  const formatIdx = argv.indexOf("--format");
  const format = (formatIdx >= 0 ? argv[formatIdx + 1].toUpperCase() : "RGB") as ColorFormat;
  const positional = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--format");
  const [bundlePath, outDir = path.join(import.meta.dirname, "..", "palettes")] = positional;
  if (!bundlePath) {
    console.error("usage: node generate.ts <startup-entry.js> [outDir] [--format RGB|LCH] [--no-retina]");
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

if (import.meta.main) main();
