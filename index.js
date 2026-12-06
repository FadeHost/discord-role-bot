
import {
  Client,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  PermissionFlagsBits,
  EmbedBuilder,
} from 'discord.js';

import { config, assertConfig } from './src/config.js';
import { commands, handleRoleMenu, BUTTON_PREFIX } from './src/commands.js';

assertConfig();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
  ],
});

client.once(Events.ClientReady, async (c) => {
  console.log(`[role-bot] online as ${c.user.tag} in ${c.guilds.cache.size} server(s)`);

  c.user.setActivity(config.activity);

  try {
    const rest = new REST().setToken(config.token);

    await rest.put(
      Routes.applicationCommands(c.user.id),
      { body: commands }
    );

    console.log('[role-bot] slash commands registered');
  } catch (err) {
    console.error('[role-bot] failed to register commands:', err.message);
  }
});

// CO Welcome System
client.on(Events.GuildMemberAdd, async (member) => {
  try {
    const welcomeChannelId = process.env.WELCOME_CHANNEL_ID;

    if (!welcomeChannelId) {
      console.log('[welcome] WELCOME_CHANNEL_ID is not configured');
      return;
    }

    const channel = await member.guild.channels.fetch(welcomeChannelId);

    if (!channel || !channel.isTextBased() || !channel.send) {
      console.log('[welcome] Invalid welcome channel');
      return;
    }

    const welcomeEmbed = new EmbedBuilder()
      .setColor('#C0C0C0')
      .setAuthor({
        name: 'CHOSEN ONES',
        iconURL: member.guild.iconURL() || undefined,
      })
      .setTitle('👑 Welcome to CO!')
      .setDescription(
        `Welcome ${member}!\n\n` +
        `You are now part of **CO – Chosen Ones**, ` +
        `a community built on loyalty, unity and respect.\n\n` +
        `✨ Explore the server\n` +
        `⚔️ Meet the members\n` +
        `🤝 Connect with the clan`
      )
      .setThumbnail(member.user.displayAvatarURL({ size: 256 }))
      .addFields(
        {
          name: '👤 Member',
          value: `${member.user.tag}`,
          inline: true,
        },
        {
          name: '📊 Total Members',
          value: `${member.guild.memberCount}`,
          inline: true,
        }
      )
      .setFooter({
        text: 'ONE CLAN. ONE LEGACY.',
      })
      .setTimestamp();

    await channel.send({
      content: `Welcome ${member} to CO!`,
      embeds: [welcomeEmbed],
    });

    console.log(`[welcome] Welcomed ${member.user.tag}`);
  } catch (error) {
    console.error('[welcome] Error:', error);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (
      interaction.isChatInputCommand() &&
      interaction.commandName === 'rolemenu'
    ) {
      return await handleRoleMenu(interaction);
    }

    if (
      interaction.isButton() &&
      interaction.customId.startsWith(BUTTON_PREFIX)
    ) {
      return await toggleRole(interaction);
    }
  } catch (err) {
    console.error('[role-bot] interaction error:', err);

    if (
      interaction.isRepliable() &&
      !interaction.replied &&
      !interaction.deferred
    ) {
      await interaction.reply({
        content: '⚠️ Something went wrong. Please try again.',
        ephemeral: true,
      }).catch(() => {});
    }
  }
});

async function toggleRole(interaction) {
  const roleId = interaction.customId.slice(BUTTON_PREFIX.length);

  const role =
    interaction.guild.roles.cache.get(roleId) ??
    (await interaction.guild.roles.fetch(roleId).catch(() => null));

  if (!role) {
    return interaction.reply({
      content: '⚠️ That role no longer exists.',
      ephemeral: true,
    });
  }

  const me = interaction.guild.members.me;

  if (
    !me.permissions.has(PermissionFlagsBits.ManageRoles) ||
    role.comparePositionTo(me.roles.highest) >= 0
  ) {
    return interaction.reply({
      content: `⚠️ I can't manage **${role.name}** — check my role position and Manage Roles permission.`,
      ephemeral: true,
    });
  }

  const member = interaction.member;
  const has = member.roles.cache.has(roleId);

  if (has) {
    await member.roles.remove(roleId);
    return interaction.reply({
      content: `➖ Removed ${role}.`,
      ephemeral: config.ephemeralReplies,
    });
  }

  await member.roles.add(roleId);

  return interaction.reply({
    content: `➕ Added ${role}.`,
    ephemeral: config.ephemeralReplies,
  });
}

client.login(config.token).catch((error) => {
  if (
    String(error.code) === 'TokenInvalid' ||
    String(error).includes('TOKEN_INVALID')
  ) {
    console.error('[role-bot] Discord rejected the bot token.');
  } else if (
    String(error.code) === 'DisallowedIntents' ||
    String(error).includes('disallowed intents')
  ) {
    console.error('[role-bot] Enable SERVER MEMBERS INTENT in Developer Portal.');
  } else {
    console.error(`[role-bot] Could not log in: ${error.message}`);
  }

  process.exit(1);
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    console.log(`[role-bot] ${signal} received, shutting down`);
    client.destroy();
    process.exit(0);
  });
}

