/**
 * LoMaNga Application Entry Point.
 * Initializes routing, navigation, page rendering, and math typesetting hooks.
 */

import { createRouter, buildHash } from "./router.js";
import { renderNavigation } from "./navigation.js";
import { clearElement, createElement, registerMathRenderer, typesetMath } from "./utils.js";
import { renderHomePage } from "../pages/home.js";
import { renderMaterialPage } from "../pages/material.js";
import { renderFormulaPage } from "../pages/formula.js";
import { renderSummaryPage } from "../pages/summary.js";
import { getAllFormulas } from "./formula-engine.js";
import { getChapters } from "./material-engine.js";

const PAGE_TITLES = {
    home: "Beranda — LoMaNga",
    material: "Materi — LoMaNga",
    formula: "Formula Explorer — LoMaNga",
    summary: "Ringkasan — LoMaNga",
    "not-found": "Halaman Tidak Ditemukan — LoMaNga"
};

/**
 * Renders a fallback view for unknown hash routes.
 * @param {HTMLElement} container
 * @param {{ rawPath: string }} route
 */
function renderNotFoundPage(container, route) {
    const section = createElement("section", {
        children: [
            createElement("h2", { text: "Halaman Tidak Ditemukan" }),
            createElement("p", {
                text: `Rute "${route.rawPath}" tidak dikenali oleh aplikasi.`
            }),
            createElement("p", {
                children: [
                    createElement("a", {
                        text: "Kembali ke Beranda",
                        attrs: { href: buildHash("home") }
                    })
                ]
            })
        ]
    });
    container.appendChild(section);
}

/**
 * Initializes the LoMaNga application on the given DOM document/window.
 * Accepting `doc` and `win` as optional parameters keeps the entry point testable.
 * @param {{ doc?: Document, win?: Window }} [env]
 */
export function initApp({ doc = document, win = window } = {}) {
    const searchForm = doc.getElementById("global-search");
    const searchInput = doc.getElementById("global-search-input");
    const searchResults = doc.getElementById("global-search-results");
    if (searchForm && searchInput && searchResults) {
        const formulas = getAllFormulas();
        const chapters = getChapters();
        const runSearch = () => {
            const query = searchInput.value.trim().toLowerCase();
            searchResults.replaceChildren();
            if (!query) {
                searchResults.classList.remove("is-open");
                return;
            }
            const matches = [];
            for (const formula of formulas) {
                const haystack = `${formula.title} ${formula.topic} ${formula.description} ${formula.id}`.toLowerCase();
                if (haystack.includes(query)) matches.push({ label: formula.title, meta: "Rumus", href: buildHash("formula", formula.id) });
            }
            for (const chapter of chapters) {
                const haystack = `${chapter.title} ${chapter.description || ""} ${chapter.definition || ""}`.toLowerCase();
                if (haystack.includes(query)) matches.push({ label: chapter.title, meta: `Bab ${chapter.chapterNumber}`, href: buildHash("material", chapter.id) });
            }
            if (matches.length === 0) {
                const empty = doc.createElement("p");
                empty.textContent = "Tidak ada materi atau rumus yang cocok.";
                searchResults.appendChild(empty);
            } else {
                matches.slice(0, 8).forEach((match) => {
                    const link = doc.createElement("a");
                    link.href = match.href;
                    const meta = doc.createElement("small");
                    meta.textContent = match.meta;
                    link.appendChild(meta);
                    link.append(doc.createTextNode(match.label));
                    searchResults.appendChild(link);
                });
            }
            searchResults.classList.add("is-open");
        };
        searchInput.addEventListener("input", runSearch);
        searchForm.addEventListener("submit", (event) => {
            event.preventDefault();
            runSearch();
        });
        doc.addEventListener("click", (event) => {
            if (!searchForm.contains(event.target)) searchResults.classList.remove("is-open");
        });
    }
    if (typeof win.katex?.render === "function") {
        registerMathRenderer((element, latex, display) => {
            win.katex.render(latex, element, {
                displayMode: display,
                throwOnError: false,
                trust: false,
                strict: "warn",
                output: "htmlAndMathml",
                maxExpand: 1000,
                maxSize: 50
            });
        });
    }

    const navContainer = doc.getElementById("app-nav");
    const mainContainer = doc.getElementById("app-main");

    if (!navContainer || !mainContainer) {
        throw new Error("Elemen #app-nav atau #app-main tidak ditemukan di index.html.");
    }

    function renderRoute(route) {
        doc.body.dataset.page = route.page;
        renderNavigation(navContainer, route);
        clearElement(mainContainer);

        switch (route.page) {
            case "home":
                renderHomePage(mainContainer, route);
                break;
            case "material":
                renderMaterialPage(mainContainer, route);
                break;
            case "formula":
                renderFormulaPage(mainContainer, route);
                break;
            case "summary":
                renderSummaryPage(mainContainer, route);
                break;
            default:
                renderNotFoundPage(mainContainer, route);
                break;
        }

        doc.title = PAGE_TITLES[route.page] || PAGE_TITLES["not-found"];
        typesetMath(mainContainer);
    }

    return createRouter({
        onRouteChange: renderRoute,
        win
    });
}

// Auto-start when running in a browser document
if (typeof document !== "undefined" && typeof window !== "undefined") {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => initApp());
    } else {
        initApp();
    }
}
