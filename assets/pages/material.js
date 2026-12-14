/**
 * Material Page Module (`#/material`, `#/material/:chapterId`, `#/material/:chapterId/:subchapterId`).
 * Dynamically renders chapters, subchapters, definitions, explanations, lists, tables, and formulas.
 */

import { buildHash } from "../scripts/router.js";
import {
    getChapters,
    getChapterById,
    getSubchapterById,
    renderDefinitionList,
    renderSubchapterContent
} from "../scripts/material-engine.js";
import { getFormulaDefinition } from "../scripts/formula-engine.js";
import { createElement } from "../scripts/utils.js";

/**
 * Renders the Material page into `container`.
 * @param {HTMLElement} container
 * @param {{ params: { chapterId?: string, subchapterId?: string } }} route
 */
export function renderMaterialPage(container, route) {
    const chapters = getChapters();
    if (chapters.length === 0) {
        container.appendChild(createElement("p", { text: "Belum ada data materi yang tersedia." }));
        return;
    }

    const requestedChapterId = route?.params?.chapterId;
    const activeChapter = requestedChapterId ? getChapterById(requestedChapterId) : chapters[0];

    const chapterNav = createElement("nav", {
        attrs: { "aria-label": "Pilih Bab Materi" },
        children: [
            createElement("h2", { text: "Materi Pembelajaran" }),
            createElement("ul", {
                children: chapters.map((ch) => {
                    const isCurrent = activeChapter && ch.id === activeChapter.id;
                    return createElement("li", {
                        children: [
                            createElement("a", {
                                text: `Bab ${ch.chapterNumber}: ${ch.title}`,
                                attrs: {
                                    href: buildHash("material", ch.id),
                                    "aria-current": isCurrent ? "true" : null
                                }
                            })
                        ]
                    });
                })
            })
        ]
    });
    container.appendChild(chapterNav);

    if (!activeChapter) {
        container.appendChild(createElement("section", {
            children: [
                createElement("h3", { text: "Bab Tidak Ditemukan" }),
                createElement("p", { text: `Bab "${requestedChapterId}" tidak ditemukan dalam basis data materi.` }),
                createElement("p", {
                    children: [
                        createElement("a", { text: "Lihat Bab 1", attrs: { href: buildHash("material", chapters[0].id) } })
                    ]
                })
            ]
        }));
        return;
    }

    const subchapters = activeChapter.subchapters || [];
    const requestedSubId = route?.params?.subchapterId;
    const activeSubchapter = requestedSubId ? getSubchapterById(activeChapter, requestedSubId) : null;

    const chapterHeaderChildren = [
        createElement("h2", { text: `Bab ${activeChapter.chapterNumber}: ${activeChapter.title}` })
    ];
    if (activeChapter.definition) {
        chapterHeaderChildren.push(createElement("p", { text: activeChapter.definition }));
    }
    if (activeChapter.description && activeChapter.description !== activeChapter.definition) {
        chapterHeaderChildren.push(createElement("p", { text: activeChapter.description }));
    }
    if (Array.isArray(activeChapter.definitions) && activeChapter.definitions.length > 0) {
        const defBlock = renderDefinitionList(activeChapter.definitions);
        if (defBlock) chapterHeaderChildren.push(defBlock);
    }

    // Subchapter navigation menu
    const subNavItems = [
        createElement("li", {
            children: [
                createElement("a", {
                    text: "Tampilkan Semua Subbab",
                    attrs: {
                        href: buildHash("material", activeChapter.id),
                        "aria-current": !requestedSubId ? "true" : null
                    }
                })
            ]
        }),
        ...subchapters.map((sub) => {
            const isCurrentSub = activeSubchapter && sub.id === activeSubchapter.id;
            return createElement("li", {
                children: [
                    createElement("a", {
                        text: `${sub.order}. ${sub.title}`,
                        attrs: {
                            href: buildHash("material", activeChapter.id, sub.id),
                            "aria-current": isCurrentSub ? "true" : null
                        }
                    })
                ]
            });
        })
    ];

    const subNav = createElement("nav", {
        attrs: { "aria-label": "Daftar Subbab" },
        children: [
            createElement("h3", { text: "Daftar Subbab" }),
            createElement("ol", { children: subNavItems })
        ]
    });

    const chapterSection = createElement("section", {
        children: [
            ...chapterHeaderChildren,
            subNav
        ]
    });

    if (requestedSubId && !activeSubchapter) {
        chapterSection.appendChild(createElement("p", {
            text: `Subbab "${requestedSubId}" tidak ditemukan pada Bab ${activeChapter.chapterNumber}.`
        }));
    } else if (activeSubchapter) {
        chapterSection.appendChild(renderSubchapterContent(activeSubchapter, getFormulaDefinition));

        const currentIndex = subchapters.findIndex((s) => s.id === activeSubchapter.id);
        const prevSub = currentIndex > 0 ? subchapters[currentIndex - 1] : null;
        const nextSub = currentIndex >= 0 && currentIndex < subchapters.length - 1 ? subchapters[currentIndex + 1] : null;

        const pagerLinks = [];
        if (prevSub) {
            pagerLinks.push(createElement("a", {
                text: `← Sebelumnya: ${prevSub.order}. ${prevSub.title}`,
                attrs: { href: buildHash("material", activeChapter.id, prevSub.id) }
            }));
        }
        if (prevSub && nextSub) {
            pagerLinks.push(" | ");
        }
        if (nextSub) {
            pagerLinks.push(createElement("a", {
                text: `Berikutnya: ${nextSub.order}. ${nextSub.title} →`,
                attrs: { href: buildHash("material", activeChapter.id, nextSub.id) }
            }));
        }
        if (pagerLinks.length > 0) {
            chapterSection.appendChild(createElement("nav", {
                attrs: { "aria-label": "Navigasi Antar Subbab" },
                children: [createElement("p", { children: pagerLinks })]
            }));
        }
    } else {
        for (const sub of subchapters) {
            chapterSection.appendChild(renderSubchapterContent(sub, getFormulaDefinition));
        }
    }

    container.appendChild(chapterSection);
}
