// Read-only snapshot of the theme CSS variables Linear actually applies.
//
// Linear refuses to start with --remote-debugging-port, so the snapshot runs
// in Linear's own DevTools:
//   1. `node probe.ts` copies the snippet to the clipboard (macOS).
//      `node probe.ts --print` prints it instead.
//   2. Linear > View > Toggle Developer Tools > Console, paste, press Enter.
//      The JSON result is copied to the clipboard.
//   3. `pbpaste > live.json`, then check it with compare.ts.
//
// `snapshot` runs inside Linear, not in Node. Node replaces the type
// annotations with whitespace when it loads this file, so
// `snapshot.toString()` is plain JavaScript that the Console accepts.

import { execFileSync } from "node:child_process";

// DevTools Console utility that copies a string to the clipboard.
declare function copy(text: string): void;

type AnyRule = CSSRule & { cssRules?: CSSRuleList; selectorText?: string; style?: CSSStyleDeclaration };

function snapshot(): string {
  const rules: { selector: string; vars: Record<string, string> }[] = [];
  const walk = (list: CSSRuleList): void => {
    for (const r of list as Iterable<AnyRule>) {
      if (r.cssRules && !r.selectorText) {
        try { walk(r.cssRules); } catch (e) {}
        continue;
      }
      if (r.selectorText && /^(:root|\.theme-provider-)/.test(r.selectorText) && r.style) {
        const vars: Record<string, string> = {};
        for (const p of r.style) if (p.startsWith("--sx-")) vars[p] = r.style.getPropertyValue(p).trim();
        if (Object.keys(vars).length) rules.push({ selector: r.selectorText, vars });
      }
    }
  };
  for (const s of [...document.styleSheets, ...(document.adoptedStyleSheets || [])]) {
    try { walk(s.cssRules); } catch (e) {}
  }
  const providers: Record<string, { count: number; hasNav: boolean }> = {};
  for (const el of document.querySelectorAll('[class*="theme-provider-"]')) {
    const c = [...el.classList].find((x) => x.startsWith("theme-provider-"))!;
    providers[c] = providers[c] || { count: 0, hasNav: false };
    providers[c].count++;
    if (el.querySelector("nav")) providers[c].hasNav = true;
  }
  const opaqueBg = (el: Element | null): string | null => {
    for (let e = el; e; e = e.parentElement) {
      const bg = getComputedStyle(e).backgroundColor;
      if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg;
    }
    return null;
  };
  const nav = document.querySelector("nav");
  const main = document.querySelector("main");
  const cs = getComputedStyle(document.documentElement);
  const rootComputed: Record<string, string> = {};
  for (const r of rules) if (r.selector === ":root") for (const k in r.vars) rootComputed[k] = cs.getPropertyValue(k).trim();
  const out = {
    origin: location.origin,
    dpr: devicePixelRatio,
    prefersDark: matchMedia("(prefers-color-scheme: dark)").matches,
    prefersContrastMore: matchMedia("(prefers-contrast: more)").matches,
    lchSupported: CSS.supports("color", "lch(0% 0 0)"),
    painted: { body: opaqueBg(document.body), nav: nav && opaqueBg(nav), main: main && opaqueBg(main) },
    providers,
    rules,
    rootComputed,
  };
  copy(JSON.stringify(out));
  return `copied ${rules.length} rules, ${Object.keys(rootComputed).length} root vars`;
}

const snippet = `(${snapshot.toString()})()\n`;
if (process.argv.includes("--print")) {
  process.stdout.write(snippet);
} else {
  try {
    execFileSync("pbcopy", { input: snippet });
    console.error("Copied. Paste it into Linear's DevTools Console.");
  } catch {
    console.error("pbcopy not available; printing the snippet instead.");
    process.stdout.write(snippet);
  }
}
