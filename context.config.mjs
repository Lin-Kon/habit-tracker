// By default, outputs go into ./.context-out. When you set AI_CONTEXT_DIR to a synced Google Drive folder, 
// the generated files write straight there without syncing your whole project folder.

import path from 'node:path';
import process from 'node:process';

try {
    process.loadEnvFile();
} catch (err) {
    if (err.code !== 'ENOENT') { throw err };
}

const SYNC_DIR = process.env.AI_CONTEXT_DIR || './.context-out';

const compactTarget = (filename) => [
    {
        formatter: 'compact',
        outFile: path.join(SYNC_DIR, filename),
    },
];

export default {
    debounceMs: 400,
    ignoreDirs: [
        'node_modules',
        '.git',
        'dist',
        'build',
        'coverage',
        '.context-out',
        // 'vendor',
    ],
    extensions: ['.js', '.mjs', '.cjs'],
    langMap: {
        '.yml': 'yml',
        '.yaml': 'yaml',
        '.webmanifest': 'json',
    },
    bundles: [
        {
            name: 'root',
            include: [
                '.npmrc',
                'eslint.config.js',
                'index.html',
                'manifest.webmanifest',
                'package.json',
                'playwright.config.js',
                'readme.md',
                'sw.js',
            ],
            extensions: [
                '.npmrc',
                '.js',
                '.html',
                '.webmanifest',
                '.json',
                '.md',
            ],
            targets: compactTarget('root-context.txt'),
        },
        {
            name: 'docs',
            include: ['docs'],
            // exclude: ['docs/roadmap'],
            extensions: ['.md'],
            targets: compactTarget('docs-context.txt'),
        },
        {
            name: 'roadmap',
            include: ['docs/roadmap'],
            extensions: ['.yml', '.yaml', '.md'],
            targets: compactTarget('roadmap-context.txt'),
        },
        {
            name: 'app',
            include: ['js'],
            extensions: ['.js'],
            targets: compactTarget('app-context.txt'),
        },
        {
            name: 'styles',
            include: ['styles'],
            extensions: ['.css'],
            targets: compactTarget('styles-context.txt'),
        },
        {
            name: 'worker',
            include: ['worker'],
            extensions: ['.js', '.mjs'],
            targets: compactTarget('worker-context.txt'),
        },
        {
            name: 'tools',
            include: ['tools', 'context.config.mjs'],
            extensions: ['.mjs', '.js'],
            targets: compactTarget('tools-context.txt'),
        },
        {
            name: 'tests',
            include: ['tests'],
            exclude: ['tests/e2e'],
            extensions: ['.js', '.mjs'],
            targets: compactTarget('tests-context.txt'),
        },
        {
            name: 'e2e',
            include: ['tests/e2e'],
            extensions: ['.js', '.mjs'],
            targets: compactTarget('e2e-context.txt'),
        },
        {
            name: 'vendor',
            include: ['vendor/@lin-kon'],
            // exclude: ['vendor/third-party-folder'],
            extensions: ['.js', '.mjs', '.css'],
            targets: compactTarget('vendor-context.txt'),
        },
    ],
};
