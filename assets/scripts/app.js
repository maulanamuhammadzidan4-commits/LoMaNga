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
