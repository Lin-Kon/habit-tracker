/* dates.js: the one date helper that other modules need without importing the rules. */
export const ds = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
