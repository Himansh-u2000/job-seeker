import { useEffect, useState } from 'react';
import { Upload, Shield, Bell, Save, FileText, DollarSign, MapPin } from 'lucide-react';
import API from '../api/client.js';

export default function Settings() {
  const [activeSection, setActiveSection] = useState('resume');

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900">Settings</h2>
        <p className="text-sm text-gray-500 mt-1">Configure your profile, credentials, and preferences</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-xl border h-fit">
          <nav className="p-2 space-y-1">
            {[
              { key: 'resume', label: 'Resume', icon: FileText },
              { key: 'credentials', label: 'Email Credentials', icon: Shield },
              { key: 'preferences', label: 'Preferences', icon: MapPin },
              { key: 'notifications', label: 'Notifications', icon: Bell },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  onClick={() => setActiveSection(item.key)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left ${
                    activeSection === item.key ? 'bg-blue-50 text-blue-700' : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="lg:col-span-3">
          {activeSection === 'resume' && <ResumeSection />}
          {activeSection === 'credentials' && <CredentialsSection />}
          {activeSection === 'preferences' && <PreferencesSection />}
          {activeSection === 'notifications' && <NotificationsSection />}
        </div>
      </div>
    </div>
  );
}

function ResumeSection() {
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);

  const handleSave = async () => {
    if (!rawText.trim()) return;
    setParsing(true);
    try {
      await API.post('/v1/settings/resume', { rawText });
      alert('Resume saved and parsing started!');
    } catch (err) {
      alert('Save failed: ' + err.message);
    }
    setParsing(false);
  };

  return (
    <div className="bg-white rounded-xl border p-6 space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Base Resume</h3>
        <p className="text-sm text-gray-500">Paste your resume text. The AI will parse it and extract skills, roles, and locations.</p>
      </div>
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Resume Text</label>
        <textarea
          className="w-full h-48 p-3 rounded-lg border text-sm resize-y focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Paste your resume content here..."
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
        />
      </div>
      <div className="flex items-center gap-3">
        <button
          onClick={handleSave}
          disabled={parsing || !rawText.trim()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Save size={16} />
          {parsing ? 'Parsing...' : 'Save & Parse Resume'}
        </button>
      </div>
    </div>
  );
}

function CredentialsSection() {
  const [saving, setSaving] = useState(false);
  const [originalEmail, setOriginalEmail] = useState('');
  const [originalPass, setOriginalPass] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [testPass, setTestPass] = useState('');

  const handleSave = async () => {
    setSaving(true);
    try {
      await API.put('/v1/settings', {
        email: originalEmail || undefined,
        testEmail: testEmail || undefined,
        emailCredentials: {
          original: { smtpHost: 'smtp.gmail.com', imapHost: 'imap.gmail.com', appPassword: originalPass },
          test: { smtpHost: 'smtp.gmail.com', appPassword: testPass },
        },
      });
      alert('Credentials saved!');
    } catch (err) {
      alert('Save failed: ' + err.message);
    }
    setSaving(false);
  };

  return (
    <div className="bg-white rounded-xl border p-6 space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Email Credentials</h3>
        <p className="text-sm text-gray-500">Gmail App Passwords for sending and verifying emails.</p>
      </div>

      <div className="space-y-5">
        <div className="p-4 bg-gray-50 rounded-lg border">
          <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Shield size={16} className="text-blue-600" />
            Original Gmail Account
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Email Address</label>
              <input type="email" value={originalEmail} onChange={(e) => setOriginalEmail(e.target.value)} placeholder="youremail@gmail.com" className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">App Password</label>
              <input type="password" value={originalPass} onChange={(e) => setOriginalPass(e.target.value)} placeholder="xxxx-xxxx-xxxx-xxxx" className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
        </div>

        <div className="p-4 bg-gray-50 rounded-lg border">
          <h4 className="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <Shield size={16} className="text-amber-600" />
            Test Gmail Account
          </h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Email Address</label>
              <input type="email" value={testEmail} onChange={(e) => setTestEmail(e.target.value)} placeholder="testemail@gmail.com" className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">App Password</label>
              <input type="password" value={testPass} onChange={(e) => setTestPass(e.target.value)} placeholder="xxxx-xxxx-xxxx-xxxx" className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
        </div>
      </div>

      <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors">
        <Save size={16} /> {saving ? 'Saving...' : 'Save Credentials'}
      </button>
    </div>
  );
}

function PreferencesSection() {
  const [saving, setSaving] = useState(false);
  const [minSalary, setMinSalary] = useState(20);
  const [dailyTarget, setDailyTarget] = useState(15);
  const [followUpDays, setFollowUpDays] = useState(5);
  const [approvalMode, setApprovalMode] = useState(false);
  const [keywords, setKeywords] = useState('AI, ML, LLM, GenAI, RAG, Machine Learning');

  const handleSave = async () => {
    setSaving(true);
    try {
      await API.put('/v1/settings', {
        'jobFilters.minSalaryLPA': Number(minSalary),
        'settings.dailyTarget': Number(dailyTarget),
        'settings.followUpDays': Number(followUpDays),
        'settings.approvalMode': approvalMode,
        'jobFilters.priorityKeywords': keywords.split(',').map((k) => k.trim()),
      });
      alert('Preferences saved!');
    } catch (err) {
      alert('Save failed: ' + err.message);
    }
    setSaving(false);
  };

  return (
    <div className="bg-white rounded-xl border p-6 space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Preferences</h3>
        <p className="text-sm text-gray-500">Target roles, locations, and salary expectations.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center gap-2">
            <DollarSign size={16} className="text-gray-400" /> Min Salary (LPA)
          </label>
          <input type="number" value={minSalary} onChange={(e) => setMinSalary(e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Daily Target</label>
          <input type="number" value={dailyTarget} onChange={(e) => setDailyTarget(e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Follow-up Days</label>
          <input type="number" value={followUpDays} onChange={(e) => setFollowUpDays(e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Approval Mode</label>
          <select value={approvalMode} onChange={(e) => setApprovalMode(e.target.value === 'true')} className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
            <option value="false">Off — Auto-send</option>
            <option value="true">On — Manual approval</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">Priority Keywords</label>
        <input type="text" value={keywords} onChange={(e) => setKeywords(e.target.value)} className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
        <p className="text-xs text-gray-400 mt-1">Comma-separated keywords that boost job matching scores.</p>
      </div>

      <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors">
        <Save size={16} /> {saving ? 'Saving...' : 'Save Preferences'}
      </button>
    </div>
  );
}

function NotificationsSection() {
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');

  const handleSave = async () => {
    setSaving(true);
    try {
      await API.put('/v1/settings', {
        telegramChatId: chatId,
        'settings.telegramNotify': enabled,
      });
      alert('Notification settings saved!');
    } catch (err) {
      alert('Save failed: ' + err.message);
    }
    setSaving(false);
  };

  return (
    <div className="bg-white rounded-xl border p-6 space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Notifications</h3>
        <p className="text-sm text-gray-500">Configure how you want to be notified.</p>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border">
          <div>
            <p className="text-sm font-medium text-gray-900">Telegram Notifications</p>
            <p className="text-xs text-gray-500">Get alerts for new jobs, replies, and errors.</p>
          </div>
          <label className="relative inline-flex items-center cursor-pointer">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="sr-only peer" />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-100 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600" />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Telegram Bot Token</label>
            <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="123456789:ABCdef..." className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Telegram Chat ID</label>
            <input type="text" value={chatId} onChange={(e) => setChatId(e.target.value)} placeholder="123456789" className="w-full px-3 py-2 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
        </div>
      </div>

      <button onClick={handleSave} disabled={saving} className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors">
        <Save size={16} /> {saving ? 'Saving...' : 'Save Notification Settings'}
      </button>
    </div>
  );
}
