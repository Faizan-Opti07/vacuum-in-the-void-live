// Parser for src/styles/tokens.css, used by the token tests (Req 7.2, 28.8).
// It returns { [themeId]: { [--ff-key]: value } } for every top-level
// `:root[data-theme="<id>"] { ... }` rule. Rules nested in at-rules such as
// `@supports` or `@media` are conditional overrides and are skipped, as are
// other selectors (for example the theme-independent `:root` block).

const THEME_SELECTOR = /^:root\[data-theme=(?:"([^"]+)"|'([^']+)'|([\w-]+))\]$/;

function stripComments(css) {
  let out = '';
  let quote = null;
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < css.length) out += css[++i];
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
    } else if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 1;
      out += ' ';
    } else {
      out += ch;
    }
  }
  return out;
}

// Splits text on `sep` at depth 0, ignoring separators inside quotes or ().
function splitTopLevel(text, sep) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === sep && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

// Yields top-level { prelude, body } rules; body is the text inside the braces.
function topLevelRules(css) {
  const rules = [];
  let depth = 0;
  let quote = null;
  let preludeStart = 0;
  let bodyStart = 0;
  let prelude = '';
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{') {
      if (depth === 0) {
        prelude = css.slice(preludeStart, i).trim();
        bodyStart = i + 1;
      }
      depth++;
    } else if (ch === '}') {
      if (depth === 0) continue; // stray brace
      depth--;
      if (depth === 0) {
        rules.push({ prelude, body: css.slice(bodyStart, i) });
        preludeStart = i + 1;
      }
    } else if (ch === ';' && depth === 0) {
      preludeStart = i + 1; // statement at-rule such as @import
    }
  }
  return rules;
}

function themeIdsOf(prelude) {
  return splitTopLevel(prelude, ',')
    .map((sel) => THEME_SELECTOR.exec(sel.trim().replace(/\s+/g, ' ')))
    .filter(Boolean)
    .map((m) => m[1] ?? m[2] ?? m[3]);
}

function parseDeclarations(body) {
  const decls = {};
  for (const decl of splitTopLevel(body, ';')) {
    const colon = decl.indexOf(':');
    if (colon === -1) continue;
    const key = decl.slice(0, colon).trim();
    if (!key.startsWith('--')) continue;
    decls[key] = decl.slice(colon + 1).trim().replace(/\s+/g, ' ');
  }
  return decls;
}

/**
 * Parse tokens.css text into { [themeId]: { [key]: value } }.
 * Keys keep their `--ff-` prefix; values are trimmed with whitespace collapsed.
 * Repeated blocks for the same Theme are merged, later declarations winning.
 */
export function parseTokensCss(cssText) {
  const themes = {};
  for (const { prelude, body } of topLevelRules(stripComments(String(cssText ?? '')))) {
    if (prelude.startsWith('@')) continue;
    const ids = themeIdsOf(prelude);
    if (ids.length === 0) continue;
    const decls = parseDeclarations(body);
    for (const id of ids) themes[id] = { ...themes[id], ...decls };
  }
  return themes;
}
