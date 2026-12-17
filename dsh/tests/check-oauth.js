import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

export const services = [
  ['hpm-knowledgebase', 'hpm-llm:mcp'],
  ['hpm-pintool-helper', 'hpm-tools:mcp'],
].map(([name, scope]) => {
  const config = new URL('../../plugins/' + name + '/.mcp.json', import.meta.url);
  const { url } = JSON.parse(readFileSync(config, 'utf8')).mcpServers[name];
  return { name, scope, url };
});

// Check the deployed challenge without sending credentials or following redirects.
export async function discover({ url, scope }, request = fetch) {
  const get = (target, accept = 'application/json') => request(target, {
    headers: { Accept: accept }, redirect: 'error', signal: AbortSignal.timeout(10000),
  });
  const challenge = await get(url, 'text/event-stream');
  await challenge.body?.cancel();
  assert.equal(challenge.status, 401);
  const header = challenge.headers.get('www-authenticate') ?? '';
  assert.match(header, /^Bearer\s/i);
  const metadata = header.match(/\bresource_metadata="([^"]+)"/i)?.[1];
  assert.ok(metadata, 'Missing resource_metadata');
  const endpoint = new URL(metadata);
  assert.equal(endpoint.protocol, 'https:', 'resource_metadata must use HTTPS');
  assert.equal(endpoint.origin, new URL(url).origin, 'Unexpected metadata origin');
  const response = await get(endpoint.href);
  assert.equal(response.status, 200);
  const resource = await response.json();
  assert.equal(resource.resource, url, 'Expected resource at the document root');
  const issuer = 'https://auth.hpmicro.com';
  assert.ok(resource.authorization_servers?.includes(issuer), 'Unexpected authorization server');
  assert.ok(resource.scopes_supported?.includes(scope), 'Missing MCP scope');
  const discovery = await get(issuer + '/.well-known/oauth-authorization-server');
  assert.equal(discovery.status, 200);
  const auth = await discovery.json();
  assert.equal(auth.issuer, issuer);
  assert.ok(auth.code_challenge_methods_supported?.includes('S256'), 'Missing PKCE S256');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const service of services) {
    try {
      await discover(service);
      console.log(service.name, 'OAuth discovery passed');
    } catch (error) {
      console.error(service.name, error.message, error.cause?.code ?? '');
      process.exitCode = 1;
    }
  }
}
