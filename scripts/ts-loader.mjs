import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';

const SHIM_URL = new URL('./orca-testing-shim.mjs', import.meta.url).href;

/**
 * Rewrites TypeScript constructor parameter properties (e.g. `constructor(public tagName: string)`)
 * into standard class fields + assignments so `stripTypeScriptTypes(..., { mode: 'strip' })` can
 * execute `.ts` test files cleanly under Node.js 22+.
 */
function rewriteParameterProperties(source) {
  return source.replace(
    /constructor\s*\(\s*(public|private|protected|readonly)\s+([A-Za-z_$][\w$]*)\s*:\s*([^)]+)\)\s*\{(\s*super\([^)]*\)\s*;?)?/g,
    (_full, _mod, name, typeAnnotation, superCall) => {
      const superPart = superCall ? `\n${superCall}` : '';
      return `${name}: ${typeAnnotation};\n    constructor(${name}: ${typeAnnotation}) {${superPart}\n      this.${name} = ${name};`;
    }
  );
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'orca/testing') {
    return { shortCircuit: true, url: SHIM_URL };
  }
  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (url.startsWith('file://') && (url.endsWith('.ts') || url.endsWith('.tsx'))) {
    const filePath = fileURLToPath(url);
    const raw = fs.readFileSync(filePath, 'utf8');
    const prepped = rewriteParameterProperties(raw);
    const stripped = stripTypeScriptTypes(prepped, { mode: 'strip', sourceUrl: url });
    return {
      shortCircuit: true,
      format: 'module',
      source: stripped,
    };
  }
  return nextLoad(url, context);
}
