// This script scans your files once per build, filters by bundle config, checks a SHA-256 hash 
// so unchanged output files are skipped, and supports --watch and --bundle=<name>.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { formatters } from './formatters.mjs';

const DEFAULT_LANG_MAP = {
    '.js': 'js',
    '.mjs': 'js',
    '.cjs': 'js',
    '.ts': 'ts',
    '.css': 'css',
    '.html': 'html',
    '.json': 'json',
    '.md': 'md',
};

const lastHashes = new Map();

function normalize(p) {
    return p.replaceAll('\\', '/');
}

function matchesPrefix(relPath, prefixes) {
    if (!prefixes?.length) { return true };
    return prefixes.some((prefix) => {
        const clean = normalize(prefix).replace(/\/+$/, '');
        return relPath === clean || relPath.startsWith(`${clean}/`);
    });
}

function walkFiles(rootDir, ignoreDirs, currentDir = rootDir, out = []) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
        if (ignoreDirs.has(entry.name)) { continue };
        const fullPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
            walkFiles(rootDir, ignoreDirs, fullPath, out);
        } else if (entry.isFile()) {
            out.push(fullPath);
        }
    }
    return out;
}

function writeIfChanged(outFile, content) {
    const hash = crypto.createHash('sha256').update(content).digest('hex');
    if (lastHashes.get(outFile) === hash) { return false };

    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, content, 'utf8');
    lastHashes.set(outFile, hash);
    return true;
}

function runBundle(rootDir, config, bundle) {
    const ignoreDirs = new Set(config.ignoreDirs ?? []);
    const extensions = new Set(bundle.extensions ?? config.extensions ?? ['.js']);
    const langMap = { ...DEFAULT_LANG_MAP, ...(config.langMap ?? {}) };
    const outputPaths = new Set(
        bundle.targets.map((t) => path.resolve(rootDir, t.outFile))
    );

    const files = walkFiles(rootDir, ignoreDirs)
        .filter((fullPath) => !outputPaths.has(fullPath))
        .map((fullPath) => ({
            fullPath,
            relPath: normalize(path.relative(rootDir, fullPath)),
            ext: path.extname(fullPath).toLowerCase(),
        }))
        .filter(({ relPath, ext }) => {
            const baseName = path.posix.basename(relPath);
            if (!extensions.has(ext) && !extensions.has(baseName)) { return false };
            if (!matchesPrefix(relPath, bundle.include)) { return false };
            if (bundle.exclude?.length && matchesPrefix(relPath, bundle.exclude)) {
                return false;
            }
            return true;
        })
        .sort((a, b) => a.relPath.localeCompare(b.relPath))
        .map(({ fullPath, relPath, ext }) => ({
            relPath,
            lang: langMap[ext] ?? ext.slice(1),
            content: fs.readFileSync(fullPath, 'utf8').trimEnd(),
        }));

    for (const target of bundle.targets) {
        const formatFn =
            typeof target.formatter === 'function'
                ? target.formatter
                : formatters[target.formatter];

        if (!formatFn) {
            throw new Error(`Unknown formatter: ${String(target.formatter)}`);
        }

        const outFile = path.resolve(rootDir, target.outFile);
        const rendered = formatFn({
            bundleName: bundle.name,
            files,
        });

        if (writeIfChanged(outFile, rendered)) {
            console.log(`[${bundle.name}] -> ${outFile} (${files.length} files)`);
        }
    }
}

async function main() {
    const args = process.argv.slice(2);
    const watchMode = args.includes('--watch');
    const onlyArg = args.find((a) => a.startsWith('--bundle='));
    const selectedName = onlyArg ? onlyArg.split('=')[1] : null;
    const configArg = args.find((a) => !a.startsWith('--')) ?? 'context.config.mjs';

    const rootDir = process.cwd();
    const configPath = path.resolve(rootDir, configArg);
    const { default: config } = await import(pathToFileURL(configPath).href);

    const bundles = selectedName
        ? config.bundles.filter((b) => b.name === selectedName)
        : config.bundles;

    if (!bundles.length) {
        throw new Error(`No matching bundles found in ${configArg}`);
    }

    const buildAll = () => {
        for (const bundle of bundles) {
            runBundle(rootDir, config, bundle);
        }
    };

    buildAll();

    if (watchMode) {
        const ignoreDirs = new Set(config.ignoreDirs ?? []);
        let timer = null;
        fs.watch(rootDir, { recursive: true }, (_event, filename) => {
            if (!filename) { return };
            const parts = normalize(filename).split('/');
            if (parts.some((part) => ignoreDirs.has(part))) { return };

            clearTimeout(timer);
            timer = setTimeout(buildAll, config.debounceMs ?? 400);
        });
        console.log('Watching for changes...');
    }
}

main();
