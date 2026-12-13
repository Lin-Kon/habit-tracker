// Synchronizes vendored browser dependencies from node_modules/<dep>/src into vendor/<dep>/.
// Preserves unrelated files in vendor/ and records provenance in vendor/vendor-manifest.json.
// Usage: node tools/sync-vendor.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function collectFiles(dir, base = dir) {
    if (!fs.existsSync(dir)) {return [];}
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            results.push(...collectFiles(full, base));
        } else if (/\.(js|css)$/.test(entry.name)) {
            results.push(path.relative(base, full).replace(/\\/g, "/"));
        }
    }
    return results.sort();
}

export function syncVendor({ rootDir = DEFAULT_ROOT } = {}) {
    const pkgPath = path.join(rootDir, "package.json");
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const deps = Object.keys(pkg.dependencies || {});

    const lockPath = path.join(rootDir, "package-lock.json");
    const lock = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, "utf8")) : null;

    const vendorRoot = path.join(rootDir, "vendor");
    const manifestPath = path.join(vendorRoot, "vendor-manifest.json");
    const prevManifest = fs.existsSync(manifestPath)
        ? JSON.parse(fs.readFileSync(manifestPath, "utf8"))
        : { packages: {} };

    const nextManifest = { packages: { ...(prevManifest.packages || {}) } };

    for (const dep of deps) {
        const depNodeDir = path.join(rootDir, "node_modules", dep);
        const depPkgPath = path.join(depNodeDir, "package.json");
        if (!fs.existsSync(depPkgPath)) {
            throw new Error(`Dependency "${dep}" is not installed in node_modules. Run npm install first.`);
        }
        const depPkg = JSON.parse(fs.readFileSync(depPkgPath, "utf8"));
        const srcDir = path.join(depNodeDir, "src");
        if (!fs.existsSync(srcDir)) {
            throw new Error(`Expected source directory not found: ${srcDir}`);
        }

        const files = collectFiles(srcDir);
        const targetDir = path.join(vendorRoot, dep);
        fs.mkdirSync(targetDir, { recursive: true });

        // Remove only files previously synced for this package that no longer exist in src.
        const prevFiles = prevManifest.packages?.[dep]?.files || [];
        for (const oldFile of prevFiles) {
            if (!files.includes(oldFile)) {
                const oldPath = path.join(targetDir, oldFile);
                if (fs.existsSync(oldPath)) {fs.unlinkSync(oldPath);}
            }
        }

        for (const rel of files) {
            const dest = path.join(targetDir, rel);
            fs.mkdirSync(path.dirname(dest), { recursive: true });
            fs.copyFileSync(path.join(srcDir, rel), dest);
        }

        const lockEntry = lock?.packages?.[`node_modules/${dep}`] || {};
        nextManifest.packages[dep] = {
            version: depPkg.version || lockEntry.version || "unknown",
            resolved: lockEntry.resolved || null,
            files
        };
    }

    fs.mkdirSync(vendorRoot, { recursive: true });
    fs.writeFileSync(manifestPath, JSON.stringify(nextManifest, null, 2) + "\n");
    return nextManifest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const manifest = syncVendor();
    for (const [dep, info] of Object.entries(manifest.packages)) {
        console.log(`Synced ${dep}@${info.version} (${info.files.length} files)`);
    }
}
