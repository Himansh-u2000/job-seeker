import { useState, useEffect } from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import axios from 'axios';
import {
  LayoutDashboard,
  FileText,
  Send,
  Settings,
  Activity,
  Server,
  Wifi,
  WifiOff,
  Building2,
} from 'lucide-react';

const navItems = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Jobs Feed', to: '/jobs', icon: FileText },
  { label: 'Applications', to: '/applications', icon: Send },
  { label: 'Companies', to: '/companies', icon: Building2 },
  { label: 'Service Status', to: '/services', icon: Server },
  { label: 'Logs', to: '/logs', icon: Activity },
  { label: 'Settings', to: '/settings', icon: Settings },
];

export default function Layout() {
  const [systemOnline, setSystemOnline] = useState(true);

  useEffect(() => {
    async function check() {
      try {
        await axios.get('http://localhost:3000/health', { timeout: 3000 });
        setSystemOnline(true);
      } catch {
        setSystemOnline(false);
      }
    }
    check();
    const id = setInterval(check, 10000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r flex-shrink-0 fixed h-full z-20">
        <div className="p-5 border-b">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white">
              <Wifi size={18} />
            </div>
            <div>
              <h1 className="text-base font-bold text-gray-900 leading-tight">JobSeeker</h1>
              <p className="text-[11px] text-gray-400">Auto-Apply Platform</p>
            </div>
          </div>
        </div>
        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 shadow-sm'
                      : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  }`
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        {/* mini system status footer */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t bg-gray-50/50">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-gray-500">System</span>
            <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${systemOnline ? 'text-emerald-600' : 'text-rose-600'}`}>
              {systemOnline ? (
                <><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Online</>
              ) : (
                <><WifiOff size={12} /> Offline</>
              )}
            </span>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 ml-64">
        <header className="h-14 bg-white/80 backdrop-blur border-b flex items-center justify-between px-6 flex-shrink-0 sticky top-0 z-10">
          <h2 className="text-sm font-medium text-gray-600">India / Remote Jobs</h2>
          <div className="flex items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
              systemOnline ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-700 border-rose-200'
            }`}>
              {systemOnline ? (
                <><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> System Online</>
              ) : (
                <><WifiOff size={12} /> System Offline</>
              )}
            </span>
          </div>
</header>
        <main className="flex-1 p-6 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
