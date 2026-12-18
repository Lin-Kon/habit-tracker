const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* template.js: html`...` escapes every value it is given, so text can never become markup by accident. Markup that was already built is passed through raw(). Arrays are joined; null, undefined and false draw nothing. No page needed, so it can be tested directly. */
/* ---- templates. html`...` escapes every value it is given, so text can never become markup by accident.
   Markup that was already built is passed through raw(). Arrays are joined; null, undefined and false draw nothing. */
/* A template result: already escaped markup. Nested inside another template it is inserted as it is. */
export class SafeHtml {
    constructor(markup) { this.markup = markup }
    toString() { return this.markup }
}
export function raw(markup) { return new SafeHtml(String(markup)) }
export function escapeForHtml(v) {
    if (v === null || v === undefined || v === false) {return "";}
    if (Array.isArray(v)) {return v.map(escapeForHtml).join("");}
    if (v instanceof SafeHtml) {return v.markup;}
    return esc(v);
}
export function html(strings, ...values) {
    return new SafeHtml(strings.reduce((out, s, i) => out + s + (i < values.length ? escapeForHtml(values[i]) : ""), ""));
}
/* For a function that takes markup built elsewhere as a string, or a template result, or an array of them: a string is taken as markup, anything else is left to the template (which escapes plain text inside arrays). */
export const markup = v => typeof v === "string" ? raw(v) : v;
