// What must stay true of the workflows and the release settings: node --test scripts/workflows.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const workflows = readdirSync(new URL('.github/workflows/', root)).map((name) => [
  name,
  read(`.github/workflows/${name}`),
]);

test('actions are pinned to a commit, with the version beside it', () => {
  for (const [name, text] of workflows) {
    for (const [, action] of text.matchAll(/uses: (.+)/g)) {
      assert.match(action, /^[\w./-]+@[0-9a-f]{40} # v\d/, `${name}: ${action}`);
    }
  }
});

test('no workflow gets more than it needs from GitHub', () => {
  for (const [name, text] of workflows) {
    assert.match(text, /^permissions:( \{\}|\n {2}contents: read)\n\n/m, name);
  }
});

test('each kind of app build has its own settings, and stops without them', () => {
  const { build } = JSON.parse(read('apps/mobile/eas.json'));
  assert.deepEqual(
    Object.entries(build).map(([profile, b]) => [
      profile,
      (b.extends ? build[b.extends] : b).environment,
    ]),
    [
      ['development', 'development'],
      ['preview', 'preview'],
      // The store's app, as a file to put on a phone
      ['live', 'production'],
      ['production', 'production'],
    ],
  );
  const { scripts } = JSON.parse(read('apps/mobile/package.json'));
  const check = (env) =>
    spawnSync('sh', ['-c', scripts['eas-build-pre-install']], {
      cwd: new URL('apps/mobile/', root),
      env: { PATH: process.env.PATH, ...env },
    }).status;
  const key = { EXPO_PUBLIC_SUPABASE_KEY: 'k' };
  const real = { ...key, EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co' };
  assert.equal(check({ EAS_BUILD_PROFILE: 'production' }), 1);
  assert.equal(check({ EAS_BUILD_PROFILE: 'production', ...key }), 1);
  assert.equal(check({ ...key, EXPO_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:56321' }), 1);
  assert.equal(check({ EAS_BUILD_PROFILE: 'production', ...real }), 0);
  assert.equal(check({ EAS_BUILD_PROFILE: 'development' }), 0);
});

test('updates are sent only to an app that can take them', () => {
  const { dependencies } = JSON.parse(read('apps/mobile/package.json'));
  const sends = workflows.some(([, text]) => /^\s*(- )?run: eas update/m.test(text));
  assert.ok(!sends || 'expo-updates' in dependencies);
});
