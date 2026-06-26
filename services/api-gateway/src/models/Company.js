const mongoose = require('mongoose');

const CompanySchema = new mongoose.Schema({
  name: { type: String, required: true },
  domain: { type: String, unique: true, sparse: true },
  website: { type: String },
  industry: { type: String },
  linkedinUrl: { type: String },
  isRemoteFriendly: { type: Boolean },
  location: { type: String },
  verifiedEmails: [String],
  enrichedAt: { type: Date }
}, { timestamps: true });

module.exports = mongoose.model('Company', CompanySchema);
