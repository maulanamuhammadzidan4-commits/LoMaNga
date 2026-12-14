/**
 * Home Page Module (`#/home`).
 * Introduces LoMaNga and provides an overview of chapters and main learning sections.
 */

import { buildHash } from "../scripts/router.js";
import { getChapters } from "../scripts/material-engine.js";
import { getFormulasGroupedByChapter } from "../scripts/formula-engine.js";
import { createElement } from "../scripts/utils.js";

/**
 * Renders the LoMaNga Home page into `container`.
 * @param {HTMLElement} container
 */
export function renderHomePage(container) {
    const chapters = getChapters();
    const formulaGroups = getFormulasGroupedByChapter();
    const formulaCountByChapter = new Map(
        formulaGroups.map((group) => [group.chapter.id, group.formulas.length])
    );

    const introSection = createElement("section", {
        className: "home-hero",
        children: [
            createElement("div", {
                className: "hero-copy",
                children: [
                    createElement("p", { className: "eyebrow", text: "MATEMATIKA DIGITAL KELAS XI" }),
                    createElement("h2", { children: ["Mathematics, made ", createElement("span", { className: "hero-highlight", text: "interactive." })] }),
                    createElement("p", { className: "hero-subtitle", text: "Understand the logic behind every formula." }),
                    createElement("p", {
                        className: "hero-description",
                        text: "Pelajari konsep matematika, eksplorasi rumus, dan pahami setiap langkah perhitungan secara interaktif."
                    }),
                    createElement("a", {
                        className: "hero-cta",
                        text: "Mulai Eksplorasi",
                        attrs: { href: buildHash("material") }
                    })
                ]
            }),
            createElement("div", {
                className: "hero-visual",
                attrs: { "aria-label": "Visualisasi matematika interaktif" },
                children: [
                    createElement("div", { className: "matrix-orbit", children: [
                        createElement("div", { className: "matrix-grid", children: [
                            createElement("span", { text: "1" }),
                            createElement("span", { text: "0" }),
                            createElement("span", { text: "i" }),
                            createElement("span", { text: "A" }),
                            createElement("span", { text: "n" }),
                            createElement("span", { text: "M" }),
                            createElement("span", { text: "∑" }),
                            createElement("span", { text: "1" }),
                            createElement("span", { text: "→" })
                        ]})
                    ]}),
                    createElement("span", { className: "floating-label label-one", text: "Logika Matematika" }),
                    createElement("span", { className: "floating-label label-two", text: "Matriks" }),
                    createElement("span", { className: "floating-label label-three", text: "Bunga Majemuk" }),
                    createElement("span", { className: "floating-label label-four", text: "Anuitas" })
                ]
            })
        ]
    });

    const chapterArticles = chapters.map((chapter) => {
        const subchapterCount = Array.isArray(chapter.subchapters) ? chapter.subchapters.length : 0;
        const formulaCount = formulaCountByChapter.get(chapter.id) || 0;

        return createElement("article", {
            className: "chapter-card",
            children: [
                createElement("h4", { text: `Bab ${chapter.chapterNumber}: ${chapter.title}` }),
                createElement("p", { text: chapter.description || chapter.definition }),
                createElement("p", {
                    text: `Jumlah Subbab: ${subchapterCount} | Rumus Interaktif: ${formulaCount}`
                }),
                createElement("p", {
                    children: [
                        createElement("a", {
                            text: `Buka Materi Bab ${chapter.chapterNumber}`,
                            attrs: { href: buildHash("material", chapter.id) }
                        }),
                        " | ",
                        createElement("a", {
                            text: `Lihat Ringkasan Bab ${chapter.chapterNumber}`,
                            attrs: { href: buildHash("summary", chapter.id) }
                        })
                    ]
                })
            ]
        });
    });

    const overviewSection = createElement("section", {
        className: "chapter-overview",
        children: [
            createElement("h3", { text: "Daftar Bab Matematika Kelas XI" }),
            ...chapterArticles
        ]
    });

    container.appendChild(introSection);
    container.appendChild(overviewSection);
}
