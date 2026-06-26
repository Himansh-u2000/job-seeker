// IMAP reply monitor using ImapFlow

const { ImapFlow } = require('imapflow');
const winston = require('winston');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [new winston.transports.Console()],
});

async function checkReplies({ imapHost, email, appPassword, sinceDays = 7 }) {
  const client = new ImapFlow({
    host: imapHost,
    port: 993,
    secure: true,
    auth: { user: email, pass: appPassword },
    logger: false,
  });

  await client.connect();
  const mailbox = await client.mailboxOpen('INBOX');
  const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000);

  const unseen = await client.fetch(
    { unseen: true, since },
    { headers: true, envelope: true, source: true }
  );

  const results = [];
  // eslint-disable-next-line no-for-of-loops/no-for-of-loops
  for await (const message of unseen) {
    const headers = message.headers?.toString() || '';
    const envelope = message.envelope || {};
    const inReplyToMatch = headers.match(/In-Reply-To:\s*<([^>]+)>/i);
    const referencesMatch = headers.match(/References:\s*([^\r\n]+)/i);

    results.push({
      uid: message.uid,
      subject: envelope.subject,
      from: envelope.from,
      inReplyTo: inReplyToMatch ? inReplyToMatch[1] : null,
      references: referencesMatch ? referencesMatch[1].trim().split(/\s+/) : [],
      date: envelope.date,
    });
  }

  await client.logout();
  logger.info(`IMAP check: ${results.length} unread in last ${sinceDays} days`);
  return results;
}

module.exports = { checkReplies };
