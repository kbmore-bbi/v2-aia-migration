const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const Module = require('node:module');

function load(relative) {
  const filename = path.resolve(__dirname, relative);
  const loaded = new Module(filename, module);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
  } }).outputText, filename);
  return loaded.exports;
}

const {
  matchingLibraryRule,
  missingLibraryColumns,
} = load('../src/features/sttm/mapping/custom-rule-library.ts');

const rules = [
  { rule_id: 'rule-1', rule_name: 'Standardize Name', expression: 'UPPER(a.NAME)', version: 2 },
];

assert.equal(matchingLibraryRule(rules, '  UPPER(a.NAME)  ')?.rule_id, 'rule-1');
assert.equal(matchingLibraryRule(rules, 'LOWER(a.NAME)'), null);
assert.deepEqual(missingLibraryColumns('UPPER(a.NAME)', ['a.NAME']), []);
assert.deepEqual(missingLibraryColumns('UPPER(b.CITY)', ['a.NAME']), ['B.CITY']);

console.log('custom rule library checks passed');
