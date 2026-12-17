import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function serverConfig([serverName, server]) {
  const common = {
    serverName,
    transport: 'stdio',
    failOnStartupError: false,
    toolCallTimeoutMs: 600_000,
  };
  if (server.type === 'stdio') {
    const { command, args, env, cwd } = server;
    return { ...common, command, args, env: env ?? {}, cwd: cwd ?? '' };
  }
  throw new Error(`Expected a local stdio server for ${serverName}`);
}

function readServers(name) {
  const path = new URL(`../plugins/${name}/.mcp.json`, import.meta.url);
  return Object.entries(JSON.parse(readFileSync(path, 'utf8')).mcpServers);
}

function validateName(name) {
  if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(name)) {
    throw new Error('Expected pluginName to be a plugin directory name');
  }
}

export function readPlugin(name) {
  validateName(name);
  return {
    skills: skillConfig(name),
    servers: readServers(name).map(serverConfig),
  };
}

export function readRemote(name, scope) {
  validateName(name);
  const servers = readServers(name);
  const [serverName, server] = servers[0] ?? [];
  if (servers.length !== 1 || server.type !== 'http' || new URL(server.url).protocol !== 'https:') {
    throw new Error('Expected one HTTPS MCP server for ' + name);
  }
  return {
    serverName, skills: skillConfig(name),
    config: {
      transport: 'streamable-http', url: server.url, toolCallTimeoutMs: 600_000,
      oauth: { credentialKey: 'mcp-client/' + serverName, scope },
    },
  };
}

export function skillConfig(name) {
  const directory = fileURLToPath(new URL(`../plugins/${name}/skills/`, import.meta.url));
  if (!existsSync(directory)) return undefined;
  return {
    providerName: name,
    includeDefaultRoots: false,
    customSkillDirs: [directory],
    watch: false,
  };
}
