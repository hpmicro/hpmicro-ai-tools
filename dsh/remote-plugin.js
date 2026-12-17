import { Context } from '@deepseek-ai/cordis';
import * as SkillFilesystem from '@deepseek-ai/dsh-skill-filesystem';
import { readRemote } from './config.js';
import { attachAccount } from './accounts.js';

export const name = 'hpm-remote-plugin';
export const inject = ['mcpManager', 'skills'];

export function apply(ctx, { pluginName, scope }) {
  const { serverName, skills, config } = readRemote(pluginName, scope);
  ctx.mcpManager.register(serverName, config);
  if (skills) ctx.plugin(SkillFilesystem, SkillFilesystem.Config(skills));
  ctx.inject(['connectorAccounts'], ui => {
    ui.effect(() => attachAccount(ctx[Context.root], ui, serverName), 'HPMicro OAuth');
  });
}
