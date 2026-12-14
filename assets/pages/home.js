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
            createElement("p", { className: "eyebrow", text: "MATEMATIKA DIGITAL KELAS XI" }),
            createElement("h2", { text: "Selamat Datang di LoMaNga" }),
            createElement("p", {
                text: "LoMaNga (Logika Matematika, Matriks, dan Bunga) adalah media pembelajaran Matematika Kelas XI yang menyajikan materi terstruktur, eksplorasi rumus interaktif beserta langkah perhitungan, dan ringkasan belajar."
            }),
            createElement("h3", { text: "Menu Pembelajaran Utama" }),
            createElement("ul", {
                children: [
                    createElement("li", {
                        children: [
                            createElement("a", { text: "Materi Pembelajaran", attrs: { href: buildHash("material") } }),
                            " — Pelajari definisi, sifat, notasi matematika, dan tabel kebenaran atau pelunasan."
                        ]
                    }),
                    createElement("li", {
                        children: [
                            createElement("a", { text: "Formula Explorer", attrs: { href: buildHash("formula") } }),
                            " — Uji coba rumus secara interaktif dengan memasukkan nilai variabel dan melihat langkah penyelesaiannya."
                        ]
                    }),
                    createElement("li", {
                        children: [
                            createElement("a", { text: "Ringkasan Belajar", attrs: { href: buildHash("summary") } }),
                            " — Tinjau poin-poin inti dan rumus penting setiap bab untuk persiapan belajar."
                        ]
                    })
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
