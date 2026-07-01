import mongoose from 'mongoose';

const ApplicationSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true },
  contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  resumeVersionId: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeVersion' },
  coverLetter: { type: String },
  sentAt: { type: Date, default: Date.now },
  emailThreadId: { type: String },
  originalMessageId: { type: String },
  status: { type: String, enum: ['sent','replied','followed_up','hired','rejected'], default: 'sent' },
  followUpCount: { type: Number, default: 0 },
  nextFollowUpAt: { type: Date },
  repliedAt: { type: Date },
  emailSubject: { type: String },
  emailBody: { type: String },
  toEmail: { type: String },
}, { timestamps: true });

export default mongoose.model('Application', ApplicationSchema);
