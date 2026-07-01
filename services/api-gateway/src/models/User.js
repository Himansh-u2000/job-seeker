import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  email: { type: String, default: '' },
  testEmail: { type: String, default: '' },
  telegramChatId: { type: String },
  telegramBotToken: { type: String },
  emailCredentials: {
    original: { smtpHost: String, imapHost: String, appPassword: String },
    test: { smtpHost: String, appPassword: String }
  },
  baseResume: {
    rawText: String,
    skills: [String],
    experienceYears: Number,
    preferredRoles: [String],
    locations: [String]
  },
  parsedResume: {
    skills: [String],
    experienceYears: Number,
    targetRoles: [String],
    targetLocations: [String],
    salaryExpectation: String,
    keywords: [String],
    parsedAt: Date
  },
  locationPriority: {
    tier1: [String],
    tier2: [String],
    tier3: [String]
  },
  jobFilters: {
    indiaOnly: { type: Boolean, default: true },
    remoteAllowed: { type: Boolean, default: true },
    excludeLocations: [String],
    minSalaryLPA: { type: Number, default: 20 },
    priorityKeywords: [String],
    companyDedupDays: { type: Number, default: 60 }
  },
  settings: {
    dailyTarget: { type: Number, default: 15 },
    approvalMode: { type: Boolean, default: false },
    followUpDays: { type: Number, default: 5 },
    telegramNotify: { type: Boolean, default: true }
  },
  disclosureFooter: { type: String }
}, { timestamps: true });

export default mongoose.model('User', UserSchema);
