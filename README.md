# beeper-linear-theme

Linear's themes for [Beeper Desktop](https://www.beeper.com): every Linear
preset, light and dark.

The colors are not eyeballed. Linear computes every color at runtime from three
inputs (`base`, `accent`, `contrast`). This repo runs Linear's own generator to
get the exact values, and checks them against the CSS variables of the running
Linear app: 123 of 123 mapped colors identical in every theme block.

This is an unofficial community theme, not affiliated with or endorsed by
Linear or Beeper.

## Themes

| File | Linear preset | Mode |
| --- | --- | --- |
| `themes/linear-dark.css` | Dark (Linear's default dark theme) | dark |
| `themes/linear-dark-high-contrast.css` | Dark, high contrast | dark |
| `themes/linear-classic-dark.css` | Classic Dark | dark |
| `themes/linear-classic-dark-high-contrast.css` | Classic Dark, high contrast | dark |
| `themes/linear-magic-blue.css` | Magic Blue | dark |
| `themes/linear-magic-blue-high-contrast.css` | Magic Blue, high contrast | dark |
| `themes/linear-midnight.css` | Midnight | dark |
| `themes/linear-dawn.css` | Dawn | dark |
| `themes/linear-pale.css` | Pale | dark |
| `themes/linear-light.css` | Light (Linear's default light theme) | light |
| `themes/linear-light-high-contrast.css` | Light, high contrast | light |
| `themes/linear-pure-light.css` | Pure Light | light |
| `themes/linear-pure-light-high-contrast.css` | Pure Light, high contrast | light |
| `themes/linear-harlequin.css` | Harlequin | light |

All themes are tested on Beeper Desktop 4.3.366 on macOS.

A theme only applies while Beeper is in its mode. In the other mode Beeper
keeps its own colors, so you can pair one light theme with one dark theme.

## Install

1. In Beeper, open Settings > Appearance > Custom CSS.
2. Click **Open CSS file in editor**, replace its contents with the theme
   file, and save. To use a light and a dark theme, paste both files one
   after the other.
3. Click **Reload CSS**.

On macOS you can write the file from a terminal instead, then click
**Reload CSS**. This overwrites any custom CSS you already have:

```sh
# One theme
cp themes/linear-dark.css ~/Library/Application\ Support/BeeperTexts/custom.css

# A light and a dark theme
cat themes/linear-light.css themes/linear-dark.css \
  > ~/Library/Application\ Support/BeeperTexts/custom.css
```

To uninstall, click **Reset CSS** in the same place.

Avoid symlinking `custom.css` to this repo: **Reset CSS** writes through the
symlink and overwrites the theme file.

## How it maps onto Beeper

The keys are from the palette files described below.

| Beeper area | Linear color |
| --- | --- |
| Window frame, chat list, Settings categories | sidebar theme (`sidebar.*`), background `sidebar.bgBase` |
| Conversation pane | `bgBase` |
| Selected chat | `sidebar.sidebarLinkBgActive` |
| Received bubbles | `conversationBubbleBg` |
| Composer | `conversationComposerBg`, outlined with `conversationComposerBorder` |
| Popovers, cards | `elevated.bgBase` |
| Menus, dialogs, command bar | `menu.bgBase` and `bgBase` |
| Text | `labelBase`, `labelMuted`, `labelFaint` |
| Accent (buttons, sent bubbles, focus) | `controlPrimary`, hover `controlPrimaryHover` |
| Borders | `bgBorder*`, translucent `bgBorder*Alpha` |

Notes:

- The chat list uses Linear's sidebar theme, like Linear's own sidebar. In most
  presets that is a slightly different background. Harlequin's sidebar is
  purple with light text.
- The chat list is opaque, like Linear's sidebar, instead of Beeper's
  translucent sidebar.
- A per-chat theme or wallpaper set in Beeper still wins for that chat.
- SMS chats keep a green send button, so you can tell them apart.
- Network icons, Settings category icons and avatars keep Beeper's colors.

Each file defines Linear's colors once as `--linear-*` variables at the top
(the main theme, then the sidebar's differences), then maps them onto Beeper's
variables. To tweak a color in your copy, change it there. The files in
`themes/` are generated, so changes to this repo go into
`tools/build-themes.ts`.

## Palettes

`palettes/` holds every Linear preset. The themes are built from these files.
Each `palettes/<preset>.json` has:

| Field | Content |
| --- | --- |
| `preset` | Linear's internal preset name |
| `input` | generator input: `base` and `accent` as LCH, `contrast` |
| `isDark` | whether the preset is a dark theme |
| `color` | 130 colors of the main theme, as hex |
| `sidebar` | the same 130 keys for the sidebar theme |
| `elevated` | the same 130 keys for raised surfaces such as popovers |
| `menu` | the same 130 keys for menus and dialogs |

Commonly used keys:

| Key | Use in Linear |
| --- | --- |
| `bgBase` | main content background |
| `bgSub` | secondary background (in most presets equal to `sidebar.bgBase`) |
| `bgBaseHover`, `bgShade` | hover and subtle fills |
| `bgSelected` | selected rows (accent tinted) |
| `bgBorder`, `bgBorderFaint`, `bgBorderSolid` | borders |
| `bgBorderAlpha` and friends | translucent borders |
| `labelTitle`, `labelBase`, `labelMuted`, `labelFaint` | text, strongest to faintest |
| `labelLink` | links |
| `controlPrimary`, `controlPrimaryHover`, `controlPrimaryLabel` | accent buttons |
| `focusColor` | focus ring |

Presets: `dark` (Linear's default dark), `classic-dark`, `light`, `magic-blue`,
`pure-light`, `dawn`, `midnight`, `pale`, `harlequin`, plus high contrast
variants. Linear's "Ash" preset uses the same colors as `light`.

Thin borders (`*Thin` keys) are computed for Retina displays, which is what the
Mac app uses.

## Regenerating the palettes after a Linear update

The repo contains no Linear code. The scripts in `tools/` read the bundle from
your own Linear desktop app's cache.

Requires the Linear desktop app and Node 22.18+ or 24.2+. The tools are
TypeScript that Node runs directly, with nothing to install. Open Linear first
so its cache holds the current bundle.

```sh
cd tools

# 1. Pull Linear's startup bundles out of the cache.
node extract-cache.ts /tmp/linear-bundles 'startup-entry\.[^/]*\.js$'

# 2. Pick the bundle that contains the generator (newest first).
ls -t $(grep -l 'generateTheme=' /tmp/linear-bundles/*.js)

# 3. Regenerate every palette into ../palettes.
node generate.ts /tmp/linear-bundles/startup-entry.<hash>.js
```

`generate.ts` finds the generator by code shape, not by minified names, so it
should survive normal releases. The preset inputs are hardcoded from Linear's
source as of December 2026; if Linear adds or changes presets, update `PRESETS`
in `generate.ts`. Options: `--format LCH` for LCH output, `--no-retina` for 1x
displays.

Then rebuild the themes, as described next.

## Rebuilding the themes

`build-themes.ts` writes `themes/linear-<preset>.css` for every palette:

```sh
cd tools
node build-themes.ts
```

Beeper defines many of its colors as chains of CSS variables on `:root`, and
a variable resolves where it is declared. For the chat list to pick up the
sidebar colors, the themes repeat Beeper's own definitions of those variables
on the chat list. `beeper-vars.ts` extracts them from Beeper's app bundle into
`tools/beeper-vars.json`. After a Beeper update, refresh that file before
rebuilding:

```sh
node beeper-vars.ts   # or: node beeper-vars.ts /path/to/app.asar
node build-themes.ts
```

By default it reads `/Applications/Beeper Desktop.app/Contents/Resources/app.asar`.

## Verifying against the running app

Linear refuses to start with `--remote-debugging-port`, so the live values are
read through its built-in DevTools:

1. Copy the snapshot snippet: `node tools/probe.ts`.
2. In Linear: View > Toggle Developer Tools > Console, paste, press Enter.
3. Save the result: `pbpaste > /tmp/live.json`.
4. Extract the name mapping and compare:

```sh
cd tools
node extract-cache.ts /tmp/linear-mapping 'ThemeProvider[^/]*\.js$'
node compare.ts /tmp/linear-bundles/startup-entry.<hash>.js /tmp/live.json /tmp/linear-mapping dark
```

`compare.ts` exits non-zero if any mapped color differs. Pass the preset you
use in Linear as the last argument.

## License

[MIT](LICENSE)
