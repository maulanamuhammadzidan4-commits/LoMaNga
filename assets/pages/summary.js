/**
 * Summary Page Module (`#/summary`, `#/summary/:chapterId`).
 * Displays concise study summaries per chapter and topic directly from `material.js`.
 */

import { buildHash } from "../scripts/router.js";
import {
    getChapters,
    getChapterSummaries,
    renderDefinitionList,
    renderExpressions,
    renderFormulaReferences
} from "../scripts/material-engine.js";
import { getFormulaDefinition } from "../scripts/formula-engine.js";
import { createElement } from "../scripts/utils.js";

/**
 * Renders the Ringkasan (Summary) page into `container`.
 * @param {HTMLElement} container
 * @param {{ params: { chapterId?: string } }} route
 */
export function renderSummaryPage(container, route) {
    const allChapters = getChapters();
    const filterChapterId = route?.params?.chapterId;

    container.appendChild(createElement("h2", { text: "Ringkasan Belajar" }));
    container.appendChild(createElement("p", {
        text: "Ringkasan konsep inti, definisi, dan rumus penting yang diambil langsung dari materi pembelajaran."
    }));

    // Chapter filter navigation
    const filterNav = createElement("nav", {
        attrs: { "aria-label": "Filter Ringkasan Bab" },
        children: [
            createElement("ul", {
                children: [
                    createElement("li", {
                        children: [
                            createElement("a", {
                                text: "Semua Bab",
                                attrs: {
                                    href: buildHash("summary"),
                                    "aria-current": !filterChapterId ? "true" : null
                                }
                            })
                        ]
                    }),
                    ...allChapters.map((ch) =>
                        createElement("li", {
                            children: [
                                createElement("a", {
                                    text: `Bab ${ch.chapterNumber}: ${ch.title}`,
                                    attrs: {
                                        href: buildHash("summary", ch.id),
                                        "aria-current": filterChapterId === ch.id ? "true" : null
                                    }
                                })
                            ]
                        })
                    )
                ]
            })
        ]
    });
    container.appendChild(filterNav);

    const summaries = getChapterSummaries(filterChapterId);
    if (filterChapterId && summaries.length === 0) {
        container.appendChild(createElement("section", {
            children: [
                createElement("h3", { text: "Bab Tidak Ditemukan" }),
                createElement("p", { text: `Ringkasan untuk bab "${filterChapterId}" tidak tersedia.` }),
                createElement("p", {
                    children: [createElement("a", { text: "Tampilkan Semua Bab", attrs: { href: buildHash("summary") } })]
                })
            ]
        }));
        return;
    }

    for (const chapterSummary of summaries) {
        const chapterChildren = [
            createElement("h3", { text: `Bab ${chapterSummary.chapterNumber}: ${chapterSummary.title}` }),
            createElement("p", {
                children: [
                    chapterSummary.definition,
                    " (",
                    createElement("a", {
                        text: "Buka materi lengkap",
                        attrs: { href: buildHash("material", chapterSummary.id) }
                    }),
                    ")"
                ]
            })
        ];

        if (chapterSummary.definitions.length > 0) {
            const chapterDefs = renderDefinitionList(chapterSummary.definitions);
            if (chapterDefs) chapterChildren.push(chapterDefs);
        }

        for (const sub of chapterSummary.subchapters) {
            const subChildren = [
                createElement("h4", {
                    children: [
                        `${sub.order}. ${sub.title} (`,
                        createElement("a", {
                            text: "Detail",
                            attrs: { href: buildHash("material", chapterSummary.id, sub.id) }
                        }),
                        ")"
                    ]
                })
            ];

            if (sub.definitions.length > 0) {
                const defsNode = renderDefinitionList(sub.definitions);
                if (defsNode) subChildren.push(defsNode);
            }

            if (sub.studyNotes.length > 0) {
                subChildren.push(createElement("ul", {
                    children: sub.studyNotes.map((note) => createElement("li", { text: note }))
                }));
            }

            if (sub.expressions.length > 0) {
                const exprNode = renderExpressions(sub.expressions);
                if (exprNode) subChildren.push(exprNode);
            }

            if (sub.formulaIds.length > 0) {
                const formulaRefs = renderFormulaReferences(sub.formulaIds, getFormulaDefinition);
                if (formulaRefs) subChildren.push(formulaRefs);
            }

            chapterChildren.push(createElement("article", { children: subChildren }));
        }

        container.appendChild(createElement("section", { children: chapterChildren }));
    }
}
