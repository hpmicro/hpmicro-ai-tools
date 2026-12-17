import { randomUUID } from 'node:crypto';
import manifest from '../package.json' with { type: 'json' };

const packageName = manifest.name;

// DSH renders one account section per bundle. Grants and commands stay per server.
const sections = new WeakMap();
const labels = {
  'hpm-pintool-helper': { en: 'Pin Tool', zh: 'Pin Tool' },
  'hpm-knowledgebase': { en: 'Knowledgebase', zh: '知识库' },
};
const title = { en: 'Remote services', zh: '远程服务授权' };
const hint = { en: 'Authorize each service in your browser.', zh: '请在浏览器中分别授权。' };
const copy = { title, hint, activation: { title, body: hint, connect: { en: 'Connect', zh: '连接' } } };

function present({ servers, operation, result }) {
  if (operation) {
    const buttons = [{ label: { en: 'Cancel', zh: '取消' }, command: { kind: 'cancel' } }];
    if (operation.authorizationUrl) buttons.unshift({
      label: { en: 'Open browser', zh: '打开授权页' }, command: { kind: 'open' }, variant: 'primary',
    });
    return { phase: 'connecting', status: { en: 'Authorizing…', zh: '正在授权…' }, buttons, notes: [] };
  }
  const buttons = [];
  const status = { en: [], zh: [] };
  for (const { name, status: { state } } of servers) {
    const label = labels[name];
    if (state === 'connecting' || state === 'reconnecting') {
      status.en.push(label.en + ' connecting');
      status.zh.push(label.zh + ' 连接中');
      continue;
    }
    const connected = state === 'connected';
    const failed = state === 'failed';
    status.en.push(label.en + (connected ? ' connected' : failed ? ' unavailable' : ' disconnected'));
    status.zh.push(label.zh + (connected ? ' 已连接' : failed ? ' 暂不可用' : ' 未连接'));
    const action = connected ? 'sign-out' : failed ? 'retry' : 'connect';
    buttons.push({
      label: {
        en: (connected ? 'Sign out of ' : failed ? 'Retry ' : 'Connect ') + label.en,
        zh: (connected ? '退出' : failed ? '重试' : '连接') + (/^[A-Z]/.test(label.zh) ? ' ' : '') + label.zh,
      },
      command: { kind: 'start', operation: action + ':' + name },
    });
  }
  return {
    phase: servers.every(s => s.status.state === 'connected') ? 'connected' : 'disconnected',
    status: { en: status.en.join(' · '), zh: status.zh.join(' · ') }, buttons, notes: [],
    ...(result?.outcome === 'failed' ? { failure: { text: { en: 'Authorization failed', zh: '授权失败' } } } : {}),
  };
}

function createSection(registry) {
  const clients = new Map();
  const listeners = new Set();
  const notify = () => { for (const listener of listeners) listener(); };
  let latest;
  function snapshot() {
    const servers = [];
    for (const [name, manager] of clients) {
      const server = manager.list().find(item => item.name === name);
      if (server) servers.push(server);
    }
    const attempt = servers.find(s => s.name === latest?.server)?.authorization;
    if (!attempt || attempt.id !== latest.id) return { servers, result: latest?.outcome ? latest : undefined };
    if (['authorized', 'cancelled', 'failed'].includes(attempt.phase)) {
      return { servers, result: { ...latest, outcome: attempt.phase === 'authorized' ? 'succeeded' : attempt.phase } };
    }
    return { servers, operation: { ...latest, authorizationUrl: attempt.authorizationUrl } };
  }
  const source = {
    snapshot,
    observe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh() {},
    async start(kind) {
      const [action, server] = kind.split(':');
      const manager = clients.get(server);
      if (!manager || snapshot().operation) throw new Error('Service disabled or authorization in progress');
      if (action === 'connect') {
        const { id } = await manager.startAuthorization(server);
        latest = { server, kind, id };
      } else {
        if (action === 'sign-out') await manager.signOut(server);
        else await manager.restart(server);
        latest = { server, kind, id: randomUUID(), outcome: 'succeeded' };
      }
      notify();
      return latest.id;
    },
    async cancel(id) {
      if (latest?.id === id) await clients.get(latest.server)?.cancelAuthorization(latest.server, id);
    },
  };
  const operations = Object.keys(labels).flatMap(name =>
    ['connect', 'sign-out', 'retry'].map(action => ({ kind: action + ':' + name })));
  const unregister = registry.register({ key: packageName, packageName, copy, source, operations, present });
  return { clients, notify, unregister };
}

export function attachAccount(root, ctx, server) {
  if (!Object.hasOwn(labels, server)) throw new Error('Missing account label for ' + server);
  let section = sections.get(root);
  if (!section) {
    section = createSection(ctx.connectorAccounts);
    sections.set(root, section);
  }
  section.clients.set(server, ctx.mcpManager);
  const stop = ctx.on('mcp-manager/status', name => {
    if (name === server) section.notify();
  });
  section.notify();
  return () => {
    stop();
    section.clients.delete(server);
    if (section.clients.size) section.notify();
    else {
      section.unregister();
      sections.delete(root);
    }
  };
}
