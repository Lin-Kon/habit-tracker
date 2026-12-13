// Pins "now" to 16 Nov 2026, 10:00, so date rules give the same answer on every run.
// Imported first by helpers.js, before any app module reads the date.
const FIXED = new Date(2026, 10, 16, 10, 0, 0).getTime();
const RealDate = Date;

globalThis.Date = class extends RealDate {
    constructor(...args) {
        if (args.length) {super(...args);}
        else {super(FIXED);}
    }
    static now() { return FIXED; }
};
