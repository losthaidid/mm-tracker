/* Loaded only by English Coach. The engine and its data are served by this site. */
import init, { LtEngine } from './vendor/lingotweaker/0.2.8/lt_wasm.mjs';

const assets = new URL('./vendor/lingotweaker/0.2.8/', import.meta.url);
// Keep valid British usage, draft spacing and the site's existing style rules.
const skippedRules = new Set([
  'ADVERB_WORD_ORDER',
  'ADVISE_VBG',
  'AGREEMENT_QUESTION',
  'COMMA_COMPOUND_SENTENCE',
  'CONSECUTIVE_SPACES',
  'DEPEND_ON',
  'WE_RB_ARE_VB',
  'WHETHER',
  'WHITESPACE_RULE',
]);
let engine;

async function load(name) {
  const response = await fetch(new URL(name, assets));
  if (!response.ok) throw new Error('Could not load proofreading assets.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const inflated = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(inflated).arrayBuffer());
}

async function start() {
  const [module_or_path, pack] = await Promise.all([
    load('lt_wasm_bg.wasm.gz'),
    load('en-GB.pack.gz'),
  ]);
  await init({ module_or_path });
  const options = JSON.stringify({ variant: 'en-GB', today: new Date().toISOString() });
  return new LtEngine('en-GB', pack, options);
}

// The engine reports UTF-8 byte ranges, while the DOM uses UTF-16 offsets.
function offsets(text) {
  const positions = new Map([[0, 0]]);
  let bytes = 0;
  let units = 0;
  for (const character of text) {
    const value = character.codePointAt(0);
    bytes += value < 0x80 ? 1 : value < 0x800 ? 2 : value < 0x10000 ? 3 : 4;
    units += character.length;
    positions.set(bytes, units);
  }
  return positions;
}

self.onmessage = async ({ data: text }) => {
  try {
    engine ??= start();
    const rules = await engine;
    const { matches } = JSON.parse(rules.check_matches_json(text));
    const at = offsets(text);
    self.postMessage({
      matches: matches
        .filter(match => !skippedRules.has(match.rule_id))
        .slice(0, 100)
        .map(match => ({
          start: at.get(match.range.start),
          end: at.get(match.range.end),
          rule: match.rule_id,
          category: match.issue_type === 'misspelling' ? 'Spelling' : match.category_name,
          message: match.message,
          replacements: match.suggestions.map(item => item.value),
        })),
    });
  } catch {
    self.postMessage({ error: true });
  }
};
