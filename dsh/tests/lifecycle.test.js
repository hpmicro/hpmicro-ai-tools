import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// Substitute only the host packages. Exercise the shipped entry points and real plugin files.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@deepseek-ai/cordis') {
      return { shortCircuit: true, url: 'data:text/javascript,export const Context={root:Symbol.for("root")}' };
    }
    if (['@deepseek-ai/dsh-skill-filesystem', '@deepseek-ai/dsh-mcp-client'].includes(specifier)) {
      return { shortCircuit: true, url: 'data:text/javascript,export const Config=x=>x' };
    }
    return next(specifier, context);
  },
});
const local = await import('../local-plugin.js');
const remote = await import('../remote-plugin.js');
hooks.deregister();

function host() {
  const active = new Map();
  const effects = [];
  return {
    active,
    logger: { warn(error) { throw new Error(String(error)); } },
    plugin(_, config) {
      const key = config.providerName ?? config.serverName;
      assert.ok(!active.has(key), 'Duplicate registration for ' + key);
      const handle = { dispose() { active.delete(key); } };
      active.set(key, handle);
      return handle;
    },
    effect(start) { effects.push(start()); },
    async close() {
      for (const end of effects) await end();
      for (const handle of active.values()) handle.dispose();
    },
  };
}

test('local plugin instances own separate MCP and skill registrations', async () => {
  const sdk = host();
  const mfg = host();
  local.apply(sdk, { pluginName: 'hpm-sdk-helper' });
  local.apply(mfg, { pluginName: 'hpm-mfgtool-helper' });
  assert.deepEqual([...sdk.active.keys()], ['hpm-sdk-helper', 'hpm-sdk-ctl']);
  await sdk.close();
  assert.equal(sdk.active.size, 0);
  assert.deepEqual([...mfg.active.keys()], ['hpm-mfgtool-helper', 'hpm-mfg-tool-ctl']);
  await mfg.close();
  assert.equal(mfg.active.size, 0);
});

test('remote components share one section while keeping separate grants and lifetimes', async () => {
  const root = {};
  const active = new Map();
  const pin = 'hpm-pintool-helper';
  const kb = 'hpm-knowledgebase';
  let account;
  const start = (pluginName, scope) => {
    const ctx = host();
    ctx[Symbol.for('root')] = root;
    ctx.inject = (_, apply) => apply(ctx);
    ctx.on = () => () => {};
    ctx.connectorAccounts = {
      register(entry) {
        assert.equal(account, undefined);
        account = entry;
        return () => { account = undefined; };
      },
    };
    ctx.mcpManager = {
      register(name, config) {
        assert.equal(config.oauth.credentialKey, 'mcp-client/' + name);
        active.set(name, { name, status: { state: 'waiting-authorization' } });
        ctx.effect(() => () => active.delete(name));
      },
      list: () => [...active.values()],
      startAuthorization(name) {
        const attempt = { id: name, phase: 'waiting-browser', authorizationUrl: 'https://example.org/' + name };
        active.get(name).authorization = attempt;
        return attempt;
      },
      cancelAuthorization(name, id) {
        assert.equal(name, id);
        active.get(name).authorization.phase = 'cancelled';
      },
    };
    remote.apply(ctx, { pluginName, scope });
    return ctx;
  };
  const first = start(kb, 'hpm-llm:mcp');
  const second = start(pin, 'hpm-tools:mcp');
  assert.deepEqual([...second.active.keys()], [pin]);
  const { source, present } = account;
  const buttons = () => present(source.snapshot()).buttons.map(b => b.command.operation);
  assert.deepEqual(buttons(), ['connect:' + kb, 'connect:' + pin]);
  const id = await source.start('connect:' + pin);
  assert.equal(source.snapshot().operation.authorizationUrl, 'https://example.org/' + pin);
  await source.cancel(id);
  await first.close();
  assert.deepEqual(buttons(), ['connect:' + pin]);
  await second.close();
  assert.equal(account, undefined);
  assert.equal(active.size, 0);
  assert.equal(second.active.size, 0);
});
