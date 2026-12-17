import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const here = fileURLToPath(new URL('.', import.meta.url));
const work = mkdtempSync(join(tmpdir(), 'hpm-dsh-'));
const home = join(work, 'home');
const profile = join(home, 'profiles', 'web');
const env = { ...process.env, DSH_HOME: home };
const windows = process.platform === 'win32';
if (windows && process.env.LOCALAPPDATA) {
  const cli = join(process.env.LOCALAPPDATA, 'Programs/DeepSeek Harness/resources/runtime/cli/bin');
  env.PATH = cli + ';' + process.env.PATH;
}

function dsh(...args) {
  // Only fixed arguments are passed through the Windows command interpreter.
  const source = process.env.DSH_SOURCE;
  const command = source ? 'pnpm' : 'dsh';
  execFileSync(command, [...(source ? ['dsh'] : []), '--profile', 'web', ...args], {
    cwd: source ? resolve(source) : work, env, timeout: 75000,
    shell: windows, stdio: ['ignore', args.includes('--dump-config') ? 'ignore' : 'inherit', 'inherit'],
  });
}

try {
  dsh('--dump-config');
  const [pack] = JSON.parse(execFileSync(process.execPath, [
    process.env.npm_execpath, 'pack', '--ignore-scripts', '--json', '--pack-destination', work,
  ], { encoding: 'utf8' }));
  const dest = join(profile, 'node_modules', pack.name);
  mkdirSync(dest, { recursive: true });
  execFileSync('tar', ['-xf', join(work, pack.filename), '-C', dest, '--strip-components=1']);
  function edit(path, change) {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    change(value);
    writeFileSync(path, JSON.stringify(value));
  }
  edit(join(profile, 'package.json'), config => {
    config.dependencies[pack.name] = pack.version;
    config.dsh.profile.bundles.push(pack.name);
  });
  edit(join(dest, 'package.json'), pkg => { pkg.exports['./probe'] = './probe.js'; });
  for (const file of ['probe.js', 'server.js']) copyFileSync(join(here, file), join(dest, file));
  // Keep real registration and teardown, replacing hardware backends only in this copy.
  for (const id of ['sdk', 'mfgtool']) {
    edit(join(dest, 'plugins', 'hpm-' + id + '-helper', '.mcp.json'), config => {
      for (const server of Object.values(config.mcpServers)) {
        server.command = process.execPath;
        server.args = [join(dest, 'server.js')];
      }
    });
  }
  writeFileSync(join(profile, 'cordis.patch.yml'), [
    ...['web-startup', 'webserver', 'web-runtime', 'connection'].flatMap(id => ['- id: ' + id, '  disabled: true']),
    '- id: hmr', '  disabled: false',
    '- insert:',
    '    - id: hpm-smoke', '      name: ' + JSON.stringify(pack.name + '/probe'), '',
  ].join('\n'));
  dsh();
  assert.equal(readFileSync(join(home, 'passed'), 'utf8'), 'ok');
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 3 });
}
