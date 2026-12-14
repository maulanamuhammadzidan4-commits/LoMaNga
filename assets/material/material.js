/**
 * Mathematics Learning Material Database & Calculation Engine (Grade XI / Kelas XI)
 *
 * Covers:
 * - Chapter 1: Logika Matematika
 * - Chapter 2: Matriks
 * - Chapter 3: Bunga Tunggal, Bunga Majemuk, dan Anuitas
 *
 * Design principles:
 * - Zero external dependencies, pure ES Module with named exports.
 * - Learning content (`material`) is cleanly separated from calculation engines and formula metadata (`formulas`).
 * - Formulas never return preformatted HTML and never use `eval()`.
 * - Every formula supports input validation, structured error handling, calculation, and dynamic step-by-step explanations.
 */

// ============================================================================
// 1. INTERNAL VALIDATION, NUMERIC & FORMATTING HELPERS
// ============================================================================

const EPSILON = 1e-12;

/**
 * Normalizes minor IEEE-754 floating-point noise (e.g., 1102500.0000000002 -> 1102500)
 * without distorting genuine decimal precision.
 * @param {number} value
 * @returns {number}
 */
function cleanFloat(value) {
    if (!Number.isFinite(value)) return value;
    if (Math.abs(value) < EPSILON) return 0;
    return Number(value.toPrecision(13));
}

/**
 * Formats numbers cleanly for LaTeX/step strings.
 * @param {number} value
 * @param {number} [maxDecimals=6]
 * @returns {string}
 */
function formatNumber(value, maxDecimals = 6) {
    const cleaned = cleanFloat(value);
    if (!Number.isFinite(cleaned)) return String(cleaned);
    if (Number.isInteger(cleaned)) {
        return cleaned.toLocaleString("id-ID");
    }
    return cleaned.toLocaleString("id-ID", {
        minimumFractionDigits: 0,
        maximumFractionDigits: maxDecimals
    });
}

/**
 * Formats numbers using plain dot decimals for LaTeX math expressions.
 * @param {number} value
 * @param {number} [maxDecimals=6]
 * @returns {string}
 */
function formatLatexNumber(value, maxDecimals = 6) {
    const cleaned = cleanFloat(value);
    if (!Number.isFinite(cleaned)) return String(cleaned);
    if (Number.isInteger(cleaned)) return String(cleaned);
    return String(Number(cleaned.toFixed(maxDecimals)));
}

/**
 * Parses a finite numeric value from number or numeric string.
 * Rejects booleans, null, empty strings, NaN, and Infinity.
 * @param {*} raw
 * @returns {{ ok: true, value: number } | { ok: false, message: string }}
 */
function parseFiniteNumber(raw) {
    if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") {
        return { ok: false, message: "Nilai harus berupa bilangan yang valid." };
    }
    if (typeof raw === "number") {
        return Number.isFinite(raw)
            ? { ok: true, value: raw }
            : { ok: false, message: "Nilai tidak boleh NaN atau tak hingga." };
    }
    if (typeof raw === "string") {
        const trimmed = raw.trim().replace(/,/g, "");
        if (trimmed === "") {
            return { ok: false, message: "Nilai tidak boleh kosong." };
        }
        const parsed = Number(trimmed);
        return Number.isFinite(parsed)
            ? { ok: true, value: parsed }
            : { ok: false, message: `"${raw}" bukan bilangan yang valid.` };
    }
    return { ok: false, message: "Tipe input harus berupa bilangan." };
}

/**
 * Parses a percentage input into both percentage points (e.g., 5) and decimal ratio (e.g., 0.05).
 * Accepts numbers (5 -> 5% = 0.05) or strings ("5%" -> 5% = 0.05).
 * When `options.percentageAsDecimal` is true, numeric values are interpreted directly as decimals (0.05 -> 5%).
 * @param {*} raw
 * @param {{ percentageAsDecimal?: boolean }} [options]
 * @returns {{ ok: true, percent: number, decimal: number } | { ok: false, message: string }}
 */
function parsePercentage(raw, options = {}) {
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (trimmed.endsWith("%")) {
            const numPart = parseFiniteNumber(trimmed.slice(0, -1));
            if (!numPart.ok) return numPart;
            return {
                ok: true,
                percent: cleanFloat(numPart.value),
                decimal: cleanFloat(numPart.value / 100)
            };
        }
    }
    const parsed = parseFiniteNumber(raw);
    if (!parsed.ok) return parsed;

    if (options.percentageAsDecimal) {
        return {
            ok: true,
            percent: cleanFloat(parsed.value * 100),
            decimal: cleanFloat(parsed.value)
        };
    }
    return {
        ok: true,
        percent: cleanFloat(parsed.value),
        decimal: cleanFloat(parsed.value / 100)
    };
}

/**
 * Builds a uniform failure result object.
 * @param {string|null} formulaId
 * @param {string} code
 * @param {string} message
 * @param {string|null} [field]
 * @param {*} [details]
 */
function makeError(formulaId, code, message, field = null, details = null) {
    return {
        ok: false,
        formulaId,
        inputs: null,
        result: null,
        steps: [],
        error: {
            code,
            message,
            ...(field ? { field } : {}),
            ...(details ? { details } : {})
        }
    };
}

/**
 * Helper to build a structured step object.
 */
function makeStep(stepNumber, title, expressionLatex, substitutionLatex, explanation, value = undefined) {
    const step = {
        stepNumber,
        title,
        expressionLatex,
        substitutionLatex,
        explanation
    };
    if (value !== undefined) {
        step.value = value;
    }
    return step;
}

// ============================================================================
// 2. MATHEMATICAL LOGIC ENGINE (CHAPTER 1)
// ============================================================================

/**
 * Normalizes boolean truth inputs.
 * Accepts boolean (true/false), Indonesian truth labels ("B"/"S", "Benar"/"Salah"), or 1/0.
 * @param {*} raw
 * @returns {{ ok: true, value: boolean, label: "B"|"S" } | { ok: false, message: string }}
 */
function parseBooleanInput(raw) {
    if (typeof raw === "boolean") {
        return { ok: true, value: raw, label: raw ? "B" : "S" };
    }
    if (typeof raw === "number") {
        if (raw === 1) return { ok: true, value: true, label: "B" };
        if (raw === 0) return { ok: true, value: false, label: "S" };
        return { ok: false, message: "Nilai logika angka hanya menerima 1 (Benar) atau 0 (Salah)." };
    }
    if (typeof raw === "string") {
        const normalized = raw.trim().toLowerCase();
        if (["b", "benar", "true", "t", "1"].includes(normalized)) {
            return { ok: true, value: true, label: "B" };
        }
        if (["s", "salah", "false", "f", "0"].includes(normalized)) {
            return { ok: true, value: false, label: "S" };
        }
    }
    return { ok: false, message: "Nilai logika harus bernilai Benar (B / true) atau Salah (S / false)." };
}

function truthLabel(val) {
    return val ? "B" : "S";
}

/**
 * Reusable logical operator definitions with truth evaluators and symbols.
 */
export const logicOperators = {
    not: {
        id: "not",
        name: "Negasi (Ingkaran)",
        symbol: "~",
        latex: "\\sim p",
        connector: "Tidak / Bukan",
        arity: 1,
        evaluate: (p) => !p
    },
    and: {
        id: "and",
        name: "Konjungsi",
        symbol: "∧",
        latex: "p \\land q",
        connector: "dan",
        arity: 2,
        evaluate: (p, q) => Boolean(p && q)
    },
    or: {
        id: "or",
        name: "Disjungsi",
        symbol: "∨",
        latex: "p \\lor q",
        connector: "atau",
        arity: 2,
        evaluate: (p, q) => Boolean(p || q)
    },
    implies: {
        id: "implies",
        name: "Implikasi",
        symbol: "⇒",
        latex: "p \\Rightarrow q",
        connector: "Jika ... maka ...",
        arity: 2,
        evaluate: (p, q) => Boolean(!p || q)
    },
    iff: {
        id: "iff",
        name: "Biimplikasi",
        symbol: "⇔",
        latex: "p \\Leftrightarrow q",
        connector: "... jika dan hanya jika ...",
        arity: 2,
        evaluate: (p, q) => Boolean(p === q)
    },

    /**
     * Evaluates a named logical operator cleanly.
     * @param {"not"|"and"|"or"|"implies"|"iff"} operatorId
     * @param {boolean} p
     * @param {boolean} [q]
     * @returns {boolean}
     */
    evaluate(operatorId, p, q) {
        const op = this[operatorId];
        if (!op || typeof op.evaluate !== "function") {
            throw new Error(`Operator logika tidak dikenal: ${operatorId}`);
        }
        return op.arity === 1 ? op.evaluate(p) : op.evaluate(p, q);
    },

    /**
     * Generates a complete truth table for 1, 2, or 3 propositions.
     * Row order follows standard descending truth order: B before S.
     * @param {string[]} variables - e.g. ["p", "q"]
     * @param {Record<string, (env: Record<string, boolean>) => boolean>} columns
     */
    generateTruthTable(variables, columns) {
        const count = variables.length;
        const totalRows = 1 << count;
        const rows = [];

        for (let mask = totalRows - 1; mask >= 0; mask--) {
            const env = {};
            const row = {};
            for (let idx = 0; idx < count; idx++) {
                const bit = Boolean((mask >> (count - 1 - idx)) & 1);
                const varName = variables[idx];
                env[varName] = bit;
                row[varName] = truthLabel(bit);
            }
            for (const [colName, evaluator] of Object.entries(columns)) {
                row[colName] = truthLabel(Boolean(evaluator(env)));
            }
            rows.push(row);
        }

        return {
            headers: [...variables, ...Object.keys(columns)],
            rows
        };
    }
};

// ============================================================================
// 3. MATRIX & LINEAR SYSTEM ENGINE (CHAPTER 2)
// ============================================================================

/**
 * Formats a 2D numeric matrix as LaTeX pmatrix.
 * @param {number[][]} M
 * @returns {string}
 */
function matrixToLatex(M) {
    const body = M.map((row) => row.map((v) => formatLatexNumber(v)).join(" & ")).join(" \\\\ ");
    return `\\begin{pmatrix} ${body} \\end{pmatrix}`;
}

/**
 * Validates and normalizes a 2D numeric matrix.
 * @param {*} raw
 * @param {string} name
 * @param {{ exactRows?: number, exactCols?: number, square?: boolean }} [constraints]
 */
function validateMatrixInput(raw, name = "A", constraints = {}) {
    if (!Array.isArray(raw) || raw.length === 0) {
        return {
            ok: false,
            code: "INVALID_MATRIX",
            message: `Matriks ${name} harus berupa array 2 dimensi yang tidak kosong.`
        };
    }

    const rows = raw.length;
    if (!Array.isArray(raw[0]) || raw[0].length === 0) {
        return {
            ok: false,
            code: "INVALID_MATRIX",
            message: `Setiap baris matriks ${name} harus berupa array dan memiliki minimal 1 kolom.`
        };
    }

    const cols = raw[0].length;
    const normalized = [];

    for (let r = 0; r < rows; r++) {
        if (!Array.isArray(raw[r]) || raw[r].length !== cols) {
            return {
                ok: false,
                code: "INVALID_DIMENSION",
                message: `Matriks ${name} tidak konsisten: semua baris harus memiliki jumlah kolom yang sama (${cols}).`
            };
        }
        const rowValues = [];
        for (let c = 0; c < cols; c++) {
            const parsed = parseFiniteNumber(raw[r][c]);
            if (!parsed.ok) {
                return {
                    ok: false,
                    code: "INVALID_ELEMENT",
                    message: `Elemen ${name}[${r + 1},${c + 1}] tidak valid: ${parsed.message}`
                };
            }
            rowValues.push(cleanFloat(parsed.value));
        }
        normalized.push(rowValues);
    }

    if (constraints.square && rows !== cols) {
        return {
            ok: false,
            code: "INVALID_DIMENSION",
            message: `Matriks ${name} harus berupa matriks persegi (baris = kolom), bukan ${rows}×${cols}.`
        };
    }
    if (constraints.exactRows !== undefined && rows !== constraints.exactRows) {
        return {
            ok: false,
            code: "INVALID_DIMENSION",
            message: `Matriks ${name} harus berordo ${constraints.exactRows}×${constraints.exactCols ?? cols}, diterima ${rows}×${cols}.`
        };
    }
    if (constraints.exactCols !== undefined && cols !== constraints.exactCols) {
        return {
            ok: false,
            code: "INVALID_DIMENSION",
            message: `Matriks ${name} harus berordo ${constraints.exactRows ?? rows}×${constraints.exactCols}, diterima ${rows}×${cols}.`
        };
    }

    return { ok: true, matrix: normalized, rows, cols };
}

/**
 * Reusable pure matrix computation functions.
 */
export const matrixOperations = {
    getDimensions(M) {
        return { rows: M.length, cols: M[0].length };
    },

    areSameDimensions(A, B) {
        return A.length === B.length && A[0].length === B[0].length;
    },

    equals(A, B, tolerance = EPSILON) {
        if (!this.areSameDimensions(A, B)) return false;
        for (let r = 0; r < A.length; r++) {
            for (let c = 0; c < A[0].length; c++) {
                if (Math.abs(A[r][c] - B[r][c]) > tolerance) return false;
            }
        }
        return true;
    },

    transpose(A) {
        const rows = A.length;
        const cols = A[0].length;
        const result = Array.from({ length: cols }, () => Array(rows).fill(0));
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                result[c][r] = cleanFloat(A[r][c]);
            }
        }
        return result;
    },

    add(A, B) {
        if (!this.areSameDimensions(A, B)) {
            throw new Error("Ordo kedua matriks harus sama untuk penjumlahan.");
        }
        return A.map((row, r) => row.map((val, c) => cleanFloat(val + B[r][c])));
    },

    subtract(A, B) {
        if (!this.areSameDimensions(A, B)) {
            throw new Error("Ordo kedua matriks harus sama untuk pengurangan.");
        }
        return A.map((row, r) => row.map((val, c) => cleanFloat(val - B[r][c])));
    },

    scalarMultiply(k, A) {
        return A.map((row) => row.map((val) => cleanFloat(k * val)));
    },

    multiply(A, B) {
        const rowsA = A.length;
        const colsA = A[0].length;
        const rowsB = B.length;
        const colsB = B[0].length;
        if (colsA !== rowsB) {
            throw new Error(`Perkalian matriks tidak terdefinisi untuk ordo ${rowsA}×${colsA} dan ${rowsB}×${colsB}.`);
        }
        const result = Array.from({ length: rowsA }, () => Array(colsB).fill(0));
        for (let r = 0; r < rowsA; r++) {
            for (let c = 0; c < colsB; c++) {
                let sum = 0;
                for (let k = 0; k < colsA; k++) {
                    sum += A[r][k] * B[k][c];
                }
                result[r][c] = cleanFloat(sum);
            }
        }
        return result;
    },

    determinant2x2(A) {
        if (A.length !== 2 || A[0].length !== 2) {
            throw new Error("Matriks harus berordo 2×2.");
        }
        const [[a, b], [c, d]] = A;
        return cleanFloat(a * d - b * c);
    },

    determinant3x3Sarrus(A) {
        if (A.length !== 3 || A[0].length !== 3) {
            throw new Error("Matriks harus berordo 3×3.");
        }
        const [[a, b, c], [d, e, f], [g, h, i]] = A;
        const pos = a * e * i + b * f * g + c * d * h;
        const neg = c * e * g + a * f * h + b * d * i;
        return cleanFloat(pos - neg);
    },

    minor3x3(A) {
        if (A.length !== 3 || A[0].length !== 3) {
            throw new Error("Matriks harus berordo 3×3.");
        }
        const minors = Array.from({ length: 3 }, () => Array(3).fill(0));
        for (let r = 0; r < 3; r++) {
            for (let c = 0; c < 3; c++) {
                const sub = [];
                for (let sr = 0; sr < 3; sr++) {
                    if (sr === r) continue;
                    const subRow = [];
                    for (let sc = 0; sc < 3; sc++) {
                        if (sc === c) continue;
                        subRow.push(A[sr][sc]);
                    }
                    sub.push(subRow);
                }
                minors[r][c] = this.determinant2x2(sub);
            }
        }
        return minors;
    },

    cofactor3x3(A) {
        const minors = this.minor3x3(A);
        return minors.map((row, r) =>
            row.map((m, c) => cleanFloat(((r + c) % 2 === 0 ? 1 : -1) * m))
        );
    },

    adjugate3x3(A) {
        return this.transpose(this.cofactor3x3(A));
    },

    inverse2x2(A) {
        const det = this.determinant2x2(A);
        if (Math.abs(det) < EPSILON) {
            return { ok: false, det: 0, error: "Matriks singular (det(A) = 0), tidak memiliki invers." };
        }
        const [[a, b], [c, d]] = A;
        const adj = [
            [cleanFloat(d), cleanFloat(-b)],
            [cleanFloat(-c), cleanFloat(a)]
        ];
        const inv = this.scalarMultiply(1 / det, adj);
        return { ok: true, det, adjugate: adj, inverse: inv };
    },

    inverse3x3(A) {
        const det = this.determinant3x3Sarrus(A);
        if (Math.abs(det) < EPSILON) {
            return { ok: false, det: 0, error: "Matriks singular (det(A) = 0), tidak memiliki invers." };
        }
        const minor = this.minor3x3(A);
        const cofactor = minor.map((row, r) =>
            row.map((m, c) => cleanFloat(((r + c) % 2 === 0 ? 1 : -1) * m))
        );
        const adjugate = this.transpose(cofactor);
        const inverse = this.scalarMultiply(1 / det, adjugate);
        return { ok: true, det, minor, cofactor, adjugate, inverse };
    }
};

// ============================================================================
// 4. COMPOUND INTEREST & ANNUITY ENGINE (CHAPTER 3)
// ============================================================================

export const financialOperations = {
    /**
     * Compound interest final capital for integer periods: M_n = M(1 + i)^n
     */
    compoundFutureValueInteger(M, iDecimal, n) {
        return cleanFloat(M * Math.pow(1 + iDecimal, n));
    },

    /**
     * Compound interest final capital for fractional periods: M_n = M(1 + i)^n(1 + p*i)
     */
    compoundFutureValueFractional(M, iDecimal, n, p) {
        return cleanFloat(M * Math.pow(1 + iDecimal, n) * (1 + p * iDecimal));
    },

    /**
     * Present value for integer periods: N_t = N_a / (1 + i)^n
     */
    compoundPresentValueInteger(Na, iDecimal, n) {
        return cleanFloat(Na / Math.pow(1 + iDecimal, n));
    },

    /**
     * Present value for fractional periods: N_t = N_a / ((1 + i)^n * (1 + p*i))
     */
    compoundPresentValueFractional(Na, iDecimal, n, p) {
        return cleanFloat(Na / (Math.pow(1 + iDecimal, n) * (1 + p * iDecimal)));
    },

    /**
     * Annuity payment: A = (M * i * (1 + i)^n) / ((1 + i)^n - 1)
     */
    annuityValue(M, iDecimal, n) {
        const factor = Math.pow(1 + iDecimal, n);
        return cleanFloat((M * iDecimal * factor) / (factor - 1));
    },

    /**
     * Generates a dynamic annuity repayment schedule from calculated values.
     * Follows the exact table rules in materi_bunga_majemuk_anuitas.md:
     * - M_t = S_{t-1} (with M_1 = M)
     * - b_t = M_t * i
     * - a_t = A_bulat - b_t (except last row)
     * - S_t = M_t - a_t
     * - On last period n (or if remaining principal is covered earlier): a_n = M_n, S_n = 0, lastPayment = b_n + a_n
     */
    generateAnnuitySchedule({ M, iDecimal, n, roundingMode = "none", kelipatan = 1, customRoundedAnnuity = null }) {
        const exactAnnuity = this.annuityValue(M, iDecimal, n);

        let usedAnnuity = exactAnnuity;
        if (customRoundedAnnuity !== null && customRoundedAnnuity !== undefined) {
            usedAnnuity = customRoundedAnnuity;
        } else if (roundingMode === "up") {
            usedAnnuity = Math.ceil(exactAnnuity / kelipatan) * kelipatan;
        } else if (roundingMode === "down") {
            usedAnnuity = Math.floor(exactAnnuity / kelipatan) * kelipatan;
        }
        usedAnnuity = cleanFloat(usedAnnuity);

        const rows = [];
        let startingBalance = M;
        let totalInterest = 0;
        let totalPrincipal = 0;
        let totalPayment = 0;
        let earlyPayoff = false;

        for (let period = 1; period <= n; period++) {
            const interest = cleanFloat(startingBalance * iDecimal);
            const isLastScheduledPeriod = period === n;

            let principal;
            let remaining;
            let payment;

            if (isLastScheduledPeriod) {
                principal = cleanFloat(startingBalance);
                remaining = 0;
                payment = cleanFloat(interest + principal);
            } else {
                const candidatePrincipal = cleanFloat(usedAnnuity - interest);
                // Guard against excessive upward rounding paying off the loan before period n
                if (candidatePrincipal >= startingBalance) {
                    principal = cleanFloat(startingBalance);
                    remaining = 0;
                    payment = cleanFloat(interest + principal);
                    earlyPayoff = true;
                } else {
                    principal = candidatePrincipal;
                    remaining = cleanFloat(startingBalance - principal);
                    payment = usedAnnuity;
                }
            }

            rows.push({
                period,
                startingLoan: cleanFloat(startingBalance),
                interest,
                principalInstallment: principal,
                payment,
                remainingBalance: remaining,
                isLastRow: isLastScheduledPeriod || earlyPayoff
            });

            totalInterest = cleanFloat(totalInterest + interest);
            totalPrincipal = cleanFloat(totalPrincipal + principal);
            totalPayment = cleanFloat(totalPayment + payment);

            if (earlyPayoff) {
                break;
            }
            startingBalance = remaining;
        }

        const lastRow = rows[rows.length - 1];
        return {
            exactAnnuity,
            usedAnnuity,
            roundingMode,
            earlyPayoff,
            lastPayment: lastRow.payment,
            rows,
            summary: {
                periodsScheduled: n,
                periodsExecuted: rows.length,
                totalInterest,
                totalPrincipal,
                totalPayment
            }
        };
    }
};

// ============================================================================
// 5. FORMULA BUILDERS & INTERACTIVE FORMULA DEFINITIONS
// ============================================================================

/**
 * Shared factory for standard 2-variable compound logic formulas & De Morgan negations.
 * Eliminates duplicate boilerplate across logical operators.
 */
function createBinaryLogicFormula({
    id,
    title,
    description,
    latex,
    operatorName,
    evaluateFn,
    columnHeaders,
    buildStepList,
    visualOperator = null
}) {
    const truthTable = logicOperators.generateTruthTable(["p", "q"], columnHeaders);

    return {
        id,
        chapterId: "chapter-1",
        topic: "Logika Matematika",
        title,
        description,
        latex,
        category: "logic",
        visual: visualOperator ? [
            { type: "variable", key: "hasil", derived: true },
            { type: "text", latex: "=" },
            { type: "variable", key: "p" },
            { type: "text", latex: visualOperator },
            { type: "variable", key: "q" }
        ] : undefined,
        truthTable,
        output: {
            symbol: "hasil",
            name: "Nilai Kebenaran",
            description: `Nilai kebenaran dari ${operatorName}.`,
            type: "boolean"
        },
        variables: [
            {
                symbol: "hasil",
                key: "hasil",
                name: "Nilai Kebenaran Hasil",
                description: `Hasil evaluasi ${operatorName}.`,
                input: false,
                derived: true,
                type: "boolean"
            },
            {
                symbol: "p",
                key: "p",
                name: "Pernyataan p",
                description: "Nilai kebenaran pernyataan pertama (Benar/B atau Salah/S).",
                input: true,
                derived: false,
                required: true,
                type: "boolean",
                example: true
            },
            {
                symbol: "q",
                key: "q",
                name: "Pernyataan q",
                description: "Nilai kebenaran pernyataan kedua (Benar/B atau Salah/S).",
                input: true,
                derived: false,
                required: true,
                type: "boolean",
                example: false
            }
        ],
        validate(values = {}) {
            const pRes = parseBooleanInput(values.p);
            if (!pRes.ok) {
                return { ok: false, error: { code: "INVALID_BOOLEAN", message: pRes.message, field: "p" } };
            }
            const qRes = parseBooleanInput(values.q);
            if (!qRes.ok) {
                return { ok: false, error: { code: "INVALID_BOOLEAN", message: qRes.message, field: "q" } };
            }
            return {
                ok: true,
                normalized: {
                    p: pRes.value,
                    q: qRes.value,
                    pLabel: pRes.label,
                    qLabel: qRes.label
                }
            };
        },
        steps(normalized, result) {
            return buildStepList(normalized, result);
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) {
                return makeError(this.id, check.error.code, check.error.message, check.error.field);
            }
            const { p, q } = check.normalized;
            const computed = evaluateFn(p, q);
            const result = {
                ...computed,
                truthTable
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { p, q, pLabel: truthLabel(p), qLabel: truthLabel(q) },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    };
}

/**
 * Shared factory for element-wise matrix addition and subtraction.
 */
function createMatrixBinaryOpFormula({ id, title, description, latex, operatorSymbol, opName, opFn }) {
    return {
        id,
        chapterId: "chapter-2",
        topic: "Matriks",
        title,
        description,
        latex,
        category: "matrix",
        output: {
            symbol: "C",
            name: `Matriks Hasil (${opName})`,
            description: `Matriks berordo sama hasil ${opName.toLowerCase()} A dan B.`,
            type: "matrix"
        },
        variables: [
            {
                symbol: "C",
                key: "C",
                name: "Matriks Hasil",
                description: `Hasil ${opName.toLowerCase()} elemen seletak.`,
                input: false,
                derived: true,
                type: "matrix"
            },
            {
                symbol: "A",
                key: "A",
                name: "Matriks A",
                description: "Matriks pertama berukuran m × n.",
                input: true,
                derived: false,
                required: true,
                type: "matrix",
                example: [[1, 2], [3, 4]]
            },
            {
                symbol: "B",
                key: "B",
                name: "Matriks B",
                description: "Matriks kedua berukuran m × n (harus sama dengan matriks A).",
                input: true,
                derived: false,
                required: true,
                type: "matrix",
                example: [[5, 6], [7, 8]]
            }
        ],
        validate(values = {}) {
            const valA = validateMatrixInput(values.A, "A");
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            const valB = validateMatrixInput(values.B, "B");
            if (!valB.ok) return { ok: false, error: { code: valB.code, message: valB.message, field: "B" } };
            if (valA.rows !== valB.rows || valA.cols !== valB.cols) {
                return {
                    ok: false,
                    error: {
                        code: "DIMENSION_MISMATCH",
                        message: `Syarat ${opName.toLowerCase()} tidak terpenuhi: ordo A (${valA.rows}×${valA.cols}) berbeda dengan ordo B (${valB.rows}×${valB.cols}).`,
                        field: "B"
                    }
                };
            }
            return {
                ok: true,
                normalized: { A: valA.matrix, B: valB.matrix, rows: valA.rows, cols: valA.cols }
            };
        },
        steps(normalized, result) {
            const { A, B, rows, cols } = normalized;
            const elemMatrix = A.map((row, r) =>
                row.map((val, c) => `${formatLatexNumber(val)} ${operatorSymbol} ${formatLatexNumber(B[r][c])}`).join(" & ")
            ).join(" \\\\ ");
            return [
                makeStep(
                    1,
                    "Periksa Kesesuaian Ordo Matriks",
                    `\\text{Ordo } A = ${rows} \\times ${cols}, \\quad \\text{Ordo } B = ${rows} \\times ${cols}`,
                    `\\text{Kedua matriks berordo } ${rows} \\times ${cols}`,
                    `Kedua matriks memiliki ordo yang sama (${rows} × ${cols}), sehingga dapat dilakukan ${opName.toLowerCase()}.`
                ),
                makeStep(
                    2,
                    `Operasikan Elemen Seletak (${opName})`,
                    latex,
                    `${matrixToLatex(A)} ${operatorSymbol} ${matrixToLatex(B)} = \\begin{pmatrix} ${elemMatrix} \\end{pmatrix}`,
                    `Setiap elemen pada posisi (i, j) dihitung dengan a_{ij} ${operatorSymbol} b_{ij}.`
                ),
                makeStep(
                    3,
                    "Hasil Akhir",
                    "C",
                    `C = ${matrixToLatex(result.matrix)}`,
                    `Diperoleh matriks hasil berordo ${rows} × ${cols}.`,
                    result.matrix
                )
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) {
                return makeError(this.id, check.error.code, check.error.message, check.error.field);
            }
            const { A, B, rows, cols } = check.normalized;
            const matrix = opFn(A, B);
            const result = { matrix, dimensions: { rows, cols } };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { A, B },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    };
}

/**
 * Interactive Formula Registry (keyed by unique formula ID).
 */
export const formulas = {
    // ------------------------------------------------------------------------
    // CHAPTER 1: LOGIKA MATEMATIKA
    // ------------------------------------------------------------------------
    "logic-negation": {
        id: "logic-negation",
        chapterId: "chapter-1",
        topic: "Negasi (Ingkaran)",
        title: "Negasi Suatu Pernyataan",
        description: "Membalikkan nilai kebenaran suatu pernyataan tunggal p.",
        latex: "\\sim p",
        visual: [
            { type: "variable", key: "negation", derived: true },
            { type: "text", latex: "=" },
            { type: "text", latex: "\\sim" },
            { type: "variable", key: "p" }
        ],
        category: "logic",
        truthTable: logicOperators.generateTruthTable(["p"], {
            "~p": ({ p }) => logicOperators.not.evaluate(p)
        }),
        output: {
            symbol: "\\sim p",
            name: "Negasi p",
            description: "Kebalikan nilai kebenaran p.",
            type: "boolean"
        },
        variables: [
            {
                symbol: "\\sim p",
                key: "negation",
                name: "Hasil Negasi",
                description: "Nilai kebenaran setelah diingkarkan.",
                input: false,
                derived: true,
                type: "boolean"
            },
            {
                symbol: "p",
                key: "p",
                name: "Pernyataan p",
                description: "Nilai kebenaran pernyataan awal (Benar/B atau Salah/S).",
                input: true,
                derived: false,
                required: true,
                type: "boolean",
                example: true
            }
        ],
        validate(values = {}) {
            const pRes = parseBooleanInput(values.p);
            if (!pRes.ok) {
                return { ok: false, error: { code: "INVALID_BOOLEAN", message: pRes.message, field: "p" } };
            }
            return { ok: true, normalized: { p: pRes.value, pLabel: pRes.label } };
        },
        steps(normalized, result) {
            return [
                makeStep(
                    1,
                    "Identifikasi Nilai Kebenaran Awal",
                    "p",
                    `p = \\text{${normalized.pLabel}}`,
                    `Pernyataan p bernilai ${normalized.p ? "Benar (B)" : "Salah (S)"}.`
                ),
                makeStep(
                    2,
                    "Terapkan Operasi Negasi (~)",
                    "\\sim p",
                    `\\sim(\\text{${normalized.pLabel}}) = \\text{${result.label}}`,
                    `Negasi membalikkan nilai kebenaran, sehingga ~p bernilai ${result.value ? "Benar (B)" : "Salah (S)"}.`,
                    result.value
                )
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) {
                return makeError(this.id, check.error.code, check.error.message, check.error.field);
            }
            const { p } = check.normalized;
            const value = logicOperators.not.evaluate(p);
            const result = {
                value,
                label: truthLabel(value),
                truthTable: this.truthTable
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { p, pLabel: check.normalized.pLabel },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "logic-conjunction": createBinaryLogicFormula({
        id: "logic-conjunction",
        title: "Konjungsi (p ∧ q)",
        description: "Menggabungkan dua pernyataan dengan kata penghubung 'dan'. Bernilai benar hanya jika keduanya benar.",
        latex: "p \\land q",
        operatorName: "Konjungsi (p ∧ q)",
        visualOperator: "\\land",
        evaluateFn: (p, q) => {
            const value = logicOperators.and.evaluate(p, q);
            return { value, label: truthLabel(value) };
        },
        columnHeaders: { "p ∧ q": ({ p, q }) => logicOperators.and.evaluate(p, q) },
        buildStepList: (norm, res) => [
            makeStep(1, "Identifikasi Nilai Kebenaran", "p, q", `p = \\text{${norm.pLabel}}, \\; q = \\text{${norm.qLabel}}`, `Diketahui p bernilai ${norm.pLabel} dan q bernilai ${norm.qLabel}.`),
            makeStep(2, "Evaluasi Konjungsi (dan)", "p \\land q", `\\text{${norm.pLabel}} \\land \\text{${norm.qLabel}} = \\text{${res.label}}`, `Konjungsi bernilai Benar hanya jika kedua pernyataan bernilai Benar. Hasil: ${res.label}.`, res.value)
        ]
    }),

    "logic-disjunction": createBinaryLogicFormula({
        id: "logic-disjunction",
        title: "Disjungsi (p ∨ q)",
        description: "Menggabungkan dua pernyataan dengan kata penghubung 'atau'. Cukup salah satu bernilai benar agar hasilnya benar.",
        latex: "p \\lor q",
        operatorName: "Disjungsi (p ∨ q)",
        visualOperator: "\\lor",
        evaluateFn: (p, q) => {
            const value = logicOperators.or.evaluate(p, q);
            return { value, label: truthLabel(value) };
        },
        columnHeaders: { "p ∨ q": ({ p, q }) => logicOperators.or.evaluate(p, q) },
        buildStepList: (norm, res) => [
            makeStep(1, "Identifikasi Nilai Kebenaran", "p, q", `p = \\text{${norm.pLabel}}, \\; q = \\text{${norm.qLabel}}`, `Diketahui p bernilai ${norm.pLabel} dan q bernilai ${norm.qLabel}.`),
            makeStep(2, "Evaluasi Disjungsi (atau)", "p \\lor q", `\\text{${norm.pLabel}} \\lor \\text{${norm.qLabel}} = \\text{${res.label}}`, `Disjungsi bernilai Salah hanya jika kedua pernyataan bernilai Salah. Hasil: ${res.label}.`, res.value)
        ]
    }),

    "logic-implication": createBinaryLogicFormula({
        id: "logic-implication",
        title: "Implikasi (p ⇒ q)",
        description: "Menyatakan hubungan sebab-akibat ('Jika p maka q'). Bernilai salah hanya jika p benar dan q salah.",
        latex: "p \\Rightarrow q",
        operatorName: "Implikasi (p ⇒ q)",
        visualOperator: "\\Rightarrow",
        evaluateFn: (p, q) => {
            const value = logicOperators.implies.evaluate(p, q);
            return { value, label: truthLabel(value) };
        },
        columnHeaders: { "p ⇒ q": ({ p, q }) => logicOperators.implies.evaluate(p, q) },
        buildStepList: (norm, res) => [
            makeStep(1, "Identifikasi Hipotesis dan Konklusi", "p, q", `p = \\text{${norm.pLabel}}, \\; q = \\text{${norm.qLabel}}`, `Hipotesis p bernilai ${norm.pLabel} dan konklusi q bernilai ${norm.qLabel}.`),
            makeStep(2, "Evaluasi Implikasi (Jika... maka...)", "p \\Rightarrow q", `\\text{${norm.pLabel}} \\Rightarrow \\text{${norm.qLabel}} = \\text{${res.label}}`, `Implikasi hanya bernilai Salah jika hipotesis Benar tetapi konklusi Salah. Hasil: ${res.label}.`, res.value)
        ]
    }),

    "logic-biimplication": createBinaryLogicFormula({
        id: "logic-biimplication",
        title: "Biimplikasi (p ⇔ q)",
        description: "Menyatakan kesetaraan dua arah ('p jika dan hanya jika q'). Bernilai benar jika p dan q memiliki nilai kebenaran yang sama.",
        latex: "p \\Leftrightarrow q",
        operatorName: "Biimplikasi (p ⇔ q)",
        visualOperator: "\\Leftrightarrow",
        evaluateFn: (p, q) => {
            const value = logicOperators.iff.evaluate(p, q);
            return { value, label: truthLabel(value) };
        },
        columnHeaders: { "p ⇔ q": ({ p, q }) => logicOperators.iff.evaluate(p, q) },
        buildStepList: (norm, res) => [
            makeStep(1, "Identifikasi Nilai Kebenaran", "p, q", `p = \\text{${norm.pLabel}}, \\; q = \\text{${norm.qLabel}}`, `Diketahui p bernilai ${norm.pLabel} dan q bernilai ${norm.qLabel}.`),
            makeStep(2, "Evaluasi Biimplikasi (jika dan hanya jika)", "p \\Leftrightarrow q", `\\text{${norm.pLabel}} \\Leftrightarrow \\text{${norm.qLabel}} = \\text{${res.label}}`, `Biimplikasi bernilai Benar jika p dan q bernilai sama. Hasil: ${res.label}.`, res.value)
        ]
    }),

    "logic-negation-conjunction": createBinaryLogicFormula({
        id: "logic-negation-conjunction",
        title: "Negasi Konjungsi (Hukum De Morgan)",
        description: "Menunjukkan kesetaraan ~(p ∧ q) ≡ ~p ∨ ~q.",
        latex: "\\sim(p \\land q) \\equiv \\sim p \\lor \\sim q",
        operatorName: "Negasi Konjungsi",
        evaluateFn: (p, q) => {
            const conj = logicOperators.and.evaluate(p, q);
            const directNeg = logicOperators.not.evaluate(conj);
            const notP = logicOperators.not.evaluate(p);
            const notQ = logicOperators.not.evaluate(q);
            const deMorgan = logicOperators.or.evaluate(notP, notQ);
            return {
                value: directNeg,
                label: truthLabel(directNeg),
                equivalentValue: deMorgan,
                equivalentLabel: truthLabel(deMorgan),
                isEquivalent: directNeg === deMorgan,
                intermediates: { conj: truthLabel(conj), notP: truthLabel(notP), notQ: truthLabel(notQ) }
            };
        },
        columnHeaders: {
            "p ∧ q": ({ p, q }) => logicOperators.and.evaluate(p, q),
            "~(p ∧ q)": ({ p, q }) => !logicOperators.and.evaluate(p, q),
            "~p": ({ p }) => !p,
            "~q": ({ q }) => !q,
            "~p ∨ ~q": ({ p, q }) => !p || !q
        },
        buildStepList: (norm, res) => [
            makeStep(1, "Hitung Konjungsi Awal", "p \\land q", `\\text{${norm.pLabel}} \\land \\text{${norm.qLabel}} = \\text{${res.intermediates.conj}}`, `Konjungsi p ∧ q bernilai ${res.intermediates.conj}.`),
            makeStep(2, "Ingkarkan Konjungsi", "\\sim(p \\land q)", `\\sim(\\text{${res.intermediates.conj}}) = \\text{${res.label}}`, `Nilai ~(p ∧ q) adalah ${res.label}.`),
            makeStep(3, "Verifikasi dengan Hukum De Morgan", "\\sim p \\lor \\sim q", `\\text{${res.intermediates.notP}} \\lor \\text{${res.intermediates.notQ}} = \\text{${res.equivalentLabel}}`, `Hukum De Morgan menghasilkan ~p ∨ ~q = ${res.equivalentLabel}, ekuivalen dengan ~(p ∧ q).`, res.value)
        ]
    }),

    "logic-negation-disjunction": createBinaryLogicFormula({
        id: "logic-negation-disjunction",
        title: "Negasi Disjungsi (Hukum De Morgan)",
        description: "Menunjukkan kesetaraan ~(p ∨ q) ≡ ~p ∧ ~q.",
        latex: "\\sim(p \\lor q) \\equiv \\sim p \\land \\sim q",
        operatorName: "Negasi Disjungsi",
        evaluateFn: (p, q) => {
            const disj = logicOperators.or.evaluate(p, q);
            const directNeg = logicOperators.not.evaluate(disj);
            const notP = logicOperators.not.evaluate(p);
            const notQ = logicOperators.not.evaluate(q);
            const deMorgan = logicOperators.and.evaluate(notP, notQ);
            return {
                value: directNeg,
                label: truthLabel(directNeg),
                equivalentValue: deMorgan,
                equivalentLabel: truthLabel(deMorgan),
                isEquivalent: directNeg === deMorgan,
                intermediates: { disj: truthLabel(disj), notP: truthLabel(notP), notQ: truthLabel(notQ) }
            };
        },
        columnHeaders: {
            "p ∨ q": ({ p, q }) => logicOperators.or.evaluate(p, q),
            "~(p ∨ q)": ({ p, q }) => !logicOperators.or.evaluate(p, q),
            "~p": ({ p }) => !p,
            "~q": ({ q }) => !q,
            "~p ∧ ~q": ({ p, q }) => !p && !q
        },
        buildStepList: (norm, res) => [
            makeStep(1, "Hitung Disjungsi Awal", "p \\lor q", `\\text{${norm.pLabel}} \\lor \\text{${norm.qLabel}} = \\text{${res.intermediates.disj}}`, `Disjungsi p ∨ q bernilai ${res.intermediates.disj}.`),
            makeStep(2, "Ingkarkan Disjungsi", "\\sim(p \\lor q)", `\\sim(\\text{${res.intermediates.disj}}) = \\text{${res.label}}`, `Nilai ~(p ∨ q) adalah ${res.label}.`),
            makeStep(3, "Verifikasi dengan Hukum De Morgan", "\\sim p \\land \\sim q", `\\text{${res.intermediates.notP}} \\land \\text{${res.intermediates.notQ}} = \\text{${res.equivalentLabel}}`, `Hukum De Morgan menghasilkan ~p ∧ ~q = ${res.equivalentLabel}, ekuivalen dengan ~(p ∨ q).`, res.value)
        ]
    }),

    "logic-negation-implication": createBinaryLogicFormula({
        id: "logic-negation-implication",
        title: "Negasi Implikasi",
        description: "Menunjukkan kesetaraan ~(p ⇒ q) ≡ p ∧ ~q.",
        latex: "\\sim(p \\Rightarrow q) \\equiv p \\land \\sim q",
        operatorName: "Negasi Implikasi",
        evaluateFn: (p, q) => {
            const imp = logicOperators.implies.evaluate(p, q);
            const directNeg = logicOperators.not.evaluate(imp);
            const notQ = logicOperators.not.evaluate(q);
            const equiv = logicOperators.and.evaluate(p, notQ);
            return {
                value: directNeg,
                label: truthLabel(directNeg),
                equivalentValue: equiv,
                equivalentLabel: truthLabel(equiv),
                isEquivalent: directNeg === equiv,
                intermediates: { imp: truthLabel(imp), notQ: truthLabel(notQ) }
            };
        },
        columnHeaders: {
            "p ⇒ q": ({ p, q }) => logicOperators.implies.evaluate(p, q),
            "~(p ⇒ q)": ({ p, q }) => !logicOperators.implies.evaluate(p, q),
            "~q": ({ q }) => !q,
            "p ∧ ~q": ({ p, q }) => p && !q
        },
        buildStepList: (norm, res) => [
            makeStep(1, "Hitung Implikasi Awal", "p \\Rightarrow q", `\\text{${norm.pLabel}} \\Rightarrow \\text{${norm.qLabel}} = \\text{${res.intermediates.imp}}`, `Implikasi p ⇒ q bernilai ${res.intermediates.imp}.`),
            makeStep(2, "Ingkarkan Implikasi", "\\sim(p \\Rightarrow q)", `\\sim(\\text{${res.intermediates.imp}}) = \\text{${res.label}}`, `Nilai ~(p ⇒ q) adalah ${res.label}.`),
            makeStep(3, "Verifikasi Bentuk Ekuivalen", "p \\land \\sim q", `\\text{${norm.pLabel}} \\land \\text{${res.intermediates.notQ}} = \\text{${res.equivalentLabel}}`, `Bentuk p ∧ ~q bernilai ${res.equivalentLabel}, ekuivalen dengan ~(p ⇒ q).`, res.value)
        ]
    }),

    "logic-negation-biimplication": createBinaryLogicFormula({
        id: "logic-negation-biimplication",
        title: "Negasi Biimplikasi",
        description: "Menunjukkan kesetaraan ~(p ⇔ q) ≡ (~p ⇔ q) ≡ (p ⇔ ~q).",
        latex: "\\sim(p \\Leftrightarrow q) \\equiv (\\sim p \\Leftrightarrow q) \\equiv (p \\Leftrightarrow \\sim q)",
        operatorName: "Negasi Biimplikasi",
        evaluateFn: (p, q) => {
            const biimp = logicOperators.iff.evaluate(p, q);
            const directNeg = logicOperators.not.evaluate(biimp);
            const notP = logicOperators.not.evaluate(p);
            const notQ = logicOperators.not.evaluate(q);
            const form1 = logicOperators.iff.evaluate(notP, q);
            const form2 = logicOperators.iff.evaluate(p, notQ);
            return {
                value: directNeg,
                label: truthLabel(directNeg),
                form1Value: form1,
                form1Label: truthLabel(form1),
                form2Value: form2,
                form2Label: truthLabel(form2),
                isEquivalent: directNeg === form1 && directNeg === form2,
                intermediates: { biimp: truthLabel(biimp), notP: truthLabel(notP), notQ: truthLabel(notQ) }
            };
        },
        columnHeaders: {
            "p ⇔ q": ({ p, q }) => logicOperators.iff.evaluate(p, q),
            "~p": ({ p }) => !p,
            "~q": ({ q }) => !q,
            "~(p ⇔ q)": ({ p, q }) => !logicOperators.iff.evaluate(p, q),
            "~p ⇔ q": ({ p, q }) => (!p) === q,
            "p ⇔ ~q": ({ p, q }) => p === (!q)
        },
        buildStepList: (norm, res) => [
            makeStep(1, "Hitung Biimplikasi Awal", "p \\Leftrightarrow q", `\\text{${norm.pLabel}} \\Leftrightarrow \\text{${norm.qLabel}} = \\text{${res.intermediates.biimp}}`, `Biimplikasi p ⇔ q bernilai ${res.intermediates.biimp}.`),
            makeStep(2, "Ingkarkan Biimplikasi", "\\sim(p \\Leftrightarrow q)", `\\sim(\\text{${res.intermediates.biimp}}) = \\text{${res.label}}`, `Nilai ~(p ⇔ q) adalah ${res.label}.`),
            makeStep(3, "Verifikasi Bentuk Ekuivalen", "(\\sim p \\Leftrightarrow q) \\text{ dan } (p \\Leftrightarrow \\sim q)", `(\\text{${res.intermediates.notP}} \\Leftrightarrow \\text{${norm.qLabel}}) = \\text{${res.form1Label}}, \\; (\\text{${norm.pLabel}} \\Leftrightarrow \\text{${res.intermediates.notQ}}) = \\text{${res.form2Label}}`, `Kedua bentuk ekuivalen menghasilkan nilai kebenaran ${res.label}.`, res.value)
        ]
    }),

    "logic-implication-variants": {
        id: "logic-implication-variants",
        chapterId: "chapter-1",
        topic: "Konvers, Invers, dan Kontraposisi",
        title: "Varian Implikasi (Konvers, Invers, Kontraposisi)",
        description: "Mengevaluasi Implikasi (p ⇒ q), Konvers (q ⇒ p), Invers (~p ⇒ ~q), dan Kontraposisi (~q ⇒ ~p) beserta kesetaraannya.",
        latex: "(p \\Rightarrow q) \\equiv (\\sim q \\Rightarrow \\sim p), \\quad (q \\Rightarrow p) \\equiv (\\sim p \\Rightarrow \\sim q)",
        category: "logic",
        truthTable: logicOperators.generateTruthTable(["p", "q"], {
            "~p": ({ p }) => !p,
            "~q": ({ q }) => !q,
            "Implikasi (p ⇒ q)": ({ p, q }) => logicOperators.implies.evaluate(p, q),
            "Konvers (q ⇒ p)": ({ p, q }) => logicOperators.implies.evaluate(q, p),
            "Invers (~p ⇒ ~q)": ({ p, q }) => logicOperators.implies.evaluate(!p, !q),
            "Kontraposisi (~q ⇒ ~p)": ({ p, q }) => logicOperators.implies.evaluate(!q, !p)
        }),
        output: {
            symbol: "varian",
            name: "Nilai Kebenaran Varian Implikasi",
            description: "Nilai kebenaran Implikasi, Konvers, Invers, dan Kontraposisi.",
            type: "object"
        },
        variables: [
            { symbol: "varian", key: "varian", name: "Hasil 4 Varian", description: "Nilai kebenaran keempat varian implikasi.", input: false, derived: true, type: "object" },
            { symbol: "p", key: "p", name: "Hipotesis p", description: "Nilai kebenaran sebab/hipotesis p.", input: true, derived: false, required: true, type: "boolean", example: true },
            { symbol: "q", key: "q", name: "Konklusi q", description: "Nilai kebenaran akibat/konklusi q.", input: true, derived: false, required: true, type: "boolean", example: false }
        ],
        validate(values = {}) {
            const pRes = parseBooleanInput(values.p);
            if (!pRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: pRes.message, field: "p" } };
            const qRes = parseBooleanInput(values.q);
            if (!qRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: qRes.message, field: "q" } };
            return { ok: true, normalized: { p: pRes.value, q: qRes.value, pLabel: pRes.label, qLabel: qRes.label } };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Negasi Komponen", "\\sim p, \\sim q", `\\sim p = \\text{${res.notP}}, \\; \\sim q = \\text{${res.notQ}}`, `Diperoleh ~p = ${res.notP} dan ~q = ${res.notQ}.`),
                makeStep(2, "Hitung Implikasi & Kontraposisi", "p \\Rightarrow q, \\; \\sim q \\Rightarrow \\sim p", `(p \\Rightarrow q) = \\text{${res.implicationLabel}}, \\; (\\sim q \\Rightarrow \\sim p) = \\text{${res.contrapositiveLabel}}`, `Implikasi dan Kontraposisi selalu memiliki nilai kebenaran yang ekuivalen (${res.implicationLabel}).`),
                makeStep(3, "Hitung Konvers & Invers", "q \\Rightarrow p, \\; \\sim p \\Rightarrow \\sim q", `(q \\Rightarrow p) = \\text{${res.converseLabel}}, \\; (\\sim p \\Rightarrow \\sim q) = \\text{${res.inverseLabel}}`, `Konvers dan Invers selalu memiliki nilai kebenaran yang ekuivalen (${res.converseLabel}).`, res)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { p, q } = check.normalized;
            const implication = logicOperators.implies.evaluate(p, q);
            const converse = logicOperators.implies.evaluate(q, p);
            const inverse = logicOperators.implies.evaluate(!p, !q);
            const contrapositive = logicOperators.implies.evaluate(!q, !p);
            const result = {
                notP: truthLabel(!p),
                notQ: truthLabel(!q),
                implication,
                implicationLabel: truthLabel(implication),
                converse,
                converseLabel: truthLabel(converse),
                inverse,
                inverseLabel: truthLabel(inverse),
                contrapositive,
                contrapositiveLabel: truthLabel(contrapositive),
                truthTable: this.truthTable
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { p, q, pLabel: check.normalized.pLabel, qLabel: check.normalized.qLabel },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "logic-modus-ponens": {
        id: "logic-modus-ponens",
        chapterId: "chapter-1",
        topic: "Penarikan Kesimpulan",
        title: "Modus Ponens (Afirmasi)",
        description: "Penarikan kesimpulan dari Premis 1 (p ⇒ q) dan Premis 2 (p) menghasilkan Konklusi (q).",
        latex: "\\frac{p \\Rightarrow q \\quad \\text{dan} \\quad p}{\\therefore q}",
        category: "logic",
        truthTable: logicOperators.generateTruthTable(["p", "q"], {
            "Premis 1 (p ⇒ q)": ({ p, q }) => logicOperators.implies.evaluate(p, q),
            "Premis 2 (p)": ({ p }) => p,
            "Konklusi (q)": ({ q }) => q,
            "Sah ((P1 ∧ P2) ⇒ q)": ({ p, q }) => logicOperators.implies.evaluate(logicOperators.implies.evaluate(p, q) && p, q)
        }),
        output: {
            symbol: "q",
            name: "Evaluasi Modus Ponens",
            description: "Evaluasi premis, konklusi, dan keabsahan argumen.",
            type: "object"
        },
        variables: [
            { symbol: "q", key: "conclusion", name: "Konklusi (q)", description: "Nilai kebenaran konklusi q.", input: false, derived: true, type: "boolean" },
            { symbol: "p", key: "p", name: "Pernyataan p", description: "Nilai kebenaran p (Premis 2).", input: true, derived: false, required: true, type: "boolean", example: true },
            { symbol: "q", key: "q", name: "Pernyataan q", description: "Nilai kebenaran q (konklusi).", input: true, derived: false, required: true, type: "boolean", example: true }
        ],
        validate(values = {}) {
            const pRes = parseBooleanInput(values.p);
            if (!pRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: pRes.message, field: "p" } };
            const qRes = parseBooleanInput(values.q);
            if (!qRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: qRes.message, field: "q" } };
            return { ok: true, normalized: { p: pRes.value, q: qRes.value, pLabel: pRes.label, qLabel: qRes.label } };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Evaluasi Premis 1 dan Premis 2", "P_1: (p \\Rightarrow q), \\; P_2: p", `P_1 = \\text{${res.premise1Label}}, \\; P_2 = \\text{${res.premise2Label}}`, `Premis 1 (p ⇒ q) bernilai ${res.premise1Label} dan Premis 2 (p) bernilai ${res.premise2Label}.`),
                makeStep(2, "Tentukan Konklusi dan Kesahihan", "((p \\Rightarrow q) \\land p) \\Rightarrow q", `\\text{Konklusi } q = \\text{${res.conclusionLabel}}, \\; \\text{Argumen Valid} = \\text{${truthLabel(res.argumentValid)}}`, res.allPremisesTrue ? `Karena semua premis bernilai Benar, konklusi q dijamin bernilai Benar (${res.conclusionLabel}).` : `Pada kasus ini tidak semua premis bernilai Benar, namun bentuk argumen Modus Ponens selalu sah (tautologi).`, res)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { p, q } = check.normalized;
            const premise1 = logicOperators.implies.evaluate(p, q);
            const premise2 = p;
            const allPremisesTrue = premise1 && premise2;
            const conclusion = q;
            const argumentValid = logicOperators.implies.evaluate(allPremisesTrue, conclusion);
            const result = {
                premise1,
                premise1Label: truthLabel(premise1),
                premise2,
                premise2Label: truthLabel(premise2),
                allPremisesTrue,
                conclusion,
                conclusionLabel: truthLabel(conclusion),
                argumentValid,
                truthTable: this.truthTable
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { p, q, pLabel: check.normalized.pLabel, qLabel: check.normalized.qLabel },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "logic-modus-tollens": {
        id: "logic-modus-tollens",
        chapterId: "chapter-1",
        topic: "Penarikan Kesimpulan",
        title: "Modus Tollens (Negasi)",
        description: "Penarikan kesimpulan dari Premis 1 (p ⇒ q) dan Premis 2 (~q) menghasilkan Konklusi (~p).",
        latex: "\\frac{p \\Rightarrow q \\quad \\text{dan} \\quad \\sim q}{\\therefore \\sim p}",
        category: "logic",
        truthTable: logicOperators.generateTruthTable(["p", "q"], {
            "Premis 1 (p ⇒ q)": ({ p, q }) => logicOperators.implies.evaluate(p, q),
            "Premis 2 (~q)": ({ q }) => !q,
            "Konklusi (~p)": ({ p }) => !p,
            "Sah ((P1 ∧ P2) ⇒ ~p)": ({ p, q }) => logicOperators.implies.evaluate(logicOperators.implies.evaluate(p, q) && !q, !p)
        }),
        output: {
            symbol: "\\sim p",
            name: "Evaluasi Modus Tollens",
            description: "Evaluasi premis, konklusi (~p), dan keabsahan argumen.",
            type: "object"
        },
        variables: [
            { symbol: "\\sim p", key: "conclusion", name: "Konklusi (~p)", description: "Nilai kebenaran konklusi ~p.", input: false, derived: true, type: "boolean" },
            { symbol: "p", key: "p", name: "Pernyataan p", description: "Nilai kebenaran p.", input: true, derived: false, required: true, type: "boolean", example: false },
            { symbol: "q", key: "q", name: "Pernyataan q", description: "Nilai kebenaran q.", input: true, derived: false, required: true, type: "boolean", example: false }
        ],
        validate(values = {}) {
            const pRes = parseBooleanInput(values.p);
            if (!pRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: pRes.message, field: "p" } };
            const qRes = parseBooleanInput(values.q);
            if (!qRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: qRes.message, field: "q" } };
            return { ok: true, normalized: { p: pRes.value, q: qRes.value, pLabel: pRes.label, qLabel: qRes.label } };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Evaluasi Premis 1 dan Premis 2", "P_1: (p \\Rightarrow q), \\; P_2: \\sim q", `P_1 = \\text{${res.premise1Label}}, \\; P_2 = \\text{${res.premise2Label}}`, `Premis 1 (p ⇒ q) bernilai ${res.premise1Label} dan Premis 2 (~q) bernilai ${res.premise2Label}.`),
                makeStep(2, "Tentukan Konklusi (~p) dan Kesahihan", "((p \\Rightarrow q) \\land \\sim q) \\Rightarrow \\sim p", `\\text{Konklusi } \\sim p = \\text{${res.conclusionLabel}}, \\; \\text{Argumen Valid} = \\text{${truthLabel(res.argumentValid)}}`, res.allPremisesTrue ? `Karena semua premis bernilai Benar, konklusi ~p dijamin bernilai Benar (${res.conclusionLabel}).` : `Pada kasus ini tidak semua premis bernilai Benar, namun bentuk argumen Modus Tollens selalu sah (tautologi).`, res)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { p, q } = check.normalized;
            const premise1 = logicOperators.implies.evaluate(p, q);
            const premise2 = !q;
            const allPremisesTrue = premise1 && premise2;
            const conclusion = !p;
            const argumentValid = logicOperators.implies.evaluate(allPremisesTrue, conclusion);
            const result = {
                premise1,
                premise1Label: truthLabel(premise1),
                premise2,
                premise2Label: truthLabel(premise2),
                allPremisesTrue,
                conclusion,
                conclusionLabel: truthLabel(conclusion),
                argumentValid,
                truthTable: this.truthTable
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { p, q, pLabel: check.normalized.pLabel, qLabel: check.normalized.qLabel },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "logic-syllogism": {
        id: "logic-syllogism",
        chapterId: "chapter-1",
        topic: "Penarikan Kesimpulan",
        title: "Silogisme (Transitif)",
        description: "Menggabungkan dua implikasi p ⇒ q dan q ⇒ r menghasilkan konklusi p ⇒ r.",
        latex: "\\frac{p \\Rightarrow q \\quad \\text{dan} \\quad q \\Rightarrow r}{\\therefore p \\Rightarrow r}",
        category: "logic",
        truthTable: logicOperators.generateTruthTable(["p", "q", "r"], {
            "Premis 1 (p ⇒ q)": ({ p, q }) => logicOperators.implies.evaluate(p, q),
            "Premis 2 (q ⇒ r)": ({ q, r }) => logicOperators.implies.evaluate(q, r),
            "Konklusi (p ⇒ r)": ({ p, r }) => logicOperators.implies.evaluate(p, r),
            "Sah ((P1 ∧ P2) ⇒ (p ⇒ r))": ({ p, q, r }) =>
                logicOperators.implies.evaluate(
                    logicOperators.implies.evaluate(p, q) && logicOperators.implies.evaluate(q, r),
                    logicOperators.implies.evaluate(p, r)
                )
        }),
        output: {
            symbol: "p \\Rightarrow r",
            name: "Evaluasi Silogisme",
            description: "Evaluasi kedua premis implikasi dan konklusi p ⇒ r.",
            type: "object"
        },
        variables: [
            { symbol: "p \\Rightarrow r", key: "conclusion", name: "Konklusi (p ⇒ r)", description: "Nilai kebenaran implikasi p ⇒ r.", input: false, derived: true, type: "boolean" },
            { symbol: "p", key: "p", name: "Pernyataan p", description: "Nilai kebenaran p.", input: true, derived: false, required: true, type: "boolean", example: true },
            { symbol: "q", key: "q", name: "Pernyataan q", description: "Nilai kebenaran pernyataan perantara q.", input: true, derived: false, required: true, type: "boolean", example: true },
            { symbol: "r", key: "r", name: "Pernyataan r", description: "Nilai kebenaran r.", input: true, derived: false, required: true, type: "boolean", example: true }
        ],
        validate(values = {}) {
            const pRes = parseBooleanInput(values.p);
            if (!pRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: pRes.message, field: "p" } };
            const qRes = parseBooleanInput(values.q);
            if (!qRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: qRes.message, field: "q" } };
            const rRes = parseBooleanInput(values.r);
            if (!rRes.ok) return { ok: false, error: { code: "INVALID_BOOLEAN", message: rRes.message, field: "r" } };
            return {
                ok: true,
                normalized: {
                    p: pRes.value,
                    q: qRes.value,
                    r: rRes.value,
                    pLabel: pRes.label,
                    qLabel: qRes.label,
                    rLabel: rRes.label
                }
            };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Evaluasi Kedua Premis Implikasi", "P_1: (p \\Rightarrow q), \\; P_2: (q \\Rightarrow r)", `P_1 = \\text{${res.premise1Label}}, \\; P_2 = \\text{${res.premise2Label}}`, `Premis 1 bernilai ${res.premise1Label} dan Premis 2 bernilai ${res.premise2Label}.`),
                makeStep(2, "Tentukan Konklusi Silogisme", "p \\Rightarrow r", `\\text{${norm.pLabel}} \\Rightarrow \\text{${norm.rLabel}} = \\text{${res.conclusionLabel}}`, res.allPremisesTrue ? `Karena kedua premis bernilai Benar, konklusi p ⇒ r dijamin bernilai Benar (${res.conclusionLabel}).` : `Konklusi p ⇒ r bernilai ${res.conclusionLabel}, dan hukum silogisme selalu sah (tautologi).`, res)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { p, q, r } = check.normalized;
            const premise1 = logicOperators.implies.evaluate(p, q);
            const premise2 = logicOperators.implies.evaluate(q, r);
            const allPremisesTrue = premise1 && premise2;
            const conclusion = logicOperators.implies.evaluate(p, r);
            const argumentValid = logicOperators.implies.evaluate(allPremisesTrue, conclusion);
            const result = {
                premise1,
                premise1Label: truthLabel(premise1),
                premise2,
                premise2Label: truthLabel(premise2),
                allPremisesTrue,
                conclusion,
                conclusionLabel: truthLabel(conclusion),
                argumentValid,
                truthTable: this.truthTable
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: {
                    p,
                    q,
                    r,
                    pLabel: check.normalized.pLabel,
                    qLabel: check.normalized.qLabel,
                    rLabel: check.normalized.rLabel
                },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    // ------------------------------------------------------------------------
    // CHAPTER 2: MATRIKS
    // ------------------------------------------------------------------------
    "matrix-transpose": {
        id: "matrix-transpose",
        chapterId: "chapter-2",
        topic: "Transpos Matriks",
        title: "Transpos Matriks (A^T)",
        description: "Mengubah posisi baris menjadi kolom dan kolom menjadi baris. Jika A berordo m × n, maka A^T berordo n × m.",
        latex: "(A^T)_{ji} = A_{ij}",
        category: "matrix",
        output: {
            symbol: "A^T",
            name: "Matriks Transpos",
            description: "Matriks hasil transpos berukuran n × m.",
            type: "matrix"
        },
        variables: [
            { symbol: "A^T", key: "transpose", name: "Matriks Transpos", description: "Hasil pertukaran baris dan kolom.", input: false, derived: true, type: "matrix" },
            { symbol: "A", key: "A", name: "Matriks A", description: "Matriks berukuran m × n.", input: true, derived: false, required: true, type: "matrix", example: [[1, 2, 3], [4, 5, 6]] }
        ],
        validate(values = {}) {
            const valA = validateMatrixInput(values.A, "A");
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            return { ok: true, normalized: { A: valA.matrix, rows: valA.rows, cols: valA.cols } };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Identifikasi Ordo Matriks Awal", "\\text{Ordo } A = m \\times n", `\\text{Ordo } A = ${norm.rows} \\times ${norm.cols}`, `Matriks A memiliki ${norm.rows} baris dan ${norm.cols} kolom.`),
                makeStep(2, "Ubah Baris Menjadi Kolom", "A^T", `A^T = ${matrixToLatex(res.matrix)}`, `Setiap baris ke-i pada A menjadi kolom ke-i pada A^T, sehingga ordo A^T menjadi ${norm.cols} × ${norm.rows}.`, res.matrix)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { A, rows, cols } = check.normalized;
            const matrix = matrixOperations.transpose(A);
            const result = { matrix, dimensions: { rows: cols, cols: rows } };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { A },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "matrix-equality": {
        id: "matrix-equality",
        chapterId: "chapter-2",
        topic: "Kesamaan Dua Matriks",
        title: "Pemeriksaan Kesamaan Dua Matriks (A = B)",
        description: "Memeriksa apakah dua matriks memiliki ordo yang sama dan setiap elemen yang seletak bernilai sama.",
        latex: "A = B \\iff \\text{Ordo}(A) = \\text{Ordo}(B) \\; \\land \\; a_{ij} = b_{ij}",
        category: "matrix",
        output: {
            symbol: "A = B",
            name: "Status Kesamaan",
            description: "Apakah matriks A dan B sama.",
            type: "object"
        },
        variables: [
            { symbol: "A = B", key: "isEqual", name: "Status Kesamaan", description: "True jika ordo dan seluruh elemen seletak sama.", input: false, derived: true, type: "boolean" },
            { symbol: "A", key: "A", name: "Matriks A", description: "Matriks pertama.", input: true, derived: false, required: true, type: "matrix", example: [[1, 2], [3, 4]] },
            { symbol: "B", key: "B", name: "Matriks B", description: "Matriks kedua.", input: true, derived: false, required: true, type: "matrix", example: [[1, 2], [3, 4]] }
        ],
        validate(values = {}) {
            const valA = validateMatrixInput(values.A, "A");
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            const valB = validateMatrixInput(values.B, "B");
            if (!valB.ok) return { ok: false, error: { code: valB.code, message: valB.message, field: "B" } };
            return {
                ok: true,
                normalized: { A: valA.matrix, B: valB.matrix, dimsA: { rows: valA.rows, cols: valA.cols }, dimsB: { rows: valB.rows, cols: valB.cols } }
            };
        },
        steps(norm, res) {
            const step1 = makeStep(
                1,
                "Bandingkan Ordo Matriks",
                "\\text{Ordo}(A) \\stackrel{?}{=} \\text{Ordo}(B)",
                `${norm.dimsA.rows}\\times${norm.dimsA.cols} \\stackrel{?}{=} ${norm.dimsB.rows}\\times${norm.dimsB.cols}`,
                res.sameDimensions ? "Kedua matriks memiliki ordo yang sama." : "Ordo kedua matriks berbeda sehingga A ≠ B."
            );
            if (!res.sameDimensions) return [step1];
            return [
                step1,
                makeStep(
                    2,
                    "Bandingkan Elemen Seletak",
                    "a_{ij} \\stackrel{?}{=} b_{ij}",
                    res.isEqual ? "A = B" : "A \\neq B",
                    res.isEqual
                        ? "Seluruh elemen seletak bernilai sama, sehingga A = B."
                        : `Terdapat ${res.mismatches.length} posisi elemen yang berbeda, sehingga A ≠ B.`,
                    res
                )
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { A, B, dimsA, dimsB } = check.normalized;
            const sameDimensions = matrixOperations.areSameDimensions(A, B);
            const mismatches = [];
            if (sameDimensions) {
                for (let r = 0; r < dimsA.rows; r++) {
                    for (let c = 0; c < dimsA.cols; c++) {
                        if (Math.abs(A[r][c] - B[r][c]) > EPSILON) {
                            mismatches.push({ row: r + 1, col: c + 1, a: A[r][c], b: B[r][c] });
                        }
                    }
                }
            }
            const isEqual = sameDimensions && mismatches.length === 0;
            const result = { isEqual, sameDimensions, mismatches };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { A, B },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "matrix-addition": createMatrixBinaryOpFormula({
        id: "matrix-addition",
        title: "Penjumlahan Matriks (A + B)",
        description: "Menjumlahkan elemen-elemen seletak dari dua matriks berordo sama.",
        latex: "(A + B)_{ij} = a_{ij} + b_{ij}",
        operatorSymbol: "+",
        opName: "Penjumlahan",
        opFn: (A, B) => matrixOperations.add(A, B)
    }),

    "matrix-subtraction": createMatrixBinaryOpFormula({
        id: "matrix-subtraction",
        title: "Pengurangan Matriks (A - B)",
        description: "Mengurangkan elemen-elemen seletak dari dua matriks berordo sama.",
        latex: "(A - B)_{ij} = a_{ij} - b_{ij}",
        operatorSymbol: "-",
        opName: "Pengurangan",
        opFn: (A, B) => matrixOperations.subtract(A, B)
    }),

    "matrix-scalar-multiplication": {
        id: "matrix-scalar-multiplication",
        chapterId: "chapter-2",
        topic: "Operasi Aljabar pada Matriks",
        title: "Perkalian Skalar dengan Matriks (k · A)",
        description: "Mengalikan bilangan real (skalar k) dengan seluruh elemen di dalam matriks A.",
        latex: "k \\cdot A = [k \\cdot a_{ij}]",
        category: "matrix",
        output: {
            symbol: "kA",
            name: "Matriks Hasil Perkalian Skalar",
            description: "Matriks dengan setiap elemen dikalikan skalar k.",
            type: "matrix"
        },
        variables: [
            { symbol: "kA", key: "resultMatrix", name: "Matriks Hasil", description: "Hasil perkalian k terhadap setiap elemen A.", input: false, derived: true, type: "matrix" },
            { symbol: "k", key: "k", name: "Skalar k", description: "Bilangan real pengali matriks.", input: true, derived: false, required: true, type: "number", example: 3 },
            { symbol: "A", key: "A", name: "Matriks A", description: "Matriks berordo m × n.", input: true, derived: false, required: true, type: "matrix", example: [[2, -1], [4, 5]] }
        ],
        validate(values = {}) {
            const kRes = parseFiniteNumber(values.k);
            if (!kRes.ok) return { ok: false, error: { code: "INVALID_NUMBER", message: kRes.message, field: "k" } };
            const valA = validateMatrixInput(values.A, "A");
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            return { ok: true, normalized: { k: cleanFloat(kRes.value), A: valA.matrix, rows: valA.rows, cols: valA.cols } };
        },
        steps(norm, res) {
            const elemExpr = norm.A.map((row) =>
                row.map((val) => `${formatLatexNumber(norm.k)} \\cdot ${formatLatexNumber(val)}`).join(" & ")
            ).join(" \\\\ ");
            return [
                makeStep(1, "Kalikan Skalar dengan Semua Elemen", "k \\cdot A", `${formatLatexNumber(norm.k)} \\cdot ${matrixToLatex(norm.A)} = \\begin{pmatrix} ${elemExpr} \\end{pmatrix}`, `Kalikan skalar k = ${formatNumber(norm.k)} dengan setiap elemen matriks A.`),
                makeStep(2, "Hasil Akhir", "kA", `kA = ${matrixToLatex(res.matrix)}`, "Diperoleh matriks hasil perkalian skalar.", res.matrix)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { k, A, rows, cols } = check.normalized;
            const matrix = matrixOperations.scalarMultiply(k, A);
            const result = { matrix, dimensions: { rows, cols } };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { k, A },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "matrix-determinant-2x2": {
        id: "matrix-determinant-2x2",
        chapterId: "chapter-2",
        topic: "Determinan dan Invers Matriks",
        title: "Determinan Matriks Ordo 2×2",
        description: "Menghitung determinan matriks persegi berordo 2×2 menggunakan selisih hasil kali diagonal utama dan diagonal samping.",
        latex: "\\det(A) = ad - bc",
        category: "matrix",
        output: {
            symbol: "\\det(A)",
            name: "Determinan A",
            description: "Nilai skalar determinan matriks 2×2.",
            type: "number"
        },
        variables: [
            { symbol: "\\det(A)", key: "determinant", name: "Determinan", description: "Hasil ad - bc.", input: false, derived: true, type: "number" },
            { symbol: "A", key: "A", name: "Matriks A (2×2)", description: "Matriks persegi berordo 2×2.", input: true, derived: false, required: true, type: "matrix", constraints: { exactRows: 2, exactCols: 2 }, example: [[4, 2], [3, 5]] }
        ],
        validate(values = {}) {
            const valA = validateMatrixInput(values.A, "A", { exactRows: 2, exactCols: 2 });
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            return { ok: true, normalized: { A: valA.matrix } };
        },
        steps(norm, res) {
            const [[a, b], [c, d]] = norm.A;
            const ad = cleanFloat(a * d);
            const bc = cleanFloat(b * c);
            return [
                makeStep(1, "Identifikasi Elemen Matriks 2×2", "A = \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}", `a=${formatLatexNumber(a)}, \\; b=${formatLatexNumber(b)}, \\; c=${formatLatexNumber(c)}, \\; d=${formatLatexNumber(d)}`, "Ambil elemen diagonal utama (a, d) dan diagonal samping (b, c)."),
                makeStep(2, "Hitung Determinan", "\\det(A) = ad - bc", `\\det(A) = (${formatLatexNumber(a)})(${formatLatexNumber(d)}) - (${formatLatexNumber(b)})(${formatLatexNumber(c)}) = ${formatLatexNumber(ad)} - ${formatLatexNumber(bc)} = ${formatLatexNumber(res.value)}`, `Hasil determinan adalah ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { A } = check.normalized;
            const det = matrixOperations.determinant2x2(A);
            const result = { value: det, isSingular: Math.abs(det) < EPSILON };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { A },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "matrix-inverse-2x2": {
        id: "matrix-inverse-2x2",
        chapterId: "chapter-2",
        topic: "Determinan dan Invers Matriks",
        title: "Invers Matriks Ordo 2×2",
        description: "Menghitung invers matriks persegi 2×2 non-singular (det(A) ≠ 0).",
        latex: "A^{-1} = \\frac{1}{ad - bc} \\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}",
        category: "matrix",
        output: {
            symbol: "A^{-1}",
            name: "Invers Matriks A",
            description: "Matriks invers berordo 2×2.",
            type: "matrix"
        },
        variables: [
            { symbol: "A^{-1}", key: "inverse", name: "Invers Matriks", description: "Matriks hasil invers.", input: false, derived: true, type: "matrix" },
            { symbol: "A", key: "A", name: "Matriks A (2×2)", description: "Matriks persegi 2×2 non-singular.", input: true, derived: false, required: true, type: "matrix", constraints: { exactRows: 2, exactCols: 2 }, example: [[4, 7], [2, 6]] }
        ],
        validate(values = {}) {
            const valA = validateMatrixInput(values.A, "A", { exactRows: 2, exactCols: 2 });
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            return { ok: true, normalized: { A: valA.matrix } };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Determinan", "\\det(A) = ad - bc", `\\det(A) = ${formatLatexNumber(res.det)}`, `Determinan matriks A adalah ${formatNumber(res.det)} (≠ 0, memiliki invers).`),
                makeStep(2, "Bentuk Adjoin 2×2", "\\text{Adj}(A) = \\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}", `\\text{Adj}(A) = ${matrixToLatex(res.adjugate)}`, "Tukar posisi a dan d, serta ubah tanda b dan c."),
                makeStep(3, "Kalikan dengan 1/det(A)", "A^{-1} = \\frac{1}{\\det(A)} \\text{Adj}(A)", `A^{-1} = \\frac{1}{${formatLatexNumber(res.det)}} ${matrixToLatex(res.adjugate)} = ${matrixToLatex(res.inverse)}`, "Kalikan 1/det(A) dengan setiap elemen matriks adjoin.", res.inverse)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { A } = check.normalized;
            const invRes = matrixOperations.inverse2x2(A);
            if (!invRes.ok) {
                return makeError(this.id, "SINGULAR_MATRIX", invRes.error, "A", { det: 0 });
            }
            const result = {
                det: invRes.det,
                adjugate: invRes.adjugate,
                inverse: invRes.inverse
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { A },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "matrix-determinant-3x3": {
        id: "matrix-determinant-3x3",
        chapterId: "chapter-2",
        topic: "Determinan dan Invers Matriks",
        title: "Determinan Matriks Ordo 3×3 (Metode Sarrus)",
        description: "Menghitung determinan matriks persegi 3×3 menggunakan aturan Sarrus.",
        latex: "\\det(A) = (aei + bfg + cdh) - (ceg + afh + bdi)",
        category: "matrix",
        output: {
            symbol: "\\det(A)",
            name: "Determinan A",
            description: "Nilai determinan matriks 3×3.",
            type: "number"
        },
        variables: [
            { symbol: "\\det(A)", key: "determinant", name: "Determinan", description: "Nilai determinan hasil Metode Sarrus.", input: false, derived: true, type: "number" },
            { symbol: "A", key: "A", name: "Matriks A (3×3)", description: "Matriks persegi berordo 3×3.", input: true, derived: false, required: true, type: "matrix", constraints: { exactRows: 3, exactCols: 3 }, example: [[1, 2, 3], [0, 1, 4], [5, 6, 0]] }
        ],
        validate(values = {}) {
            const valA = validateMatrixInput(values.A, "A", { exactRows: 3, exactCols: 3 });
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            return { ok: true, normalized: { A: valA.matrix } };
        },
        steps(norm, res) {
            const [[a, b, c], [d, e, f], [g, h, i]] = norm.A;
            const p1 = cleanFloat(a * e * i);
            const p2 = cleanFloat(b * f * g);
            const p3 = cleanFloat(c * d * h);
            const n1 = cleanFloat(c * e * g);
            const n2 = cleanFloat(a * f * h);
            const n3 = cleanFloat(b * d * i);
            const posSum = cleanFloat(p1 + p2 + p3);
            const negSum = cleanFloat(n1 + n2 + n3);
            return [
                makeStep(1, "Hitung Jumlah Diagonal Utama (+)", "aei + bfg + cdh", `${formatLatexNumber(p1)} + ${formatLatexNumber(p2)} + ${formatLatexNumber(p3)} = ${formatLatexNumber(posSum)}`, `Jumlah tiga hasil kali diagonal ke kanan bawah adalah ${formatNumber(posSum)}.`),
                makeStep(2, "Hitung Jumlah Diagonal Samping (-)", "ceg + afh + bdi", `${formatLatexNumber(n1)} + ${formatLatexNumber(n2)} + ${formatLatexNumber(n3)} = ${formatLatexNumber(negSum)}`, `Jumlah tiga hasil kali diagonal ke kiri bawah adalah ${formatNumber(negSum)}.`),
                makeStep(3, "Kurangkan Kedua Jumlah", "\\det(A) = (aei + bfg + cdh) - (ceg + afh + bdi)", `${formatLatexNumber(posSum)} - ${formatLatexNumber(negSum)} = ${formatLatexNumber(res.value)}`, `Diperoleh det(A) = ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { A } = check.normalized;
            const det = matrixOperations.determinant3x3Sarrus(A);
            const result = { value: det, isSingular: Math.abs(det) < EPSILON };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { A },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "matrix-minor-cofactor-adjugate-3x3": {
        id: "matrix-minor-cofactor-adjugate-3x3",
        chapterId: "chapter-2",
        topic: "Minor, Kofaktor, dan Adjoin",
        title: "Minor, Kofaktor, dan Adjoin Matriks 3×3",
        description: "Menentukan matriks Minor (M_ij), matriks Kofaktor (C_ij = (-1)^{i+j} M_ij), dan Adjoin (Adj(A) = C^T).",
        latex: "C_{ij} = (-1)^{i+j} \\cdot M_{ij}, \\quad \\text{Adj}(A) = C^T",
        category: "matrix",
        output: {
            symbol: "\\text{Adj}(A)",
            name: "Minor, Kofaktor, dan Adjoin",
            description: "Matriks minor, kofaktor, dan adjoin berordo 3×3.",
            type: "object"
        },
        variables: [
            { symbol: "M", key: "minor", name: "Matriks Minor", description: "Determinan sub-matriks 2×2 untuk setiap posisi (i,j).", input: false, derived: true, type: "matrix" },
            { symbol: "C", key: "cofactor", name: "Matriks Kofaktor", description: "Matriks minor bertanda (-1)^{i+j}.", input: false, derived: true, type: "matrix" },
            { symbol: "\\text{Adj}(A)", key: "adjugate", name: "Matriks Adjoin", description: "Transpos dari matriks kofaktor.", input: false, derived: true, type: "matrix" },
            { symbol: "A", key: "A", name: "Matriks A (3×3)", description: "Matriks persegi berordo 3×3.", input: true, derived: false, required: true, type: "matrix", constraints: { exactRows: 3, exactCols: 3 }, example: [[1, 2, 3], [0, 1, 4], [5, 6, 0]] }
        ],
        validate(values = {}) {
            const valA = validateMatrixInput(values.A, "A", { exactRows: 3, exactCols: 3 });
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            return { ok: true, normalized: { A: valA.matrix } };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Matriks Minor (M_ij)", "M_{ij} = \\det(\\text{sub-matriks tanpa baris } i \\text{ dan kolom } j)", `M = ${matrixToLatex(res.minor)}`, "Setiap elemen M_ij diperoleh dari determinan sub-matriks 2×2 yang tersisa."),
                makeStep(2, "Terapkan Pola Tanda Kofaktor", "C_{ij} = (-1)^{i+j} M_{ij}", `C = ${matrixToLatex(res.cofactor)}`, "Kalikan elemen minor dengan pola tanda (+ - + / - + - / + - +)."),
                makeStep(3, "Transpos Kofaktor Menjadi Adjoin", "\\text{Adj}(A) = C^T", `\\text{Adj}(A) = ${matrixToLatex(res.adjugate)}`, "Transpos matriks kofaktor C menghasilkan Adj(A).", res)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { A } = check.normalized;
            const minor = matrixOperations.minor3x3(A);
            const cofactor = matrixOperations.cofactor3x3(A);
            const adjugate = matrixOperations.transpose(cofactor);
            const result = { minor, cofactor, adjugate };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { A },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "matrix-inverse-3x3": {
        id: "matrix-inverse-3x3",
        chapterId: "chapter-2",
        topic: "Determinan dan Invers Matriks",
        title: "Invers Matriks Ordo 3×3",
        description: "Menghitung invers matriks 3×3 non-singular menggunakan determinan Sarrus dan adjoin.",
        latex: "A^{-1} = \\frac{1}{\\det(A)} \\cdot \\text{Adj}(A)",
        category: "matrix",
        output: {
            symbol: "A^{-1}",
            name: "Invers Matriks A",
            description: "Matriks invers berordo 3×3.",
            type: "matrix"
        },
        variables: [
            { symbol: "A^{-1}", key: "inverse", name: "Invers Matriks", description: "Matriks hasil invers.", input: false, derived: true, type: "matrix" },
            { symbol: "A", key: "A", name: "Matriks A (3×3)", description: "Matriks persegi 3×3 non-singular.", input: true, derived: false, required: true, type: "matrix", constraints: { exactRows: 3, exactCols: 3 }, example: [[1, 2, 3], [0, 1, 4], [5, 6, 0]] }
        ],
        validate(values = {}) {
            const valA = validateMatrixInput(values.A, "A", { exactRows: 3, exactCols: 3 });
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            return { ok: true, normalized: { A: valA.matrix } };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Determinan (Metode Sarrus)", "\\det(A) = (aei + bfg + cdh) - (ceg + afh + bdi)", `\\det(A) = ${formatLatexNumber(res.det)}`, `Determinan matriks A adalah ${formatNumber(res.det)} (≠ 0).`),
                makeStep(2, "Tentukan Matriks Kofaktor", "C_{ij} = (-1)^{i+j} M_{ij}", `C = ${matrixToLatex(res.cofactor)}`, "Hitung minor setiap elemen lalu terapkan tanda kofaktor."),
                makeStep(3, "Tentukan Adjoin", "\\text{Adj}(A) = C^T", `\\text{Adj}(A) = ${matrixToLatex(res.adjugate)}`, "Transpos matriks kofaktor untuk memperoleh Adj(A)."),
                makeStep(4, "Hitung Invers Matriks", "A^{-1} = \\frac{1}{\\det(A)} \\cdot \\text{Adj}(A)", `A^{-1} = \\frac{1}{${formatLatexNumber(res.det)}} ${matrixToLatex(res.adjugate)} = ${matrixToLatex(res.inverse)}`, "Bagi seluruh elemen Adj(A) dengan det(A).", res.inverse)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { A } = check.normalized;
            const invRes = matrixOperations.inverse3x3(A);
            if (!invRes.ok) {
                return makeError(this.id, "SINGULAR_MATRIX", invRes.error, "A", { det: 0 });
            }
            const result = {
                det: invRes.det,
                minor: invRes.minor,
                cofactor: invRes.cofactor,
                adjugate: invRes.adjugate,
                inverse: invRes.inverse
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { A },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "matrix-equation": {
        id: "matrix-equation",
        chapterId: "chapter-2",
        topic: "Persamaan Matriks",
        title: "Penyelesaian Persamaan Matriks (AP = B atau PA = B)",
        description: "Menentukan matriks P dari AP = B (P = A^{-1}B) atau PA = B (P = BA^{-1}) untuk matriks A berordo 2×2 atau 3×3 non-singular.",
        latex: "AP = B \\implies P = A^{-1}B, \\quad PA = B \\implies P = BA^{-1}",
        category: "linear-system",
        output: {
            symbol: "P",
            name: "Matriks P",
            description: "Matriks solusi persamaan.",
            type: "matrix"
        },
        variables: [
            { symbol: "P", key: "P", name: "Matriks Solusi P", description: "Hasil perkalian A^{-1}B atau BA^{-1}.", input: false, derived: true, type: "matrix" },
            {
                symbol: "\\text{Bentuk}",
                key: "form",
                name: "Bentuk Persamaan",
                description: "Pilih bentuk persamaan AP = B atau PA = B.",
                input: true,
                derived: false,
                required: true,
                type: "select",
                options: [
                    { value: "AP=B", label: "AP = B (P = A⁻¹B)" },
                    { value: "PA=B", label: "PA = B (P = BA⁻¹)" }
                ],
                example: "AP=B"
            },
            { symbol: "A", key: "A", name: "Matriks Koefisien A", description: "Matriks persegi non-singular berordo 2×2 atau 3×3.", input: true, derived: false, required: true, type: "matrix", example: [[2, 1], [1, 1]] },
            { symbol: "B", key: "B", name: "Matriks B", description: "Matriks ruas kanan dengan dimensi yang bersesuaian.", input: true, derived: false, required: true, type: "matrix", example: [[5], [3]] }
        ],
        validate(values = {}) {
            const form = values.form || "AP=B";
            if (!["AP=B", "PA=B"].includes(form)) {
                return { ok: false, error: { code: "INVALID_OPTION", message: "Bentuk persamaan harus 'AP=B' atau 'PA=B'.", field: "form" } };
            }
            const valA = validateMatrixInput(values.A, "A", { square: true });
            if (!valA.ok) return { ok: false, error: { code: valA.code, message: valA.message, field: "A" } };
            if (![2, 3].includes(valA.rows)) {
                return { ok: false, error: { code: "UNSUPPORTED_DIMENSION", message: "Matriks A harus berordo 2×2 atau 3×3.", field: "A" } };
            }
            const valB = validateMatrixInput(values.B, "B");
            if (!valB.ok) return { ok: false, error: { code: valB.code, message: valB.message, field: "B" } };

            if (form === "AP=B" && valB.rows !== valA.rows) {
                return {
                    ok: false,
                    error: {
                        code: "DIMENSION_MISMATCH",
                        message: `Untuk AP = B dengan A (${valA.rows}×${valA.cols}), jumlah baris B harus ${valA.rows}, diterima ${valB.rows}×${valB.cols}.`,
                        field: "B"
                    }
                };
            }
            if (form === "PA=B" && valB.cols !== valA.cols) {
                return {
                    ok: false,
                    error: {
                        code: "DIMENSION_MISMATCH",
                        message: `Untuk PA = B dengan A (${valA.rows}×${valA.cols}), jumlah kolom B harus ${valA.cols}, diterima ${valB.rows}×${valB.cols}.`,
                        field: "B"
                    }
                };
            }
            return { ok: true, normalized: { form, A: valA.matrix, B: valB.matrix, order: valA.rows } };
        },
        steps(norm, res) {
            const eqLatex = norm.form === "AP=B" ? "P = A^{-1}B" : "P = BA^{-1}";
            const subLatex = norm.form === "AP=B"
                ? `P = ${matrixToLatex(res.inverseA)} \\cdot ${matrixToLatex(norm.B)} = ${matrixToLatex(res.P)}`
                : `P = ${matrixToLatex(norm.B)} \\cdot ${matrixToLatex(res.inverseA)} = ${matrixToLatex(res.P)}`;
            return [
                makeStep(1, "Cari Invers Matriks A", "\\det(A) \\neq 0 \\implies A^{-1}", `\\det(A) = ${formatLatexNumber(res.detA)}, \\; A^{-1} = ${matrixToLatex(res.inverseA)}`, `Determinan A adalah ${formatNumber(res.detA)}, sehingga invers A^{-1} dapat dihitung.`),
                makeStep(2, "Kalikan Sesuai Urutan Persamaan", eqLatex, subLatex, `Karena perkalian matriks tidak komutatif, gunakan ${eqLatex}.`, res.P)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { form, A, B, order } = check.normalized;
            const invRes = order === 2 ? matrixOperations.inverse2x2(A) : matrixOperations.inverse3x3(A);
            if (!invRes.ok) {
                return makeError(this.id, "SINGULAR_MATRIX", invRes.error, "A", { det: 0 });
            }
            const P = form === "AP=B"
                ? matrixOperations.multiply(invRes.inverse, B)
                : matrixOperations.multiply(B, invRes.inverse);
            const result = { P, detA: invRes.det, inverseA: invRes.inverse };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { form, A, B },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "spldv-inverse-matrix": {
        id: "spldv-inverse-matrix",
        chapterId: "chapter-2",
        topic: "Sistem Persamaan Linear Dua Variabel (SPLDV)",
        title: "SPLDV — Metode Invers Matriks",
        description: "Menyelesaikan sistem ax + by = c dan px + qy = r menggunakan persamaan matriks AP = B sehingga P = A^{-1}B.",
        latex: "\\begin{pmatrix} x \\\\ y \\end{pmatrix} = \\begin{pmatrix} a & b \\\\ p & q \\end{pmatrix}^{-1} \\begin{pmatrix} c \\\\ r \\end{pmatrix}",
        category: "linear-system",
        output: {
            symbol: "(x, y)",
            name: "Solusi SPLDV",
            description: "Nilai variabel x dan y.",
            type: "object"
        },
        variables: [
            { symbol: "x", key: "x", name: "Nilai x", description: "Solusi untuk variabel x.", input: false, derived: true, type: "number" },
            { symbol: "y", key: "y", name: "Nilai y", description: "Solusi untuk variabel y.", input: false, derived: true, type: "number" },
            { symbol: "a", key: "a", name: "Koefisien x (Pers. 1)", description: "Koefisien x pada persamaan pertama.", input: true, derived: false, required: true, type: "number", example: 2 },
            { symbol: "b", key: "b", name: "Koefisien y (Pers. 1)", description: "Koefisien y pada persamaan pertama.", input: true, derived: false, required: true, type: "number", example: 3 },
            { symbol: "c", key: "c", name: "Konstanta (Pers. 1)", description: "Konstanta ruas kanan persamaan pertama.", input: true, derived: false, required: true, type: "number", example: 8 },
            { symbol: "p", key: "p", name: "Koefisien x (Pers. 2)", description: "Koefisien x pada persamaan kedua.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "q", key: "q", name: "Koefisien y (Pers. 2)", description: "Koefisien y pada persamaan kedua.", input: true, derived: false, required: true, type: "number", example: -1 },
            { symbol: "r", key: "r", name: "Konstanta (Pers. 2)", description: "Konstanta ruas kanan persamaan kedua.", input: true, derived: false, required: true, type: "number", example: -1 }
        ],
        validate(values = {}) {
            const keys = ["a", "b", "c", "p", "q", "r"];
            const normalized = {};
            for (const key of keys) {
                const parsed = parseFiniteNumber(values[key]);
                if (!parsed.ok) return { ok: false, error: { code: "INVALID_NUMBER", message: parsed.message, field: key } };
                normalized[key] = cleanFloat(parsed.value);
            }
            return { ok: true, normalized };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Nyatakan dalam Bentuk Matriks AP = B", "AP = B", `${matrixToLatex(res.A)} \\begin{pmatrix} x \\\\ y \\end{pmatrix} = ${matrixToLatex(res.B)}`, "Susun matriks koefisien A dan matriks konstanta B."),
                makeStep(2, "Hitung Determinan dan Invers A", "A^{-1} = \\frac{1}{\\det(A)} \\text{Adj}(A)", `\\det(A) = ${formatLatexNumber(res.det)}, \\; A^{-1} = ${matrixToLatex(res.inverseA)}`, `Determinan A = ${formatNumber(res.det)} (≠ 0), sehingga A memiliki invers.`),
                makeStep(3, "Hitung P = A^{-1}B", "P = A^{-1}B", `\\begin{pmatrix} x \\\\ y \\end{pmatrix} = ${matrixToLatex(res.inverseA)} ${matrixToLatex(res.B)} = \\begin{pmatrix} ${formatLatexNumber(res.x)} \\\\ ${formatLatexNumber(res.y)} \\end{pmatrix}`, `Diperoleh x = ${formatNumber(res.x)} dan y = ${formatNumber(res.y)}.`, { x: res.x, y: res.y })
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { a, b, c, p, q, r } = check.normalized;
            const A = [[a, b], [p, q]];
            const B = [[c], [r]];
            const invRes = matrixOperations.inverse2x2(A);
            if (!invRes.ok) {
                return makeError(this.id, "SINGULAR_MATRIX", "Determinan matriks koefisien bernilai 0; sistem tidak memiliki solusi tunggal dengan metode invers.", "a", { det: 0 });
            }
            const P = matrixOperations.multiply(invRes.inverse, B);
            const result = {
                x: P[0][0],
                y: P[1][0],
                det: invRes.det,
                A,
                B,
                inverseA: invRes.inverse
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: check.normalized,
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "spldv-cramer": {
        id: "spldv-cramer",
        chapterId: "chapter-2",
        topic: "Sistem Persamaan Linear Dua Variabel (SPLDV)",
        title: "SPLDV — Aturan Cramer",
        description: "Menentukan x dan y menggunakan rasio determinan matriks koefisien 2×2.",
        latex: "x = \\frac{\\begin{vmatrix} c & b \\\\ r & q \\end{vmatrix}}{\\begin{vmatrix} a & b \\\\ p & q \\end{vmatrix}}, \\quad y = \\frac{\\begin{vmatrix} a & c \\\\ p & r \\end{vmatrix}}{\\begin{vmatrix} a & b \\\\ p & q \\end{vmatrix}}",
        category: "linear-system",
        output: {
            symbol: "(x, y)",
            name: "Solusi SPLDV",
            description: "Nilai variabel x dan y.",
            type: "object"
        },
        variables: [
            { symbol: "x", key: "x", name: "Nilai x", description: "Nilai D_x / D.", input: false, derived: true, type: "number" },
            { symbol: "y", key: "y", name: "Nilai y", description: "Nilai D_y / D.", input: false, derived: true, type: "number" },
            { symbol: "a", key: "a", name: "Koefisien x (Pers. 1)", description: "Koefisien x pada persamaan pertama.", input: true, derived: false, required: true, type: "number", example: 2 },
            { symbol: "b", key: "b", name: "Koefisien y (Pers. 1)", description: "Koefisien y pada persamaan pertama.", input: true, derived: false, required: true, type: "number", example: 3 },
            { symbol: "c", key: "c", name: "Konstanta (Pers. 1)", description: "Konstanta ruas kanan persamaan pertama.", input: true, derived: false, required: true, type: "number", example: 8 },
            { symbol: "p", key: "p", name: "Koefisien x (Pers. 2)", description: "Koefisien x pada persamaan kedua.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "q", key: "q", name: "Koefisien y (Pers. 2)", description: "Koefisien y pada persamaan kedua.", input: true, derived: false, required: true, type: "number", example: -1 },
            { symbol: "r", key: "r", name: "Konstanta (Pers. 2)", description: "Konstanta ruas kanan persamaan kedua.", input: true, derived: false, required: true, type: "number", example: -1 }
        ],
        validate(values = {}) {
            return formulas["spldv-inverse-matrix"].validate(values);
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Determinan Utama (D)", "D = \\begin{vmatrix} a & b \\\\ p & q \\end{vmatrix}", `D = ${formatLatexNumber(res.D)}`, `Determinan utama D = ${formatNumber(res.D)}.`),
                makeStep(2, "Hitung D_x dan D_y", "D_x = \\begin{vmatrix} c & b \\\\ r & q \\end{vmatrix}, \\; D_y = \\begin{vmatrix} a & c \\\\ p & r \\end{vmatrix}", `D_x = ${formatLatexNumber(res.Dx)}, \\; D_y = ${formatLatexNumber(res.Dy)}`, `Ganti kolom koefisien masing-masing variabel dengan konstanta (c, r).`),
                makeStep(3, "Hitung x dan y", "x = \\frac{D_x}{D}, \\; y = \\frac{D_y}{D}", `x = \\frac{${formatLatexNumber(res.Dx)}}{${formatLatexNumber(res.D)}} = ${formatLatexNumber(res.x)}, \\; y = \\frac{${formatLatexNumber(res.Dy)}}{${formatLatexNumber(res.D)}} = ${formatLatexNumber(res.y)}`, `Diperoleh x = ${formatNumber(res.x)} dan y = ${formatNumber(res.y)}.`, { x: res.x, y: res.y })
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { a, b, c, p, q, r } = check.normalized;
            const D = matrixOperations.determinant2x2([[a, b], [p, q]]);
            if (Math.abs(D) < EPSILON) {
                return makeError(this.id, "SINGULAR_MATRIX", "Determinan utama D = 0; aturan Cramer tidak dapat diterapkan (tidak ada solusi tunggal).", "a", { D: 0 });
            }
            const Dx = matrixOperations.determinant2x2([[c, b], [r, q]]);
            const Dy = matrixOperations.determinant2x2([[a, c], [p, r]]);
            const result = {
                x: cleanFloat(Dx / D),
                y: cleanFloat(Dy / D),
                D,
                Dx,
                Dy
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: check.normalized,
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "spltv-inverse-matrix": {
        id: "spltv-inverse-matrix",
        chapterId: "chapter-2",
        topic: "Sistem Persamaan Linear Tiga Variabel (SPLTV)",
        title: "SPLTV — Metode Invers Matriks",
        description: "Menyelesaikan sistem tiga persamaan linear ax+by+cz=d, kx+ly+mz=n, px+qy+rz=s menggunakan P = A^{-1}B = (1/|A|) · Adj(A) · B.",
        latex: "P = A^{-1}B = \\frac{1}{|A|} \\times \\text{Adj}(A) \\times B",
        category: "linear-system",
        output: {
            symbol: "(x, y, z)",
            name: "Solusi SPLTV",
            description: "Nilai variabel x, y, dan z.",
            type: "object"
        },
        variables: [
            { symbol: "x", key: "x", name: "Nilai x", description: "Solusi untuk x.", input: false, derived: true, type: "number" },
            { symbol: "y", key: "y", name: "Nilai y", description: "Solusi untuk y.", input: false, derived: true, type: "number" },
            { symbol: "z", key: "z", name: "Nilai z", description: "Solusi untuk z.", input: false, derived: true, type: "number" },
            { symbol: "a", key: "a", name: "Koefisien x (Pers. 1)", description: "Koefisien a pada ax + by + cz = d.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "b", key: "b", name: "Koefisien y (Pers. 1)", description: "Koefisien b pada ax + by + cz = d.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "c", key: "c", name: "Koefisien z (Pers. 1)", description: "Koefisien c pada ax + by + cz = d.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "d", key: "d", name: "Konstanta (Pers. 1)", description: "Konstanta d pada ax + by + cz = d.", input: true, derived: false, required: true, type: "number", example: 6 },
            { symbol: "k", key: "k", name: "Koefisien x (Pers. 2)", description: "Koefisien k pada kx + ly + mz = n.", input: true, derived: false, required: true, type: "number", example: 2 },
            { symbol: "l", key: "l", name: "Koefisien y (Pers. 2)", description: "Koefisien l pada kx + ly + mz = n.", input: true, derived: false, required: true, type: "number", example: -1 },
            { symbol: "m", key: "m", name: "Koefisien z (Pers. 2)", description: "Koefisien m pada kx + ly + mz = n.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "n", key: "n", name: "Konstanta (Pers. 2)", description: "Konstanta n pada kx + ly + mz = n.", input: true, derived: false, required: true, type: "number", example: 3 },
            { symbol: "p", key: "p", name: "Koefisien x (Pers. 3)", description: "Koefisien p pada px + qy + rz = s.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "q", key: "q", name: "Koefisien y (Pers. 3)", description: "Koefisien q pada px + qy + rz = s.", input: true, derived: false, required: true, type: "number", example: 2 },
            { symbol: "r", key: "r", name: "Koefisien z (Pers. 3)", description: "Koefisien r pada px + qy + rz = s.", input: true, derived: false, required: true, type: "number", example: -1 },
            { symbol: "s", key: "s", name: "Konstanta (Pers. 3)", description: "Konstanta s pada px + qy + rz = s.", input: true, derived: false, required: true, type: "number", example: 2 }
        ],
        validate(values = {}) {
            const keys = ["a", "b", "c", "d", "k", "l", "m", "n", "p", "q", "r", "s"];
            const normalized = {};
            for (const key of keys) {
                const parsed = parseFiniteNumber(values[key]);
                if (!parsed.ok) return { ok: false, error: { code: "INVALID_NUMBER", message: parsed.message, field: key } };
                normalized[key] = cleanFloat(parsed.value);
            }
            return { ok: true, normalized };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Bentuk Matriks AP = B", "AP = B", `${matrixToLatex(res.A)} \\begin{bmatrix} x \\\\ y \\\\ z \\end{bmatrix} = ${matrixToLatex(res.B)}`, "Susun koefisien SPLTV menjadi matriks A (3×3) dan konstanta menjadi matriks B (3×1)."),
                makeStep(2, "Hitung |A| dan Adj(A)", "|A|, \\; \\text{Adj}(A)", `|A| = ${formatLatexNumber(res.det)}, \\; \\text{Adj}(A) = ${matrixToLatex(res.adjugate)}`, `Determinan matriks A adalah ${formatNumber(res.det)} (≠ 0).`),
                makeStep(3, "Hitung Solusi P = (1/|A|) · Adj(A) · B", "P = \\frac{1}{|A|} \\cdot \\text{Adj}(A) \\cdot B", `\\begin{bmatrix} x \\\\ y \\\\ z \\end{bmatrix} = \\begin{bmatrix} ${formatLatexNumber(res.x)} \\\\ ${formatLatexNumber(res.y)} \\\\ ${formatLatexNumber(res.z)} \\end{bmatrix}`, `Diperoleh x = ${formatNumber(res.x)}, y = ${formatNumber(res.y)}, dan z = ${formatNumber(res.z)}.`, { x: res.x, y: res.y, z: res.z })
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { a, b, c, d, k, l, m, n, p, q, r, s } = check.normalized;
            const A = [[a, b, c], [k, l, m], [p, q, r]];
            const B = [[d], [n], [s]];
            const invRes = matrixOperations.inverse3x3(A);
            if (!invRes.ok) {
                return makeError(this.id, "SINGULAR_MATRIX", "Determinan |A| = 0; SPLTV tidak memiliki solusi tunggal dengan metode invers matriks.", "a", { det: 0 });
            }
            const P = matrixOperations.multiply(invRes.inverse, B);
            const result = {
                x: P[0][0],
                y: P[1][0],
                z: P[2][0],
                det: invRes.det,
                adjugate: invRes.adjugate,
                inverseA: invRes.inverse,
                A,
                B
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: check.normalized,
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "spltv-cramer": {
        id: "spltv-cramer",
        chapterId: "chapter-2",
        topic: "Sistem Persamaan Linear Tiga Variabel (SPLTV)",
        title: "SPLTV — Aturan Cramer",
        description: "Menentukan x, y, dan z pada SPLTV menggunakan rasio determinan matriks 3×3.",
        latex: "x = \\frac{D_x}{D}, \\quad y = \\frac{D_y}{D}, \\quad z = \\frac{D_z}{D}",
        category: "linear-system",
        output: {
            symbol: "(x, y, z)",
            name: "Solusi SPLTV",
            description: "Nilai variabel x, y, dan z.",
            type: "object"
        },
        variables: [
            { symbol: "x", key: "x", name: "Nilai x", description: "Nilai D_x / D.", input: false, derived: true, type: "number" },
            { symbol: "y", key: "y", name: "Nilai y", description: "Nilai D_y / D.", input: false, derived: true, type: "number" },
            { symbol: "z", key: "z", name: "Nilai z", description: "Nilai D_z / D.", input: false, derived: true, type: "number" },
            { symbol: "a", key: "a", name: "Koefisien x (Pers. 1)", description: "Koefisien a.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "b", key: "b", name: "Koefisien y (Pers. 1)", description: "Koefisien b.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "c", key: "c", name: "Koefisien z (Pers. 1)", description: "Koefisien c.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "d", key: "d", name: "Konstanta (Pers. 1)", description: "Konstanta d.", input: true, derived: false, required: true, type: "number", example: 6 },
            { symbol: "k", key: "k", name: "Koefisien x (Pers. 2)", description: "Koefisien k.", input: true, derived: false, required: true, type: "number", example: 2 },
            { symbol: "l", key: "l", name: "Koefisien y (Pers. 2)", description: "Koefisien l.", input: true, derived: false, required: true, type: "number", example: -1 },
            { symbol: "m", key: "m", name: "Koefisien z (Pers. 2)", description: "Koefisien m.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "n", key: "n", name: "Konstanta (Pers. 2)", description: "Konstanta n.", input: true, derived: false, required: true, type: "number", example: 3 },
            { symbol: "p", key: "p", name: "Koefisien x (Pers. 3)", description: "Koefisien p.", input: true, derived: false, required: true, type: "number", example: 1 },
            { symbol: "q", key: "q", name: "Koefisien y (Pers. 3)", description: "Koefisien q.", input: true, derived: false, required: true, type: "number", example: 2 },
            { symbol: "r", key: "r", name: "Koefisien z (Pers. 3)", description: "Koefisien r.", input: true, derived: false, required: true, type: "number", example: -1 },
            { symbol: "s", key: "s", name: "Konstanta (Pers. 3)", description: "Konstanta s.", input: true, derived: false, required: true, type: "number", example: 2 }
        ],
        validate(values = {}) {
            return formulas["spltv-inverse-matrix"].validate(values);
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Determinan Utama (D)", "D = \\det(A)", `D = ${formatLatexNumber(res.D)}`, `Determinan matriks koefisien D = ${formatNumber(res.D)}.`),
                makeStep(2, "Hitung D_x, D_y, dan D_z", "D_x, D_y, D_z", `D_x = ${formatLatexNumber(res.Dx)}, \\; D_y = ${formatLatexNumber(res.Dy)}, \\; D_z = ${formatLatexNumber(res.Dz)}`, "Hitung determinan dengan mengganti masing-masing kolom variabel oleh kolom konstanta."),
                makeStep(3, "Tentukan Nilai x, y, dan z", "x = \\frac{D_x}{D}, \\; y = \\frac{D_y}{D}, \\; z = \\frac{D_z}{D}", `x = ${formatLatexNumber(res.x)}, \\; y = ${formatLatexNumber(res.y)}, \\; z = ${formatLatexNumber(res.z)}`, `Diperoleh x = ${formatNumber(res.x)}, y = ${formatNumber(res.y)}, dan z = ${formatNumber(res.z)}.`, { x: res.x, y: res.y, z: res.z })
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { a, b, c, d, k, l, m, n, p, q, r, s } = check.normalized;
            const D = matrixOperations.determinant3x3Sarrus([[a, b, c], [k, l, m], [p, q, r]]);
            if (Math.abs(D) < EPSILON) {
                return makeError(this.id, "SINGULAR_MATRIX", "Determinan utama D = 0; aturan Cramer tidak dapat diterapkan.", "a", { D: 0 });
            }
            const Dx = matrixOperations.determinant3x3Sarrus([[d, b, c], [n, l, m], [s, q, r]]);
            const Dy = matrixOperations.determinant3x3Sarrus([[a, d, c], [k, n, m], [p, s, r]]);
            const Dz = matrixOperations.determinant3x3Sarrus([[a, b, d], [k, l, n], [p, q, s]]);
            const result = {
                x: cleanFloat(Dx / D),
                y: cleanFloat(Dy / D),
                z: cleanFloat(Dz / D),
                D,
                Dx,
                Dy,
                Dz
            };
            return {
                ok: true,
                formulaId: this.id,
                inputs: check.normalized,
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    // ------------------------------------------------------------------------
    // CHAPTER 3: BUNGA MAJEMUK & ANUITAS
    // ------------------------------------------------------------------------
    "compound-interest-integer": {
        id: "compound-interest-integer",
        chapterId: "chapter-3",
        topic: "Bunga Majemuk",
        title: "Menentukan Modal Akhir (Periode Bilangan Bulat)",
        description: "Menghitung modal akhir M_n jika modal awal M dibungakan dengan suku bunga majemuk i per periode selama n periode bilangan bulat.",
        latex: "M_n = M(1 + i)^n",
        visual: [
            { type: "variable", key: "M_n", derived: true },
            { type: "text", latex: "=" },
            { type: "variable", key: "M" },
            { type: "power",
                base: [{ type: "group", open: "(", close: ")", children: [
                    { type: "text", latex: "1+" },
                    { type: "variable", key: "i" }
                ]}],
                exponent: [{ type: "variable", key: "n" }]
            }
        ],
        category: "financial",
        output: {
            symbol: "M_n",
            name: "Modal Akhir",
            description: "Nilai akhir modal setelah n periode pembungaan.",
            type: "number"
        },
        variables: [
            { symbol: "M_n", key: "M_n", name: "Modal Akhir", description: "Nilai modal setelah dibungakan selama n periode.", input: false, derived: true, type: "number" },
            { symbol: "M", key: "M", name: "Modal Awal", description: "Modal sebelum pembungaan.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1000000 },
            { symbol: "i", key: "i", name: "Suku Bunga", description: "Suku bunga per periode pembungaan (dalam %).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: -100, exclusiveMin: true }, example: 5 },
            { symbol: "n", key: "n", name: "Jumlah Periode", description: "Banyaknya periode pembungaan (bilangan bulat).", input: true, derived: false, required: true, type: "integer", constraints: { min: 0, integer: true }, example: 2 }
        ],
        validate(values = {}, options = {}) {
            const mRes = parseFiniteNumber(values.M);
            if (!mRes.ok || mRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_CAPITAL", message: "Modal awal (M) harus lebih besar dari 0.", field: "M" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= -1) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) tidak valid atau menyebabkan (1 + i) ≤ 0.", field: "i" } };
            }
            const nRes = parseFiniteNumber(values.n);
            if (!nRes.ok || !Number.isInteger(nRes.value) || nRes.value < 0) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: "Jumlah periode (n) harus berupa bilangan bulat ≥ 0.", field: "n" } };
            }
            return {
                ok: true,
                normalized: { M: cleanFloat(mRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal, n: nRes.value }
            };
        },
        steps(norm, res) {
            const factor = cleanFloat(Math.pow(1 + norm.iDecimal, norm.n));
            return [
                makeStep(1, "Konversi Suku Bunga ke Desimal", "i = \\frac{\\text{persen}}{100}", `i = ${formatLatexNumber(norm.iPercent)}\\% = ${formatLatexNumber(norm.iDecimal)}`, `Suku bunga per periode adalah ${formatNumber(norm.iPercent)}% = ${formatNumber(norm.iDecimal)}.`),
                makeStep(2, "Substitusi ke Rumus Modal Akhir", "M_n = M(1 + i)^n", `M_${norm.n} = ${formatLatexNumber(norm.M)}(1 + ${formatLatexNumber(norm.iDecimal)})^{${norm.n}}`, "Masukkan nilai M, i, dan n ke dalam rumus bunga majemuk."),
                makeStep(3, "Hitung Faktor Pembungaan dan Modal Akhir", "M_n = M \\cdot (1 + i)^n", `M_${norm.n} = ${formatLatexNumber(norm.M)} \\times ${formatLatexNumber(factor)} = ${formatLatexNumber(res.value)}`, `Diperoleh modal akhir sebesar ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M, iPercent, iDecimal, n } = check.normalized;
            const value = financialOperations.compoundFutureValueInteger(M, iDecimal, n);
            const result = { value, totalInterest: cleanFloat(value - M) };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { M, iPercent, iDecimal, n },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "compound-interest-fractional": {
        id: "compound-interest-fractional",
        chapterId: "chapter-3",
        topic: "Bunga Majemuk",
        title: "Menentukan Modal Akhir (Periode Pembungaan Pecahan)",
        description: "Menghitung modal akhir M_n untuk jangka waktu yang terdiri dari n periode bulat dan sisa pecahan periode sebesar p (0 < p < 1).",
        latex: "M_n = M(1 + i)^n (1 + p \\cdot i)",
        visual: [
            { type: "variable", key: "M_n", derived: true },
            { type: "text", latex: "=" },
            { type: "variable", key: "M" },
            { type: "power",
                base: [{ type: "group", open: "(", close: ")", children: [
                    { type: "text", latex: "1+" },
                    { type: "variable", key: "i" }
                ]}],
                exponent: [{ type: "variable", key: "n" }]
            },
            { type: "group", open: "(", close: ")", children: [
                { type: "text", latex: "1+" },
                { type: "variable", key: "p" },
                { type: "text", latex: "\\cdot" },
                { type: "variable", key: "i" }
            ]}
        ],
        category: "financial",
        output: {
            symbol: "M_n",
            name: "Modal Akhir",
            description: "Nilai akhir modal setelah n periode bulat dan p bagian pecahan periode.",
            type: "number"
        },
        variables: [
            { symbol: "M_n", key: "M_n", name: "Modal Akhir", description: "Nilai modal akhir pada periode pecahan.", input: false, derived: true, type: "number" },
            { symbol: "M", key: "M", name: "Modal Awal", description: "Modal sebelum pembungaan.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1000000 },
            { symbol: "i", key: "i", name: "Suku Bunga", description: "Suku bunga per periode pembungaan (dalam %).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: -100, exclusiveMin: true }, example: 5 },
            { symbol: "n", key: "n", name: "Periode Bulat (n)", description: "Bagian bilangan bulat dari banyaknya periode pembungaan.", input: true, derived: false, required: true, type: "integer", constraints: { min: 0, integer: true }, example: 2 },
            { symbol: "p", key: "p", name: "Sisa Pecahan Periode (p)", description: "Bagian pecahan periode dengan 0 < p < 1.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, max: 1, exclusiveMin: true, exclusiveMax: true }, example: 0.5 }
        ],
        validate(values = {}, options = {}) {
            const mRes = parseFiniteNumber(values.M);
            if (!mRes.ok || mRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_CAPITAL", message: "Modal awal (M) harus lebih besar dari 0.", field: "M" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= -1) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) tidak valid.", field: "i" } };
            }
            const nRes = parseFiniteNumber(values.n);
            if (!nRes.ok || !Number.isInteger(nRes.value) || nRes.value < 0) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: "Bagian periode bulat (n) harus berupa bilangan bulat ≥ 0.", field: "n" } };
            }
            const pRes = parseFiniteNumber(values.p);
            if (!pRes.ok || pRes.value <= 0 || pRes.value >= 1) {
                return { ok: false, error: { code: "INVALID_FRACTIONAL_PERIOD", message: "Sisa pecahan periode (p) harus memenuhi 0 < p < 1.", field: "p" } };
            }
            if (1 + pRes.value * iRes.decimal <= 0) {
                return { ok: false, error: { code: "INVALID_FACTOR", message: "Faktor (1 + p·i) harus lebih besar dari 0.", field: "p" } };
            }
            return {
                ok: true,
                normalized: { M: cleanFloat(mRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal, n: nRes.value, p: cleanFloat(pRes.value) }
            };
        },
        steps(norm, res) {
            const intFactor = cleanFloat(Math.pow(1 + norm.iDecimal, norm.n));
            const fracFactor = cleanFloat(1 + norm.p * norm.iDecimal);
            return [
                makeStep(1, "Konversi Suku Bunga", "i", `i = ${formatLatexNumber(norm.iPercent)}\\% = ${formatLatexNumber(norm.iDecimal)}`, `Suku bunga per periode adalah ${formatNumber(norm.iDecimal)}.`),
                makeStep(2, "Hitung Faktor Periode Bulat dan Pecahan", "(1 + i)^n \\text{ dan } (1 + p \\cdot i)", `(1 + ${formatLatexNumber(norm.iDecimal)})^{${norm.n}} = ${formatLatexNumber(intFactor)}, \\; (1 + ${formatLatexNumber(norm.p)} \\cdot ${formatLatexNumber(norm.iDecimal)}) = ${formatLatexNumber(fracFactor)}`, "Hitung bagian pembungaan periode bulat dan sisa pecahan p secara terpisah."),
                makeStep(3, "Hitung Modal Akhir", "M_n = M(1 + i)^n (1 + p \\cdot i)", `M_n = ${formatLatexNumber(norm.M)} \\times ${formatLatexNumber(intFactor)} \\times ${formatLatexNumber(fracFactor)} = ${formatLatexNumber(res.value)}`, `Diperoleh modal akhir sebesar ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M, iPercent, iDecimal, n, p } = check.normalized;
            const value = financialOperations.compoundFutureValueFractional(M, iDecimal, n, p);
            const result = { value, totalInterest: cleanFloat(value - M) };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { M, iPercent, iDecimal, n, p },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "compound-interest-total-interest": {
        id: "compound-interest-total-interest",
        chapterId: "chapter-3",
        topic: "Bunga Majemuk",
        title: "Menentukan Besar Bunga yang Diperoleh",
        description: "Menghitung besar bunga total sebagai selisih antara modal akhir (M_n) dan modal awal (M).",
        latex: "\\text{Bunga} = M_n - M",
        visual: [
            { type: "text", latex: "\\text{Bunga}" },
            { type: "text", latex: "=" },
            { type: "variable", key: "M_n" },
            { type: "text", latex: "-" },
            { type: "variable", key: "M" }
        ],
        category: "financial",
        output: {
            symbol: "\\text{Bunga}",
            name: "Besar Bunga Total",
            description: "Selisih antara modal akhir dan modal awal.",
            type: "number"
        },
        variables: [
            { symbol: "\\text{Bunga}", key: "interest", name: "Besar Bunga", description: "Selisih M_n - M.", input: false, derived: true, type: "number" },
            { symbol: "M_n", key: "M_n", name: "Modal Akhir", description: "Modal setelah dibungakan.", input: true, derived: false, required: true, type: "number", constraints: { min: 0 }, example: 1102500 },
            { symbol: "M", key: "M", name: "Modal Awal", description: "Modal awal sebelum pembungaan.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1000000 }
        ],
        validate(values = {}) {
            const mnRes = parseFiniteNumber(values.M_n);
            if (!mnRes.ok || mnRes.value < 0) {
                return { ok: false, error: { code: "INVALID_NUMBER", message: "Modal akhir (M_n) harus berupa bilangan ≥ 0.", field: "M_n" } };
            }
            const mRes = parseFiniteNumber(values.M);
            if (!mRes.ok || mRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_CAPITAL", message: "Modal awal (M) harus lebih besar dari 0.", field: "M" } };
            }
            return { ok: true, normalized: { M_n: cleanFloat(mnRes.value), M: cleanFloat(mRes.value) } };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Kurangkan Modal Akhir dengan Modal Awal", "\\text{Bunga} = M_n - M", `\\text{Bunga} = ${formatLatexNumber(norm.M_n)} - ${formatLatexNumber(norm.M)} = ${formatLatexNumber(res.value)}`, `Besar bunga yang diperoleh adalah ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}) {
            const check = this.validate(values);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M_n, M } = check.normalized;
            const value = cleanFloat(M_n - M);
            const result = { value };
            return {
                ok: true,
                formulaId: this.id,
                inputs: check.normalized,
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "compound-interest-periods": {
        id: "compound-interest-periods",
        chapterId: "chapter-3",
        topic: "Bunga Majemuk",
        title: "Menentukan Lama Periode (n)",
        description: "Menentukan banyaknya periode pembungaan n menggunakan sifat logaritma jika M, M_n, dan i diketahui.",
        latex: "n = \\frac{\\log\\left(\\frac{M_n}{M}\\right)}{\\log(1 + i)}",
        visual: [
            { type: "variable", key: "n", derived: true },
            { type: "text", latex: "=" },
            { type: "fraction",
                numerator: [
                    { type: "text", latex: "\\log" },
                    { type: "fraction", numerator: [{ type: "variable", key: "M_n" }], denominator: [{ type: "variable", key: "M" }] }
                ],
                denominator: [
                    { type: "text", latex: "\\log" },
                    { type: "group", open: "(", close: ")", children: [
                        { type: "text", latex: "1+" },
                        { type: "variable", key: "i" }
                    ]}
                ]
            }
        ],
        category: "financial",
        output: {
            symbol: "n",
            name: "Lama Periode",
            description: "Jumlah periode pembungaan.",
            type: "number"
        },
        variables: [
            { symbol: "n", key: "n", name: "Lama Periode", description: "Banyaknya periode pembungaan.", input: false, derived: true, type: "number" },
            { symbol: "M", key: "M", name: "Modal Awal", description: "Modal awal sebelum pembungaan (> 0).", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1000000 },
            { symbol: "M_n", key: "M_n", name: "Modal Akhir", description: "Modal akhir setelah n periode (> 0).", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1102500 },
            { symbol: "i", key: "i", name: "Suku Bunga", description: "Suku bunga per periode dalam % (i ≠ 0, 1 + i > 0).", input: true, derived: false, required: true, type: "percentage", unit: "%", example: 5 }
        ],
        validate(values = {}, options = {}) {
            const mRes = parseFiniteNumber(values.M);
            if (!mRes.ok || mRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_CAPITAL", message: "Modal awal (M) harus lebih besar dari 0.", field: "M" } };
            }
            const mnRes = parseFiniteNumber(values.M_n);
            if (!mnRes.ok || mnRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_NUMBER", message: "Modal akhir (M_n) harus lebih besar dari 0 agar log(M_n/M) terdefinisi.", field: "M_n" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= -1) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) tidak valid atau menyebabkan (1 + i) ≤ 0.", field: "i" } };
            }
            if (Math.abs(iRes.decimal) < EPSILON) {
                return { ok: false, error: { code: "DIVISION_BY_ZERO", message: "Suku bunga (i) tidak boleh 0% karena log(1 + 0) = 0 (pembagian dengan nol).", field: "i" } };
            }
            return {
                ok: true,
                normalized: { M: cleanFloat(mRes.value), M_n: cleanFloat(mnRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal }
            };
        },
        steps(norm, res) {
            const ratio = cleanFloat(norm.M_n / norm.M);
            const logNum = cleanFloat(Math.log10(ratio));
            const logDen = cleanFloat(Math.log10(1 + norm.iDecimal));
            return [
                makeStep(1, "Hitung Rasio Modal", "\\frac{M_n}{M}", `\\frac{${formatLatexNumber(norm.M_n)}}{${formatLatexNumber(norm.M)}} = ${formatLatexNumber(ratio)}`, `Perbandingan M_n / M adalah ${formatNumber(ratio)}.`),
                makeStep(2, "Terapkan Sifat Logaritma", "n = \\frac{\\log(M_n / M)}{\\log(1 + i)}", `n = \\frac{\\log(${formatLatexNumber(ratio)})}{\\log(${formatLatexNumber(1 + norm.iDecimal)})} = \\frac{${formatLatexNumber(logNum)}}{${formatLatexNumber(logDen)}} = ${formatLatexNumber(res.value)}`, `Diperoleh banyaknya periode pembungaan n = ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M, M_n, iPercent, iDecimal } = check.normalized;
            const n = cleanFloat(Math.log10(M_n / M) / Math.log10(1 + iDecimal));
            const result = { value: n };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { M, M_n, iPercent, iDecimal },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "compound-interest-present-value-integer": {
        id: "compound-interest-present-value-integer",
        chapterId: "chapter-3",
        topic: "Bunga Majemuk",
        title: "Menentukan Nilai Tunai (Periode Bilangan Bulat)",
        description: "Menentukan nilai tunai / modal mula-mula (N_t) dari nilai akhir (N_a) setelah n periode bulat.",
        latex: "N_t = \\frac{N_a}{(1 + i)^n}",
        visual: [
            { type: "variable", key: "N_t", derived: true },
            { type: "text", latex: "=" },
            { type: "fraction",
                numerator: [{ type: "variable", key: "N_a" }],
                denominator: [
                    { type: "power",
                        base: [{ type: "group", open: "(", close: ")", children: [
                            { type: "text", latex: "1+" },
                            { type: "variable", key: "i" }
                        ]}],
                        exponent: [{ type: "variable", key: "n" }]
                    }
                ]
            }
        ],
        category: "financial",
        output: {
            symbol: "N_t",
            name: "Nilai Tunai",
            description: "Nilai modal pada saat awal sebelum dibungakan.",
            type: "number"
        },
        variables: [
            { symbol: "N_t", key: "N_t", name: "Nilai Tunai", description: "Modal mula-mula sebelum dibungakan.", input: false, derived: true, type: "number" },
            { symbol: "N_a", key: "N_a", name: "Nilai Akhir", description: "Nilai modal setelah n periode.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1102500 },
            { symbol: "i", key: "i", name: "Suku Bunga", description: "Suku bunga per periode (dalam %).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: -100, exclusiveMin: true }, example: 5 },
            { symbol: "n", key: "n", name: "Jumlah Periode", description: "Banyaknya periode pembungaan (bilangan bulat).", input: true, derived: false, required: true, type: "integer", constraints: { min: 0, integer: true }, example: 2 }
        ],
        validate(values = {}, options = {}) {
            const naRes = parseFiniteNumber(values.N_a);
            if (!naRes.ok || naRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_NUMBER", message: "Nilai akhir (N_a) harus lebih besar dari 0.", field: "N_a" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= -1) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) tidak valid atau menyebabkan (1 + i) ≤ 0.", field: "i" } };
            }
            const nRes = parseFiniteNumber(values.n);
            if (!nRes.ok || !Number.isInteger(nRes.value) || nRes.value < 0) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: "Jumlah periode (n) harus berupa bilangan bulat ≥ 0.", field: "n" } };
            }
            return {
                ok: true,
                normalized: { N_a: cleanFloat(naRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal, n: nRes.value }
            };
        },
        steps(norm, res) {
            const denom = cleanFloat(Math.pow(1 + norm.iDecimal, norm.n));
            return [
                makeStep(1, "Hitung Faktor Diskonto (1 + i)^n", "(1 + i)^n", `(1 + ${formatLatexNumber(norm.iDecimal)})^{${norm.n}} = ${formatLatexNumber(denom)}`, `Faktor pembungaan adalah ${formatNumber(denom)}.`),
                makeStep(2, "Hitung Nilai Tunai", "N_t = \\frac{N_a}{(1 + i)^n}", `N_t = \\frac{${formatLatexNumber(norm.N_a)}}{${formatLatexNumber(denom)}} = ${formatLatexNumber(res.value)}`, `Diperoleh nilai tunai N_t = ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { N_a, iPercent, iDecimal, n } = check.normalized;
            const value = financialOperations.compoundPresentValueInteger(N_a, iDecimal, n);
            const result = { value };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { N_a, iPercent, iDecimal, n },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "compound-interest-present-value-fractional": {
        id: "compound-interest-present-value-fractional",
        chapterId: "chapter-3",
        topic: "Bunga Majemuk",
        title: "Menentukan Nilai Tunai (Periode Pembungaan Pecahan)",
        description: "Menentukan nilai tunai (N_t) dari nilai akhir (N_a) untuk n periode bulat dan p bagian pecahan periode (0 < p < 1).",
        latex: "N_t = \\frac{N_a}{(1 + i)^n (1 + p \\cdot i)}",
        visual: [
            { type: "variable", key: "N_t", derived: true },
            { type: "text", latex: "=" },
            { type: "fraction",
                numerator: [{ type: "variable", key: "N_a" }],
                denominator: [
                    { type: "power",
                        base: [{ type: "group", open: "(", close: ")", children: [
                            { type: "text", latex: "1+" },
                            { type: "variable", key: "i" }
                        ]}],
                        exponent: [{ type: "variable", key: "n" }]
                    },
                    { type: "group", open: "(", close: ")", children: [
                        { type: "text", latex: "1+" },
                        { type: "variable", key: "p" },
                        { type: "text", latex: "\\cdot" },
                        { type: "variable", key: "i" }
                    ]}
                ]
            }
        ],
        category: "financial",
        output: {
            symbol: "N_t",
            name: "Nilai Tunai",
            description: "Nilai modal mula-mula pada periode pecahan.",
            type: "number"
        },
        variables: [
            { symbol: "N_t", key: "N_t", name: "Nilai Tunai", description: "Modal mula-mula.", input: false, derived: true, type: "number" },
            { symbol: "N_a", key: "N_a", name: "Nilai Akhir", description: "Nilai modal akhir.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1130062.5 },
            { symbol: "i", key: "i", name: "Suku Bunga", description: "Suku bunga per periode (dalam %).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: -100, exclusiveMin: true }, example: 5 },
            { symbol: "n", key: "n", name: "Periode Bulat (n)", description: "Bagian bulat banyaknya periode.", input: true, derived: false, required: true, type: "integer", constraints: { min: 0, integer: true }, example: 2 },
            { symbol: "p", key: "p", name: "Sisa Pecahan Periode (p)", description: "Bagian pecahan periode dengan 0 < p < 1.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, max: 1, exclusiveMin: true, exclusiveMax: true }, example: 0.5 }
        ],
        validate(values = {}, options = {}) {
            const naRes = parseFiniteNumber(values.N_a);
            if (!naRes.ok || naRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_NUMBER", message: "Nilai akhir (N_a) harus lebih besar dari 0.", field: "N_a" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= -1) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) tidak valid.", field: "i" } };
            }
            const nRes = parseFiniteNumber(values.n);
            if (!nRes.ok || !Number.isInteger(nRes.value) || nRes.value < 0) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: "Periode bulat (n) harus bilangan bulat ≥ 0.", field: "n" } };
            }
            const pRes = parseFiniteNumber(values.p);
            if (!pRes.ok || pRes.value <= 0 || pRes.value >= 1) {
                return { ok: false, error: { code: "INVALID_FRACTIONAL_PERIOD", message: "Sisa pecahan periode (p) harus memenuhi 0 < p < 1.", field: "p" } };
            }
            if (1 + pRes.value * iRes.decimal <= 0) {
                return { ok: false, error: { code: "INVALID_FACTOR", message: "Faktor (1 + p·i) harus lebih besar dari 0.", field: "p" } };
            }
            return {
                ok: true,
                normalized: { N_a: cleanFloat(naRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal, n: nRes.value, p: cleanFloat(pRes.value) }
            };
        },
        steps(norm, res) {
            const denom = cleanFloat(Math.pow(1 + norm.iDecimal, norm.n) * (1 + norm.p * norm.iDecimal));
            return [
                makeStep(1, "Hitung Penyebut Gabungan", "(1 + i)^n (1 + p \\cdot i)", `(1 + ${formatLatexNumber(norm.iDecimal)})^{${norm.n}} (1 + ${formatLatexNumber(norm.p)} \\cdot ${formatLatexNumber(norm.iDecimal)}) = ${formatLatexNumber(denom)}`, `Faktor pembagi bernilai ${formatNumber(denom)}.`),
                makeStep(2, "Hitung Nilai Tunai", "N_t = \\frac{N_a}{(1 + i)^n (1 + p \\cdot i)}", `N_t = \\frac{${formatLatexNumber(norm.N_a)}}{${formatLatexNumber(denom)}} = ${formatLatexNumber(res.value)}`, `Diperoleh nilai tunai N_t = ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { N_a, iPercent, iDecimal, n, p } = check.normalized;
            const value = financialOperations.compoundPresentValueFractional(N_a, iDecimal, n, p);
            const result = { value };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { N_a, iPercent, iDecimal, n, p },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "annuity-value": {
        id: "annuity-value",
        chapterId: "chapter-3",
        topic: "Anuitas",
        title: "Menghitung Nilai Anuitas (A)",
        description: "Menentukan besar pembayaran anuitas berkala yang sama besarnya untuk pinjaman M dengan suku bunga i selama n periode.",
        latex: "A = \\frac{M \\cdot i \\cdot (1 + i)^n}{(1 + i)^n - 1}",
        visual: [
            { type: "variable", key: "A", derived: true },
            { type: "text", latex: "=" },
            { type: "fraction",
                numerator: [
                    { type: "variable", key: "M" },
                    { type: "text", latex: "\\cdot" },
                    { type: "variable", key: "i" },
                    { type: "text", latex: "\\cdot" },
                    { type: "power",
                        base: [{ type: "group", open: "(", close: ")", children: [
                            { type: "text", latex: "1+" },
                            { type: "variable", key: "i" }
                        ]}],
                        exponent: [{ type: "variable", key: "n" }]
                    }
                ],
                denominator: [
                    { type: "power",
                        base: [{ type: "group", open: "(", close: ")", children: [
                            { type: "text", latex: "1+" },
                            { type: "variable", key: "i" }
                        ]}],
                        exponent: [{ type: "variable", key: "n" }]
                    },
                    { type: "text", latex: "-1" }
                ]
            }
        ],
        category: "annuity",
        output: {
            symbol: "A",
            name: "Nilai Anuitas",
            description: "Besar pembayaran tetap setiap periode.",
            type: "number"
        },
        variables: [
            { symbol: "A", key: "A", name: "Nilai Anuitas", description: "Pembayaran pinjaman tetap setiap periode.", input: false, derived: true, type: "number" },
            { symbol: "M", key: "M", name: "Besar Pinjaman (M)", description: "Pokok pinjaman awal.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 10000000 },
            { symbol: "i", key: "i", name: "Suku Bunga (i)", description: "Suku bunga per periode (dalam %, > 0).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: 0, exclusiveMin: true }, example: 2 },
            { symbol: "n", key: "n", name: "Jumlah Periode (n)", description: "Banyaknya periode pelunasan (bilangan bulat ≥ 1).", input: true, derived: false, required: true, type: "integer", constraints: { min: 1, integer: true }, example: 4 }
        ],
        validate(values = {}, options = {}) {
            const mRes = parseFiniteNumber(values.M);
            if (!mRes.ok || mRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_LOAN", message: "Besar pinjaman (M) harus lebih besar dari 0.", field: "M" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= 0) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) untuk anuitas harus lebih besar dari 0%.", field: "i" } };
            }
            const nRes = parseFiniteNumber(values.n);
            if (!nRes.ok || !Number.isInteger(nRes.value) || nRes.value < 1) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: "Jumlah periode (n) harus bilangan bulat ≥ 1.", field: "n" } };
            }
            return {
                ok: true,
                normalized: { M: cleanFloat(mRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal, n: nRes.value }
            };
        },
        steps(norm, res) {
            const factor = cleanFloat(Math.pow(1 + norm.iDecimal, norm.n));
            const numerator = cleanFloat(norm.M * norm.iDecimal * factor);
            const denominator = cleanFloat(factor - 1);
            return [
                makeStep(1, "Konversi Suku Bunga & Hitung (1 + i)^n", "(1 + i)^n", `(1 + ${formatLatexNumber(norm.iDecimal)})^{${norm.n}} = ${formatLatexNumber(factor)}`, `Suku bunga i = ${formatNumber(norm.iDecimal)} dan (1 + i)^${norm.n} = ${formatNumber(factor)}.`),
                makeStep(2, "Hitung Pembilang dan Penyebut", "M \\cdot i \\cdot (1+i)^n \\text{ dan } (1+i)^n - 1", `\\text{Pembilang} = ${formatLatexNumber(numerator)}, \\; \\text{Penyebut} = ${formatLatexNumber(denominator)}`, "Kalikan M · i · (1+i)^n dan kurangi (1+i)^n dengan 1."),
                makeStep(3, "Hitung Nilai Anuitas", "A = \\frac{M \\cdot i \\cdot (1 + i)^n}{(1 + i)^n - 1}", `A = \\frac{${formatLatexNumber(numerator)}}{${formatLatexNumber(denominator)}} = ${formatLatexNumber(res.value)}`, `Diperoleh nilai anuitas A = ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M, iPercent, iDecimal, n } = check.normalized;
            const value = financialOperations.annuityValue(M, iDecimal, n);
            const result = { value };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { M, iPercent, iDecimal, n },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "annuity-first-period": {
        id: "annuity-first-period",
        chapterId: "chapter-3",
        topic: "Anuitas",
        title: "Bunga Pertama (b_1) dan Angsuran Pertama (a_1)",
        description: "Menghitung bunga pada periode pertama (b_1 = M · i) dan angsuran pokok pertama (a_1 = A - b_1).",
        latex: "b_1 = M \\cdot i, \\quad a_1 = A - b_1",
        visual: [
            { type: "variable", key: "b_1", derived: true },
            { type: "text", latex: "=" },
            { type: "variable", key: "M" },
            { type: "text", latex: "\\cdot" },
            { type: "variable", key: "i" },
            { type: "sequence", children: [
                { type: "text", latex: ",\\quad" },
                { type: "variable", key: "a_1", derived: true },
                { type: "text", latex: "=" },
                { type: "variable", key: "A" },
                { type: "text", latex: "-" },
                { type: "variable", key: "b_1", derived: true }
            ]},
            { type: "sequence", children: [
                { type: "text", latex: ",\\quad n=" },
                { type: "variable", key: "n" }
            ]}
        ],
        category: "annuity",
        output: {
            symbol: "(b_1, a_1)",
            name: "Bunga dan Angsuran Pertama",
            description: "Besar bunga pertama (b_1) dan angsuran pokok pertama (a_1).",
            type: "object"
        },
        variables: [
            { symbol: "A", key: "A_derived", name: "Nilai Anuitas (A)", description: "Nilai anuitas yang digunakan (dihitung jika tidak dimasukkan langsung).", input: false, derived: true, type: "number" },
            { symbol: "b_1", key: "b_1", name: "Bunga Pertama", description: "Besar bunga pada periode ke-1.", input: false, derived: true, type: "number" },
            { symbol: "a_1", key: "a_1", name: "Angsuran Pertama", description: "Besar angsuran pokok pada periode ke-1.", input: false, derived: true, type: "number" },
            { symbol: "M", key: "M", name: "Besar Pinjaman (M)", description: "Pinjaman awal.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 10000000 },
            { symbol: "i", key: "i", name: "Suku Bunga (i)", description: "Suku bunga per periode (dalam %, > 0).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: 0, exclusiveMin: true }, example: 2 },
            { symbol: "n", key: "n", name: "Jumlah Periode (n)", description: "Banyaknya periode (opsional jika nilai anuitas A diberikan langsung).", input: true, derived: false, required: false, type: "integer", constraints: { min: 1, integer: true }, example: 4 },
            { symbol: "A", key: "A", name: "Nilai Anuitas Diketahui (Opsional)", description: "Isi jika nilai anuitas A sudah diketahui; jika kosong akan dihitung dari M, i, n.", input: true, derived: false, required: false, type: "number", constraints: { min: 0, exclusiveMin: true } }
        ],
        validate(values = {}, options = {}) {
            const mRes = parseFiniteNumber(values.M);
            if (!mRes.ok || mRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_LOAN", message: "Besar pinjaman (M) harus lebih besar dari 0.", field: "M" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= 0) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) harus lebih besar dari 0%.", field: "i" } };
            }

            const hasA = values.A !== undefined && values.A !== null && values.A !== "";
            const hasN = values.n !== undefined && values.n !== null && values.n !== "";

            if (!hasA && !hasN) {
                return { ok: false, error: { code: "MISSING_INPUT", message: "Masukkan jumlah periode (n) atau nilai anuitas (A).", field: "n" } };
            }

            let A = null;
            let n = null;
            if (hasA) {
                const aRes = parseFiniteNumber(values.A);
                if (!aRes.ok || aRes.value <= 0) {
                    return { ok: false, error: { code: "INVALID_NUMBER", message: "Nilai anuitas (A) harus lebih besar dari 0.", field: "A" } };
                }
                A = cleanFloat(aRes.value);
            }
            if (hasN) {
                const nRes = parseFiniteNumber(values.n);
                if (!nRes.ok || !Number.isInteger(nRes.value) || nRes.value < 1) {
                    return { ok: false, error: { code: "INVALID_PERIOD", message: "Jumlah periode (n) harus bilangan bulat ≥ 1.", field: "n" } };
                }
                n = nRes.value;
            }

            return {
                ok: true,
                normalized: { M: cleanFloat(mRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal, n, A }
            };
        },
        steps(norm, res) {
            const stepList = [];
            if (norm.A === null) {
                stepList.push(makeStep(1, "Hitung Nilai Anuitas (A)", "A = \\frac{M \\cdot i \\cdot (1+i)^n}{(1+i)^n - 1}", `A = ${formatLatexNumber(res.A)}`, `Nilai anuitas yang dihitung dari M, i, dan n adalah ${formatNumber(res.A)}.`));
            } else {
                stepList.push(makeStep(1, "Gunakan Nilai Anuitas yang Diketahui", "A", `A = ${formatLatexNumber(res.A)}`, `Digunakan nilai anuitas A = ${formatNumber(res.A)}.`));
            }
            stepList.push(makeStep(2, "Hitung Bunga Pertama (b_1)", "b_1 = M \\cdot i", `b_1 = ${formatLatexNumber(norm.M)} \\times ${formatLatexNumber(norm.iDecimal)} = ${formatLatexNumber(res.b_1)}`, `Bunga periode pertama sebesar ${formatNumber(res.b_1)}.`));
            stepList.push(makeStep(3, "Hitung Angsuran Pertama (a_1)", "a_1 = A - b_1", `a_1 = ${formatLatexNumber(res.A)} - ${formatLatexNumber(res.b_1)} = ${formatLatexNumber(res.a_1)}`, `Angsuran pokok periode pertama sebesar ${formatNumber(res.a_1)}.`, { b_1: res.b_1, a_1: res.a_1 }));
            return stepList;
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M, iPercent, iDecimal, n, A: providedA } = check.normalized;
            const A = providedA !== null ? providedA : financialOperations.annuityValue(M, iDecimal, n);
            const b_1 = cleanFloat(M * iDecimal);
            const a_1 = cleanFloat(A - b_1);
            const result = { A, b_1, a_1 };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { M, iPercent, iDecimal, n, A: providedA },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "annuity-nth-period": {
        id: "annuity-nth-period",
        chapterId: "chapter-3",
        topic: "Anuitas",
        title: "Angsuran Pokok (a_n) dan Bunga (b_n) Periode ke-n",
        description: "Menghitung angsuran pokok ke-n dari angsuran referensi a_k (default k = 1 untuk a_1) serta bunga ke-n jika anuitas A diketahui.",
        latex: "a_n = a_k \\cdot (1 + i)^{n - k}, \\quad b_n = A - a_n",
        visual: [
            { type: "variable", key: "a_n", derived: true },
            { type: "text", latex: "=" },
            { type: "variable", key: "a_k" },
            { type: "text", latex: "\\cdot" },
            { type: "power",
                base: [{ type: "group", open: "(", close: ")", children: [
                    { type: "text", latex: "1+" },
                    { type: "variable", key: "i" }
                ]}],
                exponent: [
                    { type: "variable", key: "n" },
                    { type: "text", latex: "-" },
                    { type: "variable", key: "k" }
                ]
            },
            { type: "sequence", children: [
                { type: "text", latex: ",\\quad" },
                { type: "variable", key: "b_n", derived: true },
                { type: "text", latex: "=" },
                { type: "variable", key: "A" },
                { type: "text", latex: "-" },
                { type: "variable", key: "a_n", derived: true }
            ]}
        ],
        category: "annuity",
        output: {
            symbol: "(a_n, b_n)",
            name: "Angsuran dan Bunga Periode ke-n",
            description: "Angsuran pokok ke-n dan bunga ke-n (jika A diketahui).",
            type: "object"
        },
        variables: [
            { symbol: "a_n", key: "a_n", name: "Angsuran Pokok ke-n", description: "Besar angsuran pokok pada periode target n.", input: false, derived: true, type: "number" },
            { symbol: "b_n", key: "b_n", name: "Bunga ke-n", description: "Besar bunga pada periode target n (terisi jika A diberikan).", input: false, derived: true, type: "number" },
            { symbol: "a_k", key: "a_k", name: "Angsuran Periode Referensi (a_k)", description: "Besar angsuran pada periode k (misal a_1 jika k = 1).", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 2426237.53 },
            { symbol: "k", key: "k", name: "Indeks Periode Referensi (k)", description: "Nomor periode referensi (default 1).", input: true, derived: false, required: false, type: "integer", constraints: { min: 1, integer: true }, example: 1 },
            { symbol: "n", key: "n", name: "Indeks Periode Target (n)", description: "Nomor periode yang ingin dicari (bilangan bulat ≥ 1).", input: true, derived: false, required: true, type: "integer", constraints: { min: 1, integer: true }, example: 3 },
            { symbol: "i", key: "i", name: "Suku Bunga (i)", description: "Suku bunga per periode (dalam %).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: -100, exclusiveMin: true }, example: 2 },
            { symbol: "A", key: "A", name: "Nilai Anuitas A (Opsional)", description: "Isi untuk sekaligus menghitung bunga b_n = A - a_n.", input: true, derived: false, required: false, type: "number", constraints: { min: 0, exclusiveMin: true } }
        ],
        validate(values = {}, options = {}) {
            const akRes = parseFiniteNumber(values.a_k);
            if (!akRes.ok || akRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_NUMBER", message: "Angsuran referensi (a_k) harus lebih besar dari 0.", field: "a_k" } };
            }
            const kRaw = values.k === undefined || values.k === null || values.k === "" ? 1 : values.k;
            const kRes = parseFiniteNumber(kRaw);
            if (!kRes.ok || !Number.isInteger(kRes.value) || kRes.value < 1) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: "Indeks periode referensi (k) harus bilangan bulat ≥ 1.", field: "k" } };
            }
            const nRes = parseFiniteNumber(values.n);
            if (!nRes.ok || !Number.isInteger(nRes.value) || nRes.value < 1) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: "Indeks periode target (n) harus bilangan bulat ≥ 1.", field: "n" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= -1) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) tidak valid atau menyebabkan (1 + i) ≤ 0.", field: "i" } };
            }

            let A = null;
            if (values.A !== undefined && values.A !== null && values.A !== "") {
                const aRes = parseFiniteNumber(values.A);
                if (!aRes.ok || aRes.value <= 0) {
                    return { ok: false, error: { code: "INVALID_NUMBER", message: "Nilai anuitas (A) harus lebih besar dari 0.", field: "A" } };
                }
                A = cleanFloat(aRes.value);
            }

            return {
                ok: true,
                normalized: { a_k: cleanFloat(akRes.value), k: kRes.value, n: nRes.value, iPercent: iRes.percent, iDecimal: iRes.decimal, A }
            };
        },
        steps(norm, res) {
            const diff = norm.n - norm.k;
            const factor = cleanFloat(Math.pow(1 + norm.iDecimal, diff));
            const list = [
                makeStep(1, "Hitung Angsuran Pokok ke-n", "a_n = a_k \\cdot (1 + i)^{n - k}", `a_${norm.n} = ${formatLatexNumber(norm.a_k)} \\cdot (1 + ${formatLatexNumber(norm.iDecimal)})^{${norm.n} - ${norm.k}} = ${formatLatexNumber(norm.a_k)} \\times ${formatLatexNumber(factor)} = ${formatLatexNumber(res.a_n)}`, `Angsuran pokok pada periode ke-${norm.n} adalah ${formatNumber(res.a_n)}.`, res.a_n)
            ];
            if (res.b_n !== null) {
                list.push(makeStep(2, "Hitung Bunga ke-n", "b_n = A - a_n", `b_${norm.n} = ${formatLatexNumber(norm.A)} - ${formatLatexNumber(res.a_n)} = ${formatLatexNumber(res.b_n)}`, `Bunga pada periode ke-${norm.n} adalah ${formatNumber(res.b_n)}.`, res.b_n));
            }
            return list;
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { a_k, k, n, iPercent, iDecimal, A } = check.normalized;
            const a_n = cleanFloat(a_k * Math.pow(1 + iDecimal, n - k));
            const b_n = A !== null ? cleanFloat(A - a_n) : null;
            const result = { a_n, b_n };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { a_k, k, n, iPercent, iDecimal, A },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "annuity-remaining-balance-from-interest": {
        id: "annuity-remaining-balance-from-interest",
        chapterId: "chapter-3",
        topic: "Anuitas",
        title: "Sisa Pinjaman dari Bunga Periode Berikutnya (S_m = b_{m+1} / i)",
        description: "Menghitung sisa pinjaman setelah pembayaran anuitas ke-m menggunakan besar bunga pada periode berikutnya (b_{m+1}).",
        latex: "S_m = \\frac{b_{m+1}}{i}",
        visual: [
            { type: "variable", key: "S_m", derived: true },
            { type: "text", latex: "=" },
            { type: "fraction",
                numerator: [{ type: "variable", key: "b_next" }],
                denominator: [{ type: "variable", key: "i" }]
            }
        ],
        category: "annuity",
        output: {
            symbol: "S_m",
            name: "Sisa Pinjaman ke-m",
            description: "Sisa pokok pinjaman setelah pembayaran ke-m.",
            type: "number"
        },
        variables: [
            { symbol: "S_m", key: "S_m", name: "Sisa Pinjaman", description: "Sisa pinjaman setelah pembayaran ke-m.", input: false, derived: true, type: "number" },
            { symbol: "b_{m+1}", key: "b_next", name: "Bunga Periode ke-(m+1)", description: "Besar bunga pada periode setelah m.", input: true, derived: false, required: true, type: "number", constraints: { min: 0 }, example: 151475.25 },
            { symbol: "i", key: "i", name: "Suku Bunga (i)", description: "Suku bunga per periode (dalam %, > 0).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: 0, exclusiveMin: true }, example: 2 }
        ],
        validate(values = {}, options = {}) {
            const bRes = parseFiniteNumber(values.b_next);
            if (!bRes.ok || bRes.value < 0) {
                return { ok: false, error: { code: "INVALID_NUMBER", message: "Bunga periode berikutnya (b_{m+1}) harus ≥ 0.", field: "b_next" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= 0) {
                return { ok: false, error: { code: "DIVISION_BY_ZERO", message: "Suku bunga (i) harus lebih besar dari 0% agar tidak terjadi pembagian dengan nol.", field: "i" } };
            }
            return {
                ok: true,
                normalized: { b_next: cleanFloat(bRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal }
            };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Bagi Bunga Berikutnya dengan Suku Bunga", "S_m = \\frac{b_{m+1}}{i}", `S_m = \\frac{${formatLatexNumber(norm.b_next)}}{${formatLatexNumber(norm.iDecimal)}} = ${formatLatexNumber(res.value)}`, `Sisa pinjaman setelah periode ke-m adalah ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { b_next, iPercent, iDecimal } = check.normalized;
            const value = cleanFloat(b_next / iDecimal);
            const result = { value };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { b_next, iPercent, iDecimal },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "annuity-remaining-balance": {
        id: "annuity-remaining-balance",
        chapterId: "chapter-3",
        topic: "Anuitas",
        title: "Sisa Pinjaman Setelah Pembayaran ke-m (S_m)",
        description: "Menghitung sisa pinjaman setelah pembayaran anuitas ke-m dengan mengurangkan pinjaman awal M oleh jumlah angsuran pokok a_1 + a_2 + ... + a_m.",
        latex: "S_m = M - (a_1 + a_2 + \\dots + a_m)",
        category: "annuity",
        output: {
            symbol: "S_m",
            name: "Sisa Pinjaman Setelah Periode ke-m",
            description: "Sisa pinjaman setelah m kali pembayaran anuitas.",
            type: "number"
        },
        variables: [
            { symbol: "S_m", key: "S_m", name: "Sisa Pinjaman", description: "Sisa pokok pinjaman setelah periode ke-m.", input: false, derived: true, type: "number" },
            { symbol: "M", key: "M", name: "Pinjaman Awal (M)", description: "Pokok pinjaman awal.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 10000000 },
            { symbol: "i", key: "i", name: "Suku Bunga (i)", description: "Suku bunga per periode (dalam %, > 0).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: 0, exclusiveMin: true }, example: 2 },
            { symbol: "n", key: "n", name: "Total Periode (n)", description: "Total periode pelunasan pinjaman (≥ 1).", input: true, derived: false, required: true, type: "integer", constraints: { min: 1, integer: true }, example: 4 },
            { symbol: "m", key: "m", name: "Periode yang Sudah Dibayar (m)", description: "Banyaknya pembayaran yang telah dilakukan (0 ≤ m ≤ n).", input: true, derived: false, required: true, type: "integer", constraints: { min: 0, integer: true }, example: 2 }
        ],
        validate(values = {}, options = {}) {
            const mLoanRes = parseFiniteNumber(values.M);
            if (!mLoanRes.ok || mLoanRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_LOAN", message: "Pinjaman awal (M) harus lebih besar dari 0.", field: "M" } };
            }
            const iRes = parsePercentage(values.i, options);
            if (!iRes.ok || iRes.decimal <= 0) {
                return { ok: false, error: { code: "INVALID_RATE", message: "Suku bunga (i) harus lebih besar dari 0%.", field: "i" } };
            }
            const nRes = parseFiniteNumber(values.n);
            if (!nRes.ok || !Number.isInteger(nRes.value) || nRes.value < 1) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: "Total periode (n) harus bilangan bulat ≥ 1.", field: "n" } };
            }
            const mRes = parseFiniteNumber(values.m);
            if (!mRes.ok || !Number.isInteger(mRes.value) || mRes.value < 0 || mRes.value > nRes.value) {
                return { ok: false, error: { code: "INVALID_PERIOD", message: `Periode pembayaran (m) harus bilangan bulat antara 0 dan ${nRes.value}.`, field: "m" } };
            }
            return {
                ok: true,
                normalized: { M: cleanFloat(mLoanRes.value), iPercent: iRes.percent, iDecimal: iRes.decimal, n: nRes.value, m: mRes.value }
            };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Nilai Anuitas dan Angsuran Pertama", "A, \\; b_1 = M \\cdot i, \\; a_1 = A - b_1", `A = ${formatLatexNumber(res.A)}, \\; b_1 = ${formatLatexNumber(res.b_1)}, \\; a_1 = ${formatLatexNumber(res.a_1)}`, `Anuitas A = ${formatNumber(res.A)} dengan angsuran pertama a_1 = ${formatNumber(res.a_1)}.`),
                makeStep(2, "Jumlahkan Angsuran Pokok hingga Periode ke-m", "\\sum_{j=1}^{m} a_j", `\\text{Total Angsuran} = ${formatLatexNumber(res.totalPrincipalPaid)}`, `Total angsuran pokok yang telah dibayarkan dalam ${norm.m} periode adalah ${formatNumber(res.totalPrincipalPaid)}.`),
                makeStep(3, "Hitung Sisa Pinjaman", "S_m = M - (a_1 + \\dots + a_m)", `S_${norm.m} = ${formatLatexNumber(norm.M)} - ${formatLatexNumber(res.totalPrincipalPaid)} = ${formatLatexNumber(res.value)}`, `Sisa pinjaman setelah pembayaran ke-${norm.m} adalah ${formatNumber(res.value)}.`, res.value)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M, iPercent, iDecimal, n, m } = check.normalized;
            const A = financialOperations.annuityValue(M, iDecimal, n);
            const b_1 = cleanFloat(M * iDecimal);
            const a_1 = cleanFloat(A - b_1);
            const installments = [];
            let totalPrincipalPaid = 0;
            for (let j = 1; j <= m; j++) {
                const aj = cleanFloat(a_1 * Math.pow(1 + iDecimal, j - 1));
                installments.push(aj);
                totalPrincipalPaid = cleanFloat(totalPrincipalPaid + aj);
            }
            const S_m = cleanFloat(Math.max(0, M - totalPrincipalPaid));
            const result = { value: S_m, A, b_1, a_1, installments, totalPrincipalPaid };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { M, iPercent, iDecimal, n, m },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "annuity-rounding-up": {
        id: "annuity-rounding-up",
        chapterId: "chapter-3",
        topic: "Pembulatan dalam Anuitas",
        title: "Pembulatan Anuitas ke Atas (A^+) dan Total Kelebihan (TL)",
        description: "Menghitung nilai anuitas yang dibulatkan ke atas (A^+), kelebihan per periode (L = A^+ - A), total kelebihan (TL), serta pembayaran periode terakhir.",
        latex: "L = A^+ - A, \\quad TL = \\frac{L\\big((1 + i)^n - 1\\big)}{i}",
        category: "annuity",
        output: {
            symbol: "TL",
            name: "Pembulatan ke Atas dan Total Kelebihan",
            description: "Nilai A^+, L, TL, dan pembayaran anuitas terakhir.",
            type: "object"
        },
        variables: [
            { symbol: "A", key: "A", name: "Anuitas Asli", description: "Nilai anuitas sebelum pembulatan.", input: false, derived: true, type: "number" },
            { symbol: "A^+", key: "A_plus", name: "Anuitas Dibulatkan ke Atas", description: "Nilai anuitas setelah dibulatkan ke atas.", input: false, derived: true, type: "number" },
            { symbol: "L", key: "L", name: "Kelebihan per Periode", description: "Selisih A^+ - A.", input: false, derived: true, type: "number" },
            { symbol: "TL", key: "TL", name: "Total Kelebihan Pembayaran", description: "Akumulasi kelebihan pembayaran selama n periode.", input: false, derived: true, type: "number" },
            { symbol: "M", key: "M", name: "Besar Pinjaman (M)", description: "Pinjaman awal.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 10000000 },
            { symbol: "i", key: "i", name: "Suku Bunga (i)", description: "Suku bunga per periode (dalam %, > 0).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: 0, exclusiveMin: true }, example: 2 },
            { symbol: "n", key: "n", name: "Jumlah Periode (n)", description: "Banyaknya periode (bilangan bulat ≥ 1).", input: true, derived: false, required: true, type: "integer", constraints: { min: 1, integer: true }, example: 4 },
            { symbol: "\\text{kelipatan}", key: "kelipatan", name: "Kelipatan Pembulatan", description: "Kelipatan pembulatan ke atas (misal 100, 1000, 10000).", input: true, derived: false, required: false, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1000 },
            { symbol: "A^+_{\\text{manual}}", key: "A_plus", name: "Nilai A^+ Manual (Opsional)", description: "Isi jika A^+ sudah ditentukan langsung (harus ≥ A).", input: true, derived: false, required: false, type: "number" }
        ],
        validate(values = {}, options = {}) {
            const baseCheck = formulas["annuity-value"].validate(values, options);
            if (!baseCheck.ok) return baseCheck;
            const kelipatanRaw = values.kelipatan === undefined || values.kelipatan === null || values.kelipatan === "" ? 1000 : values.kelipatan;
            const kRes = parseFiniteNumber(kelipatanRaw);
            if (!kRes.ok || kRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_ROUNDING_STEP", message: "Kelipatan pembulatan harus lebih besar dari 0.", field: "kelipatan" } };
            }
            let manualAPlus = null;
            if (values.A_plus !== undefined && values.A_plus !== null && values.A_plus !== "") {
                const apRes = parseFiniteNumber(values.A_plus);
                if (!apRes.ok || apRes.value <= 0) {
                    return { ok: false, error: { code: "INVALID_NUMBER", message: "Nilai A^+ harus lebih besar dari 0.", field: "A_plus" } };
                }
                manualAPlus = cleanFloat(apRes.value);
            }
            return {
                ok: true,
                normalized: { ...baseCheck.normalized, kelipatan: cleanFloat(kRes.value), manualAPlus }
            };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Anuitas Asli dan Pembulatan ke Atas", "A^+ = \\lceil A / \\text{kelipatan} \\rceil \\times \\text{kelipatan}", `A = ${formatLatexNumber(res.A)}, \\; A^+ = ${formatLatexNumber(res.A_plus)}`, `Anuitas asli ${formatNumber(res.A)} dibulatkan ke atas menjadi ${formatNumber(res.A_plus)}.`),
                makeStep(2, "Hitung Kelebihan per Periode (L)", "L = A^+ - A", `L = ${formatLatexNumber(res.A_plus)} - ${formatLatexNumber(res.A)} = ${formatLatexNumber(res.L)}`, `Kelebihan pembayaran tiap periode adalah ${formatNumber(res.L)}.`),
                makeStep(3, "Hitung Total Kelebihan (TL) dan Pembayaran Terakhir", "TL = \\frac{L((1 + i)^n - 1)}{i}", `TL = ${formatLatexNumber(res.TL)}, \\; A_{\\text{akhir}} = A^+ - TL = ${formatLatexNumber(res.lastPayment)}`, `Total kelebihan TL = ${formatNumber(res.TL)} akan mengurangi pembayaran periode terakhir menjadi ${formatNumber(res.lastPayment)}.`, res)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M, iPercent, iDecimal, n, kelipatan, manualAPlus } = check.normalized;
            const A = financialOperations.annuityValue(M, iDecimal, n);
            const A_plus = manualAPlus !== null ? manualAPlus : cleanFloat(Math.ceil(A / kelipatan) * kelipatan);
            if (A_plus < A - EPSILON) {
                return makeError(this.id, "INVALID_ROUNDED_ANNUITY", "Untuk pembulatan ke atas, nilai A^+ harus lebih besar atau sama dengan A asli.", "A_plus");
            }
            const L = cleanFloat(A_plus - A);
            const TL = cleanFloat((L * (Math.pow(1 + iDecimal, n) - 1)) / iDecimal);
            const lastPayment = cleanFloat(A_plus - TL);
            const result = { A, A_plus, L, TL, lastPayment };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { M, iPercent, iDecimal, n, kelipatan, A_plus: manualAPlus },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "annuity-rounding-down": {
        id: "annuity-rounding-down",
        chapterId: "chapter-3",
        topic: "Pembulatan dalam Anuitas",
        title: "Pembulatan Anuitas ke Bawah (A^-) dan Total Kekurangan (TK)",
        description: "Menghitung nilai anuitas yang dibulatkan ke bawah (A^-), kekurangan per periode (K = A - A^-), total kekurangan (TK), serta pembayaran periode terakhir.",
        latex: "K = A - A^-, \\quad TK = \\frac{K\\big((1 + i)^n - 1\\big)}{i}",
        category: "annuity",
        output: {
            symbol: "TK",
            name: "Pembulatan ke Bawah dan Total Kekurangan",
            description: "Nilai A^-, K, TK, dan pembayaran anuitas terakhir.",
            type: "object"
        },
        variables: [
            { symbol: "A", key: "A", name: "Anuitas Asli", description: "Nilai anuitas sebelum pembulatan.", input: false, derived: true, type: "number" },
            { symbol: "A^-", key: "A_minus", name: "Anuitas Dibulatkan ke Bawah", description: "Nilai anuitas setelah dibulatkan ke bawah.", input: false, derived: true, type: "number" },
            { symbol: "K", key: "K", name: "Kekurangan per Periode", description: "Selisih A - A^-.", input: false, derived: true, type: "number" },
            { symbol: "TK", key: "TK", name: "Total Kekurangan Pembayaran", description: "Akumulasi kekurangan pembayaran selama n periode.", input: false, derived: true, type: "number" },
            { symbol: "M", key: "M", name: "Besar Pinjaman (M)", description: "Pinjaman awal.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 10000000 },
            { symbol: "i", key: "i", name: "Suku Bunga (i)", description: "Suku bunga per periode (dalam %, > 0).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: 0, exclusiveMin: true }, example: 2 },
            { symbol: "n", key: "n", name: "Jumlah Periode (n)", description: "Banyaknya periode (bilangan bulat ≥ 1).", input: true, derived: false, required: true, type: "integer", constraints: { min: 1, integer: true }, example: 4 },
            { symbol: "\\text{kelipatan}", key: "kelipatan", name: "Kelipatan Pembulatan", description: "Kelipatan pembulatan ke bawah (misal 100, 1000, 10000).", input: true, derived: false, required: false, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1000 },
            { symbol: "A^-_{\\text{manual}}", key: "A_minus", name: "Nilai A^- Manual (Opsional)", description: "Isi jika A^- sudah ditentukan langsung (harus ≤ A).", input: true, derived: false, required: false, type: "number" }
        ],
        validate(values = {}, options = {}) {
            const baseCheck = formulas["annuity-value"].validate(values, options);
            if (!baseCheck.ok) return baseCheck;
            const kelipatanRaw = values.kelipatan === undefined || values.kelipatan === null || values.kelipatan === "" ? 1000 : values.kelipatan;
            const kRes = parseFiniteNumber(kelipatanRaw);
            if (!kRes.ok || kRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_ROUNDING_STEP", message: "Kelipatan pembulatan harus lebih besar dari 0.", field: "kelipatan" } };
            }
            let manualAMinus = null;
            if (values.A_minus !== undefined && values.A_minus !== null && values.A_minus !== "") {
                const amRes = parseFiniteNumber(values.A_minus);
                if (!amRes.ok || amRes.value <= 0) {
                    return { ok: false, error: { code: "INVALID_NUMBER", message: "Nilai A^- harus lebih besar dari 0.", field: "A_minus" } };
                }
                manualAMinus = cleanFloat(amRes.value);
            }
            return {
                ok: true,
                normalized: { ...baseCheck.normalized, kelipatan: cleanFloat(kRes.value), manualAMinus }
            };
        },
        steps(norm, res) {
            return [
                makeStep(1, "Hitung Anuitas Asli dan Pembulatan ke Bawah", "A^- = \\lfloor A / \\text{kelipatan} \\rfloor \\times \\text{kelipatan}", `A = ${formatLatexNumber(res.A)}, \\; A^- = ${formatLatexNumber(res.A_minus)}`, `Anuitas asli ${formatNumber(res.A)} dibulatkan ke bawah menjadi ${formatNumber(res.A_minus)}.`),
                makeStep(2, "Hitung Kekurangan per Periode (K)", "K = A - A^-", `K = ${formatLatexNumber(res.A)} - ${formatLatexNumber(res.A_minus)} = ${formatLatexNumber(res.K)}`, `Kekurangan pembayaran tiap periode adalah ${formatNumber(res.K)}.`),
                makeStep(3, "Hitung Total Kekurangan (TK) dan Pembayaran Terakhir", "TK = \\frac{K((1 + i)^n - 1)}{i}", `TK = ${formatLatexNumber(res.TK)}, \\; A_{\\text{akhir}} = A^- + TK = ${formatLatexNumber(res.lastPayment)}`, `Total kekurangan TK = ${formatNumber(res.TK)} akan menambah pembayaran periode terakhir menjadi ${formatNumber(res.lastPayment)}.`, res)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const { M, iPercent, iDecimal, n, kelipatan, manualAMinus } = check.normalized;
            const A = financialOperations.annuityValue(M, iDecimal, n);
            const A_minus = manualAMinus !== null ? manualAMinus : cleanFloat(Math.floor(A / kelipatan) * kelipatan);
            if (A_minus > A + EPSILON) {
                return makeError(this.id, "INVALID_ROUNDED_ANNUITY", "Untuk pembulatan ke bawah, nilai A^- harus lebih kecil atau sama dengan A asli.", "A_minus");
            }
            const K = cleanFloat(A - A_minus);
            const TK = cleanFloat((K * (Math.pow(1 + iDecimal, n) - 1)) / iDecimal);
            const lastPayment = cleanFloat(A_minus + TK);
            const result = { A, A_minus, K, TK, lastPayment };
            return {
                ok: true,
                formulaId: this.id,
                inputs: { M, iPercent, iDecimal, n, kelipatan, A_minus: manualAMinus },
                result,
                steps: this.steps(check.normalized, result)
            };
        }
    },

    "annuity-repayment-schedule": {
        id: "annuity-repayment-schedule",
        chapterId: "chapter-3",
        topic: "Tabel Rencana Pelunasan Anuitas",
        title: "Generator Tabel Rencana Pelunasan Anuitas",
        description: "Menghasilkan rincian pelunasan pinjaman setiap periode (pinjaman awal, bunga, angsuran, sisa pinjaman) secara dinamis sesuai aturan pembulatan dan baris terakhir.",
        latex: "M_n = S_{n-1}, \\; b_n = M_n \\cdot i, \\; a_n = A_{\\text{bulat}} - b_n, \\; S_n = M_n - a_n",
        category: "annuity",
        output: {
            symbol: "\\text{Tabel}",
            name: "Tabel Rencana Pelunasan",
            description: "Daftar baris pelunasan per periode beserta ringkasan total.",
            type: "schedule"
        },
        variables: [
            { symbol: "\\text{rows}", key: "rows", name: "Baris Tabel Pelunasan", description: "Rincian pinjaman awal, bunga, angsuran, pembayaran, dan sisa pinjaman tiap periode.", input: false, derived: true, type: "schedule" },
            { symbol: "M", key: "M", name: "Besar Pinjaman (M)", description: "Pokok pinjaman awal.", input: true, derived: false, required: true, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 10000000 },
            { symbol: "i", key: "i", name: "Suku Bunga (i)", description: "Suku bunga per periode (dalam %, > 0).", input: true, derived: false, required: true, type: "percentage", unit: "%", constraints: { min: 0, exclusiveMin: true }, example: 2 },
            { symbol: "n", key: "n", name: "Jumlah Periode (n)", description: "Banyaknya periode pelunasan (≥ 1).", input: true, derived: false, required: true, type: "integer", constraints: { min: 1, integer: true }, example: 4 },
            {
                symbol: "\\text{mode}",
                key: "roundingMode",
                name: "Mode Pembulatan Anuitas",
                description: "Pilih tanpa pembulatan, dibulatkan ke atas (A^+), atau ke bawah (A^-).",
                input: true,
                derived: false,
                required: false,
                type: "select",
                options: [
                    { value: "none", label: "Tanpa Pembulatan (A asli)" },
                    { value: "up", label: "Pembulatan ke Atas (A⁺)" },
                    { value: "down", label: "Pembulatan ke Bawah (A⁻)" }
                ],
                example: "up"
            },
            { symbol: "\\text{kelipatan}", key: "kelipatan", name: "Kelipatan Pembulatan", description: "Digunakan saat mode pembulatan ke atas atau ke bawah.", input: true, derived: false, required: false, type: "number", constraints: { min: 0, exclusiveMin: true }, example: 1000 },
            { symbol: "A_{\\text{bulat}}", key: "A_bulat", name: "Anuitas Bulat Manual (Opsional)", description: "Nilai anuitas hasil pembulatan jika ingin ditentukan secara langsung.", input: true, derived: false, required: false, type: "number", constraints: { min: 0, exclusiveMin: true } }
        ],
        validate(values = {}, options = {}) {
            const baseCheck = formulas["annuity-value"].validate(values, options);
            if (!baseCheck.ok) return baseCheck;

            const roundingMode = values.roundingMode || "none";
            if (!["none", "up", "down"].includes(roundingMode)) {
                return { ok: false, error: { code: "INVALID_OPTION", message: "Mode pembulatan harus 'none', 'up', atau 'down'.", field: "roundingMode" } };
            }

            const kelipatanRaw = values.kelipatan === undefined || values.kelipatan === null || values.kelipatan === "" ? 1000 : values.kelipatan;
            const kRes = parseFiniteNumber(kelipatanRaw);
            if (!kRes.ok || kRes.value <= 0) {
                return { ok: false, error: { code: "INVALID_ROUNDING_STEP", message: "Kelipatan pembulatan harus lebih besar dari 0.", field: "kelipatan" } };
            }

            let customRoundedAnnuity = null;
            if (values.A_bulat !== undefined && values.A_bulat !== null && values.A_bulat !== "") {
                const abRes = parseFiniteNumber(values.A_bulat);
                if (!abRes.ok || abRes.value <= 0) {
                    return { ok: false, error: { code: "INVALID_NUMBER", message: "Nilai A_bulat harus lebih besar dari 0.", field: "A_bulat" } };
                }
                customRoundedAnnuity = cleanFloat(abRes.value);
            }

            return {
                ok: true,
                normalized: {
                    ...baseCheck.normalized,
                    roundingMode,
                    kelipatan: cleanFloat(kRes.value),
                    customRoundedAnnuity
                }
            };
        },
        steps(norm, res) {
            const firstRow = res.rows[0];
            const lastRow = res.rows[res.rows.length - 1];
            return [
                makeStep(1, "Tentukan Anuitas yang Digunakan", "A_{\\text{asli}} \\to A_{\\text{bulat}}", `A_{\\text{asli}} = ${formatLatexNumber(res.exactAnnuity)}, \\; A_{\\text{bulat}} = ${formatLatexNumber(res.usedAnnuity)}`, `Nilai anuitas yang digunakan pada tabel adalah ${formatNumber(res.usedAnnuity)}.`),
                makeStep(2, "Hitung Baris Periode ke-1", "b_1 = M_1 \\cdot i, \\; a_1 = A_{\\text{bulat}} - b_1, \\; S_1 = M_1 - a_1", `b_1 = ${formatLatexNumber(firstRow.interest)}, \\; a_1 = ${formatLatexNumber(firstRow.principalInstallment)}, \\; S_1 = ${formatLatexNumber(firstRow.remainingBalance)}`, `Pada periode 1, bunga = ${formatNumber(firstRow.interest)}, angsuran = ${formatNumber(firstRow.principalInstallment)}, dan sisa pinjaman = ${formatNumber(firstRow.remainingBalance)}.`),
                makeStep(3, `Hitung Baris Terakhir (Periode ke-${lastRow.period})`, "a_n = M_n, \\; S_n = 0, \\; A_{\\text{akhir}} = b_n + a_n", `b_${lastRow.period} = ${formatLatexNumber(lastRow.interest)}, \\; a_${lastRow.period} = ${formatLatexNumber(lastRow.principalInstallment)}, \\; A_{\\text{akhir}} = ${formatLatexNumber(lastRow.payment)}`, `Pada baris terakhir, angsuran disamakan dengan pinjaman awal periode terakhir sehingga sisa pinjaman bernilai 0 dengan pembayaran terakhir ${formatNumber(lastRow.payment)}.`, res)
            ];
        },
        calculate(values = {}, options = {}) {
            const check = this.validate(values, options);
            if (!check.ok) return makeError(this.id, check.error.code, check.error.message, check.error.field);
            const schedule = financialOperations.generateAnnuitySchedule(check.normalized);
            return {
                ok: true,
                formulaId: this.id,
                inputs: {
                    M: check.normalized.M,
                    iPercent: check.normalized.iPercent,
                    iDecimal: check.normalized.iDecimal,
                    n: check.normalized.n,
                    roundingMode: check.normalized.roundingMode,
                    kelipatan: check.normalized.kelipatan,
                    A_bulat: check.normalized.customRoundedAnnuity
                },
                result: schedule,
                steps: this.steps(check.normalized, schedule)
            };
        }
    }
};

// ============================================================================
// 6. STRUCTURED LEARNING CONTENT (`material`)
// ============================================================================

export const material = {
    "Chapter 1": {
        id: "chapter-1",
        chapterNumber: 1,
        title: "Logika Matematika",
        definition: "Logika Matematika adalah hasil pertimbangan akal pikiran yang diutarakan lewat kata dan dinyatakan dalam bahasa.",
        description: "Hasil pertimbangan akal pikiran yang diutarakan lewat kata dan dinyatakan dalam bahasa untuk meneliti kesahihan suatu argumen serta penarikan kesimpulan.",
        subchapters: [
            {
                id: "ch1-pengertian-dasar",
                order: 1,
                title: "Pengertian Dasar",
                description: "Konsep fundamental logika matematika: pernyataan (proposisi), kalimat terbuka, dan negasi.",
                definitions: [
                    {
                        term: "Logika Matematika",
                        latex: null,
                        text: "Hasil pertimbangan akal pikiran yang diutarakan lewat kata dan dinyatakan dalam bahasa untuk meneliti kesahihan suatu argumen serta penarikan kesimpulan."
                    },
                    {
                        term: "Pernyataan (Proposisi)",
                        latex: null,
                        text: "Kalimat yang sudah pasti bernilai Benar (B) atau Salah (S) saja."
                    },
                    {
                        term: "Kalimat Terbuka",
                        latex: null,
                        text: "Kalimat yang belum dapat ditentukan nilai kebenarannya karena masih mengandung peubah (variabel) dan baru akan menjadi pernyataan setelah variabel tersebut diganti dengan nilai tertentu."
                    },
                    {
                        term: "Negasi (Ingkaran)",
                        latex: "\\sim p",
                        text: "Pengingkaran atau penyangkalan terhadap nilai kebenaran suatu pernyataan."
                    }
                ],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [],
                studyNotes: [
                    "Pernyataan (proposisi) hanya bernilai Benar (B) atau Salah (S), tidak keduanya.",
                    "Kalimat terbuka masih memuat variabel dan baru menjadi pernyataan setelah variabel diganti nilai tertentu."
                ]
            },
            {
                id: "ch1-negasi",
                order: 2,
                title: "Negasi (Ingkaran)",
                description: "Negasi dilambangkan dengan simbol ~ (tanda tilda) di depan pernyataan dan membalikkan nilai kebenaran suatu pernyataan.",
                definitions: [],
                explanations: [
                    "Jika pernyataan p bernilai Benar (B), maka negasinya (~p) bernilai Salah (S).",
                    "Jika pernyataan p bernilai Salah (S), maka negasinya (~p) bernilai Benar (B)."
                ],
                lists: [],
                tables: [
                    {
                        id: "ch1-tabel-negasi",
                        title: "Tabel Kebenaran Negasi",
                        headers: ["p", "~p"],
                        rows: [
                            ["B", "S"],
                            ["S", "B"]
                        ]
                    },
                    {
                        id: "ch1-tabel-pernyataan-negasi",
                        title: "Tabel Pernyataan dan Negasinya",
                        headers: ["Pernyataan", "Negasi / Ingkaran"],
                        rows: [
                            ["Semua...", "Ada/beberapa... tidak..."],
                            ["Ada/beberapa...", "Semua... tidak..."],
                            ["Sama dengan (=)", "Tidak sama dengan (≠)"],
                            ["Lebih dari (>)", "Kurang dari atau sama dengan (≤)"],
                            ["Lebih dari atau sama dengan (≥)", "Kurang dari (<)"],
                            ["Kurang dari (<)", "Lebih dari atau sama dengan (≥)"],
                            ["Kurang dari atau sama dengan (≤)", "Lebih dari (>)"]
                        ]
                    }
                ],
                expressions: [
                    { label: "Notasi Negasi", latex: "\\sim p", note: "Membalik nilai kebenaran p" }
                ],
                examples: [],
                formulaIds: ["logic-negation"],
                studyNotes: [
                    "Simbol negasi adalah ~ di depan pernyataan (~p).",
                    "Negasi kuantor 'Semua...' adalah 'Ada/beberapa... tidak...', dan sebaliknya.",
                    "Negasi tanda ketidaksamaan membalik arah sekaligus menukar ada/tidaknya tanda sama dengan."
                ]
            },
            {
                id: "ch1-pernyataan-majemuk",
                order: 3,
                title: "Pernyataan Majemuk",
                description: "Gabungan dari dua atau lebih pernyataan tunggal yang dirangkai menggunakan kata penghubung (operator logika). Nilai kebenarannya ditentukan oleh nilai kebenaran komponen penyusunnya serta jenis operator logika yang menghubungkannya.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [
                    "logic-conjunction",
                    "logic-disjunction",
                    "logic-implication",
                    "logic-biimplication"
                ],
                sections: [
                    {
                        id: "ch1-konjungsi",
                        label: "a",
                        title: "Konjungsi (∧)",
                        description: "Operasi logika majemuk yang menggabungkan dua atau lebih pernyataan tunggal menggunakan kata penghubung \"dan\". Menunjukkan bahwa dua kondisi harus terpenuhi secara bersamaan.",
                        expressions: [{ label: "Notasi Konjungsi", latex: "p \\land q" }],
                        tables: [
                            {
                                id: "ch1-tabel-konjungsi",
                                title: "Tabel Kebenaran Konjungsi",
                                headers: ["p", "q", "p ∧ q"],
                                rows: formulas["logic-conjunction"].truthTable.rows.map((r) => [r.p, r.q, r["p ∧ q"]])
                            }
                        ],
                        formulaIds: ["logic-conjunction"]
                    },
                    {
                        id: "ch1-disjungsi",
                        label: "b",
                        title: "Disjungsi (∨)",
                        description: "Operasi logika majemuk yang menggabungkan dua atau lebih pernyataan tunggal menggunakan kata penghubung \"atau\". Cukup salah satu kondisi saja yang terpenuhi agar pernyataan bernilai benar.",
                        expressions: [{ label: "Notasi Disjungsi", latex: "p \\lor q" }],
                        tables: [
                            {
                                id: "ch1-tabel-disjungsi",
                                title: "Tabel Kebenaran Disjungsi",
                                headers: ["p", "q", "p ∨ q"],
                                rows: formulas["logic-disjunction"].truthTable.rows.map((r) => [r.p, r.q, r["p ∨ q"]])
                            }
                        ],
                        formulaIds: ["logic-disjunction"]
                    },
                    {
                        id: "ch1-implikasi",
                        label: "c",
                        title: "Implikasi (⇒)",
                        description: "Operasi logika majemuk yang menyatakan hubungan sebab-akibat (kondisional) menggunakan kata penghubung \"Jika... maka...\".",
                        expressions: [{ label: "Notasi Implikasi", latex: "p \\Rightarrow q" }],
                        tables: [
                            {
                                id: "ch1-tabel-implikasi",
                                title: "Tabel Kebenaran Implikasi",
                                headers: ["p", "q", "p ⇒ q"],
                                rows: formulas["logic-implication"].truthTable.rows.map((r) => [r.p, r.q, r["p ⇒ q"]])
                            }
                        ],
                        formulaIds: ["logic-implication"]
                    },
                    {
                        id: "ch1-biimplikasi",
                        label: "d",
                        title: "Biimplikasi (⇔)",
                        description: "Operasi logika majemuk yang menyatakan hubungan kesetaraan dua arah (bikondisional) menggunakan kata penghubung \"...jika dan hanya jika...\". Menunjukkan bahwa p mengakibatkan q, dan q juga mengakibatkan p.",
                        expressions: [{ label: "Notasi Biimplikasi", latex: "p \\Leftrightarrow q" }],
                        tables: [
                            {
                                id: "ch1-tabel-biimplikasi",
                                title: "Tabel Kebenaran Biimplikasi",
                                headers: ["p", "q", "p ⇔ q"],
                                rows: formulas["logic-biimplication"].truthTable.rows.map((r) => [r.p, r.q, r["p ⇔ q"]])
                            }
                        ],
                        formulaIds: ["logic-biimplication"]
                    }
                ],
                studyNotes: [
                    "Konjungsi (p ∧ q): Benar hanya jika p dan q keduanya Benar.",
                    "Disjungsi (p ∨ q): Salah hanya jika p dan q keduanya Salah.",
                    "Implikasi (p ⇒ q): Salah hanya jika p Benar dan q Salah.",
                    "Biimplikasi (p ⇔ q): Benar jika p dan q bernilai sama."
                ]
            },
            {
                id: "ch1-negasi-majemuk",
                order: 4,
                title: "Negasi Pernyataan Majemuk",
                description: "Negasi dari pernyataan majemuk adalah pernyataan baru yang menyangkal kebenaran pernyataan majemuk semula (dapat dibaca sebagai \"Tidak benar bahwa...\" atau diubah menggunakan hukum logika).",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [
                    "logic-negation-conjunction",
                    "logic-negation-disjunction",
                    "logic-negation-implication",
                    "logic-negation-biimplication"
                ],
                sections: [
                    {
                        id: "ch1-negasi-konjungsi",
                        label: "a",
                        title: "Negasi Konjungsi (Hukum De Morgan)",
                        description: "\"Tidak benar bahwa p dan q\" sepadan dengan \"Tidak p atau tidak q\".",
                        expressions: [{ label: "Rumus", latex: "\\sim(p \\land q) \\equiv \\sim p \\lor \\sim q" }],
                        tables: [
                            {
                                id: "ch1-tabel-negasi-konjungsi",
                                title: "Tabel Kebenaran Negasi Konjungsi",
                                headers: formulas["logic-negation-conjunction"].truthTable.headers,
                                rows: formulas["logic-negation-conjunction"].truthTable.rows.map((r) =>
                                    formulas["logic-negation-conjunction"].truthTable.headers.map((h) => r[h])
                                )
                            }
                        ],
                        formulaIds: ["logic-negation-conjunction"]
                    },
                    {
                        id: "ch1-negasi-disjungsi",
                        label: "b",
                        title: "Negasi Disjungsi (Hukum De Morgan)",
                        description: "\"Tidak benar bahwa p atau q\" sepadan dengan \"Tidak p dan tidak q\".",
                        expressions: [{ label: "Rumus", latex: "\\sim(p \\lor q) \\equiv \\sim p \\land \\sim q" }],
                        tables: [
                            {
                                id: "ch1-tabel-negasi-disjungsi",
                                title: "Tabel Kebenaran Negasi Disjungsi",
                                headers: formulas["logic-negation-disjunction"].truthTable.headers,
                                rows: formulas["logic-negation-disjunction"].truthTable.rows.map((r) =>
                                    formulas["logic-negation-disjunction"].truthTable.headers.map((h) => r[h])
                                )
                            }
                        ],
                        formulaIds: ["logic-negation-disjunction"]
                    },
                    {
                        id: "ch1-negasi-implikasi",
                        label: "c",
                        title: "Negasi Implikasi",
                        description: "\"Tidak benar jika p maka q\" sepadan dengan \"p terjadi tetapi tidak q\".",
                        expressions: [{ label: "Rumus", latex: "\\sim(p \\Rightarrow q) \\equiv p \\land \\sim q" }],
                        tables: [
                            {
                                id: "ch1-tabel-negasi-implikasi",
                                title: "Tabel Kebenaran Negasi Implikasi",
                                headers: formulas["logic-negation-implication"].truthTable.headers,
                                rows: formulas["logic-negation-implication"].truthTable.rows.map((r) =>
                                    formulas["logic-negation-implication"].truthTable.headers.map((h) => r[h])
                                )
                            }
                        ],
                        formulaIds: ["logic-negation-implication"]
                    },
                    {
                        id: "ch1-negasi-biimplikasi",
                        label: "d",
                        title: "Negasi Biimplikasi",
                        description: "\"Tidak benar bahwa p jika dan hanya jika q\" terjadi saat salah satu kondisi terpenuhi tetapi kondisi lainnya tidak.",
                        expressions: [
                            { label: "Rumus 1", latex: "\\sim(p \\Leftrightarrow q) \\equiv (\\sim p \\Leftrightarrow q)" },
                            { label: "Rumus 2", latex: "\\sim(p \\Leftrightarrow q) \\equiv (p \\Leftrightarrow \\sim q)" }
                        ],
                        tables: [
                            {
                                id: "ch1-tabel-negasi-biimplikasi",
                                title: "Tabel Kebenaran Negasi Biimplikasi",
                                headers: formulas["logic-negation-biimplication"].truthTable.headers,
                                rows: formulas["logic-negation-biimplication"].truthTable.rows.map((r) =>
                                    formulas["logic-negation-biimplication"].truthTable.headers.map((h) => r[h])
                                )
                            }
                        ],
                        formulaIds: ["logic-negation-biimplication"]
                    }
                ],
                studyNotes: [
                    "Hukum De Morgan: ~(p ∧ q) ≡ ~p ∨ ~q dan ~(p ∨ q) ≡ ~p ∧ ~q.",
                    "Negasi implikasi: ~(p ⇒ q) ≡ p ∧ ~q (tidak berbentuk implikasi lagi).",
                    "Negasi biimplikasi: ~(p ⇔ q) ≡ (~p ⇔ q) ≡ (p ⇔ ~q)."
                ]
            },
            {
                id: "ch1-konvers-invers-kontraposisi",
                order: 5,
                title: "Konvers, Invers, dan Kontraposisi",
                description: "Dari bentuk dasar implikasi p ⇒ q (di mana p adalah sebab/hipotesis dan q adalah akibat/konklusi), terdapat variasi konvers, invers, dan kontraposisi.",
                definitions: [],
                explanations: [
                    "(p ⇒ q) ≡ (~q ⇒ ~p): Implikasi asal ekuivalen dengan Kontraposisi.",
                    "(q ⇒ p) ≡ (~p ⇒ ~q): Konvers ekuivalen dengan Invers."
                ],
                lists: [],
                tables: [
                    {
                        id: "ch1-tabel-variasi-implikasi",
                        title: "Variasi Bentuk Implikasi",
                        headers: ["Jenis Variasi", "Notasi", "Arti / Terjemahan", "Kesetaraan Nilai Kebenaran"],
                        rows: [
                            ["Implikasi (Asal)", "p ⇒ q", "Jika p, maka q", "Ekuivalen dengan Kontraposisi"],
                            ["Konvers (Kebalikan)", "q ⇒ p", "Jika q, maka p", "Ekuivalen dengan Invers"],
                            ["Invers (Ingkaran Asal)", "~p ⇒ ~q", "Jika bukan p, maka bukan q", "Ekuivalen dengan Konvers"],
                            ["Kontraposisi", "~q ⇒ ~p", "Jika bukan q, maka bukan p", "Ekuivalen dengan Implikasi Asal"]
                        ]
                    },
                    {
                        id: "ch1-tabel-kebenaran-varian",
                        title: "Tabel Kebenaran Varian Implikasi",
                        headers: formulas["logic-implication-variants"].truthTable.headers,
                        rows: formulas["logic-implication-variants"].truthTable.rows.map((r) =>
                            formulas["logic-implication-variants"].truthTable.headers.map((h) => r[h])
                        )
                    }
                ],
                expressions: [
                    { label: "Ekuivalensi Implikasi & Kontraposisi", latex: "(p \\Rightarrow q) \\equiv (\\sim q \\Rightarrow \\sim p)" },
                    { label: "Ekuivalensi Konvers & Invers", latex: "(q \\Rightarrow p) \\equiv (\\sim p \\Rightarrow \\sim q)" }
                ],
                examples: [],
                formulaIds: ["logic-implication-variants"],
                studyNotes: [
                    "Implikasi (p ⇒ q) selalu ekuivalen dengan Kontraposisi (~q ⇒ ~p).",
                    "Konvers (q ⇒ p) selalu ekuivalen dengan Invers (~p ⇒ ~q)."
                ]
            },
            {
                id: "ch1-penarikan-kesimpulan",
                order: 6,
                title: "Penarikan Kesimpulan",
                description: "Proses berpikir logis untuk menarik suatu konklusi dari premis-premis awal. Kesimpulan dikatakan sah (valid) apabila semua premis penyusunnya benar, maka konklusinya dijamin bernilai benar.",
                definitions: [],
                explanations: [],
                lists: [
                    {
                        title: "Kaidah Penarikan Kesimpulan",
                        ordered: true,
                        items: [
                            {
                                name: "Modus Ponens (Afirmasi)",
                                description: "Bergerak dari sebab ke akibat berdasarkan kondisi yang terjadi.",
                                premises: ["p ⇒ q", "p"],
                                conclusion: "q"
                            },
                            {
                                name: "Modus Tollens (Negasi)",
                                description: "Bergerak dari akibat yang diingkari untuk menarik kesimpulan tentang sebabnya.",
                                premises: ["p ⇒ q", "~q"],
                                conclusion: "~p"
                            },
                            {
                                name: "Silogisme (Transitif)",
                                description: "Menggabungkan dua implikasi yang saling terhubung melalui suatu perantara.",
                                premises: ["p ⇒ q", "q ⇒ r"],
                                conclusion: "p ⇒ r"
                            }
                        ]
                    }
                ],
                tables: [],
                expressions: [
                    { label: "Modus Ponens", latex: "\\frac{p \\Rightarrow q \\quad ; \\quad p}{\\therefore q}" },
                    { label: "Modus Tollens", latex: "\\frac{p \\Rightarrow q \\quad ; \\quad \\sim q}{\\therefore \\sim p}" },
                    { label: "Silogisme", latex: "\\frac{p \\Rightarrow q \\quad ; \\quad q \\Rightarrow r}{\\therefore p \\Rightarrow r}" }
                ],
                examples: [],
                formulaIds: ["logic-modus-ponens", "logic-modus-tollens", "logic-syllogism"],
                studyNotes: [
                    "Modus Ponens: (p ⇒ q) dan p menyimpulkan q.",
                    "Modus Tollens: (p ⇒ q) dan ~q menyimpulkan ~p.",
                    "Silogisme: (p ⇒ q) dan (q ⇒ r) menyimpulkan (p ⇒ r)."
                ]
            }
        ]
    },

    "Chapter 2": {
        id: "chapter-2",
        chapterNumber: 2,
        title: "Matriks",
        definition: "Matriks adalah susunan bilangan, simbol, atau ekspresi matematika yang disusun dalam baris dan kolom.",
        description: "Susunan bilangan, simbol, atau ekspresi matematika yang diatur dalam baris (horizontal) dan kolom (vertikal) di dalam tanda kurung biasa (...) atau kurung siku [...].",
        subchapters: [
            {
                id: "ch2-pengertian-matriks",
                order: 1,
                title: "Pengertian Matriks",
                description: "Konsep dasar matriks, ukuran/ordo, dan notasi elemen matriks.",
                definitions: [
                    {
                        term: "Matriks",
                        latex: null,
                        text: "Susunan bilangan, variabel, atau simbol yang diatur dalam baris (horizontal) dan kolom (vertikal) di dalam tanda kurung biasa (...) atau kurung siku [...]."
                    },
                    {
                        term: "Ukuran / Ordo Matriks",
                        latex: "m \\times n",
                        text: "Dinyatakan dalam bentuk m × n, di mana m adalah jumlah baris dan n adalah jumlah kolom."
                    },
                    {
                        term: "Elemen Matriks",
                        latex: "a_{ij}",
                        text: "Anggota di dalam matriks disimbolkan dengan a_ij, yang berarti elemen pada baris ke-i dan kolom ke-j."
                    }
                ],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [],
                studyNotes: [
                    "Ordo matriks m × n berarti m baris (horizontal) dan n kolom (vertikal).",
                    "Elemen a_ij terletak pada baris ke-i dan kolom ke-j."
                ]
            },
            {
                id: "ch2-macam-matriks",
                order: 2,
                title: "Macam-Macam Matriks",
                description: "Klasifikasi matriks berdasarkan bentuk ordo dan pola elemennya.",
                definitions: [],
                explanations: [],
                lists: [
                    {
                        title: "Jenis-Jenis Matriks",
                        ordered: true,
                        items: [
                            { name: "Matriks Baris", description: "Matriks yang hanya terdiri dari satu baris (ordo 1 × n)." },
                            { name: "Matriks Kolom", description: "Matriks yang hanya terdiri dari satu kolom (ordo m × 1)." },
                            { name: "Matriks Persegi", description: "Matriks yang jumlah baris dan kolomnya sama (m = n)." },
                            { name: "Matriks Nol", description: "Matriks yang seluruh elemennya bernilai nol." },
                            { name: "Matriks Diagonal", description: "Matriks persegi di mana semua elemen di luar diagonal utamanya bernilai nol." },
                            { name: "Matriks Identitas (I)", description: "Matriks diagonal di mana semua elemen pada diagonal utamanya bernilai 1." },
                            { name: "Matriks Segitiga Atas", description: "Matriks persegi yang semua elemen di bawah diagonal utamanya bernilai nol." },
                            { name: "Matriks Segitiga Bawah", description: "Matriks persegi yang semua elemen di atas diagonal utamanya bernilai nol." }
                        ]
                    }
                ],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [],
                studyNotes: [
                    "Matriks identitas (I) adalah matriks diagonal dengan seluruh elemen diagonal utama bernilai 1.",
                    "Matriks segitiga atas memiliki nol di bawah diagonal utama; segitiga bawah memiliki nol di atas diagonal utama."
                ]
            },
            {
                id: "ch2-transpos-matriks",
                order: 3,
                title: "Transpos Matriks (A^T atau A^t)",
                description: "Operasi mengubah posisi baris menjadi kolom dan kolom menjadi baris.",
                definitions: [
                    {
                        term: "Transpos Matriks",
                        latex: "A^T \\text{ atau } A^t",
                        text: "Transpos matriks adalah operasi mengubah posisi baris menjadi kolom dan kolom menjadi baris. Jika matriks A berordo m × n, maka transposnya (A^T) berordo n × m."
                    }
                ],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [{ label: "Perubahan Ordo", latex: "A_{m \\times n} \\longrightarrow A^T_{n \\times m}" }],
                examples: [],
                formulaIds: ["matrix-transpose"],
                studyNotes: [
                    "Jika A berordo m × n, maka A^T berordo n × m."
                ]
            },
            {
                id: "ch2-kesamaan-matriks",
                order: 4,
                title: "Kesamaan Dua Matriks",
                description: "Syarat agar dua matriks A dan B dinyatakan sama (A = B).",
                definitions: [],
                explanations: ["Dua matriks A dan B dikatakan sama (A = B) jika dan hanya jika memenuhi kedua syarat berikut:"],
                lists: [
                    {
                        title: "Syarat Kesamaan Dua Matriks",
                        ordered: true,
                        items: [
                            { name: "Ordo Sama", description: "Memiliki ordo yang sama." },
                            { name: "Elemen Seletak Sama", description: "Setiap elemen yang seletak bernilai sama (a_ij = b_ij)." }
                        ]
                    }
                ],
                tables: [],
                expressions: [{ label: "Kesamaan Elemen", latex: "A = B \\iff a_{ij} = b_{ij}" }],
                examples: [],
                formulaIds: ["matrix-equality"],
                studyNotes: [
                    "Syarat A = B: ordo harus sama DAN seluruh elemen seletak harus sama (a_ij = b_ij)."
                ]
            },
            {
                id: "ch2-operasi-aljabar",
                order: 5,
                title: "Operasi Aljabar pada Matriks",
                description: "Penjumlahan, pengurangan, dan perkalian skalar pada matriks.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: ["matrix-addition", "matrix-subtraction", "matrix-scalar-multiplication"],
                sections: [
                    {
                        id: "ch2-penjumlahan-pengurangan",
                        label: "a",
                        title: "Penjumlahan dan Pengurangan Matriks",
                        description: "Syarat: Ordo kedua matriks harus sama persis. Cara: Menjumlahkan atau mengurangkan elemen-elemen yang seletak.",
                        expressions: [
                            {
                                label: "Penjumlahan",
                                latex: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} + \\begin{pmatrix} e & f \\\\ g & h \\end{pmatrix} = \\begin{pmatrix} a+e & b+f \\\\ c+g & d+h \\end{pmatrix}"
                            },
                            {
                                label: "Pengurangan",
                                latex: "\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} - \\begin{pmatrix} e & f \\\\ g & h \\end{pmatrix} = \\begin{pmatrix} a-e & b-f \\\\ c-g & d-h \\end{pmatrix}"
                            }
                        ],
                        formulaIds: ["matrix-addition", "matrix-subtraction"]
                    },
                    {
                        id: "ch2-perkalian-skalar",
                        label: "b",
                        title: "Perkalian Skalar dengan Matriks",
                        description: "Dilakukan dengan mengalikan sebuah bilangan real (skalar k) dengan seluruh elemen di dalam matriks.",
                        expressions: [
                            {
                                label: "Perkalian Skalar",
                                latex: "k \\cdot \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix} = \\begin{pmatrix} k \\cdot a & k \\cdot b \\\\ k \\cdot c & k \\cdot d \\end{pmatrix}"
                            }
                        ],
                        formulaIds: ["matrix-scalar-multiplication"]
                    }
                ],
                studyNotes: [
                    "Penjumlahan dan pengurangan hanya bisa dilakukan jika kedua matriks memiliki ordo sama persis.",
                    "Perkalian skalar mengalikan k ke setiap elemen matriks."
                ]
            },
            {
                id: "ch2-determinan-invers",
                order: 6,
                title: "Determinan dan Invers Matriks",
                description: "Perhitungan determinan dan invers matriks persegi ordo 2×2 dan 3×3.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [
                    "matrix-determinant-2x2",
                    "matrix-inverse-2x2",
                    "matrix-determinant-3x3",
                    "matrix-inverse-3x3"
                ],
                sections: [
                    {
                        id: "ch2-det-inv-2x2",
                        label: "A",
                        title: "Ordo 2 × 2",
                        description: "Determinan dan invers untuk matriks persegi 2 × 2.",
                        expressions: [
                            { label: "Determinan 2×2", latex: "\\det(A) = ad - bc" },
                            {
                                label: "Invers 2×2",
                                latex: "A^{-1} = \\frac{1}{\\det(A)} \\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix} = \\frac{1}{ad - bc} \\begin{pmatrix} d & -b \\\\ -c & a \\end{pmatrix}"
                            }
                        ],
                        formulaIds: ["matrix-determinant-2x2", "matrix-inverse-2x2"]
                    },
                    {
                        id: "ch2-det-inv-3x3",
                        label: "B",
                        title: "Ordo 3 × 3",
                        description: "Determinan (Metode Sarrus) dan invers untuk matriks persegi 3 × 3.",
                        expressions: [
                            { label: "Determinan 3×3 (Metode Sarrus)", latex: "\\det(A) = (aei + bfg + cdh) - (ceg + afh + bdi)" },
                            { label: "Invers 3×3", latex: "A^{-1} = \\frac{1}{\\det(A)} \\cdot \\text{Adj}(A)" }
                        ],
                        formulaIds: ["matrix-determinant-3x3", "matrix-inverse-3x3"]
                    }
                ],
                studyNotes: [
                    "Matriks memiliki invers hanya jika det(A) ≠ 0 (non-singular).",
                    "Invers 2×2: tukar a dan d, ubah tanda b dan c, lalu kalikan 1/(ad - bc).",
                    "Determinan 3×3 dapat dihitung menggunakan Metode Sarrus."
                ]
            },
            {
                id: "ch2-minor-kofaktor-adjoin",
                order: 7,
                title: "Minor, Kofaktor, dan Adjoin (Matriks 3 × 3)",
                description: "Langkah pembentukan adjoin matriks 3×3 melalui minor dan kofaktor.",
                definitions: [
                    {
                        term: "Minor (M_ij)",
                        latex: "M_{ij}",
                        text: "Determinan dari sub-matriks yang tersisa setelah baris ke-i dan kolom ke-j dihapus."
                    },
                    {
                        term: "Kofaktor (C_ij atau K_ij)",
                        latex: "C_{ij} = (-1)^{i+j} \\cdot M_{ij}",
                        text: "Minor yang diberi tanda positif atau negatif berdasarkan posisinya."
                    },
                    {
                        term: "Adjoin (Adj(A))",
                        latex: "\\text{Adj}(A) = C^T",
                        text: "Transpos dari matriks kofaktor (C)."
                    }
                ],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [
                    { label: "Rumus Kofaktor", latex: "C_{ij} = (-1)^{i+j} \\cdot M_{ij}" },
                    {
                        label: "Pola Tanda Kofaktor",
                        latex: "\\begin{pmatrix} + & - & + \\\\ - & + & - \\\\ + & - & + \\end{pmatrix}"
                    },
                    {
                        label: "Adjoin Matriks 3×3",
                        latex: "\\text{Adj}(A) = C^T = \\begin{pmatrix} C_{11} & C_{21} & C_{31} \\\\ C_{12} & C_{22} & C_{32} \\\\ C_{13} & C_{23} & C_{33} \\end{pmatrix}"
                    }
                ],
                examples: [],
                formulaIds: ["matrix-minor-cofactor-adjugate-3x3"],
                studyNotes: [
                    "Minor M_ij adalah determinan sub-matriks 2×2 setelah menghapus baris i dan kolom j.",
                    "Kofaktor menerapkan pola tanda selang-seling (+, -, +, ...).",
                    "Adjoin adalah transpos dari matriks kofaktor (Adj(A) = C^T)."
                ]
            },
            {
                id: "ch2-spl-matriks",
                order: 8,
                title: "Menyelesaikan Sistem Persamaan Linear dengan Matriks",
                description: "Penerapan persamaan matriks, metode invers matriks, dan aturan Cramer untuk SPLDV serta SPLTV.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [
                    "matrix-equation",
                    "spldv-inverse-matrix",
                    "spldv-cramer",
                    "spltv-inverse-matrix",
                    "spltv-cramer"
                ],
                sections: [
                    {
                        id: "ch2-persamaan-matriks",
                        label: "1",
                        title: "Persamaan Matriks",
                        description: "Jika A adalah matriks persegi non-singular (memiliki invers), urutan perkalian invers menentukan hasil.",
                        expressions: [
                            { label: "Jika AP = B", latex: "P = A^{-1}B" },
                            { label: "Jika PA = B", latex: "P = BA^{-1}" }
                        ],
                        formulaIds: ["matrix-equation"]
                    },
                    {
                        id: "ch2-spldv",
                        label: "2",
                        title: "Sistem Persamaan Linear Dua Variabel (SPLDV)",
                        description: "Penyelesaian sistem ax + by = c dan px + qy = r dengan metode invers matriks dan aturan Cramer.",
                        lists: [
                            {
                                title: "Langkah Penyelesaian dengan Invers Matriks",
                                ordered: true,
                                items: [
                                    { name: "Langkah 1", description: "Tuliskan sistem persamaan ke dalam bentuk matriks." },
                                    { name: "Langkah 2", description: "Nyatakan bentuk tersebut ke dalam perkalian matriks sehingga membentuk persamaan matriks (AP = B)." },
                                    { name: "Langkah 3", description: "Selesaikan persamaan matriks tersebut (P = A^{-1}B)." }
                                ]
                            }
                        ],
                        expressions: [
                            {
                                label: "Bentuk SPLDV",
                                latex: "\\begin{cases} ax + by = c \\\\ px + qy = r \\end{cases}"
                            },
                            {
                                label: "Aturan Cramer (SPLDV)",
                                latex: "x = \\frac{\\begin{vmatrix} c & b \\\\ r & q \\end{vmatrix}}{\\begin{vmatrix} a & b \\\\ p & q \\end{vmatrix}} \\quad \\text{dan} \\quad y = \\frac{\\begin{vmatrix} a & c \\\\ p & r \\end{vmatrix}}{\\begin{vmatrix} a & b \\\\ p & q \\end{vmatrix}}"
                            }
                        ],
                        formulaIds: ["spldv-inverse-matrix", "spldv-cramer"]
                    },
                    {
                        id: "ch2-spltv",
                        label: "3",
                        title: "Sistem Persamaan Linear Tiga Variabel (SPLTV)",
                        description: "Penyelesaian sistem tiga variabel dengan metode invers matriks dan aturan Cramer.",
                        expressions: [
                            {
                                label: "Bentuk SPLTV",
                                latex: "\\begin{cases} ax + by + cz = d \\\\ kx + ly + mz = n \\\\ px + qy + rz = s \\end{cases}"
                            },
                            {
                                label: "Metode Invers Matriks (SPLTV)",
                                latex: "P = A^{-1}B = \\frac{1}{|A|} \\times \\text{Adj}(A) \\times B"
                            },
                            {
                                label: "Aturan Cramer (SPLTV)",
                                latex: "x = \\frac{\\begin{vmatrix} d & b & c \\\\ n & l & m \\\\ s & q & r \\end{vmatrix}}{\\begin{vmatrix} a & b & c \\\\ k & l & m \\\\ p & q & r \\end{vmatrix}}, \\quad y = \\frac{\\begin{vmatrix} a & d & c \\\\ k & n & m \\\\ p & s & r \\end{vmatrix}}{\\begin{vmatrix} a & b & c \\\\ k & l & m \\\\ p & q & r \\end{vmatrix}}, \\quad z = \\frac{\\begin{vmatrix} a & b & d \\\\ k & l & n \\\\ p & q & s \\end{vmatrix}}{\\begin{vmatrix} a & b & c \\\\ k & l & m \\\\ p & q & r \\end{vmatrix}}"
                            }
                        ],
                        formulaIds: ["spltv-inverse-matrix", "spltv-cramer"]
                    }
                ],
                studyNotes: [
                    "Perhatikan posisi A dalam persamaan matriks: AP = B → P = A^{-1}B, sedangkan PA = B → P = BA^{-1}.",
                    "Aturan Cramer mengganti kolom koefisien variabel yang dicari dengan kolom konstanta."
                ]
            }
        ]
    },

    "Chapter 3": {
        id: "chapter-3",
        chapterNumber: 3,
        title: "Bunga Tunggal, Bunga Majemuk, dan Anuitas",
        definition: "Bunga adalah biaya yang harus dibayar atas penggunaan sejumlah uang pinjaman, atau imbalan yang diterima karena menyimpan maupun meminjamkan dana.",
        description: "Materi Matematika Kelas XI mengenai konsep dasar bunga, bunga tunggal, bunga majemuk (periode bulat dan pecahan, total bunga, lama periode, nilai tunai), serta anuitas (nilai anuitas, angsuran, bunga, sisa pinjaman, pembulatan, dan tabel rencana pelunasan).",
        definitions: [
            {
                term: "Bunga",
                text: "Bunga adalah biaya yang harus dibayar atas penggunaan sejumlah uang pinjaman, atau imbalan yang diterima karena menyimpan maupun meminjamkan dana."
            },
            {
                term: "Bunga Tunggal",
                text: "Bunga Tunggal adalah bunga yang dihitung hanya dari jumlah pokok pinjaman atau modal awal saja. Artinya, bunga yang diterima pada periode pertama tidak akan dihitung lagi pada periode berikutnya."
            },
            {
                term: "Bunga Majemuk",
                text: "Bunga Majemuk adalah bunga yang dihitung berdasarkan jumlah pokok ditambah akumulasi bunga dari periode-periode sebelumnya."
            }
        ],
        subchapters: [
            {
                id: "ch3-pengertian-dasar-bunga",
                order: 1,
                title: "Pengertian Dasar Bunga dan Bunga Tunggal",
                description: "Konsep umum bunga serta perbedaan mendasar antara bunga tunggal dan bunga majemuk.",
                definitions: [
                    {
                        term: "Bunga",
                        latex: null,
                        text: "Bunga adalah biaya yang harus dibayar atas penggunaan sejumlah uang pinjaman, atau imbalan yang diterima karena menyimpan maupun meminjamkan dana."
                    },
                    {
                        term: "Bunga Tunggal",
                        latex: null,
                        text: "Bunga Tunggal adalah bunga yang dihitung hanya dari jumlah pokok pinjaman atau modal awal saja. Artinya, bunga yang diterima pada periode pertama tidak akan dihitung lagi pada periode berikutnya."
                    }
                ],
                explanations: [
                    "Catatan: Pada sumber materi yang tersedia, hanya definisi konseptual bunga dan bunga tunggal yang disertakan tanpa rumus perhitungan khusus bunga tunggal."
                ],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [],
                studyNotes: [
                    "Bunga tunggal hanya dihitung dari pokok pinjaman atau modal awal saja.",
                    "Bunga pada periode sebelumnya tidak ikut berbunga pada periode berikutnya."
                ]
            },
            {
                id: "ch3-bunga-majemuk-komponen",
                order: 2,
                title: "Bunga Majemuk: Pengertian dan Komponen Dasar",
                description: "Konsep bunga berbunga beserta komponen simbol dan konversi satuan waktu.",
                definitions: [
                    {
                        term: "Bunga Majemuk",
                        latex: null,
                        text: "Bunga yang dihitung berdasarkan modal awal ditambah dengan akumulasi bunga dari periode-periode sebelumnya (bunga berbunga)."
                    }
                ],
                explanations: [
                    "Satuan waktu pada n harus selalu disesuaikan dengan satuan periode pada suku bunga i."
                ],
                lists: [
                    {
                        title: "Komponen Utama Bunga Majemuk",
                        ordered: false,
                        items: [
                            { symbol: "M atau N_t", description: "Modal awal / nilai tunai." },
                            { symbol: "M_n atau N_a", description: "Modal akhir / nilai akhir setelah n periode." },
                            { symbol: "i", description: "Suku bunga per periode pembungaan (dalam bentuk desimal atau pecahan)." },
                            { symbol: "n", description: "Banyaknya periode pembungaan." }
                        ]
                    },
                    {
                        title: "Konversi Satuan Waktu",
                        ordered: false,
                        items: [
                            { latex: "1\\text{ tahun} = 12\\text{ bulan}", description: "1 tahun = 12 bulan" },
                            { latex: "1\\text{ tahun} = 4\\text{ triwulan (kuartal)}", description: "1 tahun = 4 triwulan (kuartal)" },
                            { latex: "1\\text{ tahun} = 2\\text{ semester}", description: "1 tahun = 2 semester" }
                        ]
                    }
                ],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [],
                studyNotes: [
                    "Pastikan satuan waktu n selalu sama dengan satuan periode suku bunga i.",
                    "1 tahun = 12 bulan = 4 triwulan = 2 semester."
                ]
            },
            {
                id: "ch3-modal-akhir",
                order: 3,
                title: "Menentukan Modal Akhir (M_n)",
                description: "Perhitungan nilai akhir modal untuk periode pembungaan bilangan bulat maupun pecahan.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: ["compound-interest-integer", "compound-interest-fractional"],
                sections: [
                    {
                        id: "ch3-modal-akhir-bulat",
                        label: "a",
                        title: "Periode Pembungaan Bilangan Bulat",
                        description: "Jika modal M dibungakan dengan suku bunga majemuk i per periode selama n periode (bilangan bulat).",
                        expressions: [{ label: "Rumus Modal Akhir (Bulat)", latex: "M_n = M(1 + i)^n" }],
                        formulaIds: ["compound-interest-integer"]
                    },
                    {
                        id: "ch3-modal-akhir-pecahan",
                        label: "b",
                        title: "Periode Pembungaan Pecahan",
                        description: "Jika jangka waktu pembungaan tidak bulat, melainkan terdiri dari n periode bulat dan sisa pecahan periode sebesar p (dengan 0 < p < 1).",
                        expressions: [{ label: "Rumus Modal Akhir (Pecahan)", latex: "M_n = M(1 + i)^n (1 + p \\cdot i)" }],
                        formulaIds: ["compound-interest-fractional"]
                    }
                ],
                studyNotes: [
                    "Gunakan M_n = M(1+i)^n untuk periode bulat.",
                    "Gunakan M_n = M(1+i)^n (1 + p·i) jika terdapat sisa pecahan periode 0 < p < 1."
                ]
            },
            {
                id: "ch3-bunga-dan-periode",
                order: 4,
                title: "Menentukan Besar Bunga dan Jangka Waktu",
                description: "Menghitung total bunga yang diperoleh serta menentukan lama periode pembungaan menggunakan logaritma.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: ["compound-interest-total-interest", "compound-interest-periods"],
                sections: [
                    {
                        id: "ch3-besar-bunga",
                        label: "a",
                        title: "Besar Bunga yang Diperoleh",
                        description: "Besar bunga total yang diperoleh setelah n periode adalah selisih antara modal akhir dan modal awal.",
                        expressions: [{ label: "Besar Bunga Total", latex: "\\text{Bunga} = M_n - M" }],
                        formulaIds: ["compound-interest-total-interest"]
                    },
                    {
                        id: "ch3-lama-periode",
                        label: "b",
                        title: "Menentukan Lama Periode (n)",
                        description: "Jika nilai modal awal (M), modal akhir (M_n), dan suku bunga (i) diketahui, banyaknya periode pembungaan (n) dapat dicari menggunakan sifat logaritma.",
                        expressions: [
                            {
                                label: "Menentukan Lama Periode",
                                latex: "(1 + i)^n = \\frac{M_n}{M} \\implies n = \\frac{\\log\\left(\\frac{M_n}{M}\\right)}{\\log(1 + i)}"
                            }
                        ],
                        formulaIds: ["compound-interest-periods"]
                    }
                ],
                studyNotes: [
                    "Total bunga majemuk = M_n - M.",
                    "Lama periode n dicari dengan logaritma: log(M_n / M) / log(1 + i)."
                ]
            },
            {
                id: "ch3-nilai-tunai",
                order: 5,
                title: "Menentukan Nilai Tunai / Modal Mula-Mula (N_t)",
                description: "Nilai tunai (N_t) adalah nilai modal pada saat awal sebelum dibungakan, jika diketahui nilai akhir modal (N_a) setelah n periode.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [
                    "compound-interest-present-value-integer",
                    "compound-interest-present-value-fractional"
                ],
                sections: [
                    {
                        id: "ch3-nilai-tunai-bulat",
                        label: "a",
                        title: "Periode Pembungaan Bilangan Bulat",
                        description: "Nilai tunai untuk n periode bulat.",
                        expressions: [
                            {
                                label: "Nilai Tunai (Bulat)",
                                latex: "N_t = \\frac{N_a}{(1 + i)^n} \\quad \\text{atau} \\quad N_t = N_a(1 + i)^{-n}"
                            }
                        ],
                        formulaIds: ["compound-interest-present-value-integer"]
                    },
                    {
                        id: "ch3-nilai-tunai-pecahan",
                        label: "b",
                        title: "Periode Pembungaan Pecahan",
                        description: "Untuk jangka waktu yang memuat n periode bulat dan p bagian pecahan periode.",
                        expressions: [
                            {
                                label: "Nilai Tunai (Pecahan)",
                                latex: "N_t = \\frac{N_a}{(1 + i)^n (1 + p \\cdot i)}"
                            }
                        ],
                        formulaIds: ["compound-interest-present-value-fractional"]
                    }
                ],
                studyNotes: [
                    "Nilai tunai adalah kebalikan dari perhitungan modal akhir (membagi N_a dengan faktor pembungaan)."
                ]
            },
            {
                id: "ch3-definisi-anuitas",
                order: 6,
                title: "Definisi dan Komponen Anuitas",
                description: "Pengertian anuitas dan hubungan antara pembayaran anuitas (A), angsuran pokok (a_n), dan bunga (b_n).",
                definitions: [
                    {
                        term: "Anuitas (A)",
                        latex: "A",
                        text: "Pembayaran pinjaman dengan nominal yang sama besarnya, yang dibayarkan secara berkala setiap jangka waktu tertentu."
                    },
                    {
                        term: "Komponen Anuitas",
                        latex: "A = a_n + b_n",
                        text: "Setiap pembayaran anuitas terdiri atas bagian bunga (b_n) dan bagian angsuran pokok (a_n), sehingga berlaku hubungan A = a_n + b_n (dengan n = 1, 2, 3, ...)."
                    }
                ],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [
                    { label: "Hubungan Komponen Anuitas", latex: "A = a_n + b_n \\quad (\\text{dengan } n = 1, 2, 3, \\dots)" }
                ],
                examples: [],
                formulaIds: [],
                studyNotes: [
                    "Anuitas (A) selalu terdiri dari angsuran pokok (a_n) ditambah bunga (b_n).",
                    "Seiring waktu, porsi bunga menurun sedangkan porsi angsuran pokok meningkat."
                ]
            },
            {
                id: "ch3-rumus-anuitas",
                order: 7,
                title: "Rumus-Rumus dalam Anuitas",
                description: "Menentukan nilai anuitas, bunga & angsuran pertama, angsuran & bunga periode ke-n, serta sisa pinjaman setelah periode ke-m.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: [
                    "annuity-value",
                    "annuity-first-period",
                    "annuity-nth-period",
                    "annuity-remaining-balance-from-interest",
                    "annuity-remaining-balance"
                ],
                sections: [
                    {
                        id: "ch3-nilai-anuitas",
                        label: "a",
                        title: "Nilai Anuitas (A)",
                        description: "Jika suatu pinjaman sebesar M dilunasi dengan sistem anuitas selama n periode dengan suku bunga i per periode.",
                        expressions: [
                            {
                                label: "Rumus Nilai Anuitas",
                                latex: "A = \\frac{M \\cdot i \\cdot (1 + i)^n}{(1 + i)^n - 1} \\quad \\text{atau} \\quad A = \\frac{M \\cdot i}{1 - (1 + i)^{-n}}"
                            }
                        ],
                        formulaIds: ["annuity-value"]
                    },
                    {
                        id: "ch3-bunga-angsuran-pertama",
                        label: "b",
                        title: "Bunga Pertama (b_1) dan Angsuran Pertama (a_1)",
                        description: "Perhitungan bunga dan angsuran pokok pada periode pertama.",
                        expressions: [
                            { label: "Bunga Pertama", latex: "b_1 = M \\cdot i" },
                            { label: "Angsuran Pertama", latex: "a_1 = A - b_1 \\quad \\text{atau} \\quad a_1 = \\frac{A}{(1 + i)^n}" }
                        ],
                        formulaIds: ["annuity-first-period"]
                    },
                    {
                        id: "ch3-angsuran-bunga-n",
                        label: "c",
                        title: "Angsuran Pokok (a_n) dan Bunga (b_n) pada Periode ke-n",
                        description: "Hubungan geometris antar angsuran pokok dan perhitungan bunga pada periode ke-n.",
                        expressions: [
                            { label: "Angsuran ke-n dari a_1", latex: "a_n = a_1 \\cdot (1 + i)^{n - 1}" },
                            { label: "Angsuran ke-n dari a_k", latex: "a_n = a_k \\cdot (1 + i)^{n - k}" },
                            { label: "Bunga ke-n", latex: "b_n = A - a_n" }
                        ],
                        formulaIds: ["annuity-nth-period"]
                    },
                    {
                        id: "ch3-sisa-pinjaman",
                        label: "d",
                        title: "Sisa Pinjaman Setelah Pembayaran Anuitas ke-m (S_m)",
                        description: "Sisa pinjaman setelah pembayaran anuitas ke-m dapat dihitung dengan dua cara.",
                        lists: [
                            {
                                title: "Dua Cara Menghitung Sisa Pinjaman",
                                ordered: true,
                                items: [
                                    { name: "Cara 1", description: "Menggunakan besar bunga pada periode berikutnya (b_{m+1}): S_m = b_{m+1} / i." },
                                    { name: "Cara 2", description: "Mengurangi pinjaman awal dengan jumlah angsuran pokok yang telah dibayarkan hingga periode ke-m: S_m = M - (a_1 + a_2 + ... + a_m)." }
                                ]
                            }
                        ],
                        expressions: [
                            { label: "Sisa Pinjaman (Cara 1)", latex: "S_m = \\frac{b_{m+1}}{i}" },
                            { label: "Sisa Pinjaman (Cara 2)", latex: "S_m = M - (a_1 + a_2 + \\dots + a_m)" }
                        ],
                        formulaIds: ["annuity-remaining-balance-from-interest", "annuity-remaining-balance"]
                    }
                ],
                studyNotes: [
                    "Bunga pertama b_1 = M · i dan angsuran pertama a_1 = A - b_1.",
                    "Angsuran pokok membentuk barisan geometri dengan rasio (1 + i): a_n = a_k (1 + i)^{n - k}.",
                    "Sisa pinjaman S_m dapat dicari langsung dari bunga berikutnya b_{m+1} / i atau M dikurangi total angsuran terbayar."
                ]
            },
            {
                id: "ch3-pembulatan-anuitas",
                order: 8,
                title: "Pembulatan dalam Anuitas",
                description: "Dalam transaksi perbankan, nilai anuitas yang tidak bulat biasanya dibulatkan ke atas atau ke bawah sesuai kelipatan yang disepakati.",
                definitions: [],
                explanations: [],
                lists: [],
                tables: [],
                expressions: [],
                examples: [],
                formulaIds: ["annuity-rounding-up", "annuity-rounding-down"],
                sections: [
                    {
                        id: "ch3-pembulatan-atas",
                        label: "a",
                        title: "Pembulatan Anuitas ke Atas (A^+)",
                        description: "Nilai anuitas dibulatkan ke atas (lebih besar dari nilai anuitas asli), sehingga terjadi kelebihan pembayaran pada setiap periode sebesar L = A^+ - A. Kelebihan ini akan mengurangi besarnya pembayaran anuitas pada periode terakhir.",
                        expressions: [
                            { label: "Kelebihan per Periode", latex: "L = A^+ - A" },
                            { label: "Total Kelebihan Pembayaran (TL)", latex: "TL = \\frac{L\\big((1 + i)^n - 1\\big)}{i}" }
                        ],
                        formulaIds: ["annuity-rounding-up"]
                    },
                    {
                        id: "ch3-pembulatan-bawah",
                        label: "b",
                        title: "Pembulatan Anuitas ke Bawah (A^-)",
                        description: "Nilai anuitas dibulatkan ke bawah (lebih kecil dari nilai anuitas asli), sehingga terjadi kekurangan pembayaran pada setiap periode sebesar K = A - A^-. Kekurangan ini akan menambah besarnya pembayaran anuitas pada periode terakhir.",
                        expressions: [
                            { label: "Kekurangan per Periode", latex: "K = A - A^-" },
                            { label: "Total Kekurangan Pembayaran (TK)", latex: "TK = \\frac{K\\big((1 + i)^n - 1\\big)}{i}" }
                        ],
                        formulaIds: ["annuity-rounding-down"]
                    }
                ],
                studyNotes: [
                    "Pembulatan ke atas (A^+) menghasilkan kelebihan L = A^+ - A yang mengurangi pembayaran periode terakhir sebesar TL.",
                    "Pembulatan ke bawah (A^-) menghasilkan kekurangan K = A - A^- yang menambah pembayaran periode terakhir sebesar TK."
                ]
            },
            {
                id: "ch3-tabel-pelunasan",
                order: 9,
                title: "Tabel Rencana Pelunasan Anuitas",
                description: "Tabel pelunasan anuitas memuat gambaran rincian pelunasan pinjaman di setiap periode menggunakan nilai anuitas yang telah dibulatkan.",
                definitions: [],
                explanations: [],
                lists: [
                    {
                        title: "Aturan Perhitungan pada Tabel",
                        ordered: false,
                        items: [
                            { name: "Pinjaman Awal Periode ke-n", description: "Sama dengan sisa pinjaman akhir periode ke-(n-1) (M_n = S_{n-1})." },
                            { name: "Bunga Periode ke-n", description: "Dihitung dari pinjaman awal periode tersebut dikalikan suku bunga (b_n = M_n · i)." },
                            { name: "Angsuran Periode ke-n", description: "Selisih antara anuitas hasil pembulatan dengan bunga periode tersebut (a_n = A_bulat - b_n), kecuali pada baris terakhir." },
                            { name: "Sisa Pinjaman Akhir Periode ke-n", description: "Selisih antara pinjaman awal dengan angsuran pada periode tersebut (S_n = M_n - a_n)." },
                            {
                                name: "Pada Baris Terakhir (Periode ke-n)",
                                description: "Angsuran terakhir (a_n) = Pinjaman awal periode terakhir (M_n), sehingga sisa pinjaman akhir bernilai 0. Pembayaran anuitas terakhir = Bunga terakhir (b_n) + Angsuran terakhir (a_n)."
                            }
                        ]
                    }
                ],
                tables: [
                    {
                        id: "ch3-template-tabel-anuitas",
                        title: "Struktur Kolom Tabel Rencana Pelunasan Anuitas",
                        headers: ["Periode ke-n", "Pinjaman Awal (M)", "Bunga (b_n)", "Angsuran (a_n)", "Sisa Pinjaman (S_n)"],
                        rows: [
                            ["1", "M_1", "b_1", "a_1", "S_1"],
                            ["2", "M_2", "b_2", "a_2", "S_2"],
                            ["...", "...", "...", "...", "..."]
                        ]
                    }
                ],
                expressions: [
                    { label: "Pinjaman Awal Periode ke-n", latex: "M_n = S_{n-1}" },
                    { label: "Bunga Periode ke-n", latex: "b_n = M_n \\cdot i" },
                    { label: "Angsuran Periode ke-n", latex: "a_n = A_{\\text{bulat}} - b_n" },
                    { label: "Sisa Pinjaman Periode ke-n", latex: "S_n = M_n - a_n" },
                    { label: "Baris Terakhir", latex: "a_n = M_n \\implies S_n = 0, \\quad \\text{Pembayaran terakhir} = b_n + a_n" }
                ],
                examples: [],
                formulaIds: ["annuity-repayment-schedule"],
                studyNotes: [
                    "Pada setiap baris sebelum terakhir: a_n = A_bulat - b_n dan S_n = M_n - a_n.",
                    "Pada baris terakhir: a_n disamakan dengan M_n agar S_n = 0, dan pembayaran terakhir = b_n + a_n."
                ]
            }
        ]
    }
};

// ============================================================================
// 7. PUBLIC LOOKUP & EXECUTION API
// ============================================================================

/**
 * Finds a formula definition by its unique ID.
 * @param {string} id
 * @returns {object|null}
 */
export function findFormula(id) {
    if (typeof id !== "string" || !Object.prototype.hasOwnProperty.call(formulas, id)) {
        return null;
    }
    return formulas[id];
}

/**
 * Lists all formula definitions, optionally filtered by chapterId (e.g., "chapter-1").
 * @param {string} [chapterId]
 * @returns {object[]}
 */
export function listFormulas(chapterId) {
    const all = Object.values(formulas);
    if (!chapterId) return all;
    return all.filter((f) => f.chapterId === chapterId);
}

/**
 * Validates input values for a given formula ID without executing calculation.
 * @param {string} id
 * @param {object} [values]
 * @param {object} [options]
 */
export function validateFormulaInputs(id, values = {}, options = {}) {
    const formula = findFormula(id);
    if (!formula) {
        return {
            ok: false,
            error: {
                code: "FORMULA_NOT_FOUND",
                message: `Rumus dengan ID "${id}" tidak ditemukan.`
            }
        };
    }
    return formula.validate(values, options);
}

/**
 * Executes a formula by its unique ID with validation and dynamic step generation.
 * @param {string} id
 * @param {object} [values]
 * @param {object} [options]
 * @returns {object}
 */
export function calculateFormula(id, values = {}, options = {}) {
    const formula = findFormula(id);
    if (!formula) {
        return makeError(id ?? null, "FORMULA_NOT_FOUND", `Rumus dengan ID "${id}" tidak ditemukan.`);
    }
    return formula.calculate(values, options);
}
