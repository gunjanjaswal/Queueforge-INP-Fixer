/**
 * QueueForge INP Fixer — front-end runtime.
 *
 * 1. Holds scripts rewritten to type="queueforge/javascript" until the first
 *    real user interaction (or a fallback timeout), then restores them in
 *    order while yielding the main thread between each one.
 * 2. Optional live overlay reporting measured INP and long-task blocking time.
 */
(function () {
    'use strict';

    var cfg = window.qfinpConfig || {};
    var INTERACTION_EVENTS = ['keydown', 'mousedown', 'mousemove', 'touchstart', 'touchmove', 'wheel', 'scroll'];
    var listenerOpts = { passive: true, capture: true };
    var started = false;
    // How many scripts the HTML rewrite parked. Counted at boot and again at
    // release (footer scripts after this file are not parsed yet at boot).
    var delayedCount = document.querySelectorAll('script[type="queueforge/javascript"]').length;

    /* --------------------------------------------------------------------
     * Main-thread yielding
     * ------------------------------------------------------------------ */

    function yieldToMain() {
        if (cfg.yield && window.scheduler && typeof window.scheduler.yield === 'function') {
            return window.scheduler.yield();
        }
        return new Promise(function (resolve) {
            setTimeout(resolve, 0);
        });
    }

    /* --------------------------------------------------------------------
     * Delayed-script loading
     * ------------------------------------------------------------------ */

    function restoreScript(oldScript) {
        return new Promise(function (resolve) {
            // Modern browsers skip nomodule scripts and fire no load event, so
            // waiting for one would hold up every script after it.
            if (oldScript.hasAttribute('nomodule') && 'noModule' in HTMLScriptElement.prototype) {
                resolve();
                return;
            }

            var newScript = document.createElement('script');
            var wasAsync = oldScript.hasAttribute('async');

            for (var i = 0; i < oldScript.attributes.length; i++) {
                var attr = oldScript.attributes[i];
                if (attr.name === 'type') {
                    continue; // drop the dummy type so it executes
                }
                if (attr.name === 'data-queueforge-src') {
                    newScript.src = attr.value; // restore the real src
                    continue;
                }
                newScript.setAttribute(attr.name, attr.value);
            }

            // Inline script: copy body, swap node, done synchronously.
            if (!newScript.src) {
                newScript.text = oldScript.text || oldScript.textContent || '';
                oldScript.parentNode.replaceChild(newScript, oldScript);
                resolve();
                return;
            }

            // A tag that was originally async made no ordering promise, so
            // awaiting it would serialise fetches that the page expected to run
            // in parallel — turning N analytics/ad tags into N round trips.
            // Insert it and move on; only ordered scripts block the chain.
            if (wasAsync) {
                oldScript.parentNode.replaceChild(newScript, oldScript);
                resolve();
                return;
            }

            // Ordered external script: wait for it before continuing.
            newScript.addEventListener('load', resolve);
            newScript.addEventListener('error', resolve);
            oldScript.parentNode.replaceChild(newScript, oldScript);
        });
    }

    function loadDelayedScripts() {
        if (started) {
            return;
        }
        started = true;

        INTERACTION_EVENTS.forEach(function (evt) {
            window.removeEventListener(evt, loadDelayedScripts, listenerOpts);
        });

        var nodes = document.querySelectorAll('script[type="queueforge/javascript"]');
        delayedCount = Math.max(delayedCount, nodes.length);

        var chain = Promise.resolve();
        for (var i = 0; i < nodes.length; i++) {
            (function (node) {
                chain = chain
                    .then(function () { return restoreScript(node); })
                    .then(function () { return yieldToMain(); });
            })(nodes[i]);
        }

        chain.then(function () {
            // Re-firing DOMContentLoaded and load is opt-in, and off by default.
            //
            // These are global events: every listener on the page hears them,
            // including ones registered by scripts that were never delayed
            // (jQuery is undelayed by default). Re-firing them therefore
            // re-runs handlers that already ran — duplicate analytics pageviews,
            // sliders and lightboxes initialised twice, handlers double-bound.
            // Some delayed libraries do need the nudge, so it stays available,
            // but a site should opt into that trade rather than inherit it.
            if (cfg.ready) {
                try {
                    document.dispatchEvent(new Event('DOMContentLoaded', { bubbles: true }));
                    window.dispatchEvent(new Event('load'));
                } catch (e) { /* older browsers */ }
            }
            // Always emitted, and namespaced, so integrations have something
            // safe to listen for.
            document.dispatchEvent(new Event('queueforge-scripts-loaded'));
        });
    }

    if (cfg.delay) {
        INTERACTION_EVENTS.forEach(function (evt) {
            window.addEventListener(evt, loadDelayedScripts, listenerOpts);
        });
        if (cfg.fallback && cfg.fallback > 0) {
            setTimeout(loadDelayedScripts, cfg.fallback * 1000);
        }
        // Optional: also release once the browser goes idle, so delayed scripts
        // are ready before the visitor interacts without blocking first paint.
        if (cfg.idle && typeof window.requestIdleCallback === 'function') {
            window.requestIdleCallback(function () { loadDelayedScripts(); }, { timeout: 3000 });
        }
    }

    /* --------------------------------------------------------------------
     * Live INP + long-task overlay (admins only; gated server-side)
     * ------------------------------------------------------------------ */

    if (cfg.debug && 'PerformanceObserver' in window) {
        var maxInteraction = 0;
        var worstType = '';
        var worstTarget = '';
        var blockingTime = 0;
        var badge = null;

        // Short CSS selector for the element behind the worst interaction:
        // tag#id.class, up to 3 levels. Stops climbing at the first id.
        function shortSelector(el) {
            var parts = [];
            for (var depth = 0; el && el.nodeType === 1 && depth < 3; depth++) {
                var part = el.tagName.toLowerCase();
                if (el.id) {
                    parts.unshift(part + '#' + el.id);
                    break;
                }
                var cls = (el.getAttribute('class') || '').trim().split(/\s+/)[0];
                if (cls) {
                    part += '.' + cls;
                }
                parts.unshift(part);
                el = el.parentElement;
            }
            return parts.join(' > ');
        }

        function colorFor(inp) {
            if (inp <= 200) { return '#0a8754'; }   // good
            if (inp <= 500) { return '#b8860b'; }   // needs improvement
            return '#c0392b';                        // poor
        }

        function render() {
            if (!badge) {
                badge = document.createElement('div');
                badge.style.cssText = [
                    'position:fixed', 'z-index:2147483647', 'bottom:12px', 'right:12px',
                    'padding:6px 10px', 'border-radius:6px', 'font:12px/1.4 monospace',
                    'color:#fff', 'box-shadow:0 2px 8px rgba(0,0,0,.3)', 'pointer-events:none',
                    'max-width:90vw', 'overflow-wrap:anywhere'
                ].join(';');
                (document.body || document.documentElement).appendChild(badge);
            }
            var culprit = '';
            if (worstType) {
                culprit = ' (' + worstType + (worstTarget ? ' on ' + worstTarget : '') + ')';
            }
            badge.style.background = colorFor(maxInteraction);
            badge.textContent = 'INP ~' + Math.round(maxInteraction) + 'ms' + culprit +
                ' · blocked ' + Math.round(blockingTime) + 'ms · ' + delayedCount + ' delayed';
        }

        try {
            new PerformanceObserver(function (list) {
                list.getEntries().forEach(function (entry) {
                    if (entry.interactionId && entry.duration > maxInteraction) {
                        maxInteraction = entry.duration;
                        worstType = entry.name || '';
                        // entry.target is missing in some browsers and null once
                        // the element has left the DOM; show the event type only.
                        worstTarget = entry.target ? shortSelector(entry.target) : '';
                        render();
                    }
                });
            }).observe({ type: 'event', durationThreshold: 16, buffered: true });
        } catch (e) { /* event timing unsupported */ }

        try {
            new PerformanceObserver(function (list) {
                list.getEntries().forEach(function (entry) {
                    // Portion of each long task beyond the 50ms threshold.
                    blockingTime += Math.max(0, entry.duration - 50);
                });
                render();
            }).observe({ type: 'longtask', buffered: true });
        } catch (e) { /* longtask unsupported */ }

        if (document.body) {
            render();
        } else {
            window.addEventListener('DOMContentLoaded', render);
        }
    }
})();
