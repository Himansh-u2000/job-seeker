import { Outlet, NavLink } from 'react-router-dom';
import { LayoutDashboard, FileText, Send, Settings, Activity } from 'lucide-react';

const navItems = [
  { label: 'Dashboard', to: '/', icon: LayoutDashboard },
  { label: 'Jobs Feed', to: '/jobs', icon: FileText },
  { label: 'Applications', to: '/applications', icon: Send },
  { label: 'Logs', to: '/logs', icon: Activity },
  { label: 'Settings', to: '/settings', icon: Settings },
];

export default function Layout() {
  return (
    <div className="min-h-screen flex bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r flex-shrink-0">
        <div className="p-5 border-b">
          <h1 className="text-lg font-bold text-gray-900">JobSeeker</h1>
          <p className="text-xs text-gray-500">Auto-Apply Platform</p>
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
                  `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-700'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-white border-b flex items-center justify-between px-6 flex-shrink-0">
          <h2 className="text-sm font-medium text-gray-600">India / Remote Jobs</h2>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
              System Online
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
