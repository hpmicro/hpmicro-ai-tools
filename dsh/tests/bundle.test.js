import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { readPlugin, readRemote, skillConfig } from '../config.js';

const json = path => JSON.parse(readFileSync(path, 'utf8'));
const manifest = json('package.json');
const { plugins } = json('.agents/plugins/marketplace.json');
const patch = readFileSync(manifest.dsh.bundle.patch, 'utf8').replaceAll('\r\n', '\n');

test('the bundle exposes exactly the marketplace components', () => {
  assert.deepEqual(patch.split('    - id: ').slice(1).map(row => row.split('\n')[0]).sort(),
    plugins.map(plugin => plugin.name).sort());
});

test('local entries accept only a plugin directory name', () => {
  for (const value of [undefined, '', '..', '../outside', 'sdk/helper', 'sdk\\helper']) {
    assert.throws(() => readPlugin(value), /pluginName/);
  }
});

for (const { name, source } of plugins) {
  test(name + ' has an independent, disabled entry and matching resources', () => {
    const row = patch.split('    - id: ').find(block => block.startsWith(name + '\n'));
    assert.ok(row?.includes('      disabled: true\n'));
    const skills = skillConfig(name);
    const directory = join(source.path, 'skills');
    assert.equal(Boolean(skills), existsSync(directory));
    if (skills) {
      assert.equal(skills.providerName, name);
      assert.equal(skills.includeDefaultRoots, false);
      assert.deepEqual(readdirSync(skills.customSkillDirs[0]), readdirSync(directory));
    }
    const { mcpServers } = json(join(source.path, '.mcp.json'));
    const [serverName, original] = Object.entries(mcpServers)[0];
    assert.ok(row.includes("name: '" + manifest.name + '/' + name + "'"));
    assert.ok(row.includes('config:\n        pluginName: ' + name + '\n'));
    if (original.type === 'http') {
      assert.equal(manifest.exports['./' + name], './dsh/remote-plugin.js');
      const scope = name === 'hpm-knowledgebase' ? 'hpm-llm:mcp' : 'hpm-tools:mcp';
      assert.ok(row.includes('scope: ' + scope + '\n'));
      const remote = readRemote(name, scope);
      assert.equal(remote.serverName, serverName);
      assert.equal(remote.config.transport, 'streamable-http');
      assert.equal(remote.config.url, original.url);
      assert.deepEqual(remote.config.oauth, { credentialKey: 'mcp-client/' + serverName, scope });
      return;
    }
    assert.equal(manifest.exports['./' + name], './dsh/local-plugin.js');
    const { servers } = readPlugin(name);
    assert.deepEqual(servers.map(s => s.serverName), Object.keys(mcpServers));
    for (const server of servers) {
      const original = mcpServers[server.serverName];
      assert.equal(server.transport, 'stdio');
      assert.equal(server.command, original.command);
      assert.deepEqual(server.args, original.args);
    }
  });
}

test('npm ships every MCP configuration, skill, and reference', () => {
  const [pack] = JSON.parse(execFileSync(process.execPath, [
    process.env.npm_execpath, 'pack', '--dry-run', '--json', '--ignore-scripts',
  ], { encoding: 'utf8' }));
  const files = new Set(pack.files.map(f => f.path));
  for (const path of Object.values(manifest.exports).filter(path => !path.includes('*'))) {
    assert.ok(files.has(path.slice(2)), path);
  }
  const entries = ['', ...plugins.map(plugin => '/' + plugin.name)];
  for (const entry of entries) {
    for (const language of ['en', 'zh']) {
      const exported = key => {
        const url = import.meta.resolve(manifest.name + entry + '/' + key);
        const path = decodeURIComponent(url.slice(new URL('../../', import.meta.url).href.length));
        assert.ok(files.has(path), path);
        return path;
      };
      const { meta } = json(exported('locale/' + language + '.json'));
      assert.ok(meta.title && meta.description && files.has(meta.detail));
      const icon = entry ? exported('icon') : manifest.icon.slice(2);
      assert.ok(files.has(icon) && readFileSync(icon).length <= 256 * 1024);
    }
  }
  for (const path of readdirSync('plugins', { recursive: true, withFileTypes: true })) {
    if (!path.isFile()) continue;
    const file = join(path.parentPath, path.name).replaceAll('\\', '/');
    if (/\/(skills|references)\/|\/\.mcp\.json$/.test(file)) assert.ok(files.has(file), file);
  }
});
