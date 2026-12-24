import { styleText } from "node:util";
import { extractFailedTests, isTapOutput } from "./tap-failures.mjs";

const useColor = process.stdout.isTTY && !("NO_COLOR" in process.env);

export const paint = (format, text) => (useColor ? styleText(format, text) : text);

export function formatDuration(seconds) {
    const value = Number(seconds);
    return value >= 60 ? `${(value / 60).toFixed(1)}m` : `${value.toFixed(1)}s`;
}

function printFailureOutput(res) {
    if (res.error) {
        console.error(res.error.message);
    }
    const rawStdout = res.stdout?.trim();
    if (rawStdout) {
        const filtered = isTapOutput(rawStdout)
            ? extractFailedTests(rawStdout, paint)
            : rawStdout;
        if (filtered) {
            console.error(filtered);
        }
    }
    if (res.stderr?.trim()) {
        console.error(res.stderr.trim());
    }
}

export function reportStepResult({ index, total, label, seconds, res, verbose }) {
    const numWidth = String(total).length;
    const num = paint("dim", String(index).padStart(numWidth, " "));
    const time = paint("dim", `(${formatDuration(seconds)})`);
    const passed = res.status === 0;
    const icon = passed ? paint("green", "✓") : paint("red", "✘");

    console.log(`  ${icon}  ${num} ${label} ${time}`);

    if (!passed) {
        printFailureOutput(res);
        return false;
    }

    if (res.stderr?.trim()) {
        console.warn(res.stderr.trim());
    }
    if (verbose && res.stdout?.trim()) {
        console.log(res.stdout.trim());
    }
    return true;
}

export function reportSummary({ passed, failed, started }) {
    const elapsedSeconds = (performance.now() - started) / 1000;
    const duration = paint("dim", `(${formatDuration(elapsedSeconds)})`);

    console.log("");
    if (failed > 0) {
        console.log(`  ${paint("red", `${failed} failed`)}`);
    }
    console.log(`  ${paint("green", `${passed} passed`)} ${duration}`);

    if (failed > 0) {
        process.exitCode = 1;
    }
}
