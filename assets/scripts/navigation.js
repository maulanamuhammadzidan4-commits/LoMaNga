/**
 * Primary navigation bar module.
 */

import { clearElement, createElement } from "./utils.js";
import { buildHash } from "./router.js";

export const NAV_ITEMS = [
    { id: "home", label: "Beranda", hash: buildHash("home") },
    { id: "material", label: "Materi", hash: buildHash("material") },
    { id: "formula", label: "Formula Explorer", hash: buildHash("formula") },
    { id: "summary", label: "Ringkasan", hash: buildHash("summary") }
];

/**
 * Renders the primary application navigation inside `container`
 * and marks the active section using `aria-current="page"`.
 *
 * @param {HTMLElement} container
 * @param {{ page: string }} currentRoute
 */
export function renderNavigation(container, currentRoute) {
    clearElement(container);

    const list = createElement("ul", {
        children: NAV_ITEMS.map((item) => {
            const isActive = currentRoute?.page === item.id;
            const link = createElement("a", {
                text: item.label,
                attrs: {
                    href: item.hash,
                    "aria-current": isActive ? "page" : null
                }
            });
            return createElement("li", {
                children: [link]
            });
        })
    });

    container.appendChild(list);
}
