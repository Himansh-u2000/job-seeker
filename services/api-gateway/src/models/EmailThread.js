const mongoose = require('mongoose');

const EmailThreadSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  applicationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Application', required: true },
  recipientEmail: { type: String, required: true },
  recipientName: { type: String },
  subject: { type: String },
  messageIds: [String],
  lastMessageAt: { type: Date },
  hasReply: { type: Boolean, default: false },
  replyMessageId: { type: String },
  yearsExperience: { type: Number }
}, { timestamps: true });

module.exports = mongoose.model('EmailThread', EmailThreadSchema);
