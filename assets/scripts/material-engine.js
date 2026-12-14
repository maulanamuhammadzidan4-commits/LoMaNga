/**
 * Material database access and reusable DOM rendering engine.
 * Reads all learning content dynamically from `../material/material.js`.
 */

import { material } from "../material/material.js";
import { buildHash } from "./router.js";
import { createElement, renderMathExpression } from "./utils.js";

/**
 * Returns all chapters sorted by chapterNumber.
 * @returns {object[]}
 */
export function getChapters() {
    return Object.values(material).sort((a, b) => (a.chapterNumber || 0) - (b.chapterNumber || 0));
}

/**
 * Finds a chapter by its ID (e.g., "chapter-1") or key (e.g., "Chapter 1").
 * @param {string} chapterId
 * @returns {object|null}
 */
export function getChapterById(chapterId) {
    if (!chapterId) return null;
    const chapters = getChapters();
    return chapters.find((ch) => ch.id === chapterId) || material[chapterId] || null;
}

/**
 * Finds a subchapter within a chapter by ID.
 * @param {object} chapter
 * @param {string} subchapterId
 * @returns {object|null}
 */
export function getSubchapterById(chapter, subchapterId) {
    if (!chapter || !Array.isArray(chapter.subchapters) || !subchapterId) return null;
    return chapter.subchapters.find((sub) => sub.id === subchapterId) || null;
}

/**
 * Extracts structured summary data per chapter directly from `material.js`.
 * Does not invent additional explanations.
 * @param {string} [chapterId]
 */
export function getChapterSummaries(chapterId) {
    const chapters = chapterId ? [getChapterById(chapterId)].filter(Boolean) : getChapters();
    return chapters.map((chapter) => ({
        id: chapter.id,
        chapterNumber: chapter.chapterNumber,
        title: chapter.title,
        definition: chapter.definition,
        definitions: Array.isArray(chapter.definitions) ? chapter.definitions : [],
        subchapters: (chapter.subchapters || []).map((sub) => {
            const sectionExpressions = (sub.sections || []).flatMap((sec) => sec.expressions || []);
            return {
                id: sub.id,
                order: sub.order,
                title: sub.title,
                studyNotes: sub.studyNotes || [],
                definitions: sub.definitions || [],
                expressions: [...(sub.expressions || []), ...sectionExpressions],
                formulaIds: sub.formulaIds || []
            };
        })
    }));
}

/**
 * Renders a list of mathematical definitions (`<dl>`).
 * @param {Array<{ term: string, latex?: string|null, text: string }>} definitions
 * @returns {HTMLElement|null}
 */
export function renderDefinitionList(definitions) {
    if (!Array.isArray(definitions) || definitions.length === 0) return null;

    const dl = createElement("dl", { className: "definition-list" });
    for (const def of definitions) {
        const dtChildren = [createElement("strong", { text: def.term })];
        if (def.latex) {
            dtChildren.push(" (");
            dtChildren.push(renderMathExpression(def.latex, { display: false }));
            dtChildren.push(")");
        }
        dl.appendChild(createElement("dt", { children: dtChildren }));
        dl.appendChild(createElement("dd", { text: def.text }));
    }
    return dl;
}

/**
 * Renders mathematical expressions with LaTeX preservation hooks.
 * @param {Array<{ label?: string, latex: string, note?: string }>} expressions
 * @returns {HTMLElement|null}
 */
export function renderExpressions(expressions) {
    if (!Array.isArray(expressions) || expressions.length === 0) return null;

    const ul = createElement("ul", { className: "expression-list" });
    for (const expr of expressions) {
        const children = [];
        if (expr.label) {
            children.push(createElement("strong", { text: `${expr.label}: ` }));
        }
        children.push(renderMathExpression(expr.latex, { display: true }));
        if (expr.note) {
            children.push(createElement("p", { text: expr.note }));
        }
        ul.appendChild(createElement("li", { children }));
    }
    return ul;
}

/**
 * Renders an ordered or unordered list block supporting both string and structured items.
 * @param {{ title?: string, ordered?: boolean, items: Array }} listObj
 * @returns {HTMLElement|null}
 */
export function renderListBlock(listObj) {
    if (!listObj || !Array.isArray(listObj.items) || listObj.items.length === 0) return null;

    const wrapper = createElement("div", { className: "material-list-block" });
    if (listObj.title) {
        wrapper.appendChild(createElement("h4", { text: listObj.title }));
    }

    const listTag = listObj.ordered ? "ol" : "ul";
    const listEl = createElement(listTag);

    for (const item of listObj.items) {
        if (typeof item === "string") {
            listEl.appendChild(createElement("li", { text: item }));
            continue;
        }

        const children = [];
        if (item.name) {
            children.push(createElement("strong", { text: `${item.name}: ` }));
        } else if (item.symbol) {
            children.push(createElement("strong", { text: `${item.symbol}: ` }));
        }
        if (item.latex) {
            children.push(renderMathExpression(item.latex, { display: false }));
            if (item.description && item.description !== item.latex) {
                children.push(` — ${item.description}`);
            }
        } else if (item.description) {
            children.push(item.description);
        }

        if (Array.isArray(item.premises) && item.premises.length > 0) {
            const subUl = createElement("ul", {
                children: [
                    ...item.premises.map((p, idx) =>
                        createElement("li", { text: `Premis ${idx + 1}: ${p}` })
                    ),
                    ...(item.conclusion ? [createElement("li", { text: `Konklusi: ${item.conclusion}` })] : [])
                ]
            });
            children.push(subUl);
        }

        listEl.appendChild(createElement("li", { children }));
    }

    wrapper.appendChild(listEl);
    return wrapper;
}

/**
 * Renders a semantic HTML table from `{ title, headers, rows }`.
 * @param {{ id?: string, title?: string, headers: string[], rows: Array<Array> }} tableObj
 * @returns {HTMLElement|null}
 */
export function renderTableBlock(tableObj) {
    if (!tableObj || !Array.isArray(tableObj.headers) || !Array.isArray(tableObj.rows)) return null;

    const table = createElement("table", {
        attrs: { id: tableObj.id || null, border: "1" }
    });

    if (tableObj.title) {
        table.appendChild(createElement("caption", { text: tableObj.title }));
    }

    const thead = createElement("thead", {
        children: [
            createElement("tr", {
                children: tableObj.headers.map((h) => createElement("th", { attrs: { scope: "col" }, text: h }))
            })
        ]
    });
    table.appendChild(thead);

    const tbody = createElement("tbody", {
        children: tableObj.rows.map((row) =>
            createElement("tr", {
                children: row.map((cell) => createElement("td", { text: cell }))
            })
        )
    });
    table.appendChild(tbody);

    return table;
}

/**
 * Renders links to interactive formulas in the Formula Explorer.
 * @param {string[]} formulaIds
 * @param {(id: string) => object|null} resolveFormula
 * @returns {HTMLElement|null}
 */
export function renderFormulaReferences(formulaIds, resolveFormula) {
    if (!Array.isArray(formulaIds) || formulaIds.length === 0) return null;

    const items = [];
    for (const fid of formulaIds) {
        const formula = typeof resolveFormula === "function" ? resolveFormula(fid) : null;
        const link = createElement("a", {
            text: formula ? `${formula.title}` : fid,
            attrs: { href: buildHash("formula", fid) }
        });
        const liChildren = [link];
        if (formula?.latex) {
            liChildren.push(" — ");
            liChildren.push(renderMathExpression(formula.latex, { display: false }));
        }
        items.push(createElement("li", { children: liChildren }));
    }

    return createElement("aside", {
        className: "formula-references",
        children: [
            createElement("h4", { text: "Eksplorasi Rumus Interaktif" }),
            createElement("ul", { children: items })
        ]
    });
}

/**
 * Renders a section inside a subchapter (e.g. a., b., A., B., 1., 2.).
 * @param {object} section
 * @param {(id: string) => object|null} resolveFormula
 * @returns {HTMLElement}
 */
export function renderSectionContent(section, resolveFormula) {
    const children = [
        createElement("h4", {
            text: section.label ? `${section.label}. ${section.title}` : section.title
        })
    ];

    if (section.description) {
        children.push(createElement("p", { text: section.description }));
    }
    for (const listObj of section.lists || []) {
        const block = renderListBlock(listObj);
        if (block) children.push(block);
    }
    const exprBlock = renderExpressions(section.expressions);
    if (exprBlock) children.push(exprBlock);

    for (const tableObj of section.tables || []) {
        const tBlock = renderTableBlock(tableObj);
        if (tBlock) children.push(tBlock);
    }

    const formulaRefs = renderFormulaReferences(section.formulaIds, resolveFormula);
    if (formulaRefs) children.push(formulaRefs);

    return createElement("section", {
        className: "material-section",
        attrs: { id: section.id || null },
        children
    });
}

/**
 * Renders a complete subchapter article with all structured elements.
 * @param {object} subchapter
 * @param {(id: string) => object|null} resolveFormula
 * @returns {HTMLElement}
 */
export function renderSubchapterContent(subchapter, resolveFormula) {
    const children = [
        createElement("h3", { text: `${subchapter.order}. ${subchapter.title}` })
    ];

    if (subchapter.description) {
        children.push(createElement("p", { text: subchapter.description }));
    }

    const defList = renderDefinitionList(subchapter.definitions);
    if (defList) children.push(defList);

    for (const paragraph of subchapter.explanations || []) {
        children.push(createElement("p", { text: paragraph }));
    }

    for (const listObj of subchapter.lists || []) {
        const listBlock = renderListBlock(listObj);
        if (listBlock) children.push(listBlock);
    }

    const exprBlock = renderExpressions(subchapter.expressions);
    if (exprBlock) children.push(exprBlock);

    for (const tableObj of subchapter.tables || []) {
        const tableBlock = renderTableBlock(tableObj);
        if (tableBlock) children.push(tableBlock);
    }

    for (const section of subchapter.sections || []) {
        children.push(renderSectionContent(section, resolveFormula));
    }

    if (Array.isArray(subchapter.examples) && subchapter.examples.length > 0) {
        const exList = createElement("ul", {
            children: subchapter.examples.map((ex) =>
                createElement("li", { text: typeof ex === "string" ? ex : JSON.stringify(ex) })
            )
        });
        children.push(createElement("section", {
            children: [createElement("h4", { text: "Contoh" }), exList]
        }));
    }

    // Only render subchapter-level formula references if there are no sections (avoids duplicating section links)
    if (!Array.isArray(subchapter.sections) || subchapter.sections.length === 0) {
        const formulaRefs = renderFormulaReferences(subchapter.formulaIds, resolveFormula);
        if (formulaRefs) children.push(formulaRefs);
    }

    if (Array.isArray(subchapter.studyNotes) && subchapter.studyNotes.length > 0) {
        children.push(createElement("aside", {
            className: "study-notes",
            children: [
                createElement("h4", { text: "Catatan Ringkas" }),
                createElement("ul", {
                    children: subchapter.studyNotes.map((note) => createElement("li", { text: note }))
                })
            ]
        }));
    }

    return createElement("article", {
        className: "material-subchapter",
        attrs: { id: subchapter.id || null },
        children
    });
}
