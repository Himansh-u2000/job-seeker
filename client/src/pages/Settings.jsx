import { useEffect, useState } from 'react';
import {
  Upload, Shield, Bell, Save, FileText, DollarSign, MapPin,
  CheckCircle2, Loader2, AlertCircle, Sparkles, Tag, Briefcase,
  MapPin as MapPinIcon, Building2, X,
} from 'lucide-react';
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

/* ─── Resume Section ─────────────────────────────────────────── */
function ResumeSection() {
  const [rawText, setRawText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsedResume, setParsedResume] = useState(null);
  const [autoFilled, setAutoFilled] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [step, setStep] = useState(''); // '', 'saving', 'parsing', 'done', 'error'

  // Load existing resume on mount
  useEffect(() => {
    async function loadResume() {
      try {
        const { data } = await API.get('/v1/resume');
        if (data.baseResume?.rawText) {
          setRawText(data.baseResume.rawText);
        }
        if (data.parsedResume?.parsedAt) {
          setParsedResume(data.parsedResume);
          setStep('done');
        }
      } catch (err) {
        setLoadError(err.message);
      }
    }
    loadResume();
  }, []);

  const handleSave = async () => {
    if (!rawText.trim()) return;
    setParsing(true);
    setStep('saving');
    setAutoFilled(false);
    try {
      // Small delay to show the saving step
      await new Promise((r) => setTimeout(r, 300));
      setStep('parsing');

      const { data } = await API.post('/v1/settings/resume', { rawText });

      if (data.parsedResume) {
        setParsedResume(data.parsedResume);
        setAutoFilled(data.autoFilled || false);
        setStep('done');
      } else {
        setStep('error');
      }
    } catch (err) {
      setStep('error');
      setLoadError(err.message);
    }
    setParsing(false);
  };

  return (
    <div className="space-y-6">
      {/* Resume Input */}
      <div className="bg-white rounded-xl border p-6 space-y-5">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 mb-1">Base Resume</h3>
          <p className="text-sm text-gray-500">Paste your resume text. The AI will parse it and extract skills, roles, and locations.</p>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Resume Text</label>
          <textarea
            className="w-full h-48 p-3 rounded-lg border text-sm resize-y focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
            placeholder="Paste your resume content here..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
          />
        </div>

        {/* Parse progress */}
        {step && step !== 'done' && step !== 'error' && (
          <div className="flex items-center gap-3 p-3 rounded-lg bg-blue-50 border border-blue-100">
            <Loader2 size={16} className="text-blue-600 animate-spin" />
            <span className="text-sm text-blue-700 font-medium">
              {step === 'saving' && 'Saving resume text...'}
              {step === 'parsing' && 'AI is parsing your resume — extracting skills, roles, locations...'}
            </span>
          </div>
        )}

        {step === 'error' && (
          <div className="flex items-center gap-3 p-3 rounded-lg bg-red-50 border border-red-100">
            <AlertCircle size={16} className="text-red-600" />
            <span className="text-sm text-red-700">Parse failed: {loadError || 'Unknown error'}</span>
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            disabled={parsing || !rawText.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {parsing ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {parsing ? 'Parsing...' : 'Save & Parse Resume'}
          </button>
          {autoFilled && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-medium border border-emerald-200">
              <CheckCircle2 size={12} /> Preferences auto-filled
            </span>
          )}
        </div>
      </div>

      {/* Parsed Results */}
      {parsedResume && step === 'done' && (
        <div className="bg-white rounded-xl border p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-amber-500" />
            <h3 className="text-lg font-semibold text-gray-900">Extracted Data</h3>
            <span className="text-xs text-gray-400 ml-auto">
              Parsed {parsedResume.parsedAt ? new Date(parsedResume.parsedAt).toLocaleString() : 'just now'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Skills */}
            <ParsedField
              icon={Tag}
              label="Skills"
              count={parsedResume.skills?.length}
              items={parsedResume.skills}
              color="blue"
            />

            {/* Experience */}
            <ParsedField
              icon={Briefcase}
              label="Experience"
              value={parsedResume.experienceYears ? `${parsedResume.experienceYears} years` : 'Not specified'}
              color="violet"
            />

            {/* Target Roles */}
            <ParsedField
              icon={FileText}
              label="Target Roles"
              count={parsedResume.targetRoles?.length}
              items={parsedResume.targetRoles}
              color="indigo"
            />

            {/* Target Locations */}
            <ParsedField
              icon={MapPinIcon}
              label="Target Locations"
              count={parsedResume.targetLocations?.length}
              items={parsedResume.targetLocations}
              color="emerald"
            />

            {/* Salary */}
            <ParsedField
              icon={DollarSign}
              label="Salary Expectation"
              value={parsedResume.salaryExpectation || 'Not specified'}
              color="amber"
            />

            {/* Keywords */}
            <ParsedField
              icon={Sparkles}
              label="Keywords (for job matching)"
              count={parsedResume.keywords?.length}
              items={parsedResume.keywords}
              color="rose"
            />
          </div>

          {autoFilled && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-100 text-sm text-emerald-700">
              <strong>Auto-filled to Preferences:</strong> Priority keywords, minimum salary, and location priority were updated from your resume.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ParsedField({ icon: Icon, label, value, items, count, color }) {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    violet: 'bg-violet-50 text-violet-600 border-violet-100',
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    rose: 'bg-rose-50 text-rose-600 border-rose-100',
  };
  const tagColor = {
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    violet: 'bg-violet-50 text-violet-700 border-violet-200',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-700 border-amber-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <div className={`rounded-xl border p-4 ${colorMap[color]}`}>
      <div className="flex items-center gap-2 mb-2">
        <Icon size={14} />
        <span className="text-xs font-semibold uppercase tracking-wider">{label}</span>
        {count != null && (
          <span className="ml-auto px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/60">{count}</span>
        )}
      </div>
      {value && (
        <p className="text-sm font-semibold text-gray-900">{value}</p>
      )}
      {items && items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-1">
          {items.map((item, i) => (
            <span key={i} className={`px-2 py-0.5 rounded text-[11px] font-medium border ${tagColor[color]}`}>
              {item}
            </span>
          ))}
        </div>
      )}
      {items && items.length === 0 && (
        <p className="text-xs text-gray-400 italic">None found</p>
      )}
    </div>
  );
}

/* ─── Credentials Section ───────────────────────────────────── */
function CredentialsSection() {
  const [saving, setSaving] = useState(false);
  const [originalEmail, setOriginalEmail] = useState('');
  const [originalPass, setOriginalPass] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [testPass, setTestPass] = useState('');

  useEffect(() => {
    async function loadCreds() {
      try {
        const { data } = await API.get('/v1/settings');
        const u = data.user || {};
        if (u.email) setOriginalEmail(u.email);
        if (u.testEmail) setTestEmail(u.testEmail);
        if (u.emailCredentials?.original?.appPassword) setOriginalPass(u.emailCredentials.original.appPassword);
        if (u.emailCredentials?.test?.appPassword) setTestPass(u.emailCredentials.test.appPassword);
      } catch {}
    }
    loadCreds();
  }, []);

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

/* ─── Preferences Section ───────────────────────────────────── */
function PreferencesSection() {
  const [saving, setSaving] = useState(false);
  const [minSalary, setMinSalary] = useState(20);
  const [dailyTarget, setDailyTarget] = useState(15);
  const [followUpDays, setFollowUpDays] = useState(5);
  const [approvalMode, setApprovalMode] = useState(false);
  const [keywords, setKeywords] = useState('AI, ML, LLM, GenAI, RAG, Machine Learning');

  useEffect(() => {
    async function loadPrefs() {
      try {
        const { data } = await API.get('/v1/settings');
        const u = data.user || {};
        if (u.jobFilters?.priorityKeywords?.length) {
          setKeywords(u.jobFilters.priorityKeywords.join(', '));
        }
        if (u.jobFilters?.minSalaryLPA) {
          setMinSalary(u.jobFilters.minSalaryLPA);
        }
        if (u.settings?.dailyTarget) {
          setDailyTarget(u.settings.dailyTarget);
        }
        if (u.settings?.followUpDays) {
          setFollowUpDays(u.settings.followUpDays);
        }
        if (u.settings?.approvalMode !== undefined) {
          setApprovalMode(u.settings.approvalMode);
        }
      } catch {}
    }
    loadPrefs();
  }, []);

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

/* ─── Notifications Section ─────────────────────────────────── */
function NotificationsSection() {
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [token, setToken] = useState('');
  const [chatId, setChatId] = useState('');

  useEffect(() => {
    async function loadNotif() {
      try {
        const { data } = await API.get('/v1/settings');
        const u = data.user || {};
        if (u.settings?.telegramNotify !== undefined) setEnabled(u.settings.telegramNotify);
        if (u.telegramChatId) setChatId(u.telegramChatId);
        if (u.telegramBotToken) setToken(u.telegramBotToken);
      } catch {}
    }
    loadNotif();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await API.put('/v1/settings', {
        telegramChatId: chatId,
        telegramBotToken: token,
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
