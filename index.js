const {
    Client,
    GatewayIntentBits,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    PermissionFlagsBits,
    ChannelType,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require('discord.js');

console.log("==================================================");
console.log("VGPL Teamanmeldungs-Bot v2 wird gestartet...");
console.log("==================================================");

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

const CONFIG = {
    TOKEN: process.env.DISCORD_TOKEN ? process.env.DISCORD_TOKEN.trim() : '',
    PANEL_CHANNEL_ID: '1527711258709594273',
    CATEGORY_ID: '1527710839396634816',
    ADMIN_CHAT_CHANNEL_ID: '1527737699442753597',
    ADMIN_ROLE_NAME: 'Admin',
    HEAD_ADMIN_ROLE_NAME: 'Head Admin'
};

const activeRegistrations = new Map();

// Express / HTTP Webserver für Render
const http = require('http');
const port = process.env.PORT || 10000;
http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('VGPL Germany Teamanmeldung Bot v2 laeuft online!\n');
}).listen(port, () => {
    console.log(`[WEBSERVER] Aktiv auf Port ${port}`);
});

client.once('ready', async () => {
    console.log("==================================================");
    console.log(`🎉 Teamanmeldungs-Bot ERFOLGREICH EINGELOGGT!`);
    console.log(`Eingeloggt als: ${client.user.tag}`);
    console.log("==================================================");

    try {
        const teamRegChannel = await client.channels.fetch(CONFIG.PANEL_CHANNEL_ID);
        if (teamRegChannel) {
            const messages = await teamRegChannel.messages.fetch({ limit: 10 });
            const hasPanel = messages.some(msg => msg.embeds.length > 0 && msg.components.length > 0);

            if (!hasPanel) {
                const embed = new EmbedBuilder()
                    .setTitle('🏆 Team registrieren')
                    .setDescription('Möchtest du dein Team für die neue Saison der VGPL Germany anmelden?\n\nKlicke auf den Button unten, um das Formular auszufüllen und deine Teambewerbung zu starten!')
                    .setColor('#FFCC00')
                    .setFooter({ text: 'VGPL Germany Registrierung' });

                const button = new ButtonBuilder()
                    .setCustomId('btn_open_team_reg')
                    .setLabel('Team registrieren')
                    .setEmoji('🏆')
                    .setStyle(ButtonStyle.Primary);

                const row = new ActionRowBuilder().addComponents(button);
                await teamRegChannel.send({ embeds: [embed], components: [row] });
                console.log('Teambewerbungs-Panel erfolgreich gesendet!');
            }
        }
    } catch (err) {
        console.error('Fehler beim Senden des Bewerbungs-Panels:', err);
    }
});

client.on('interactionCreate', async (interaction) => {
    try {
        const guild = interaction.guild;
        if (!guild) return;

        const adminRole = guild.roles.cache.find(r => r.name.toLowerCase() === CONFIG.ADMIN_ROLE_NAME.toLowerCase());
        const headAdminRole = guild.roles.cache.find(r => r.name.toLowerCase() === CONFIG.HEAD_ADMIN_ROLE_NAME.toLowerCase());

        // 1. FORMULAR ÖFFNEN (5 FRAGEN)
        if (interaction.isButton() && interaction.customId === 'btn_open_team_reg') {
            const modal = new ModalBuilder().setCustomId('modal_team_reg').setTitle('🏆 Team registrieren');
           
            modal.addComponents(
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder().setCustomId('team_name').setLabel('Teamname').setStyle(TextInputStyle.Short).setRequired(true)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder().setCustomId('managers').setLabel('Manager & Co-Manager Discord').setPlaceholder('z.B. @Manager (Co: @CoManager)').setStyle(TextInputStyle.Short).setRequired(true)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder().setCustomId('players_platform').setLabel('Anzahl Spieler & Plattform').setPlaceholder('z.B. 11 Spieler, PS5 / Crossplay').setStyle(TextInputStyle.Short).setRequired(true)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder().setCustomId('prev_league').setLabel('Schon mal in einer Liga gespielt?').setPlaceholder('z.B. Ja, in Liga X / Nein, neu').setStyle(TextInputStyle.Short).setRequired(true)
                ),
                new ActionRowBuilder().addComponents(
                    new TextInputBuilder().setCustomId('web_discord').setLabel('Alle auf Web reg. & Discord Server?').setPlaceholder('Antworte mit JA oder NEIN').setStyle(TextInputStyle.Short).setRequired(true)
                )
            );
            return await interaction.showModal(modal);
        }

        // 2. FORMULAR ABSCHICKEN & IMMER AN ADMINS SENDEN
        if (interaction.isModalSubmit() && interaction.customId === 'modal_team_reg') {
            await interaction.deferReply({ ephemeral: true });

            const member = interaction.member;
            const teamName = interaction.fields.getTextInputValue('team_name');
            const managers = interaction.fields.getTextInputValue('managers');
            const playersPlatform = interaction.fields.getTextInputValue('players_platform');
            const prevLeague = interaction.fields.getTextInputValue('prev_league');
            const webDiscordRaw = interaction.fields.getTextInputValue('web_discord');

            // Prüfungen für Hinweise
            const playerMatch = playersPlatform.match(/\d+/);
            const playerCount = playerMatch ? parseInt(playerMatch[0]) : 0;
            const hasMinPlayers = playerCount >= 7;
            const isWebDiscordJa = (webDiscordRaw.toLowerCase().includes('ja') || webDiscordRaw.toLowerCase().includes('yes') || webDiscordRaw.toLowerCase().includes('j'));

            const fields = [
                { name: 'Teamname', value: teamName, inline: true },
                { name: 'Manager & Co-Manager', value: managers, inline: true },
                { name: 'Kader & Plattform', value: playersPlatform, inline: true },
                { name: 'Bisherige Liga-Erfahrung', value: prevLeague, inline: true },
                { name: 'Web & Discord Registrierung', value: webDiscordRaw, inline: true }
            ];

            let warningText = '';
            if (!hasMinPlayers) warningText += `• Mindestens 7 Spieler benötigt (Erkannt: ${playerCount})\n`;
            if (!isWebDiscordJa) warningText += `• Nicht alle Spieler auf Website/Discord registriert\n`;

            const botResponse = `### 🏆 VGPL Germany Registration Bot\n**Anmeldung erfolgreich übermittelt!**\n\nDeine Daten wurden direkt an die Ligaleitung weitergeleitet.\n\nEin Administrator wird sich in Kürze hier in diesem Ticket bei dir melden!`;

            // Channel Berechtigungen
            const permissionOverwrites = [
                { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                { id: member.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks] },
                { id: client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ManageChannels] }
            ];

            if (adminRole) {
                permissionOverwrites.push({ id: adminRole.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ManageChannels] });
            }
            if (headAdminRole) {
                permissionOverwrites.push({ id: headAdminRole.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.ManageChannels] });
            }

            // Ticket Kanal erstellen
            const ticketChannel = await guild.channels.create({
                name: `teamreg-${member.user.username.toLowerCase()}`,
                type: ChannelType.GuildText,
                parent: CONFIG.CATEGORY_ID,
                permissionOverwrites: permissionOverwrites,
                topic: `Bewerbung von ${member.user.tag}`
            });

            const infoEmbed = new EmbedBuilder()
                .setTitle('🏆 Neue Team-Registrierung')
                .setDescription(`Dieses Ticket wurde von ${member} erstellt.`)
                .addFields(fields)
                .setColor('#FFCC00')
                .setTimestamp();

            const aiEmbed = new EmbedBuilder()
                .setTitle('🤖 System-Status')
                .setDescription(botResponse)
                .setColor('#00FF00')
                .setTimestamp();

            const closeButton = new ButtonBuilder()
                .setCustomId('close_ticket')
                .setLabel('Ticket schließen')
                .setEmoji('🔒')
                .setStyle(ButtonStyle.Danger);

            const row = new ActionRowBuilder().addComponents(closeButton);

            await ticketChannel.send({
                content: `${member}`,
                embeds: [infoEmbed, aiEmbed],
                components: [row]
            });

            // Speichern
            activeRegistrations.set(ticketChannel.id, {
                teamName: teamName,
                managers: managers,
                kader: playersPlatform,
                memberId: member.id,
                fieldsData: fields
            });

            // IMMER AN DEN ADMIN-CHAT SENDEN!
            const adminChannel = await guild.channels.fetch(CONFIG.ADMIN_CHAT_CHANNEL_ID).catch(() => null);
            if (adminChannel) {
                const adminEmbed = new EmbedBuilder()
                    .setTitle(`🏆 Neue Teambewerbung: ${teamName}`)
                    .setDescription(`Eingereicht von <@${member.id}> (Kanal: ${ticketChannel})`)
                    .addFields(fields)
                    .setColor(warningText ? '#FFA500' : '#00FF00')
                    .setTimestamp();

                if (warningText) {
                    adminEmbed.setFooter({ text: `⚠️ Hinweise:\n${warningText}` });
                }

                const btnAkzeptieren = new ButtonBuilder()
                    .setCustomId('reg_akzeptieren')
                    .setLabel('Akzeptieren')
                    .setStyle(ButtonStyle.Success)
                    .setEmoji('✅');

                const btnBearbeitung = new ButtonBuilder()
                    .setCustomId('reg_bearbeitung')
                    .setLabel('In Bearbeitung')
                    .setStyle(ButtonStyle.Secondary)
                    .setEmoji('⏳');

                const btnAblehnen = new ButtonBuilder()
                    .setCustomId('reg_ablehnen')
                    .setLabel('Ablehnen')
                    .setStyle(ButtonStyle.Danger)
                    .setEmoji('❌');

                const adminRow = new ActionRowBuilder().addComponents(btnAkzeptieren, btnBearbeitung, btnAblehnen);

                await adminChannel.send({
                    content: `🔔 **Neue Teambewerbung eingegangen!**`,
                    embeds: [adminEmbed],
                    components: [adminRow]
                });
            }

            await interaction.editReply({
                content: `Dein Bewerbungsticket wurde erstellt: ${ticketChannel}`,
                ephemeral: true
            });
        }

        // 3. ADMIN-BUTTONS
        if (interaction.isButton() && ['reg_akzeptieren', 'reg_bearbeitung', 'reg_ablehnen'].includes(interaction.customId)) {
            await interaction.deferUpdate();

            const teamNameField = interaction.message.embeds[0].fields.find(f => f.name === 'Teamname');
            const teamName = teamNameField ? teamNameField.value : 'Unbekannt';

            let ticketChannel = null;
            let originalData = null;

            for (const [chId, data] of activeRegistrations.entries()) {
                if (data.teamName === teamName) {
                    originalData = data;
                    ticketChannel = guild.channels.cache.get(chId);
                    break;
                }
            }

            let statusText = '';
            let embedColor = '#000000';
            let actionMessage = '';

            if (interaction.customId === 'reg_akzeptieren') {
                statusText = `✅ **AKZEPTIERT** von ${interaction.user.username}`;
                embedColor = '#00FF00';
                actionMessage = `🎉 **Herzlichen Glückwunsch!** Deine Team-Registrierung für **${teamName}** wurde von der Ligaleitung **akzeptiert**. Ein Administrator wird sich in Kürze mit dir in Verbindung setzen!`;
            } else if (interaction.customId === 'reg_bearbeitung') {
                statusText = `⏳ **IN BEARBEITUNG** von ${interaction.user.username}`;
                embedColor = '#FFA500';
                actionMessage = `⏳ Deine Team-Registrierung für **${teamName}** ist nun **in Bearbeitung**. Wir prüfen deine Angaben und melden uns hier in Kürze.`;
            } else if (interaction.customId === 'reg_ablehnen') {
                statusText = `❌ **ABGELEHNT** von ${interaction.user.username}`;
                embedColor = '#FF0000';
                actionMessage = `❌ Deine Team-Registrierung für **${teamName}** wurde leider **abgelehnt**. Bitte wende dich an einen Admin für nähere Informationen.`;
            }

            const oldEmbed = interaction.message.embeds[0];
            const updatedEmbed = EmbedBuilder.from(oldEmbed)
                .setColor(embedColor)
                .setTitle(`🏆 Team-Registrierung: ${statusText}`);

            await interaction.message.edit({
                content: `Bewerbung aktualisiert: ${statusText}`,
                embeds: [updatedEmbed],
                components: []
            });

            if (ticketChannel && originalData) {
                const decisionEmbed = new EmbedBuilder()
                    .setTitle('📢 Statusänderung deiner Bewerbung')
                    .setDescription(actionMessage)
                    .setColor(embedColor)
                    .setTimestamp();

                const managerMember = await guild.members.fetch(originalData.memberId).catch(() => null);
                await ticketChannel.send({ content: `${managerMember || ''}`, embeds: [decisionEmbed] });
            }
        }

        // 4. TICKET SCHLIESSEN
        if (interaction.isButton() && interaction.customId === 'close_ticket') {
            await interaction.reply({ content: '🔒 Dieses Ticket wird in 5 Sekunden gelöscht...' });
            setTimeout(async () => {
                try {
                    await interaction.channel.delete();
                    activeRegistrations.delete(interaction.channel.id);
                } catch (err) {
                    console.error(err);
                }
            }, 5000);
        }
    } catch (err) {
        console.error("Fehler bei der Interaktion:", err);
        if (!interaction.replied && !interaction.deferred) {
            await interaction.reply({ content: '⚠️ Ein Fehler ist aufgetreten. Bitte versuche es erneut.', ephemeral: true }).catch(() => {});
        }
    }
});

console.log("STARTE DISCORD-LOGIN FÜR ANMELDUNGS-BOT...");
if (!CONFIG.TOKEN) {
    console.error("❌ FEHLER: Kein DISCORD_TOKEN in den Render Environment Variables gefunden!");
} else {
    client.login(CONFIG.TOKEN)
        .then(() => {
            console.log("✅ Client.login Promise erfolgreich aufgelöst!");
        })
        .catch((err) => {
            console.error("🔥 DISCORD LOGIN ABGELEHNT!");
            console.error("Ursause:", err.message);
        });
}
