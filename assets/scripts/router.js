/**
 * Hash-based client-side router for LoMaNga.
 * Designed for static hosting and GitHub Pages subdirectories (never uses root-relative paths).
 */

/**
 * Parses a URL hash string into a normalized route object.
 * Examples:
 * - "" / "#" / "#/" / "#/home" -> { page: "home", params: {}, hash: "#/home" }
 * - "#/material/chapter-1" -> { page: "material", params: { chapterId: "chapter-1" }, ... }
 * - "#/formula/compound-interest-integer" -> { page: "formula", params: { formulaId: "compound-interest-integer" }, ... }
 * - "#/summary" -> { page: "summary", params: {}, ... }
 *
 * @param {string} hashString
 * @returns {{ page: string, params: Record<string, string>, rawPath: string, hash: string }}
 */
export function parseHash(hashString = "") {
    const cleaned = String(hashString || "").replace(/^#/, "").trim();
    const normalizedPath = cleaned === "" || cleaned === "/" ? "/home" : cleaned.startsWith("/") ? cleaned : `/${cleaned}`;
    const segments = normalizedPath
        .split("/")
        .filter((seg) => seg.length > 0)
        .map((seg) => {
            try {
                return decodeURIComponent(seg);
            } catch {
                return seg;
            }
        });

    const [section = "home", param1, param2] = segments;

    switch (section) {
        case "home":
            if (segments.length > 1) {
                return { page: "not-found", params: {}, rawPath: normalizedPath, hash: `#${normalizedPath}` };
            }
            return { page: "home", params: {}, rawPath: "/home", hash: "#/home" };

        case "material":
            if (segments.length > 3) {
                return { page: "not-found", params: {}, rawPath: normalizedPath, hash: `#${normalizedPath}` };
            }
            return {
                page: "material",
                params: {
                    ...(param1 ? { chapterId: param1 } : {}),
                    ...(param2 ? { subchapterId: param2 } : {})
                },
                rawPath: normalizedPath,
                hash: `#${normalizedPath}`
            };

        case "formula":
            if (segments.length > 2) {
                return { page: "not-found", params: {}, rawPath: normalizedPath, hash: `#${normalizedPath}` };
            }
            return {
                page: "formula",
                params: {
                    ...(param1 ? { formulaId: param1 } : {})
                },
                rawPath: normalizedPath,
                hash: `#${normalizedPath}`
            };

        case "summary":
            if (segments.length > 2) {
                return { page: "not-found", params: {}, rawPath: normalizedPath, hash: `#${normalizedPath}` };
            }
            return {
                page: "summary",
                params: {
                    ...(param1 ? { chapterId: param1 } : {})
                },
                rawPath: normalizedPath,
                hash: `#${normalizedPath}`
            };

        default:
            return {
                page: "not-found",
                params: {},
                rawPath: normalizedPath,
                hash: `#${normalizedPath}`
            };
    }
}

/**
 * Builds a safe hash URL from a page name and optional path segments.
 * @param {string} page
 * @param {...string} segments
 * @returns {string}
 */
export function buildHash(page, ...segments) {
    const cleanSegments = [page, ...segments]
        .filter((s) => s !== undefined && s !== null && String(s) !== "")
        .map((s) => encodeURIComponent(String(s)));
    return `#/${cleanSegments.join("/")}`;
}

/**
 * Navigates to a hash route without reloading the page.
 * @param {string} targetHash
 */
export function navigateTo(targetHash) {
    const normalized = targetHash.startsWith("#") ? targetHash : `#${targetHash}`;
    if (window.location.hash === normalized) {
        return;
    }
    window.location.hash = normalized;
}

/**
 * Creates and starts a hashchange router bound to `window`.
 * Browser back/forward buttons trigger `hashchange` natively.
 * @param {{ onRouteChange: (route: ReturnType<typeof parseHash>) => void, win?: Window }} options
 */
export function createRouter({ onRouteChange, win = window }) {
    function handleRoute() {
        const rawHash = win.location.hash;
        if (!rawHash || rawHash === "#" || rawHash === "#/") {
            // Normalize root URL to #/home via replaceState when available so back-button history stays clean
            if (win.history && typeof win.history.replaceState === "function") {
                const base = win.location.pathname + win.location.search;
                win.history.replaceState(null, "", `${base}#/home`);
            } else {
                win.location.hash = "#/home";
                return;
            }
        }
        const route = parseHash(win.location.hash);
        onRouteChange(route);
    }

    win.addEventListener("hashchange", handleRoute);
    handleRoute();

    return {
        destroy() {
            win.removeEventListener("hashchange", handleRoute);
        },
        refresh() {
            handleRoute();
        }
    };
}
