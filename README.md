<div align="center">

# ⚡ QueueForge – Interaction to Next Paint Fixer

### Pass Core Web Vitals by fixing the metric caching plugins ignore: **Interaction to Next Paint (INP)**

[![Version](https://img.shields.io/badge/version-1.3.2-2ea44f?style=for-the-badge)](https://github.com/gunjanjaswal/Queueforge-INP-Fixer)
[![WordPress](https://img.shields.io/badge/WordPress-5.0%2B-21759b?style=for-the-badge&logo=wordpress&logoColor=white)](https://wordpress.org/)
[![PHP](https://img.shields.io/badge/PHP-7.4%2B-777bb4?style=for-the-badge&logo=php&logoColor=white)](https://www.php.net/)
[![License](https://img.shields.io/badge/license-GPLv2-blue?style=for-the-badge)](LICENSE)
[![Ko-fi](https://img.shields.io/badge/Ko--fi-Support-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/gunjanjaswal)

**No build step · No database writes · Works alongside your cache plugin**

</div>

---

## 🎯 The Problem

Google's Core Web Vitals now score **INP (Interaction to Next Paint)** instead of First Input Delay. INP measures how fast your page *visually responds* to **every** tap, click, and keypress during the whole visit.

> 🟢 **Good:** ≤ 200 ms  🟡 **Needs work:** ≤ 500 ms  🔴 **Poor:** > 500 ms

Caching plugins make pages **load** fast, but they do **nothing** about the bloated JavaScript from other plugins, themes, ad networks, and analytics that hogs the browser's **main thread**. The result: pages that *look* loaded but feel frozen and janky when a user actually touches them on mobile.

## 💡 The Fix

QueueForge attacks the root cause of high INP in two moves:

| # | Technique | What it does |
|:-:|-----------|--------------|
| 1️⃣ | **Delay JS until interaction** | Eligible `<script>` tags are held until the visitor's first scroll / tap / key / mouse-move. The main thread stays free during the critical early window, so the page responds instantly. |
| 2️⃣ | **Yield the main thread** | When the deferred scripts finally run, they execute one-by-one with `scheduler.yield()` between each, so they never re-block the thread in one giant long task. |

```text
  ┌─ Before ──────────────────────────────────────────────┐
  │ load ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ (one long task) 👆 tap → 😴 480ms │
  └────────────────────────────────────────────────────────┘
  ┌─ With QueueForge ──────────────────────────────────────┐
  │ load ░░  👆 tap → ⚡ 90ms   …then ▓ yield ▓ yield ▓     │
  └────────────────────────────────────────────────────────┘
```

---

## ✨ Features

- ⏳ **Interaction-delayed JavaScript**: first scroll, tap, key, wheel, or mouse-move releases the queue
- 🧵 **Main-thread yielding**: native `scheduler.yield()` with a `setTimeout` fallback for older browsers
- ⏱️ **Fallback timeout**: auto-loads after *N* seconds (default `8`) so analytics and ads still fire; `0` = interaction only
- 💤 **Load on browser idle** (optional): also releases the scripts once the browser goes idle, so they're ready before the visitor interacts
- 🪶 **jQuery stays safe**: never delayed unless you explicitly opt in
- 🚫 **Exclusion list**: keyword-match any script to leave it alone, or add `data-no-optimize` to a single tag
- 👤 **Skips logged-in editors**: page builders keep working while you edit
- 📊 **Live INP overlay**: admins see real measured INP and long-task blocking time, color-coded, right on the page. It also names the event and element behind the worst interaction (for example `click on nav.menu > button.toggle`) and how many scripts were delayed
- 🔌 **`?queueforge_off`**: append to any URL to bypass the delay for one page load
- 🧩 **Caching-friendly**: rewrites HTML as it's generated, so the output caches normally

---

## 🚀 Installation

```bash
# Manual
1. Download / clone into wp-content/plugins/queueforge-inp-fixer
2. Activate via Plugins → Installed Plugins
3. Settings → QueueForge INP  (defaults work out of the box)
```

Then enable the **Live INP overlay**, browse your front end as an admin, and compare a normal load against the same URL with `?queueforge_off`.

---

## ⚙️ Settings

| Setting | Default | Description |
|---------|:-------:|-------------|
| Delay until interaction | ✅ | Hold eligible scripts until first input |
| Yield between scripts | ✅ | `scheduler.yield()` between each deferred script |
| Fallback timeout (s) | `8` | Auto-load after N seconds; `0` = interaction only |
| Load on browser idle | ❌ | Also release scripts when the browser goes idle (`requestIdleCallback`) |
| Delay jQuery | ❌ | Opt-in, only if your theme runs without jQuery at load |
| Never delay (keywords) | none | One keyword per line (e.g. `recaptcha`, `consent`) |
| Skip logged-in editors | ✅ | Don't delay for users who can edit posts |
| Re-fire ready events | ❌ | Re-dispatch `DOMContentLoaded` / `load` after restoring. See the warning below |
| Live INP overlay | ❌ | Floating INP / blocking-time badge (admins only) |

> **Upgrading from 1.0.0?** Script delay is switched **off** after the update. In 1.0.0 it never actually ran (see the changelog), so no existing site has experienced it. Rather than enable brand-new behaviour automatically across every install, we leave it off and let you turn it on when you're ready to check the front end. Fresh installs still default to on.

> **On "Re-fire ready events":** `DOMContentLoaded` and `load` are global. Re-dispatching them also re-runs handlers registered by scripts that were *never* delayed, which can double-count analytics or initialise a slider twice. Leave it off unless a delayed library fails to start, and check the front end afterwards. Prefer the namespaced `queueforge-scripts-loaded` event, which always fires.

---

## 🛠️ For Developers

```php
// Add never-delay keywords programmatically
add_filter( 'qfinp_exclusions', function ( $list ) {
    $list[] = 'my-critical-widget';
    return $list;
} );
```

```js
// Run code after the deferred scripts have all loaded
document.addEventListener( 'queueforge-scripts-loaded', function () {
    // safe to use libraries that were delayed
} );
```

**How it works:** an output buffer on `template_redirect` rewrites eligible scripts to `type="queueforge/javascript"` and moves `src` → `data-queueforge-src` (the browser won't fetch or execute them). A tiny runtime restores them in order on the first interaction. No theme or plugin files are touched.

---

## 💎 Want more? → Pro

The free plugin delays **all** eligible scripts on first interaction. **QueueForge INP Fixer PRO** adds:

- 📱 Separate **mobile / desktop** fallback timeouts
- 👁️ **Load-on-visible** triggers (IntersectionObserver) for comments, maps, embeds
- 🛒 **WooCommerce-safe mode** (never delay cart / checkout / account)
- 🔗 **Per-URL rules** to disable on specific paths
- 📝 **Script rules**: scan a page, see every script, and set each one to delay, never delay, or load when an element is visible
- 📈 **Real-visitor INP report**: an optional, sampled p75 INP per page, stored only on your own site
- 👀 **Preview mode**: admins can open `?queueforge_preview=1` to check the optimised page before turning delay on for visitors
- 🎫 Licensing & auto-updates via Freemius

[![Personal](https://img.shields.io/badge/Personal%201%20site-%2439%2Fyr-2ea44f?style=for-the-badge)](https://checkout.freemius.com/plugin/30738/plan/50449/)
[![Professional](https://img.shields.io/badge/Professional%205%20sites-%2479%2Fyr-6c5ce7?style=for-the-badge)](https://checkout.freemius.com/plugin/30738/plan/50450/)
[![Agency](https://img.shields.io/badge/Agency%2025%20sites-%24149%2Fyr-e67e22?style=for-the-badge)](https://checkout.freemius.com/plugin/30738/plan/50451/)

---

## 📋 Changelog

The full changelog lives in [`readme.txt`](readme.txt). Recent releases:

### 1.3.2
- Fix: a delayed script marked nomodule stopped every delayed script after it from loading. It is now skipped, as modern browsers expect.
- Fix: script types written without quotes, which is common in minified HTML, are now read correctly. JSON-LD and JavaScript modules on those pages are left alone.
- Fix: a script blocked by a consent tool could be released early if its data-type attribute came before its type attribute.
- Fix: uninstalling now removes two leftover options.

### 1.3.1
- Moved the "Tested up to" value out of the main plugin file. It now lives only in readme.txt, as WordPress.org requires. No feature changes.

### 1.3.0
- New: the admin INP overlay now shows what caused the worst interaction. Next to the INP number you see the event type and a short selector for the element, for example "click on nav.menu > button.toggle", plus how many scripts were delayed on the page. Browsers that do not report the element show the event type only.
- Added a short Pro section to the readme, a small box on the settings page and a "Get Pro" link in the plugin row. No notices anywhere else.

### 1.2.1
- Tested and confirmed compatible with WordPress 7.1.4.

### 1.2.0
- New: "Load on browser idle" option. With it on, delayed scripts are also released once the browser goes idle (via requestIdleCallback), not only on interaction or the fallback timeout, so they are ready before the visitor interacts without blocking first paint. Off by default, and browsers without the API simply fall back to the existing behaviour.

### 1.1.0
- **Fix: delayed scripts never actually ran.** The plugin parked its own configuration object alongside everything else, because WordPress names that tag after the script handle (`qfinp-runtime-js-before`) and the exclusion list only looked for `queueforge`. The runtime booted with an empty config, bound no interaction listeners, set no fallback timer, and restored nothing, so on every site running 1.0.0, delayed scripts stayed dead for the life of the page. The default "skip logged-in editors" setting is why this went unnoticed: signed in, you never saw the optimised page.
- **Fix: a large inline script could blank the whole page.** Past PCRE's backtrack limit the rewrite returned null, and returning null from an output-buffer handler makes PHP emit an empty response. Roughly 1 MB of inline JavaScript was enough, which page builders produce routinely. The original HTML is now returned untouched instead.
- **Change: delay is switched off on upgrade.** Because the optimisation never ran in 1.0.0, no existing site has ever experienced it. Enabling it automatically would have been shipping brand-new behaviour to every install at once, so upgrades now start with it off and an admin notice explaining why. Fresh installs are unaffected.
- **Fix: the debug overlay could show to visitors.** Config was passed through `wp_localize_script`, which casts every value to a string, so `0` arrived as `"0"`, which is truthy in JavaScript. Now sent as real JSON via `wp_add_inline_script`.
- **New: re-firing DOMContentLoaded/load is now opt-in and off by default.** Those are global events, so re-dispatching them also re-runs handlers from scripts that were never delayed, double-counting analytics and initialising sliders twice. The namespaced `queueforge-scripts-loaded` event is always emitted.
- **Fix: scripts marked `async` no longer block the restore queue**, preserving the parallel fetching those tags asked for.
- Fix: added a capability check to the notice-dismiss handler, and stopped the support notice marking itself dismissed simply by rendering.

### 1.0.0
- Initial release: interaction-delayed JavaScript, main-thread yielding, fallback timeout, exclusions, logged-in skip, and live INP/long-task overlay.
- All output is escaped late, including the admin-notice nonce passed to inline JavaScript via wp_json_encode().
- Every function, option, and the localized config object uses the qfinp prefix to avoid conflicts with other plugins.

## ❤️ Support

If this helped you turn your INP green, consider supporting development:

[![Ko-fi](https://img.shields.io/badge/Buy%20me%20a%20coffee-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/gunjanjaswal)

**Author:** [Gunjan Jaswal](https://www.gunjanjaswal.me) · ✉️ hello@gunjanjaswal.me · 📜 GPLv2 or later
