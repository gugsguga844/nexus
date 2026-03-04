'use client';

import { useAuth } from '@/lib/auth-context';

export default function SettingsPage() {
  const { user, signOut } = useAuth();

  return (
    <div className="p-8">
      <div className="mb-8">
        <h3 className="text-3xl font-black text-slate-900 tracking-tight">Account Settings</h3>
        <p className="text-slate-500 mt-1">Update your profile, security, and notification preferences.</p>
      </div>

      <div className="max-w-4xl space-y-8">
        {/* Account Information */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/50">
            <h4 className="font-bold text-slate-900">Account Information</h4>
          </div>
          <div className="p-6 space-y-6">
            <div className="flex items-center gap-6 pb-6 border-b border-slate-100">
              <div className="size-20 rounded-2xl bg-gradient-to-tr from-primary-workspace to-purple-500 flex items-center justify-center text-white text-2xl font-black">
                {user?.displayName?.split(' ').map((n) => n[0]).join('') || 'U'}
              </div>
              <div>
                <button className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-lg transition-all">
                  Change Avatar
                </button>
                <p className="text-xs text-slate-400 mt-2">JPG, GIF or PNG. Max size of 800K</p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold text-slate-700">Full Name</label>
                <input
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-workspace focus:outline-none text-slate-900"
                  type="text"
                  defaultValue={user?.displayName || ''}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="text-sm font-bold text-slate-700">Email Address</label>
                <input
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary-workspace focus:outline-none text-slate-900"
                  type="email"
                  defaultValue={user?.email || ''}
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button className="px-6 py-2.5 bg-primary-workspace text-white font-bold rounded-lg text-sm shadow-lg shadow-primary-workspace/20 hover:bg-blue-600 transition-all">
                Save Changes
              </button>
            </div>
          </div>
        </section>

        {/* Security */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/50">
            <h4 className="font-bold text-slate-900">Security</h4>
          </div>
          <div className="p-6 space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h5 className="font-bold text-slate-900">Password</h5>
                <p className="text-sm text-slate-500">Last changed 3 months ago.</p>
              </div>
              <button className="px-4 py-2 bg-white border border-slate-200 hover:border-primary-workspace hover:text-primary-workspace text-slate-700 font-bold text-xs rounded-lg transition-all">
                Update Password
              </button>
            </div>
            <div className="pt-6 border-t border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
              <div>
                <h5 className="font-bold text-slate-900">Two-Factor Authentication</h5>
                <p className="text-sm text-slate-500">Add an extra layer of security to your account.</p>
              </div>
              <button className="px-4 py-2 bg-slate-900 text-white font-bold text-xs rounded-lg hover:bg-slate-800 transition-all">
                Enable 2FA
              </button>
            </div>
          </div>
        </section>

        {/* Notifications */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/50">
            <h4 className="font-bold text-slate-900">Notifications</h4>
          </div>
          <div className="p-6 divide-y divide-slate-100">
            {[
              { title: 'Processing Completed', desc: 'Email me when a mind map is ready.', defaultChecked: true },
              { title: 'Credit Balance Alerts', desc: 'Notify me when I have less than 10 credits.', defaultChecked: true },
              { title: 'Newsletter & Tips', desc: 'Occasional updates on new features and use cases.', defaultChecked: false },
            ].map((item) => (
              <div key={item.title} className="py-4 first:pt-0 last:pb-0 flex items-center justify-between">
                <div>
                  <h5 className="font-bold text-slate-900">{item.title}</h5>
                  <p className="text-sm text-slate-500">{item.desc}</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input defaultChecked={item.defaultChecked} className="sr-only peer" type="checkbox" />
                  <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary-workspace" />
                </label>
              </div>
            ))}
          </div>
        </section>

        {/* Danger Zone */}
        <div className="pt-8 border-t border-slate-200">
          <button
            onClick={signOut}
            className="text-sm font-bold text-red-500 hover:text-red-600 transition-colors flex items-center gap-2"
          >
            <span className="material-symbols-outlined text-[18px]">delete_forever</span>
            Deactivate My Account
          </button>
        </div>
      </div>
      <div className="pb-12" />
    </div>
  );
}
