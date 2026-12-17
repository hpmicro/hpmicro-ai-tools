import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discover, services } from './check-oauth.js';

const issuer = 'https://auth.hpmicro.com';
function fixture(service, { http, wrapped, pkce = true } = {}) {
  const metadata = new URL('.well-known/oauth-protected-resource', service.url);
  if (http) metadata.protocol = 'http:';
  const resource = {
    resource: service.url,
    authorization_servers: [issuer],
    scopes_supported: [service.scope],
  };
  return async url => {
    if (url === service.url) return new Response(null, {
      status: 401, headers: { 'www-authenticate': 'Bearer realm="mcp", resource_metadata="' + metadata + '"' },
    });
    if (url === metadata.href) return Response.json(wrapped ? { status: 200, data: resource } : resource);
    assert.equal(url, issuer + '/.well-known/oauth-authorization-server');
    return Response.json({ issuer, code_challenge_methods_supported: pkce ? ['S256'] : [] });
  };
}

for (const service of services) {
  test(service.name + ' OAuth discovery validates the resource and PKCE', async () => {
    await discover(service, fixture(service));
    await assert.rejects(discover(service, fixture(service, { http: true })), /HTTPS/);
    await assert.rejects(discover(service, fixture(service, { wrapped: true })), /document root/);
    await assert.rejects(discover(service, fixture(service, { pkce: false })), /PKCE/);
  });
}
