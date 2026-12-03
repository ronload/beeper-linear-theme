// Build the Beeper themes from the Linear palettes.
//
// Usage:
//   node build-themes.ts [palettesDir] [themesDir]
//
// Writes themes/linear-<preset>.css for every palettes/<preset>.json. A dark
// preset only applies while Beeper is in dark mode and a light preset only in
// light mode, so one light and one dark theme can share a custom.css.

import fs from "node:fs";
import path from "node:path";
import type { Palette } from "./generate.ts";

type Colors = Record<string, string>;
type Token = { name: string; value: string; note?: string };

// Linear colors for one scope. `t` is the theme of that scope: the main theme
// for the window, or the sidebar theme for the chat list, as in Linear's own
// sidebar.
function tokens(t: Colors, p: Palette): Token[] {
  return [
    { name: "sidebar-bg", value: p.sidebar.bgBase, note: "chat list and window frame" },
    { name: "bg-sub", value: t.bgSub },
    { name: "bg-base", value: t.bgBase, note: "conversation pane" },
    { name: "bg-shade", value: t.bgShade },
    { name: "bg-elevated", value: p.elevated.bgBase, note: "popovers, cards" },
    { name: "bg-menu", value: p.menu.bgBase, note: "menus, dialogs" },
    { name: "bg-menu-hover", value: p.menu.bgBaseHover },
    { name: "bg-menu-focus", value: p.menu.bgFocus },
    { name: "bg-selected-border", value: t.bgSelectedBorder },
    { name: "sidebar-active", value: p.sidebar.sidebarLinkBgActive, note: "selected chat" },
    { name: "control", value: t.controlSecondary },
    { name: "control-hover", value: t.controlSecondaryHover },
    { name: "bubble", value: t.conversationBubbleBg, note: "received messages" },
    { name: "composer", value: t.conversationComposerBg },
    { name: "composer-border", value: t.conversationComposerBorder },

    { name: "border", value: t.bgBorder },
    { name: "border-faint", value: t.bgBorderFaint },
    { name: "border-solid", value: t.bgBorderSolid },
    { name: "border-thin", value: t.bgBorderThin },
    { name: "border-solid-thin", value: t.bgBorderSolidThin },
    { name: "border-strong", value: t.bgBorderStrong },
    { name: "border-strong-hover", value: t.bgBorderStrongHover },
    { name: "border-alpha", value: t.bgBorderAlpha },
    { name: "border-faint-alpha", value: t.bgBorderFaintAlpha },
    { name: "border-solid-alpha", value: t.bgBorderSolidAlpha },

    { name: "label-base", value: t.labelBase },
    { name: "label-muted", value: t.labelMuted },
    { name: "label-faint", value: t.labelFaint },
    { name: "label-link", value: t.labelLink },

    { name: "accent", value: t.controlPrimary },
    { name: "accent-hover", value: t.controlPrimaryHover },
    { name: "accent-label", value: t.controlPrimaryLabel },

    { name: "red", value: t.redBase },
    { name: "red-text", value: t.redText },
    { name: "green", value: t.greenBase },
    { name: "green-text", value: t.greenText },
    { name: "overlay", value: t.bgModalOverlay },
    { name: "scrollbar", value: t.scrollbarBg },
  ];
}

const mix = (token: string, percent: number) => `color-mix(in srgb, var(--linear-${token}) ${percent}%, transparent)`;
const v = (token: string) => `var(--linear-${token})`;

// Beeper variable -> value. `mode` picks Beeper's light or dark accent set.
function mapping(mode: "light" | "dark"): [string, string][][] {
  const main = (suffix: string, value: string): [string, string] => [`--main-${mode}-${suffix}`, value];
  return [
    // Layout surfaces
    [
      ["--left-pane-bg", v("sidebar-bg")],
      ["--transparency-main-window-bg", v("sidebar-bg")],
    ],
    // Design system layer (--semantic-colors-* read these)
    [
      ["--appearance-color-bg-primary", v("bg-base")],
      ["--appearance-color-bg-secondary", v("bg-sub")],
      ["--appearance-color-bg-primary-elevated", v("bg-elevated")],
      ["--appearance-color-bg-secondary-elevated", v("bg-menu")],
      ["--appearance-color-border", v("border-alpha")],
      ["--appearance-color-border-secondary", v("border-faint-alpha")],
      ["--appearance-color-border-tertiary", v("border-faint-alpha")],
      ["--appearance-color-border-emphasis", v("border-strong")],
      ["--appearance-color-text-primary", v("label-base")],
      ["--appearance-color-text-secondary", v("label-muted")],
      ["--appearance-color-text-tertiary", v("label-faint")],
      ["--appearance-color-text-quaternary", v("border-solid-thin")],
      ["--appearance-color-text-danger", v("red-text")],
      ["--appearance-color-bg-fill-danger", v("red")],
    ],
    // Accent ("main") palette
    [
      main("bg-fill-main", v("accent")),
      main("bg-fill-main-pressed", v("accent-hover")),
      main("bg-fill-main-disabled", mix("accent", 50)),
      main("bg-fill-main-muted", mix("accent", 18)),
      main("bg-fill-main-muted-pressed", mix("accent", 26)),
      main("bg-surface-main", mix("accent", 10)),
      main("border", mix("accent", 30)),
      main("border-emphasis", v("accent")),
      main("text", v("label-link")),
      main("text-disabled", mix("label-link", 50)),
      main("text-on-main", v("accent-label")),
    ],
    // Legacy layer
    [
      ["--color-bg", v("bg-base")],
      ["--color-fg", v("label-base")],
      ["--color-primary", v("accent")],
      ["--color-brand", v("accent")],
      ["--app-focus-ring", v("accent")],
    ],
    [
      ["--color-surface", v("bg-base")],
      ["--color-surface-dim", v("bg-sub")],
      ["--color-on-surface", v("label-base")],
      ["--color-on-surface-variant", v("label-muted")],
      ["--color-on-error-container", v("red-text")],
      ["--color-primary-container", v("bg-elevated")],
      ["--color-secondary-container", v("bubble")],
      ["--color-tertiary-container", v("composer")],
      ["--color-container-content-base-1", v("label-muted")],
      ["--color-container-inside-secondary-container", v("border-thin")],
      ["--color-outline", v("border-solid-thin")],
      ["--color-outline-variant", v("bg-selected-border")],
      ["--color-highlight-reaction", v("bg-selected-border")],
      ["--color-scrim", v("overlay")],
      ["--color-overlay-modal", v("overlay")],
    ],
    [
      ["--color-background-selected", v("sidebar-active")],
      ["--color-background-selected-primary", v("accent")],
      ["--color-background-grouped", v("bg-elevated")],
      ["--color-background-grouped-weak", v("bg-base")],
      ["--color-background-elevated", v("bg-menu")],
      ["--color-background-elevated-hover", v("bg-menu-hover")],
      ["--color-background-menu-opaque", v("bg-menu")],
      ["--color-background-menu-option-hover", v("bg-menu-focus")],
      ["--color-background-input", v("control")],
      ["--color-background-message-bubble-received", v("bubble")],
    ],
    [
      ["--color-background-button-primary", v("accent")],
      ["--color-background-button-primary-active", v("accent-hover")],
      ["--color-background-button-primary-disabled", mix("accent", 50)],
      ["--color-background-button-secondary", v("control-hover")],
      ["--color-background-button-secondary-active", v("border-thin")],
      ["--color-background-button-secondary-disabled", v("control")],
    ],
    [
      ["--color-background-scrollbar", v("scrollbar")],
      ["--color-background-scrollbar-hover", v("border-strong")],
    ],
    [
      ["--color-border-neutrals", v("border")],
      ["--color-border-neutrals-weak", v("border-faint")],
      ["--color-border-input", v("border-solid")],
      ["--color-border-input-active", v("border-solid-thin")],
      ["--color-border-translucent", v("border-alpha")],
      ["--color-border-translucent-strong", v("border-solid-alpha")],
      ["--color-border-translucent-weak", v("border-faint-alpha")],
    ],
    [
      ["--color-text-neutrals", v("label-base")],
      ["--color-text-neutrals-weak", v("label-muted")],
      ["--color-text-neutrals-subtle", v("label-faint")],
      ["--color-text-primary", v("label-base")],
      ["--color-text-secondary", v("label-muted")],
      ["--color-text-tertiary", v("label-faint")],
      ["--color-text-info", v("label-link")],
      ["--color-text-danger", v("red-text")],
      ["--color-text-success", v("green-text")],
      ["--color-text-translucent", v("label-base")],
      ["--color-text-translucent-weak", v("label-muted")],
      ["--color-text-translucent-subtle", v("label-muted")],
    ],
    [
      ["--color-icon-neutrals", v("label-muted")],
      ["--color-icon-neutrals-strong", v("label-base")],
      ["--color-icon-neutrals-weak", v("label-faint")],
      ["--color-icon-translucent", v("label-muted")],
      ["--color-icon-translucent-strong", v("label-base")],
      ["--color-icon-translucent-weak", v("label-faint")],
      ["--color-solids-green", v("green")],
    ],
    // Legacy gray ramp, still referenced directly by a few components
    [
      ["--color-base-gray-10", v("bg-base")],
      ["--color-base-gray-20", v("bg-shade")],
      ["--color-base-gray-30", v("bg-elevated")],
      ["--color-base-gray-40", v("bubble")],
      ["--color-base-gray-50", v("border-solid")],
      ["--color-base-gray-60", v("border-thin")],
      ["--color-base-gray-70", v("border-solid-thin")],
      ["--color-base-gray-80", v("label-faint")],
      ["--color-base-gray-90", v("border-strong")],
      ["--color-base-gray-100", v("border-strong-hover")],
      ["--color-base-gray-110", v("label-muted")],
      ["--color-base-gray-120", v("label-base")],
    ],
  ];
}

// Elements that get Linear's sidebar theme: the chat list (which also holds
// its header) and the category list of the Settings window.
const SIDEBARS = [".left", ".prefs-left-pane-container"];

// Containers that Beeper paints with the window frame color
// (--left-pane-bg or --transparency-main-window-bg) as a whole window or
// dialog background. That color is the sidebar color in these themes, but the
// content inside uses the main theme, so give them the main theme's
// counterpart instead.
const FRAMED_WINDOWS = [
  ".ThreadInfoBrowserWindow-module__container",
  ".onboarding-module__frame",
  ".VerificationModal-module__verificationModalComp",
  ".MergedChatEditor-module__modal",
];

// Settings category icons are white glyphs on solid fills. The other fills
// are Beeper's own colors, so the neutral one keeps Beeper's gray as well:
// Linear's muted label color, which this variable maps to, is too light for a
// white glyph on a dark sidebar such as Harlequin's.
export const KEEP_IN_PREF_ICONS = ["--color-container-content-base-1"];

// Every Beeper variable the themes set directly in the given mode.
export function overriddenVars(mode: "light" | "dark"): string[] {
  return mapping(mode).flat().map(([name]) => name);
}

const titleCase = (kebab: string) => kebab.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
const indent = (s: string, n: number) => s.split("\n").map((l) => (l ? " ".repeat(n) + l : l)).join("\n");

function declarations(list: Token[]): string {
  const width = Math.max(...list.map((t) => t.name.length)) + 11;
  return list
    .map((t) => {
      const decl = `--linear-${t.name}: ${t.value};`;
      return t.note ? `${decl.padEnd(width + 10)}/* ${t.note} */` : decl;
    })
    .join("\n");
}

// Output of beeper-vars.ts.
export interface BeeperVars {
  beeper: string;
  light: Record<string, string>;
  dark: Record<string, string>;
  // Beeper's own values of KEEP_IN_PREF_ICONS.
  originals: { light: Record<string, string>; dark: Record<string, string> };
}

export function buildTheme(p: Palette, slug: string, beeperVars: BeeperVars): string {
  const mode = p.isDark ? "dark" : "light";
  const other = p.isDark ? "light" : "dark";
  const root = `:root:root:not([data-theme="${other}"])`;
  const name = titleCase(slug);

  const mainTokens = tokens(p.color, p);
  const sidebarTokens = tokens(p.sidebar, p);
  // Only list sidebar colors that differ from the main theme.
  const sidebarDiff = sidebarTokens.filter((t, i) => t.value !== mainTokens[i].value).map(({ name, value }) => ({ name, value }));

  const groups = mapping(mode).map((g) => g.map(([k, val]) => `${k}: ${val};`).join("\n"));
  // Selector list, one selector per line.
  const scope = (...selectors: string[]) => selectors.map((s) => (s ? `${root} ${s}` : root)).join(",\n");

  const body = [
    "/* Linear colors, main theme */",
    `${scope("", "body")} {`,
    indent(declarations(mainTokens), 2),
    "}",
    "",
    "/* Linear colors, sidebar theme, for the chat list and the Settings categories */",
    `${scope(...SIDEBARS)} {`,
    indent(sidebarDiff.length ? declarations(sidebarDiff) : "/* same as the main theme */", 2),
    "}",
    "",
    "/*",
    " * Beeper variables. Declared on the sidebars too, so they resolve against",
    " * the sidebar colors there.",
    " */",
    `${scope("", "body", ...SIDEBARS)} {`,
    indent(groups.join("\n\n"), 2),
    "}",
    "",
    "/*",
    " * Beeper's own definitions of the variables that depend on the ones above,",
    " * repeated on the sidebars so they also resolve against the sidebar colors.",
    ` * Extracted from Beeper ${beeperVars.beeper} by tools/beeper-vars.ts.`,
    " */",
    `${scope(...SIDEBARS)} {`,
    indent(Object.entries(beeperVars[mode]).map(([k, val]) => `${k}: ${val};`).join("\n"), 2),
    "}",
    "",
    "/* Text that inherits the body color, resolved against the sidebar colors. */",
    `${scope(...SIDEBARS)} {`,
    "  color: var(--color-text-neutrals);",
    "}",
    "",
    "/* Settings category icons keep Beeper's neutral fill, see build-themes.ts. */",
    `${scope(".pref-icon")} {`,
    indent(Object.entries(beeperVars.originals[mode]).map(([k, val]) => `${k}: ${val};`).join("\n"), 2),
    "}",
    "",
    "/* Windows and dialogs drawn on the frame color use the main theme. */",
    `${scope(...FRAMED_WINDOWS)} {`,
    `  --left-pane-bg: ${v("bg-sub")};`,
    `  --transparency-main-window-bg: ${v("bg-sub")};`,
    "}",
    "",
    "/*",
    " * The composer send button is disabled while the draft is empty, and",
    " * Beeper paints that state with --color-outline (a neutral gray). Keep it",
    " * on brand with a dimmed accent instead.",
    " */",
    `${root} button.BrandSendButton-module__container:disabled {`,
    `  background: ${mix("accent", 50)};`,
    "}",
    "",
    "/* Outline the composer like Linear's, so it stands out on light themes. */",
    `${root} .ComposeMessage-module__input,`,
    `${root} .ComposerHiddenActions-module__toggle {`,
    `  box-shadow: inset 0 0 0 1px ${v("composer-border")};`,
    "}",
  ].join("\n");

  const input = `base lch(${p.input.base.slice(0, 3).map((n) => +n.toFixed(2)).join(" ")}), accent lch(${p.input.accent.slice(0, 3).map((n) => +n.toFixed(2)).join(" ")}), contrast ${p.input.contrast}`;
  return [
    "/*",
    ` * Linear ${name} for Beeper Desktop (written against Beeper ${beeperVars.beeper})`,
    " *",
    ` * Colors come from Linear's own theme generator ("${p.preset}" preset:`,
    ` * ${input}).`,
    " * Generated by tools/build-themes.ts from palettes/" + slug + ".json; edit",
    " * the generator, not this file.",
    " *",
    ` * Only applies while Beeper is in ${mode} mode, so it can share a custom.css`,
    ` * with a ${other} theme.`,
    " *",
    " * The rules target both :root and body because body.theme-monochrome",
    " * redefines several variables on <body>. The doubled :root raises",
    " * specificity above Beeper's own color scheme rules.",
    " */",
    "",
    `@media (prefers-color-scheme: ${mode}) {`,
    indent(body, 2),
    "}",
    "",
  ].join("\n");
}

function main(): void {
  const [palettesDir = path.join(import.meta.dirname, "..", "palettes"), themesDir = path.join(import.meta.dirname, "..", "themes")] =
    process.argv.slice(2);
  const beeperVars = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "beeper-vars.json"), "utf8")) as BeeperVars;
  fs.mkdirSync(themesDir, { recursive: true });
  for (const file of fs.readdirSync(palettesDir).filter((f) => f.endsWith(".json")).sort()) {
    const slug = path.basename(file, ".json");
    const palette = JSON.parse(fs.readFileSync(path.join(palettesDir, file), "utf8")) as Palette;
    const out = path.join(themesDir, `linear-${slug}.css`);
    fs.writeFileSync(out, buildTheme(palette, slug, beeperVars));
    console.log(out);
  }
}

if (import.meta.main) main();
