// Read-only snapshot of the theme CSS variables Linear actually applies.
//
// Linear refuses to start with --remote-debugging-port, so run this by hand:
// Linear > View > Toggle Developer Tools > Console, paste, press Enter.
// The JSON result is copied to the clipboard; save it with
//   pbpaste > live.json
// and check it with compare.js.
(() => {
  const rules = [];
  const walk = (list) => {
    for (const r of list) {
      if (r.cssRules && !r.selectorText) {
        try { walk(r.cssRules); } catch (e) {}
        continue;
      }
      if (r.selectorText && /^(:root|\.theme-provider-)/.test(r.selectorText) && r.style) {
        const vars = {};
        for (const p of r.style) if (p.startsWith("--sx-")) vars[p] = r.style.getPropertyValue(p).trim();
        if (Object.keys(vars).length) rules.push({ selector: r.selectorText, vars });
      }
    }
  };
  for (const s of [...document.styleSheets, ...(document.adoptedStyleSheets || [])]) {
    try { walk(s.cssRules); } catch (e) {}
  }
  const providers = {};
  for (const el of document.querySelectorAll('[class*="theme-provider-"]')) {
    const c = [...el.classList].find((x) => x.startsWith("theme-provider-"));
    providers[c] = providers[c] || { count: 0, hasNav: false };
    providers[c].count++;
    if (el.querySelector("nav")) providers[c].hasNav = true;
  }
  const opaqueBg = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const bg = getComputedStyle(e).backgroundColor;
      if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") return bg;
    }
    return null;
  };
  const nav = document.querySelector("nav");
  const main = document.querySelector("main");
  const cs = getComputedStyle(document.documentElement);
  const rootComputed = {};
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
})()
