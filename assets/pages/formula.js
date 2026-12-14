/**
 * Formula Explorer Page Module (`#/formula`, `#/formula/:formulaId`).
 * Dynamically generates inputs, validates user entries, executes formulas via `formula-engine.js`,
 * and renders structured results and step-by-step calculations.
 */

import { buildHash } from "../scripts/router.js";
import { renderTableBlock } from "../scripts/material-engine.js";
import {
    getFormulasGroupedByChapter,
    getFormulaDefinition,
    getFormulaInputVariables,
    getFormulaDerivedVariables,
    executeFormula
} from "../scripts/formula-engine.js";
import {
    clearElement,
    createElement,
    renderMathExpression,
    typesetMath,
    formatDisplayValue
} from "../scripts/utils.js";

/**
 * Creates an interactive matrix grid editor supporting both fixed dimensions (2x2, 3x3)
 * and variable dimensions (m x n).
 * @param {object} variable
 */
function createMatrixField(variable) {
    const fixedRows = variable.constraints?.exactRows;
    const fixedCols = variable.constraints?.exactCols;
    const hasFixedDims = Number.isInteger(fixedRows) && Number.isInteger(fixedCols);

    const exampleMatrix = Array.isArray(variable.example) ? variable.example : [[0, 0], [0, 0]];
    let currentRows = fixedRows || exampleMatrix.length || 2;
    let currentCols = fixedCols || (exampleMatrix[0] ? exampleMatrix[0].length : 2);
    let matrixState = Array.from({ length: currentRows }, (_, r) =>
        Array.from({ length: currentCols }, (_, c) => (exampleMatrix[r]?.[c] !== undefined ? String(exampleMatrix[r][c]) : ""))
    );

    const gridContainer = createElement("div");

    function syncStateFromDOM() {
        const rows = gridContainer.querySelectorAll("tr");
        matrixState = Array.from(rows).map((tr) =>
            Array.from(tr.querySelectorAll("input")).map((inp) => inp.value)
        );
    }

    function rebuildGrid() {
        clearElement(gridContainer);
        const table = createElement("table", {
            attrs: { "aria-label": `Input ${variable.name}` }
        });
        const tbody = createElement("tbody");

        for (let r = 0; r < currentRows; r++) {
            const tr = createElement("tr");
            for (let c = 0; c < currentCols; c++) {
                const cellVal = matrixState[r]?.[c] ?? "";
                const input = createElement("input", {
                    attrs: {
                        type: "number",
                        step: "any",
                        value: cellVal,
                        "aria-label": `${variable.name} baris ${r + 1} kolom ${c + 1}`
                    }
                });
                input.value = cellVal;
                tr.appendChild(createElement("td", { children: [input] }));
            }
            tbody.appendChild(tr);
        }

        table.appendChild(tbody);
        gridContainer.appendChild(table);
    }

    const wrapperChildren = [];
    let rowsInput = null;
    let colsInput = null;

    if (!hasFixedDims) {
        rowsInput = createElement("input", {
            attrs: {
                type: "number",
                min: "1",
                max: "8",
                step: "1",
                value: String(currentRows),
                "aria-label": `Jumlah baris ${variable.name}`
            }
        });
        rowsInput.value = String(currentRows);

        colsInput = createElement("input", {
            attrs: {
                type: "number",
                min: "1",
                max: "8",
                step: "1",
                value: String(currentCols),
                "aria-label": `Jumlah kolom ${variable.name}`
            }
        });
        colsInput.value = String(currentCols);

        function onDimensionChange() {
            syncStateFromDOM();
            const nextRows = Math.max(1, Math.min(8, Number.parseInt(rowsInput.value, 10) || 1));
            const nextCols = Math.max(1, Math.min(8, Number.parseInt(colsInput.value, 10) || 1));
            currentRows = nextRows;
            currentCols = nextCols;
            rebuildGrid();
        }

        rowsInput.addEventListener("change", onDimensionChange);
        colsInput.addEventListener("change", onDimensionChange);

        wrapperChildren.push(
            createElement("p", {
                children: [
                    "Ordo Matriks: Baris ",
                    rowsInput,
                    " × Kolom ",
                    colsInput
                ]
            })
        );
    } else {
        console.info(`Formula "${formula.id}" menggunakan visual fallback karena metadata formula.visual belum tersedia.`);
        wrapperChildren.push(createElement("p", { text: `Ordo tetap: ${fixedRows} × ${fixedCols}` }));
    }

    rebuildGrid();
    wrapperChildren.push(gridContainer);

    const wrapper = createElement("fieldset", {
        children: [
            createElement("legend", { text: `${variable.name} (${variable.symbol})` }),
            createElement("p", { text: variable.description }),
            ...wrapperChildren
        ]
    });

    return {
        key: variable.key,
        kind: "matrix",
        requiredControl: Boolean(variable.required),
        element: wrapper,
        getValue() {
            syncStateFromDOM();
            return matrixState.map((row) => row.map((cell) => cell));
        },
        setValue(matrix) {
            if (!Array.isArray(matrix) || matrix.length === 0) return;
            currentRows = fixedRows || matrix.length;
            currentCols = fixedCols || (Array.isArray(matrix[0]) ? matrix[0].length : 1);
            if (rowsInput) rowsInput.value = String(currentRows);
            if (colsInput) colsInput.value = String(currentCols);
            matrixState = Array.from({ length: currentRows }, (_, r) =>
                Array.from({ length: currentCols }, (_, c) =>
                    matrix[r]?.[c] !== undefined ? String(matrix[r][c]) : ""
                )
            );
            rebuildGrid();
        },
        reset() {
            currentRows = fixedRows || 2;
            currentCols = fixedCols || 2;
            if (rowsInput) rowsInput.value = String(currentRows);
            if (colsInput) colsInput.value = String(currentCols);
            matrixState = Array.from({ length: currentRows }, () => Array(currentCols).fill(""));
            rebuildGrid();
        },
        setError(message) {
            wrapper.setAttribute("aria-invalid", message ? "true" : "false");
            const existing = wrapper.querySelector(".inline-field-error");
            if (existing) existing.textContent = message || "";
        }
    };
}

/**
 * Generates an input control adapter for any scalar, boolean, select, or matrix variable.
 * @param {object} variable
 * @param {number} index
 */
function createVariableField(variable, index) {
    if (variable.type === "matrix") {
        return createMatrixField(variable);
    }

    const inputId = `formula-input-${variable.key}-${index}`;
    const labelText = variable.unit
        ? `${variable.name} (${variable.symbol}) [${variable.unit}]`
        : `${variable.name} (${variable.symbol})`;

    let control;
    if (variable.type === "boolean") {
        control = createElement("select", {
            attrs: { id: inputId, name: variable.key, required: variable.required ? true : null },
            children: [
                createElement("option", { attrs: { value: "" }, text: "-- Pilih Nilai Kebenaran --" }),
                createElement("option", { attrs: { value: "true" }, text: "Benar (B)" }),
                createElement("option", { attrs: { value: "false" }, text: "Salah (S)" })
            ]
        });
    } else if (variable.type === "select") {
        control = createElement("select", {
            attrs: { id: inputId, name: variable.key, required: variable.required ? true : null },
            children: (variable.options || []).map((opt) =>
                createElement("option", { attrs: { value: opt.value }, text: opt.label })
            )
        });
    } else {
        const step = variable.type === "integer" ? "1" : "any";
        control = createElement("input", {
            attrs: {
                id: inputId,
                name: variable.key,
                type: "number",
                step,
                required: variable.required ? true : null,
                placeholder: variable.example !== undefined ? `Contoh: ${variable.example}` : null
            }
        });
    }

    const container = createElement("p", {
        children: [
            createElement("label", {
                attrs: { for: inputId },
                text: `${labelText}${variable.required ? " *" : " (opsional)"}: `
            }),
            control,
            variable.unit ? ` ${variable.unit}` : "",
            createElement("br"),
            createElement("small", { text: variable.description })
        ]
    });

    return {
        key: variable.key,
        kind: variable.type,
        requiredControl: Boolean(variable.required),
        element: container,
        control,
        getValue() {
            const val = control.value;
            if (variable.type === "boolean") {
                if (val === "true") return true;
                if (val === "false") return false;
                return "";
            }
            return val;
        },
        setValue(val) {
            if (val === undefined || val === null) {
                control.value = "";
            } else if (variable.type === "boolean") {
                control.value = val ? "true" : "false";
            } else {
                control.value = String(val);
            }
        },
        reset() {
            if (variable.type === "select" && Array.isArray(variable.options) && variable.options.length > 0) {
                control.value = variable.options[0].value;
            } else {
                control.value = "";
            }
        },
        setError(message) {
            if (message) control.setAttribute("aria-invalid", "true");
            else control.removeAttribute("aria-invalid");
            let feedback = container.querySelector(".inline-field-error");
            if (!feedback) {
                feedback = createElement("small", { className: "inline-field-error" });
                container.appendChild(feedback);
            }
            feedback.textContent = message || "";
        }
    };
}

/**
 * Renders a 2D numeric matrix result as a semantic HTML table.
 * @param {number[][]} matrix
 * @returns {HTMLElement}
 */
function renderMatrixResultTable(matrix) {
    return createElement("table", {
        attrs: { border: "1" },
        children: [
            createElement("tbody", {
                children: matrix.map((row) =>
                    createElement("tr", {
                        children: row.map((cell) => createElement("td", { text: formatDisplayValue(cell) }))
                    })
                )
            })
        ]
    });
}

/**
 * Renders a dynamic annuity repayment schedule table.
 * @param {Array<object>} rows
 * @returns {HTMLElement}
 */
function renderScheduleResultTable(rows) {
    return renderTableBlock({
        title: "Tabel Rencana Pelunasan Anuitas",
        headers: [
            "Periode ke-n",
            "Pinjaman Awal (M_n)",
            "Bunga (b_n)",
            "Angsuran (a_n)",
            "Pembayaran",
            "Sisa Pinjaman (S_n)"
        ],
        rows: rows.map((row) => [
            String(row.period),
            formatDisplayValue(row.startingLoan),
            formatDisplayValue(row.interest),
            formatDisplayValue(row.principalInstallment),
            formatDisplayValue(row.payment),
            formatDisplayValue(row.remainingBalance)
        ])
    });
}

/**
 * Renders a single derived output value according to its runtime shape.
 * @param {object} derivedVar
 * @param {*} value
 */
function renderOutputValueNode(derivedVar, value) {
    if (value === undefined || value === null) {
        return createElement("span", { text: "(tidak dihitung / opsional)" });
    }
    if (derivedVar.type === "schedule" && Array.isArray(value)) {
        return renderScheduleResultTable(value);
    }
    if (Array.isArray(value) && Array.isArray(value[0])) {
        return renderMatrixResultTable(value);
    }
    return createElement("strong", { text: formatDisplayValue(value) });
}

/**
 * Renders calculation results, tables, and step-by-step explanations.
 * @param {HTMLElement} container
 * @param {object} formula
 * @param {object} response
 */
function renderCalculationOutput(container, formula, response) {
    clearElement(container);

    if (!response.ok) {
        container.appendChild(createElement("div", {
            attrs: { role: "alert" },
            children: [
                createElement("h4", { text: "Kesalahan Input atau Perhitungan" }),
                createElement("p", {
                    text: `[${response.error?.code || "ERROR"}] ${response.error?.message || "Terjadi kesalahan."}`
                })
            ]
        }));
        return;
    }

    const resultData = response.result || {};
    const derivedVars = getFormulaDerivedVariables(formula);
    const resultSectionChildren = [createElement("h4", { text: "Hasil Perhitungan" })];

    const dl = createElement("dl");
    for (const dVar of derivedVars) {
        // Look up by variable key first; fall back to `result.value` or `result.matrix`
        let val = resultData[dVar.key];
        if (val === undefined && derivedVars.length === 1) {
            val = resultData.value !== undefined ? resultData.value : resultData.matrix;
        }
        dl.appendChild(createElement("dt", {
            children: [createElement("strong", { text: `${dVar.name} (${dVar.symbol})` })]
        }));
        dl.appendChild(createElement("dd", {
            children: [renderOutputValueNode(dVar, val)]
        }));
    }

    // Supplementary structured fields when present in result
    if (typeof resultData.totalInterest === "number") {
        dl.appendChild(createElement("dt", { text: "Total Bunga" }));
        dl.appendChild(createElement("dd", { text: formatDisplayValue(resultData.totalInterest) }));
    }
    if (typeof resultData.det === "number") {
        dl.appendChild(createElement("dt", { text: "Determinan" }));
        dl.appendChild(createElement("dd", { text: formatDisplayValue(resultData.det) }));
    }
    if (typeof resultData.isEquivalent === "boolean") {
        dl.appendChild(createElement("dt", { text: "Kesetaraan Ekuivalen" }));
        dl.appendChild(createElement("dd", { text: resultData.isEquivalent ? "Terbukti Ekuivalen" : "Tidak Ekuivalen" }));
    }
    if (typeof resultData.argumentValid === "boolean") {
        dl.appendChild(createElement("dt", { text: "Keabsahan Bentuk Argumen" }));
        dl.appendChild(createElement("dd", { text: resultData.argumentValid ? "Sah (Tautologi)" : "Tidak Sah" }));
    }
    if (typeof resultData.lastPayment === "number") {
        dl.appendChild(createElement("dt", { text: "Pembayaran Periode Terakhir" }));
        dl.appendChild(createElement("dd", { text: formatDisplayValue(resultData.lastPayment) }));
    }
    if (resultData.summary) {
        dl.appendChild(createElement("dt", { text: "Ringkasan Jadwal Pelunasan" }));
        dl.appendChild(createElement("dd", {
            text: `Periode terlaksana: ${resultData.summary.periodsExecuted} dari ${resultData.summary.periodsScheduled} | Total Bunga: ${formatDisplayValue(resultData.summary.totalInterest)} | Total Angsuran: ${formatDisplayValue(resultData.summary.totalPrincipal)} | Total Pembayaran: ${formatDisplayValue(resultData.summary.totalPayment)}`
        }));
    }

    resultSectionChildren.push(dl);

    if (resultData.truthTable) {
        const headers = resultData.truthTable.headers;
        const rows = resultData.truthTable.rows.map((r) => headers.map((h) => r[h]));
        const tableNode = renderTableBlock({
            title: "Tabel Kebenaran",
            headers,
            rows
        });
        if (tableNode) resultSectionChildren.push(tableNode);
    }

    container.appendChild(createElement("section", { children: resultSectionChildren }));

    // Step-by-step explanations
    if (Array.isArray(response.steps) && response.steps.length > 0) {
        const stepItems = response.steps.map((step) =>
            createElement("li", {
                children: [
                    createElement("strong", { text: step.title }),
                    step.expressionLatex
                        ? createElement("p", {
                              children: ["Rumus: ", renderMathExpression(step.expressionLatex, { display: false })]
                          })
                        : null,
                    step.substitutionLatex
                        ? createElement("p", {
                              children: ["Substitusi: ", renderMathExpression(step.substitutionLatex, { display: false })]
                          })
                        : null,
                    createElement("p", { text: step.explanation })
                ]
            })
        );

        container.appendChild(createElement("section", {
            children: [
                createElement("h4", { text: "Langkah-Langkah Perhitungan" }),
                createElement("ol", { children: stepItems })
            ]
        }));
    }

    typesetMath(container);
}

/**
 * Creates a compact inline control that uses formula variable metadata.
 * It intentionally remains separate from KaTeX rendering; the equation structure
 * is composed by HTML, while KaTeX renders only static symbols and operators.
 * @param {object} variable
 * @param {number} index
 */
function createInlineVariableField(variable, index) {
    const inputId = `inline-formula-input-${variable.key}-${index}`;
    const step = variable.type === "integer" ? "1" : "any";
    const input = createElement("input", {
        attrs: {
            id: inputId,
            name: variable.key,
            type: "number",
            step,
            required: variable.required ? true : null,
            "aria-label": `${variable.name}${variable.unit ? ` (${variable.unit})` : ""}`,
            placeholder: variable.example !== undefined ? String(variable.example) : "0"
        }
    });
    const unit = variable.unit ? createElement("span", { className: "inline-unit", text: variable.unit }) : null;
    const error = createElement("small", { className: "inline-field-error", attrs: { id: `${inputId}-error` } });
    input.setAttribute("aria-describedby", error.id);

    const slot = createElement("label", {
        className: "inline-variable-slot",
        attrs: { for: inputId },
        children: [
            createElement("span", { className: "inline-variable-symbol", text: variable.symbol }),
            createElement("span", { className: "inline-variable-control", children: [input, unit].filter(Boolean) }),
            error
        ]
    });

    return {
        key: variable.key,
        example: variable.example,
        kind: "scalar",
        requiredControl: Boolean(variable.required),
        element: slot,
        input,
        error,
        getValue() {
            return input.value;
        },
        setValue(val) {
            input.value = val === undefined || val === null ? "" : String(val);
        },
        reset() {
            input.value = "";
        },
        setError(message) {
            error.textContent = message || "";
            slot.classList.toggle("has-error", Boolean(message));
            if (message) input.setAttribute("aria-invalid", "true");
            else input.removeAttribute("aria-invalid");
        }
    };
}

function createInlineSlot(adapter) {
    return adapter.element;
}

/**
 * Builds a structured equation board. Static KaTeX fragments preserve fractions,
 * powers and indices, while variable metadata supplies the editable HTML slots.
 * @param {object} formula
 * @param {Array<{key:string,adapter:object}>} fieldAdapters
 * @returns {HTMLElement}
 */
function renderInlineFormulaLayout(formula, fieldAdapters) {
    const adapterMap = new Map(fieldAdapters.map((item) => [item.key, item.adapter]));
    const variableMap = new Map((formula.variables || []).map((variable) => [variable.key, variable]));
    const renderedInputKeys = new Set();
    const bindings = new Map();
    const derivedBindings = new Map();
    const context = { bindings, derivedBindings };
    const board = createElement("div", { className: "inline-formula-board" });

    function formatVariableValue(variable, adapter) {
        if (!adapter) return variable?.symbol || "";
        const raw = adapter.getValue();
        if (raw === null || raw === undefined || String(raw).trim() === "") return variable?.symbol || "";
        return variable?.unit ? `${raw}${variable.unit}` : String(raw);
    }

    function appendNodes(container, nodes) {
        if (!Array.isArray(nodes)) return;
        for (const node of nodes) {
            if (!node || typeof node !== "object") continue;
            switch (node.type) {
                case "text":
                case "operator":
                    container.appendChild(renderMathExpression(node.latex || node.value || "", { display: false }));
                    break;
                case "variable": {
                    const variable = variableMap.get(node.key);
                    if (!variable) {
                        console.warn(`Formula "${formula.id}" visual metadata merujuk variable key tidak ditemukan: ${node.key}`);
                        break;
                    }
                    if (variable.derived) {
                        const derived = createElement("span", {
                            className: "formula-derived-value",
                            text: variable.symbol || node.key
                        });
                        const list = derivedBindings.get(node.key) || [];
                        list.push(derived);
                        derivedBindings.set(node.key, list);
                        container.appendChild(derived);
                    } else {
                        const adapter = adapterMap.get(node.key);
                        if (adapter && !renderedInputKeys.has(node.key)) {
                            renderedInputKeys.add(node.key);
                            if (adapter.kind === "matrix") {
                                const special = createElement("span", {
                                    className: "complex-variable-representation",
                                    children: [
                                        createElement("strong", { text: variable.symbol || node.key }),
                                        createElement("small", { text: "Editor matriks di bawah rumus" })
                                    ]
                                });
                                container.appendChild(special);
                            } else if (adapter.kind === "boolean" || adapter.kind === "select") {
                                const special = createElement("span", {
                                    className: "special-variable-slot",
                                    children: [
                                        createElement("span", { className: "inline-variable-symbol", text: variable.symbol || node.key }),
                                        adapter.control
                                    ]
                                });
                                container.appendChild(special);
                            } else {
                                container.appendChild(createInlineSlot(adapter));
                            }
                        } else if (adapter) {
                            const repeated = createElement("span", {
                                className: "bound-variable-value",
                                text: formatVariableValue(variable, adapter)
                            });
                            const list = bindings.get(node.key) || [];
                            list.push(repeated);
                            bindings.set(node.key, list);
                            container.appendChild(repeated);
                        }
                    }
                    break;
                }
                case "fraction": {
                    const fraction = createElement("div", { className: "inline-fraction" });
                    const numerator = createElement("div", { className: "inline-fraction-numerator" });
                    const denominator = createElement("div", { className: "inline-fraction-denominator" });
                    appendNodes(numerator, node.numerator);
                    appendNodes(denominator, node.denominator);
                    fraction.append(numerator, denominator);
                    container.appendChild(fraction);
                    break;
                }
                case "power": {
                    const power = createElement("span", { className: "formula-power" });
                    const base = createElement("span", { className: "formula-power-base" });
                    const exponent = createElement("sup", { className: "formula-power-exponent" });
                    appendNodes(base, node.base);
                    appendNodes(exponent, node.exponent);
                    power.append(base, exponent);
                    container.appendChild(power);
                    break;
                }
                case "subscript": {
                    const subscript = createElement("span", { className: "formula-subscript" });
                    const base = createElement("span", { className: "formula-subscript-base" });
                    const index = createElement("sub", { className: "formula-subscript-index" });
                    appendNodes(base, node.base);
                    appendNodes(index, node.index);
                    subscript.append(base, index);
                    container.appendChild(subscript);
                    break;
                }
                case "group": {
                    container.appendChild(renderMathExpression(node.open || "(", { display: false }));
                    appendNodes(container, node.children);
                    container.appendChild(renderMathExpression(node.close || ")", { display: false }));
                    break;
                }
                case "sequence":
                    appendNodes(container, node.children);
                    break;
            }
        }
    }

    if (Array.isArray(formula.visual) && formula.visual.length > 0) {
        appendNodes(board, formula.visual);
    } else {
        board.append(renderMathExpression(formula.latex, { display: true }));
        const slotRow = createElement("div", { className: "inline-variable-row" });
        for (const adapter of fieldAdapters) {
            slotRow.appendChild(createInlineSlot(adapter.adapter));
        }
        board.appendChild(slotRow);
    }

    function updateBindings() {
        for (const [key, nodes] of bindings) {
            const variable = variableMap.get(key);
            const adapter = adapterMap.get(key);
            for (const node of nodes) {
                node.textContent = formatVariableValue(variable, adapter);
            }
        }
    }

    function updateDerivedValues(resultData) {
        for (const [key, nodes] of derivedBindings) {
            const variable = variableMap.get(key);
            let value = resultData?.[key];
            if (value === undefined && resultData?.value !== undefined && derivedBindings.size === 1) {
                value = resultData.value;
            }
            if (value === undefined && resultData?.matrix !== undefined && derivedBindings.size === 1) {
                value = resultData.matrix;
            }
            const text = value === undefined ? (variable?.symbol || key) : formatDisplayValue(value);
            for (const node of nodes) node.textContent = text;
        }
    }

    function resetDerivedValues() {
        for (const [key, nodes] of derivedBindings) {
            const variable = variableMap.get(key);
            for (const node of nodes) node.textContent = variable?.symbol || key;
        }
    }

    return { board, updateBindings, updateDerivedValues, resetDerivedValues };
}

/**
 * Renders the Formula Explorer page into `container`.
 * @param {HTMLElement} container
 * @param {{ params: { formulaId?: string } }} route
 */
export function renderFormulaPage(container, route) {
    const groups = getFormulasGroupedByChapter();
    const selectedId = route?.params?.formulaId;
    const selectedFormula = selectedId ? getFormulaDefinition(selectedId) : null;

    container.appendChild(createElement("h2", { text: "Formula Explorer" }));

    // Formula Catalog grouped by chapter
    const catalogChildren = [createElement("h3", { text: "Pilih Rumus Matematika" })];
    for (const group of groups) {
        catalogChildren.push(createElement("h4", {
            text: `Bab ${group.chapter.chapterNumber}: ${group.chapter.title}`
        }));
        catalogChildren.push(createElement("ul", {
            children: group.formulas.map((f) =>
                createElement("li", {
                    children: [
                        createElement("a", {
                            text: f.title,
                            attrs: {
                                href: buildHash("formula", f.id),
                                "aria-current": selectedFormula && selectedFormula.id === f.id ? "true" : null
                            }
                        }),
                        " — ",
                        renderMathExpression(f.latex, { display: false })
                    ]
                })
            )
        }));
    }

    const catalogNav = createElement("nav", {
        className: "formula-catalog",
        attrs: { "aria-label": "Daftar Rumus" },
        children: catalogChildren
    });

    if (!selectedId) {
        container.appendChild(createElement("p", {
            text: "Pilih salah satu rumus di bawah ini untuk memasukkan nilai variabel, menjalankan perhitungan, dan melihat langkah-langkah penyelesaiannya."
        }));
        container.appendChild(catalogNav);
        return;
    }

    if (!selectedFormula) {
        container.appendChild(createElement("section", {
            attrs: { role: "alert" },
            children: [
                createElement("h3", { text: "Rumus Tidak Ditemukan" }),
                createElement("p", { text: `Rumus dengan ID "${selectedId}" tidak tersedia di basis data.` }),
                createElement("p", {
                    children: [createElement("a", { text: "Kembali ke Daftar Rumus", attrs: { href: buildHash("formula") } })]
                })
            ]
        }));
        container.appendChild(catalogNav);
        return;
    }

    // Active Formula Workspace
    const inputVariables = getFormulaInputVariables(selectedFormula);
    const inlineItems = [];
    const fallbackAdapters = [];
    inputVariables.forEach((variable, index) => {
        if (variable.type === "matrix" || variable.type === "boolean" || variable.type === "select") {
            fallbackAdapters.push({
                key: variable.key,
                example: variable.example,
                adapter: createVariableField(variable, index)
            });
        } else {
            inlineItems.push({
                key: variable.key,
                example: variable.example,
                adapter: createInlineVariableField(variable, index)
            });
        }
    });
    const allAdapters = [...inlineItems, ...fallbackAdapters];

    const outputContainer = createElement("div", {
        attrs: { id: "formula-output", "aria-live": "polite" }
    });

    function collectAndCalculate() {
        const values = {};
        for (const item of allAdapters) {
            values[item.key] = item.adapter.getValue();
        }
        inlineLayout.updateBindings();
        const incompleteItems = allAdapters.filter((item) => {
            if (!item.adapter.requiredControl) return false;
            const value = item.adapter.getValue();
            if (Array.isArray(value)) return value.some((row) => row.some((cell) => String(cell).trim() === ""));
            return String(value ?? "").trim() === "";
        });
        const partialNumber = allAdapters.some((item) => {
            if (!item.adapter.control || item.adapter.control.tagName !== "INPUT") return false;
            const raw = String(item.adapter.control.value).trim();
            return raw !== "" && (/^[+-]?$/.test(raw) || /^[+-]?\.$/.test(raw));
        });
        if (incompleteItems.length > 0 || partialNumber) {
            inlineLayout.resetDerivedValues();
            clearElement(outputContainer);
            return;
        }
        const response = executeFormula(selectedFormula.id, values);
        for (const item of allAdapters) {
            if (typeof item.adapter.setError === "function") item.adapter.setError("");
        }
        if (!response.ok && response.error?.field) {
            inlineLayout.resetDerivedValues();
            const invalidItem = allAdapters.find((item) => item.key === response.error.field);
            if (invalidItem && typeof invalidItem.adapter.setError === "function") {
                invalidItem.adapter.setError(response.error.message);
            }
        }
        if (response.ok) {
            inlineLayout.updateDerivedValues(response.result);
        } else {
            inlineLayout.resetDerivedValues();
        }
        renderCalculationOutput(outputContainer, selectedFormula, response);
    }

    const inlineLayout = renderInlineFormulaLayout(
        selectedFormula,
        allAdapters.map((item) => item)
    );
    let calculationTimer = null;
    inlineLayout.updateBindings();
    for (const item of inlineItems) {
        item.adapter.input.addEventListener("input", () => {
            inlineLayout.updateBindings();
            if (calculationTimer) globalThis.clearTimeout(calculationTimer);
            calculationTimer = globalThis.setTimeout(collectAndCalculate, 180);
        });
        item.adapter.input.addEventListener("change", () => {
            if (calculationTimer) globalThis.clearTimeout(calculationTimer);
            collectAndCalculate();
        });
    }
    for (const item of fallbackAdapters) {
        const control = item.adapter.control;
        if (control) {
            control.addEventListener("change", collectAndCalculate);
        } else if (item.adapter.element) {
            item.adapter.element.querySelectorAll("input").forEach((input) => {
                input.addEventListener("input", () => {
                    if (calculationTimer) globalThis.clearTimeout(calculationTimer);
                    calculationTimer = globalThis.setTimeout(collectAndCalculate, 180);
                });
                input.addEventListener("change", collectAndCalculate);
            });
        }
    }

    const form = createElement("form", {
        attrs: { novalidate: true },
        children: [
            createElement("div", {
                className: "formula-equation-editor",
                children: [inlineLayout.board]
            }),
            ...(selectedFormula.visual
                ? fallbackAdapters
                    .filter((item) => item.adapter.kind === "matrix")
                    .map((item) => item.adapter.element)
                : fallbackAdapters.map((item) => item.adapter.element)),
            createElement("p", {
                className: "formula-actions",
                children: [
                    createElement("button", { attrs: { type: "submit" }, text: "Hitung" }),
                    createElement("button", {
                        attrs: { type: "button" },
                        text: "Isi Contoh",
                        events: {
                            click: () => {
                                for (const item of allAdapters) {
                                    if (item.example !== undefined) {
                                        item.adapter.setValue(item.example);
                                    }
                                }
                                collectAndCalculate();
                            }
                        }
                    }),
                    createElement("button", {
                        attrs: { type: "button" },
                        text: "Reset",
                        events: {
                            click: () => {
                                for (const item of allAdapters) {
                                    item.adapter.reset();
                                }
                                for (const item of allAdapters) {
                                    if (typeof item.adapter.setError === "function") item.adapter.setError("");
                                }
                                inlineLayout.resetDerivedValues();
                                inlineLayout.updateBindings();
                                clearElement(outputContainer);
                            }
                        }
                    })
                ]
            })
        ],
        events: {
            submit: (event) => {
                event.preventDefault();
                collectAndCalculate();
            }
        }
    });

    const workspace = createElement("section", {
        className: "formula-workspace",
        children: [
            createElement("h3", { text: selectedFormula.title }),
            createElement("p", { text: `Topik: ${selectedFormula.topic}` }),
            createElement("p", { text: selectedFormula.description }),
            createElement("h4", { text: "Masukkan Nilai Langsung pada Rumus" }),
            form,
            outputContainer
        ]
    });

    container.appendChild(workspace);
    container.appendChild(createElement("hr"));
    container.appendChild(catalogNav);
}
