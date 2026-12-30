import js from "@eslint/js";
import globals from "globals";

export default [
    {
        ignores: ["node_modules/**", "vendor/**", "_site/**", "test-results/**", "tools/sw.template.js"],
    },
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: {
                ...globals.browser,
            },
        },
        rules: {
            curly: "error",
            eqeqeq: ["error", "always", { null: "ignore" }],
            "max-depth": ["warn", 5],
            "no-empty": ["error", { allowEmptyCatch: true }],
            "no-unused-vars": ["warn", { argsIgnorePattern: "^_", caughtErrors: "none" }],
            "no-var": "error",
            "prefer-const": "warn",
        },
    },
    {
        files: ["sw.js", "worker/**/*.js"],
        languageOptions: {
            globals: {
                ...globals.serviceworker,
            },
        },
    },
    {
        files: ["tools/**/*.mjs", "tests/**/*.js", "playwright.config.js"],
        languageOptions: {
            globals: {
                ...globals.node,
            },
        },
    },
];
