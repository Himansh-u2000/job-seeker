const mongoose = require('mongoose');

const ResumeVersionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
  tailoredResumeMarkdown: { type: String },
  tailoredResumeHtml: { type: String },
  coverLetterMarkdown: { type: String },
  generationPromptTokens: { type: Number },
  createdAt: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('ResumeVersion', ResumeVersionSchema);
