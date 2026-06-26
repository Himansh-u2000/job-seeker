const mongoose = require('mongoose');

const JobSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company' },
  title: { type: String, required: true },
  description: { type: String },
  requirements: [String],
  source: { type: String, enum: ['linkedin','indeed','naukri','xcom'] },
  sourceUrl: { type: String, unique: true, sparse: true },
  location: { type: String },
  postedDate: { type: Date },
  scrapedAt: { type: Date, default: Date.now },
  status: { type: String, enum: ['new','enriched','ready','applied','rejected','interviewing'], default: 'new' },
  score: { type: Number, default: 0 }
}, { timestamps: true });

module.exports = mongoose.model('Job', JobSchema);
