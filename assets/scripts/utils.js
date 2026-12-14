/**
 * Shared DOM, formatting, and math-rendering hook utilities.
 * Uses DOM creation and `textContent` instead of `innerHTML` for safety.
 */

let customMathRenderer = null;

/**
 * Creates a DOM element safely using `textContent` and explicit attributes.
 * @param {string} tag
 * @param {object} [options]
 * @returns {HTMLElement}
 */
export function createElement(tag, options = {}) {
    const el = document.createElement(tag);
    const { text, className, attrs, dataset, children, events } = options;

    if (className) {
        el.className = className;
    }
    if (text !== undefined && text !== null) {
        el.textContent = String(text);
    }
    if (attrs && typeof attrs === "object") {
        for (const [key, value] of Object.entries(attrs)) {
            if (value === undefined || value === null || value === false) continue;
            if (value === true) {
                el.setAttribute(key, "");
            } else {
                el.setAttribute(key, String(value));
            }
        }
    }
    if (dataset && typeof dataset === "object") {
        for (const [key, value] of Object.entries(dataset)) {
            if (value !== undefined && value !== null) {
                el.dataset[key] = String(value);
            }
        }
    }
    if (events && typeof events === "object") {
        for (const [eventName, handler] of Object.entries(events)) {
            if (typeof handler === "function") {
                el.addEventListener(eventName, handler);
            }
        }
    }
    if (Array.isArray(children)) {
        for (const child of children) {
            if (child === undefined || child === null || child === false) continue;
            if (typeof child === "string" || typeof child === "number") {
                el.appendChild(document.createTextNode(String(child)));
            } else {
                el.appendChild(child);
            }
        }
    }
    return el;
}

/**
 * Safely clears all child nodes from a container element.
 * @param {HTMLElement} container
 */
export function clearElement(container) {
    if (typeof container.replaceChildren === "function") {
        container.replaceChildren();
    } else {
        while (container.firstChild) {
            container.removeChild(container.firstChild);
        }
    }
}

/**
 * Registers the authoritative mathematical typesetting adapter.
 * @param {(element: HTMLElement, latex: string, display: boolean) => void} rendererFn
 */
export function registerMathRenderer(rendererFn) {
    customMathRenderer = typeof rendererFn === "function" ? rendererFn : null;
}

/**
 * Renders a LaTeX mathematical expression into a semantic DOM node.
 * Preserves the original LaTeX notation in `data-latex` and `textContent`
 * until KaTeX is attached.
 * @param {string} latex
 * @param {{ display?: boolean, label?: string }} [options]
 * @returns {HTMLElement}
 */
export function renderMathExpression(latex, options = {}) {
    const { display = false, label = null } = options;
    const tag = display ? "div" : "span";
    const mathNode = createElement(tag, {
        className: display ? "math-expression math-display" : "math-expression math-inline",
        dataset: {
            latex,
            display: display ? "block" : "inline"
        },
        text: display ? `\\[${latex}\\]` : `\\(${latex}\\)`
    });

    if (!label) {
        return mathNode;
    }

    return createElement(display ? "figure" : "span", {
        className: "math-container",
        children: [
            createElement(display ? "figcaption" : "strong", { text: `${label}: ` }),
            mathNode
        ]
    });
}

/**
 * Integration hook called after page rendering so KaTeX renders `.math-expression` nodes.
 * @param {HTMLElement} rootElement
 */
export function typesetMath(rootElement) {
    if (!rootElement || typeof rootElement.querySelectorAll !== "function") return;

    const nodes = rootElement.querySelectorAll(".math-expression:not([data-katex-rendered])");
    if (customMathRenderer) {
        for (const node of nodes) {
            const latex = node.dataset.latex || "";
            try {
                customMathRenderer(node, latex, node.dataset.display === "block");
                node.dataset.katexRendered = "true";
                const errorNode = node.querySelector(".katex-error");
                if (errorNode) {
                    node.dataset.katexError = "true";
                    node.setAttribute("title", `LaTeX tidak dapat dirender: ${latex}`);
                }
            } catch (error) {
                node.dataset.katexError = "true";
                node.setAttribute("title", `LaTeX tidak dapat dirender: ${latex}`);
                if (!node.textContent?.trim()) node.textContent = latex;
                console.warn("KaTeX gagal merender ekspresi:", latex, error);
            }
        }
        return;
    }

    if (typeof globalThis.katex?.render === "function") {
        for (const node of nodes) {
            const latex = node.dataset.latex || "";
            const displayMode = node.dataset.display === "block";
            try {
                globalThis.katex.render(latex, node, {
                    displayMode,
                    throwOnError: false,
                    trust: false,
                    strict: "warn",
                    output: "htmlAndMathml",
                    maxExpand: 1000,
                    maxSize: 50
                });
                node.dataset.katexRendered = "true";
                const errorNode = node.querySelector(".katex-error");
                if (errorNode) {
                    node.dataset.katexError = "true";
                    node.setAttribute("title", `LaTeX tidak dapat dirender: ${latex}`);
                }
            } catch (error) {
                node.dataset.katexError = "true";
                node.setAttribute("title", `LaTeX tidak dapat dirender: ${latex}`);
                if (!node.textContent?.trim()) node.textContent = latex;
                console.warn("KaTeX gagal merender ekspresi:", latex, error);
            }
        }
    }
}

/**
 * Formats primitive numbers or booleans cleanly for Indonesian educational display.
 * @param {*} value
 * @returns {string}
 */
export function formatDisplayValue(value) {
    if (value === null || value === undefined) return "-";
    if (typeof value === "boolean") return value ? "Benar (B)" : "Salah (S)";
    if (typeof value === "number") {
        if (!Number.isFinite(value)) return String(value);
        return value.toLocaleString("id-ID", {
            minimumFractionDigits: 0,
            maximumFractionDigits: 6
        });
    }
    return String(value);
}
