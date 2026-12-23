// Verifies every domain and Life OS state slice is accounted for in SAMPLE_BUILDERS
// or explicitly listed in SAMPLE_OMITTED_SLICES.
import { DOMAIN_SLICES, LIFE_OS_SLICES } from "../js/domain/state.js";
import { SAMPLE_BUILDERS, SAMPLE_OMITTED_SLICES } from "../js/domain/sample.js";

const allSlices = [...DOMAIN_SLICES, ...LIFE_OS_SLICES];
const builderKeys = Object.keys(SAMPLE_BUILDERS);
const errors = [];

for (const key of allSlices) {
    const inBuilders = Object.hasOwn(SAMPLE_BUILDERS, key);
    const inOmitted = SAMPLE_OMITTED_SLICES.has(key);
    if (!inBuilders && !inOmitted) {
        errors.push(`Uncovered slice "${key}": add it to SAMPLE_BUILDERS or SAMPLE_OMITTED_SLICES in js/domain/sample.js.`);
    } else if (inBuilders && inOmitted) {
        errors.push(`Slice "${key}" appears in both SAMPLE_BUILDERS and SAMPLE_OMITTED_SLICES.`);
    }
}

const known = new Set([...allSlices, "habits"]);
for (const key of builderKeys) {
    if (!known.has(key)) {
        errors.push(`Unknown SAMPLE_BUILDERS key "${key}" (not in habits, DOMAIN_SLICES, or LIFE_OS_SLICES).`);
    }
}

if (errors.length) {
    console.error("Sample slice coverage failed:\n" + errors.map(e => `  - ${e}`).join("\n"));
    process.exit(1);
}

console.log(`Sample slice coverage ok (${builderKeys.length} seeded, ${SAMPLE_OMITTED_SLICES.size} omitted, ${allSlices.length} tracked slices).`);
