const mongoose = require('mongoose');

const ContactSchema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
  jobId: { type: mongoose.Schema.Types.ObjectId, ref: 'Job' },
  name: { type: String },
  role: { type: String, enum: ['HR Manager','Hiring Manager','CEO','CTO','Founder'] },
  email: { type: String, required: true },
  emailStatus: { type: String, enum: ['pending','verified','invalid','risky'], default: 'pending' },
  verificationMethod: { type: String, enum: ['smtp_rcpt','test_probe'] },
  verificationAt: { type: Date },
  source: { type: String, enum: ['linkedin','website','pattern_guess'] },
  linkedinUrl: { type: String }
}, { timestamps: true });

module.exports = mongoose.model('Contact', ContactSchema);
