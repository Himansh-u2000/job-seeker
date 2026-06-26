db = db.getSiblingDB('jobseeker');

// Ensure collections exist (MongoDB creates them on first insert, but indexes help)
db.jobs.createIndex({ sourceUrl: 1 }, { unique: true, sparse: true });
db.jobs.createIndex({ userId: 1, status: 1 });
db.companies.createIndex({ domain: 1 }, { unique: true, sparse: true });
db.contacts.createIndex({ email: 1, companyId: 1 });
db.applications.createIndex({ userId: 1, jobId: 1 });
db.email_threads.createIndex({ userId: 1, applicationId: 1 });
db.resume_versions.createIndex({ userId: 1, jobId: 1 });
db.activity_logs.createIndex({ userId: 1, createdAt: -1 });
