import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

export const inject = ['pluginManager', 'tools', 'skills', 'mcpManager', 'connectorAccounts'];

// Fail even if the host never satisfies one of the probe's dependencies.
setTimeout(() => {
  console.error('DSH smoke test timed out');
  process.exit(1);
}, 60000).unref();

export function apply(ctx) {
  // Wait for the host to finish mounting before exercising its live profile editor.
  setTimeout(() => run(ctx).catch(error => {
    console.error(error);
    process.exit(1);
  }), 1500);
}

async function run(ctx) {
  const manager = ctx.pluginManager;
  const [bundle] = await manager.listBundles({ names: ['@hpmicro-tools/dsh-hpmicro-ai-tools'] });
  assert.ok(bundle.meta?.title?.zh && bundle.meta?.icon, 'Missing bundle display metadata');
  const components = (await manager.listPlugins()).filter(row => row.moduleName.startsWith(bundle.name + '/hpm-'));
  assert.equal(components.length, 4);
  async function toggle(id, on) {
    const row = (await manager.listPlugins()).find(row => row.patchId === id);
    assert.ok(row, id);
    const change = await manager.setPluginEnabled(row.entryId, on);
    assert.equal(change.application, 'applied', change.error?.diagnostic);
  }
  for (const [id, on, sdk, mfg] of [
    ['sdk', true, 1, 0], ['mfgtool', true, 1, 1], ['sdk', false, 0, 1],
    ['sdk', true, 1, 1], ['mfgtool', false, 1, 0], ['sdk', false, 0, 0],
  ]) {
    await toggle('hpm-' + id + '-helper', on);
    const expected = [sdk, mfg, sdk * 3, mfg * 5];
    let actual;
    for (let attempt = 0; attempt < 60; attempt++) {
      await wait(150);
      const tools = ctx.tools.getAll().map(tool => tool.name.replaceAll('-', '_'));
      const skills = await ctx.skills.list();
      actual = [
        ...['sdk', 'mfg'].map(key => tools.filter(t => t.startsWith('mcp__hpm_' + key + '_')).length),
        ...['sdk', 'mfgtool'].map(key => skills.filter(s => s.provider === 'hpm-' + key + '-helper').length),
      ];
      if (actual.every((value, i) => value === expected[i])) break;
    }
    assert.deepEqual(actual, expected);
    console.log('DSH', id, on ? 'on' : 'off', actual);
  }
  const pin = 'hpm-pintool-helper';
  const kb = 'hpm-knowledgebase';
  for (const [id, on, expected] of [[kb, true, [kb]], [pin, true, [kb, pin]], [kb, false, [pin]], [kb, true, [kb, pin]], [pin, false, [kb]], [kb, false, []]]) {
    await toggle(id, on);
    let active, count;
    for (let attempt = 0; attempt < 60; attempt++) {
      await wait(150);
      active = ctx.mcpManager.list().filter(s => s.configured).map(s => [s.name, s.status.state]).sort();
      count = (await ctx.skills.list()).filter(s => s.provider === pin).length;
      if (active.length === expected.length && active.every((s, i) =>
        s[0] === expected[i] && s[1] === 'waiting-authorization') && count === (expected.includes(pin) ? 4 : 0)) break;
    }
    assert.deepEqual(active, expected.map(name => [name, 'waiting-authorization']));
    assert.equal(count, expected.includes(pin) ? 4 : 0);
    let buttons;
    for await (const { accounts } of ctx.connectorAccounts.watch(AbortSignal.timeout(5000))) {
      const account = accounts.find(a => a.packageName === bundle.name);
      if (!expected.length && !account) {
        buttons = [];
        break;
      }
      buttons = account?.display.buttons.map(b => b.command.operation).sort();
      if (expected.length && buttons?.length === expected.length) break;
    }
    assert.deepEqual(buttons, expected.map(name => 'connect:' + name));
    console.log('DSH', id, on ? 'on' : 'off', active, count);
  }
  writeFileSync(join(process.env.DSH_HOME, 'passed'), 'ok');
  process.exit(0);
}
