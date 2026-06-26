const TelegramBot = require('node-telegram-bot-api');

const token = process.env.TELEGRAM_BOT_TOKEN;
const bot = token ? new TelegramBot(token, { polling: false }) : null;

if (!bot) {
  console.warn('TELEGRAM_BOT_TOKEN not set. Notifications will be logged only.');
}

module.exports = bot || { sendMessage: async () => ({ message_id: null }) };
