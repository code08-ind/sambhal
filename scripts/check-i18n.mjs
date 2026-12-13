#!/usr/bin/env node
// Fails when hi.json is missing a key that en.json has (05_TECH_STACK.md section 7).
// Also fails on: keys in hi.json that en.json lacks, empty strings, and {{placeholders}} that differ.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../packages/shared/i18n/', import.meta.url));
const read = (lang) => JSON.parse(readFileSync(`${dir}${lang}.json`, 'utf8'));

/** { 'a.b.c': 'text' } for every string in a nested object */
function flatten(obj, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object') flatten(value, path, out);
    else out.set(path, value);
  }
  return out;
}

const placeholders = (s) =>
  [...String(s).matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]).sort();

const en = flatten(read('en'));
const hi = flatten(read('hi'));
const problems = [];

for (const [key, text] of en) {
  if (!hi.has(key)) {
    problems.push(`Missing in hi.json: ${key}`);
    continue;
  }
  const hiText = hi.get(key);
  if (typeof hiText !== 'string' || hiText.trim() === '') problems.push(`Empty in hi.json: ${key}`);
  if (typeof text !== 'string' || text.trim() === '') problems.push(`Empty in en.json: ${key}`);
  const a = placeholders(text).join(',');
  const b = placeholders(hiText).join(',');
  if (a !== b) problems.push(`Placeholders differ at ${key}: en {{${a}}} vs hi {{${b}}}`);
}
for (const key of hi.keys()) {
  if (!en.has(key)) problems.push(`In hi.json but not en.json: ${key}`);
}

if (problems.length) {
  console.error(`i18n check failed (${problems.length}):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`i18n check passed: ${en.size} keys in en.json and hi.json`);
