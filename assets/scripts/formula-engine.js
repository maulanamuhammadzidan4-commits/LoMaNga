/**
 * Formula Engine Integration Layer.
 * Connects the Formula Explorer UI with the formula registry and calculation engine in `../material/material.js`.
 * Never hardcodes individual formula calculation logic or uses `eval()`.
 */

import {
    formulas,
    findFormula,
    listFormulas,
    validateFormulaInputs,
    calculateFormula
} from "../material/material.js";
import { getChapters } from "./material-engine.js";

/**
 * Returns all interactive formulas from the database.
 * @returns {object[]}
 */
export function getAllFormulas() {
    return listFormulas();
}

/**
 * Returns formulas grouped by chapter metadata from `material.js`.
 * @returns {Array<{ chapter: object, formulas: object[] }>}
 */
export function getFormulasGroupedByChapter() {
    const chapters = getChapters();
    const groups = chapters.map((chapter) => ({
        chapter,
        formulas: listFormulas(chapter.id)
    }));

    // Include any formula whose chapterId does not match a chapter entry, just in case
    const knownChapterIds = new Set(chapters.map((ch) => ch.id));
    const uncategorized = Object.values(formulas).filter((f) => !knownChapterIds.has(f.chapterId));
    if (uncategorized.length > 0) {
        groups.push({
            chapter: { id: "other", chapterNumber: 99, title: "Lainnya" },
            formulas: uncategorized
        });
    }

    return groups;
}

/**
 * Retrieves a formula definition by ID.
 * @param {string} formulaId
 * @returns {object|null}
 */
export function getFormulaDefinition(formulaId) {
    return findFormula(formulaId);
}

/**
 * Returns variables that require user input for the given formula definition.
 * @param {object} formula
 * @returns {object[]}
 */
export function getFormulaInputVariables(formula) {
    if (!formula || !Array.isArray(formula.variables)) return [];
    return formula.variables.filter((variable) => variable.input === true);
}

/**
 * Returns derived output variables for the given formula definition.
 * @param {object} formula
 * @returns {object[]}
 */
export function getFormulaDerivedVariables(formula) {
    if (!formula || !Array.isArray(formula.variables)) return [];
    return formula.variables.filter((variable) => variable.derived === true);
}

/**
 * Validates raw user inputs against a formula's validation rules.
 * @param {string} formulaId
 * @param {Record<string, *>} values
 * @param {object} [options]
 */
export function validateFormula(formulaId, values, options = {}) {
    return validateFormulaInputs(formulaId, values, options);
}

/**
 * Executes a formula by ID through the database's calculation engine.
 * @param {string} formulaId
 * @param {Record<string, *>} values
 * @param {object} [options]
 */
export function executeFormula(formulaId, values, options = {}) {
    return calculateFormula(formulaId, values, options);
}
