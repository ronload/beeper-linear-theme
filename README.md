# beeper-linear-theme

Linear's Dark theme for [Beeper Desktop](https://www.beeper.com).

The colors are not eyeballed. Linear computes every color at runtime from three
inputs (`base`, `accent`, `contrast`). This repo runs Linear's own generator to
get the exact values, and checks them against the CSS variables of the running
Linear app: 123 of 123 mapped colors identical in every theme block.

This is an unofficial community theme, not affiliated with or endorsed by
Linear or Beeper.

## Themes

| File | Linear preset | Tested on |
| --- | --- | --- |
| `themes/linear-dark.css` | Dark (Linear's default dark theme) | Beeper Desktop 4.3.366, macOS |

## Install

1. In Beeper, open Settings > Appearance > Custom CSS.
2. Click **Open CSS file in editor**, replace its contents with
   `themes/linear-dark.css`, and save.
3. Click **Reload CSS**.

On macOS you can copy the file instead. This overwrites any custom CSS you
already have:

```sh
cp themes/linear-dark.css ~/Library/Application\ Support/BeeperTexts/custom.css
```

To uninstall, click **Reset CSS** in the same place.

Avoid symlinking `custom.css` to this repo: **Reset CSS** writes through the
symlink and overwrites the theme file.

## How it maps onto Beeper

| Beeper area | Linear color |
| --- | --- |
| Window frame, chat list | sidebar background `#09090a` |
| Conversation pane | main background `#111212` |
| Selected chat | sidebar active row `#222325` |
| Received bubbles | conversation bubble `#232324` |
| Composer | conversation composer `#09090a` |
| Menus, dialogs | menu background `#202022` |
| Text | `#e2e3e5`, `#949597`, `#565658` |
| Accent (buttons, sent bubbles, focus) | `#5e69d1`, hover `#6974e1` |
| Borders | Linear's translucent borders, e.g. `#ffffff17` |

Notes:

- The theme only applies in dark mode. Beeper follows the system appearance,
  so light mode keeps Beeper's own colors.
- The chat list is opaque, like Linear's sidebar, instead of Beeper's
  translucent sidebar.
- A per-chat theme or wallpaper set in Beeper still wins for that chat.
- SMS chats keep Beeper's green send button, so you can tell them apart.

The file defines Linear's colors once as `--linear-*` variables at the top,
then maps them onto Beeper's variables. To tweak a color, change it there.

## Palettes

`palettes/` holds every Linear preset, which is the starting point for more
Beeper themes. Each `palettes/<preset>.json` has:

| Field | Content |
| --- | --- |
| `preset` | Linear's internal preset name |
| `input` | generator input: `base` and `accent` as LCH, `contrast` |
| `isDark` | whether the preset is a dark theme |
| `color` | 130 colors of the main theme, as hex |
| `sidebar` | the same 130 keys for the sidebar theme |

Commonly used keys:

| Key | Use in Linear |
| --- | --- |
| `bgBase` | main content background |
| `bgSub` | sidebar and window background (equals `sidebar.bgBase`) |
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
