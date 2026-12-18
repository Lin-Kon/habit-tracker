import { state, ui } from "./state.js";
import { act, catOf, inWin, isDone, isDue, isWeekly, kids, logged, skipped } from "./habits.js";
import { TODAY } from "./time-math.js";

/* calendar-logic.js: what the calendar shows. Decisions only: which habits a scope covers, how they group under
   categories and groups, and the state of each day's cell. No HTML here, so the rules can be tested by setting a state.
   view-calendar.js draws the result. */

export function calInfo() {
    const A = act();
    if (ui.calScope.startsWith("c:")) {
        const c = state.cats.find(x => x.id === ui.calScope.slice(2));
        if (c)
            {return { L: A.filter(x => x.cat === c.id && x.type !== "group"), c };}
    }
    const x = A.find(y => y.id === ui.calScope);
    if (x && x.type === "group")
        {return { L: kids(x), g: x };}
    if (x)
        {return { L: [x], one: x };}
    ui.calScope = "all";
    return { L: A.filter(y => y.type !== "group") };
}
/* Category > group > habit structure used by the week grid and the day detail. */
export function calRows(S, keep) {
    const A = act(), leaf = S.L.filter(keep);
    if (S.one)
        {return leaf.length ? [{ c: catOf(S.one.cat), items: [{ g: null, list: leaf }] }] : [];}
    const cs = S.g ? [catOf(S.g.cat)] : S.c ? [S.c] : state.cats, out = [];
    cs.forEach(c => {
        const items = [];
        A.filter(x => x.cat === c.id && !x.parent).forEach(x => {
            if (x.type === "group") {
                const K = kids(x).filter(k => leaf.includes(k));
                if (K.length && (!S.g || S.g === x))
                    {items.push({ g: x, list: K });}
            }
            else if (leaf.includes(x) && !S.g)
                {items.push({ g: null, list: [x] });}
        });
        if (items.length)
            {out.push({ c, items });}
    });
    return out;
}
/* The state of one habit on one day: whether it is outside its window, skipped, done, partly done, in the future, or off. */
export function cellState(h, d) {
    if (!inWin(h, d))
        {return { na: true };}
    const sk = skipped(h, d), done = isDone(h, d), part = !done && logged(h, d);
    return {
        na: false,
        skip: sk,
        ok: done,
        part,
        fut: d > TODAY(),
        off: sk || (!logged(h, d) && !isWeekly(h) && !isDue(h, d)),
    };
}
