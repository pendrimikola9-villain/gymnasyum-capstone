import { useState } from 'react';
import { Dumbbell, LogOut } from 'lucide-react';
import api from './api';
import AdminView from './components/AdminView';
import StaffView from './components/StaffView';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('gymnasyum_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [email, setEmail] = useState('admin@gymnasyum.id');
  const [password, setPassword] = useState('secret');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/login', { email, password });
      const { token, user: userData } = res.data.data;
      localStorage.setItem('gymnasyum_token', token);
      localStorage.setItem('gymnasyum_user', JSON.stringify(userData));
      setUser(userData);
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal login. Pastikan server Back-End aktif.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('gymnasyum_token');
    localStorage.removeItem('gymnasyum_user');
    setUser(null);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="inline-flex p-3 rounded-xl bg-indigo-600 text-white">
              <Dumbbell className="w-7 h-7" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Gymnasyum Task Monitor</h1>
            <p className="text-xs text-slate-500">Sistem Monitoring Checklist & Risiko Tugas Operasional</p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 rounded-lg">{error}</div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg transition"
            >
              {loading ? 'Memproses...' : 'Masuk ke Aplikasi'}
            </button>
          </form>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <p className="text-[11px] text-slate-400 text-center">Akun Simulasi Cepat:</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@gymnasyum.id');
                  setPassword('secret');
                }}
                className="text-xs py-1.5 px-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 font-medium"
              >
                Admin Gymnasyum
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('budi@gymnasyum.id');
                  setPassword('secret');
                }}
                className="text-xs py-1.5 px-2 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-700 font-medium"
              >
                Staf OB (Budi)
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-indigo-600 text-white">
              <Dumbbell className="w-4 h-4" />
            </div>
            <span className="font-bold text-slate-800 text-sm sm:text-base">Gymnasyum Monitor</span>
            <span className="text-[11px] uppercase font-semibold px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
              {user.role}
            </span>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-red-600 transition"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>
      </header>

      <main>{user.role === 'admin' ? <AdminView /> : <StaffView user={user} />}</main>
    </div>
  );
}