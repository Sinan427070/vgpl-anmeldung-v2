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

// Express Server für Render Port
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
    const guild = interaction.guild;
    if (!guild) return;

    const adminRole = guild.roles.cache.find(r => r.name.toLowerCase() === CONFIG.ADMIN_ROLE_NAME.toLowerCase());
    const headAdminRole = guild.roles.cache.find(r => r.name.toLowerCase() === CONFIG.HEAD_ADMIN_ROLE_NAME.toLowerCase());

    if (interaction.isButton() && interaction.customId === 'btn_open_team_reg') {
        const modal = new ModalBuilder().setCustomId('modal_team_reg').setTitle('🏆 Team registrieren');
        modal.addComponents(
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('team_name').setLabel('Teamname').setStyle(TextInputStyle.Short).setRequired(true)),
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('managers').setLabel('Manager & Co-Manager Discord').setPlaceholder('z.B. @Manager (Co: @CoManager)').setStyle(TextInputStyle.Short).setRequired(true)),
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('players_platform').setLabel('Anzahl Spieler & Plattform').setPlaceholder('z.B. 11 Spieler, PS5 / Crossplay').setStyle(TextInputStyle.Short).setRequired(true)),
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('web_rules').setLabel('Alle auf Web reg. & Regeln gelesen?').setPlaceholder('Antworte mit JA oder NEIN').setStyle(TextInputStyle.Short).setRequired(true)),
            new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('all_discord').setLabel('Alle Spieler auf diesem Discord Server?').setPlaceholder('Antworte mit JA oder NEIN').setStyle(TextInputStyle.Short).setRequired(true))
        );
        return interaction.showModal(modal);
    }

    if (interaction.isModalSubmit() && interaction.customId === 'modal_team_reg') {
        await interaction.deferReply({ ephemeral: true });

        const member = interaction.member;
        const teamName = interaction.fields.getTextInputValue('team_name');
        const managers = interaction.fields.getTextInputValue('managers');
        const playersPlatform = interaction.fields.getTextInputValue('players_platform');
        const webRulesRaw = interaction.fields.getTextInputValue('web_rules').toLowerCase();
        const allDiscordRaw = interaction.fields.getTextInputValue('all_discord').toLowerCase();

        const playerMatch = playersPlatform.match(/\d+/);
        const playerCount = playerMatch ? parseInt(playerMatch[0]) : 0;

        const rulesReadAndWebReg = (webRulesRaw.includes('ja') || webRulesRaw.includes('yes') || webRulesRaw.includes('j') || webRulesRaw.includes('y'));
        const allOnDiscord = (allDiscordRaw.includes('ja') || allDiscordRaw.includes('yes') || allDiscordRaw.includes('j') || allDiscordRaw.includes('y'));
        const hasMinPlayers = playerCount >= 7;

        let isPausiert = false;
        let botResponse = '';

        const fields = [
            { name: 'Teamname', value: teamName, inline: true },
            { name: 'Manager & Co-Manager', value: managers, inline: true },
            { name: 'Kader & Plattform', value: playersPlatform, inline: true },
            { name: 'Website-Reg & Regeln gelesen', value: webRulesRaw, inline: true },
            { name: 'Alle im Discord?', value: allDiscordRaw, inline: true }
        ];

        if (!rulesReadAndWebReg || !allOnDiscord || !hasMinPlayers) {
            isPausiert = true;
            let fehlerBeschreibung = '';
            if (!hasMinPlayers) fehlerBeschreibung += `• Mindestens 7 Spieler im Kader benötigt (Erkannt: ${playerCount}).\n`;
            if (!allOnDiscord) fehlerBeschreibung += `• Nicht alle Spieler befinden sich auf dem VGPL Germany Discord Server.\n`;
            if (!rulesReadAndWebReg) fehlerBeschreibung += `• Spieler sind nicht auf der Website registriert oder Regeln wurden nicht gelesen.\n`;

            botResponse = `### 🚫 Anmeldung pausiert\nDie Anmeldung kann aktuell nicht weitergeleitet werden.\n\n${fehlerBeschreibung}\n*Bitte lasst zuerst alle Bedingungen erfüllen und bestätigt dies anschließend erneut hier im Chat.*`;
        } else {
            botResponse = `### 🏆 VGPL Germany Registration Bot\n**Automatische Prüfung erfolgreich!**\n\nDanke für eure Anmeldung zur VGPL Germany.\n\n**Bitte sende jetzt in diesem Ticket:**\n• 📎 **Dein Teamlogo als Bilddatei (Lade es einfach hier im Chat hoch!)**\n• Kaderliste (optional, aber empfohlen)\n\n**Vorläufige Prüfung:**\n✅ Teamname OK\n✅ Spieleranzahl OK (mind. 7)\n✅ Manager OK\n✅ Website-Registrierung Bestätigt\n✅ Discord-Mitglieder Bestätigt\n✅ Regeln gelesen Bestätigt\n\n**Wartet noch auf:**\n⏳ **Teamlogo im Ticket**`;
        }

        try {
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
                .setTitle('🤖 System-Antwort')
                .setDescription(botResponse)
                .setColor(isPausiert ? '#FF0000' : '#2F3136')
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

            activeRegistrations.set(ticketChannel.id, {
                teamName: teamName,
                managers: managers,
                kader: playersPlatform,
                isPausiert: isPausiert,
                logoUploaded: false,
                memberId: member.id,
                fieldsData: fields
            });

            await interaction.editReply({
                content: `Dein Bewerbungsticket wurde erstellt: ${ticketChannel}`,
                ephemeral: true
            });

        } catch (error) {
            console.error('Fehler beim Erstellen des Registrierungs-Kanals:', error);
            await interaction.editReply({
                content: 'Fehler beim Erstellen deines Tickets. Bitte informiere einen Admin.',
                ephemeral: true
            });
        }
    }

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
});

client.on('messageCreate', async (message) => {
    if (message.author.bot) return;

    if (message.channel.parentId === CONFIG.CATEGORY_ID && message.channel.name.startsWith('teamreg-')) {
        const regData = activeRegistrations.get(message.channel.id);

        if (regData && !regData.isPausiert && !regData.logoUploaded) {
            const hasImage = message.attachments.some(att => att.contentType && att.contentType.startsWith('image/'));

            if (hasImage) {
                regData.logoUploaded = true;
                const imageUrl = message.attachments.first().url;

                const successEmbed = new EmbedBuilder()
                    .setTitle('✅ Anmeldung vollständig!')
                    .setDescription(`**Dein Teamlogo wurde erfolgreich erfasst!**\n\nDie Anmeldung ist nun komplett abgeschlossen und wurde an die Ligaleitung zur finalen Prüfung weitergeleitet.\n\n**Zusammenfassung:**\n• Teamname: ${regData.teamName}\n• Manager: ${regData.managers}\n• Mindestens 7 Spieler: Bestätigt\n• Website-Registrierung: Bestätigt\n• Discord-Mitgliedschaft: Bestätigt\n• Regeln bestätigt: Bestätigt\n• Logo im Ticket: Erhalten 🖼\n\nBitte hab etwas Geduld. Ein Admin wird dein Ticket prüfen!`)
                    .setThumbnail(imageUrl)
                    .setColor('#00FF00')
                    .setTimestamp();

                await message.reply({ embeds: [successEmbed] });

                const adminRole = message.guild.roles.cache.find(r => r.name.toLowerCase() === CONFIG.ADMIN_ROLE_NAME.toLowerCase());
                const headAdminRole = message.guild.roles.cache.find(r => r.name.toLowerCase() === CONFIG.HEAD_ADMIN_ROLE_NAME.toLowerCase());

                let adminAlert = `🔔 **Neue vollständige Team-Registrierung!** `;
                const mentions = [];
                if (adminRole) { adminAlert += `${adminRole} `; mentions.push(adminRole.id); }
                if (headAdminRole) { adminAlert += `${headAdminRole} `; mentions.push(headAdminRole.id); }

                await message.channel.send({
                    content: adminAlert,
                    allowedMentions: { roles: mentions }
                });

                const adminChannel = await message.guild.channels.fetch(CONFIG.ADMIN_CHAT_CHANNEL_ID).catch(() => null);
                if (adminChannel) {
                    const adminEmbed = new EmbedBuilder()
                        .setTitle('🏆 Vollständige Bewerbung erhalten')
                        .setDescription(`Der User <@${regData.memberId}> hat alle Kriterien erfüllt und das Logo hochgeladen.`)
                        .addFields(regData.fieldsData)
                        .setImage(imageUrl)
                        .setColor('#FFFF00')
                        .setTimestamp();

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
                        content: `🔔 **Vollständige Teambewerbung zur Freigabe!**`,
                        embeds: [adminEmbed],
                        components: [adminRow]
                    });
                }
            }
        }
    }
});

console.log("STARTE DISCORD-LOGIN FÜR ANMELDUNGS-BOT...");
console.log("Gefundene Token-Länge in Render:", CONFIG.TOKEN.length);

if (!CONFIG.TOKEN) {
    console.error("❌ FEHLER: Kein DISCORD_TOKEN in den Render Environment Variables gefunden!");
} else {
    client.login(CONFIG.TOKEN)
        .then(() => {
            console.log("✅ Client.login Promise erfolgreich aufgelöst!");
        })
        .catch((err) => {
            console.error("🔥 DISCORD LOGIN ABGELEHNT!");
            console.error("Ursache:", err.message);
        });
}
