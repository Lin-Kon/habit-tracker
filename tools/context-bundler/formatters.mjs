// This file holds all output formats (compact, markdown, xml, and jsonl). 
// The compact formatter strips comments, blank lines, and leading indentation, 
// shortens repeated directory paths with $0, $1 aliases, and omits timestamps 
// so unchanged code never triggers a rewrite.

function fenceFor(content) {
    const matches = content.match(/`{3,}/g);
    const length = matches ? Math.max(...matches.map((m) => m.length)) + 1 : 3;
    return '`'.repeat(length);
}

function escapeXmlAttr(value) {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('"', '&quot;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;');
}

function stripCommentsSafely(code) {
    let out = '';
    let i = 0;
    let state = 'code'; // code | single | double | template | lineComment | blockComment

    while (i < code.length) {
        const ch = code[i];
        const next = code[i + 1];

        if (state === 'code') {
            if (ch === "'") {
                state = 'single';
                out += ch;
            } else if (ch === '"') {
                state = 'double';
                out += ch;
            } else if (ch === '`') {
                state = 'template';
                out += ch;
            } else if (ch === '/' && next === '/') {
                state = 'lineComment';
                i += 2;
                continue;
            } else if (ch === '/' && next === '*') {
                state = 'blockComment';
                i += 2;
                continue;
            } else {
                out += ch;
            }
        } else if (state === 'single' || state === 'double' || state === 'template') {
            out += ch;
            if (ch === '\\' && i + 1 < code.length) {
                out += next;
                i += 2;
                continue;
            }
            if (
                (state === 'single' && ch === "'") ||
                (state === 'double' && ch === '"') ||
                (state === 'template' && ch === '`')
            ) {
                state = 'code';
            }
        } else if (state === 'lineComment') {
            if (ch === '\n') {
                state = 'code';
                out += '\n';
            }
        } else if (state === 'blockComment') {
            if (ch === '*' && next === '/') {
                state = 'code';
                i += 2;
                continue;
            }
            if (ch === '\n') {out += '\n'};
        }

        i += 1;
    }

    return out;
}

function compactCode(code, lang) {
  if (lang === 'yml' || lang === 'yaml') {
    return code
      .split(/\r?\n/)
      .filter((line) => {
        const trimmed = line.trim();
        return trimmed.length > 0 && !trimmed.startsWith('#');
      })
      .map((line) => line.trimEnd())
      .join('\n');
  }

  const commentAware = new Set(['js', 'ts', 'css']);
  const cleaned = commentAware.has(lang) ? stripCommentsSafely(code) : code;

  return cleaned
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');
}

function buildDirLegend(files) {
    const counts = new Map();
    for (const file of files) {
        const slash = file.relPath.lastIndexOf('/');
        if (slash === -1) { continue };
        const dir = file.relPath.slice(0, slash);
        counts.set(dir, (counts.get(dir) ?? 0) + 1);
    }

    const dirToAlias = new Map();
    const legendLines = [];
    let idx = 0;

    for (const [dir, count] of counts.entries()) {
        if (count < 2) { continue };
        const alias = `$${idx++}`;
        dirToAlias.set(dir, alias);
        legendLines.push(`${alias}=${dir}`);
    }

    const shortenPath = (relPath) => {
        const slash = relPath.lastIndexOf('/');
        if (slash === -1) { return relPath };
        const dir = relPath.slice(0, slash);
        const alias = dirToAlias.get(dir);
        return alias ? `${alias}/${relPath.slice(slash + 1)}` : relPath;
    };

    return { legendLines, shortenPath };
}

export const formatters = {
    compact({ files }) {
        const { legendLines, shortenPath } = buildDirLegend(files);
        const lines = [];

        if (legendLines.length) {
            lines.push(...legendLines);
        }

        for (const file of files) {
            lines.push(`@${shortenPath(file.relPath)}`);
            lines.push(compactCode(file.content, file.lang));
        }

        return `${lines.join('\n')}\n`;
    },

    markdown({ bundleName, files }) {
        const lines = [`# ${bundleName}`, ''];

        for (const file of files) {
            const fence = fenceFor(file.content);
            lines.push(
                `## \`${file.relPath}\``,
                '',
                `${fence}${file.lang}`,
                file.content,
                fence,
                ''
            );
        }

        return lines.join('\n');
    },

    xml({ bundleName, files }) {
        const lines = [
            `<bundle name="${escapeXmlAttr(bundleName)}" count="${files.length}">`,
        ];

        for (const file of files) {
            lines.push(
                `  <file path="${escapeXmlAttr(file.relPath)}" lang="${escapeXmlAttr(file.lang)}"><![CDATA[`,
                file.content.replaceAll(']]>', ']]]]><![CDATA[>'),
                '  ]]></file>'
            );
        }

        lines.push('</bundle>', '');
        return lines.join('\n');
    },

    jsonl({ bundleName, files }) {
        return (
            files
                .map((file) =>
                    JSON.stringify({
                        bundle: bundleName,
                        path: file.relPath,
                        lang: file.lang,
                        content: file.content,
                    })
                )
                .join('\n') + '\n'
        );
    },
};
