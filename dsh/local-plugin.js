import * as McpClient from '@deepseek-ai/dsh-mcp-client';
import * as SkillFilesystem from '@deepseek-ai/dsh-skill-filesystem';
import { readPlugin } from './config.js';

export const name = 'hpm-local-plugin';
export const inject = ['tools', 'skills'];

export function apply(ctx, { pluginName }) {
  const { skills, servers } = readPlugin(pluginName);
  // Each Cordis entry owns its own skill provider and MCP connections.
  if (skills) ctx.plugin(SkillFilesystem, SkillFilesystem.Config(skills));
  for (const server of servers) {
    ctx.plugin(McpClient, McpClient.Config(server));
  }
}
