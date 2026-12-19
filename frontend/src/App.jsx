import { useState, useEffect } from 'react';
import {
  Dumbbell,
  LogOut,
  Menu,
  X,
  ClipboardList,
  CalendarPlus,
  CalendarDays,
  BarChart3,
  MessageSquare,
  CheckSquare,
  ListTodo,
  Users,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  ShieldCheck,
  UserCheck,
  CheckCircle2,
  Sun,
  Moon,
  Clock,
} from 'lucide-react';
import api from './api';
import LandingPage from './components/LandingPage';
import AdminView from './components/AdminView';
import StaffView from './components/StaffView';

export default function App() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('gymnasyum_theme') || localStorage.getItem('theme');
    return saved === 'dark';
  });

  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    localStorage.setItem('gymnasyum_theme', darkMode ? 'dark' : 'light');
    localStorage.removeItem('theme');
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('gymnasyum_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      localStorage.removeItem('gymnasyum_user');
      return null;
    }
  });

  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [adminMenu, setAdminMenu] = useState('monitoring');
  const [staffMenu, setStaffMenu] = useState('tasks');

  const [selectedDemoRole, setSelectedDemoRole] = useState('admin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('admin@gymnasyum.id');
  const [password, setPassword] = useState('secret');
  const [registerRole, setRegisterRole] = useState('staff');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const selectDemoAccount = (role) => {
    setSelectedDemoRole(role);
    setError('');
    if (role === 'admin') {
      setEmail('admin@gymnasyum.id');
      setPassword('secret');
    } else {
      setEmail('budi@gymnasyum.id');
      setPassword('secret');
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        authMode === 'login'
          ? { email: email.trim(), password }
          : { name: name.trim(), email: email.trim(), password, role: registerRole };

      const res = await api.post(endpoint, payload);
      const { token, user: userData } = res.data.data;
      localStorage.setItem('gymnasyum_token', token);
      localStorage.setItem('gymnasyum_user', JSON.stringify(userData));
      setUser(userData);
      setAdminMenu('monitoring');
      setStaffMenu('tasks');
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'Gagal terhubung ke server. Pastikan server Back-End dan PostgreSQL aktif.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('gymnasyum_token');
    localStorage.removeItem('gymnasyum_user');
    setUser(null);
    setShowAuth(false);
    setSidebarOpen(false);
  };

  // 1. Landing Page (tanpa wrapper .dark-theme agar palet terang & gelap tidak bentrok)
  if (!user && !showAuth) {
    return (
      <LandingPage
        darkMode={darkMode}
        onToggleDarkMode={toggleDarkMode}
        onEnterLogin={() => {
          setAuthMode('login');
          setShowAuth(true);
        }}
      />
    );
  }

  // 2. Halaman Login & Register
  if (!user && showAuth) {
    return (
      <div
        className={`min-h-screen flex items-center justify-center p-4 sm:p-6 transition-colors duration-300 ${
          darkMode ? 'dark-theme bg-[#0B1120]' : 'bg-[#F4F7FB]'
        }`}
      >
        <div className="max-w-5xl w-full grid lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-slate-200 shadow-[0_12px_40px_rgba(15,23,42,0.08)]">
          {/* Panel Kiri */}
          <div
            className={`hidden lg:flex lg:col-span-5 flex-col justify-between p-8 ${
              darkMode
                ? 'bg-gradient-to-br from-[#0F172A] to-[#172554] border-r border-slate-800 text-slate-100'
                : 'bg-gradient-to-br from-[#172554] to-[#1E3A8A] text-white'
            }`}
          >
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2.5">
                <div
                  className={`p-2.5 rounded-xl shadow-sm ${
                    darkMode
                      ? 'bg-[#1E3A8A] text-blue-200 border border-blue-700/40'
                      : 'bg-[#2563EB] text-white'
                  }`}
                >
                  <Dumbbell className="w-6 h-6" />
                </div>
                <div>
                  <span className="font-bold text-lg block leading-none">Gymnasyum</span>
                  <span className={`text-xs ${darkMode ? 'text-slate-400' : 'text-blue-200'}`}>
                    Operational Task Monitor
                  </span>
                </div>
              </div>

              <h2 className="text-2xl font-extrabold leading-snug pt-3">
                Panel Kendali Kebersihan & Kesiapan Alat Gym
              </h2>
              <p className="text-xs text-blue-100 leading-relaxed">
                Masuk atau daftarkan akun operasional untuk mengelola jadwal checklist rutin, mengunggah foto bukti selesai, dan memantau analisis risiko AI.
              </p>
            </div>

            <div className="my-6 rounded-2xl bg-white/10 p-5 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
                Keunggulan Sistem
              </p>
              <div className="space-y-2.5 text-xs text-blue-50">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" />
                  <span>Penjadwalan rutin harian, mingguan & bulanan otomatis</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" />
                  <span>Upload foto bukti penyelesaian tugas oleh staf</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" />
                  <span>Ringkasan operasional harian & prediksi AI</span>
                </div>
              </div>
            </div>

            <p className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-blue-200/80'}`}>
              © 2026 Gymnasyum Task Monitor • Capstone Project
            </p>
          </div>

          {/* Panel Kanan: Form */}
          <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowAuth(false)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#2563EB] transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Halaman Utama
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleDarkMode}
                  title={darkMode ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
                  className="p-2 rounded-full bg-[#F4F8FD] text-slate-600 hover:text-[#2563EB] transition"
                >
                  {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
                </button>

                <div className="inline-flex p-1 rounded-xl bg-[#F4F7FB] text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setError('');
                    }}
                    className={`px-3.5 py-1.5 rounded-lg transition ${
                      authMode === 'login'
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setName('');
                      setEmail('');
                      setPassword('');
                      setError('');
                    }}
                    className={`px-3.5 py-1.5 rounded-lg transition ${
                      authMode === 'register'
                        ? 'bg-[#2563EB] text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Daftar Akun
                  </button>
                </div>
              </div>
            </div>

            <div>
              <h1 className="text-2xl font-bold text-[#172554]">
                {authMode === 'login' ? 'Masuk ke Dasbor Gymnasyum' : 'Buat Akun Operasional Baru'}
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                {authMode === 'login'
                  ? 'Gunakan akun demo cepat di bawah ini atau masukkan email Anda.'
                  : 'Lengkapi data diri untuk mendaftarkan akun Administrator atau Staf OB.'}
              </p>
            </div>

            {authMode === 'login' && (
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Akun Demo Cepat:
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => selectDemoAccount('admin')}
                    className={`p-3 rounded-xl border text-left transition flex items-center gap-2.5 ${
                      selectedDemoRole === 'admin'
                        ? darkMode
                          ? 'bg-blue-950/60 border-blue-500 text-white shadow-xs'
                          : 'bg-blue-50 border-[#2563EB] text-[#172554] shadow-xs'
                        : darkMode
                        ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-blue-500'
                        : 'bg-[#F8FAFC] border-slate-200 text-slate-600 hover:border-blue-300'
                    }`}
                  >
                    <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0" />
                    <div>
                      <p className="text-xs font-bold leading-tight">Admin Pengelola</p>
                      <p className="text-[10px] text-slate-500">admin@gymnasyum.id</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => selectDemoAccount('staff')}
                    className={`p-3 rounded-xl border text-left transition flex items-center gap-2.5 ${
                      selectedDemoRole === 'staff'
                        ? darkMode
                          ? 'bg-teal-950/60 border-teal-500 text-white shadow-xs'
                          : 'bg-teal-50 border-[#0D9488] text-[#172554] shadow-xs'
                        : darkMode
                        ? 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-teal-500'
                        : 'bg-[#F8FAFC] border-slate-200 text-slate-600 hover:border-teal-300'
                    }`}
                  >
                    <UserCheck className="w-5 h-5 text-[#0D9488] shrink-0" />
                    <div>
                      <p className="text-xs font-bold leading-tight">Staf OB (Budi)</p>
                      <p className="text-[10px] text-slate-500">budi@gymnasyum.id</p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3.5 rounded-xl">
                {error}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'register' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        placeholder="Nama lengkap"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full bg-[#F8FAFC] focus:bg-white border border-slate-300 focus:border-[#2563EB] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Peran Akun</label>
                    <select
                      value={registerRole}
                      onChange={(e) => setRegisterRole(e.target.value)}
                      className="w-full bg-[#F8FAFC] focus:bg-white border border-slate-300 focus:border-[#2563EB] rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    >
                      <option value="staff">Staf Operasional (OB)</option>
                      <option value="admin">Administrator Gym</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type="email"
                    placeholder="nama@gymnasyum.id"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-[#F8FAFC] focus:bg-white border border-slate-300 focus:border-[#2563EB] rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Kata Sandi</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Minimal 4 karakter"
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#F8FAFC] focus:bg-white border border-slate-300 focus:border-[#2563EB] rounded-xl pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:outline-none"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-[#2563EB]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition shadow-sm"
              >
                {loading
                  ? 'Memproses...'
                  : authMode === 'login'
                  ? 'Masuk ke Dasbor'
                  : 'Daftar & Masuk Sekarang'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const menus =
    user.role === 'admin'
      ? [
          { id: 'monitoring', label: 'Dasbor Monitoring & AI', icon: ClipboardList },
          { id: 'calendar', label: 'Kalender Operasional', icon: CalendarDays },
          { id: 'manage', label: 'Template & Penjadwalan', icon: CalendarPlus },
          { id: 'analytics', label: 'Analisis Keterlambatan', icon: BarChart3 },
          { id: 'feedbacks', label: 'Kotak Masukan', icon: MessageSquare },
          { id: 'users', label: 'Manajemen Akun & Staf', icon: Users },
        ]
      : [
          { id: 'tasks', label: 'Tugas Wajib Harian', icon: CheckSquare },
          { id: 'calendar', label: 'Kalender Jadwal', icon: CalendarDays },
          { id: 'todos', label: 'To-Do List Mandiri', icon: ListTodo },
          { id: 'feedback', label: 'Kirim Masukan', icon: MessageSquare },
        ];

  const activeMenu = user.role === 'admin' ? adminMenu : staffMenu;
  const setActiveMenu = (id) => {
    if (user.role === 'admin') setAdminMenu(id);
    else setStaffMenu(id);
    setSidebarOpen(false);
  };

  const formattedClock = currentTime.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const formattedDate = currentTime.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  // 3. Layout Utama Setelah Login
  return (
    <div
      className={`min-h-screen flex transition-colors duration-300 ${
        darkMode ? 'dark-theme bg-[#0B1120] text-slate-100' : 'bg-[#F4F7FB] text-slate-900'
      }`}
    >
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-slate-900/50 z-30 lg:hidden"
        />
      )}

      {/* Sidebar Kiri: Gelap Teduh (#0F172A) saat Mode Gelap, Navy (#172554) saat Mode Terang */}
      <aside
        className={`fixed inset-y-0 left-0 lg:sticky lg:top-0 lg:h-screen shrink-0 z-40 w-64 flex flex-col transition-all duration-200 ${
          darkMode
            ? 'bg-[#0F172A] text-slate-100 border-r border-slate-800 shadow-[4px_0_24px_rgba(2,6,23,0.45)]'
            : 'bg-[#172554] text-white shadow-lg'
        } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        <div
          className={`h-16 px-5 shrink-0 flex items-center justify-between border-b ${
            darkMode ? 'border-slate-800' : 'border-blue-900/60'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`p-2 rounded-lg ${
                darkMode
                  ? 'bg-[#1E3A8A] text-blue-200 border border-blue-700/40'
                  : 'bg-[#2563EB] text-white'
              }`}
            >
              <Dumbbell className="w-4 h-4" />
            </div>
            <div>
              <p className="font-bold text-sm leading-tight">Gymnasyum</p>
              <p className={`text-[11px] ${darkMode ? 'text-slate-400' : 'text-blue-300'}`}>
                Task Monitoring
              </p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-blue-200 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className={`px-5 py-4 shrink-0 border-b ${
            darkMode ? 'border-slate-800' : 'border-blue-900/60'
          }`}
        >
          <p className={`text-xs ${darkMode ? 'text-slate-400' : 'text-blue-300'}`}>Masuk sebagai</p>
          <p className="text-sm font-semibold truncate mt-0.5">{user.name}</p>
          <span
            className={`inline-block mt-1.5 text-[10px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded ${
              darkMode
                ? 'bg-blue-950/90 text-blue-300 border border-blue-800/60'
                : 'bg-blue-900 text-blue-200'
            }`}
          >
            {user.role === 'admin' ? 'Administrator' : 'Staf Operasional'}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {menus.map((item) => {
            const Icon = item.icon;
            const isActive = activeMenu === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveMenu(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? darkMode
                      ? 'bg-[#1E40AF] text-white shadow-sm'
                      : 'bg-[#2563EB] text-white shadow-sm'
                    : darkMode
                    ? 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    : 'text-blue-100 hover:bg-blue-900/60 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div
          className={`p-3 shrink-0 border-t ${
            darkMode ? 'border-slate-800 bg-[#0F172A]' : 'border-blue-900/60 bg-[#172554]'
          }`}
        >
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-red-300 hover:bg-red-950/50 hover:text-red-200 transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Aplikasi</span>
          </button>
        </div>
      </aside>

      {/* Konten Utama */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Terpadu */}
        <header className="bg-white border-b border-slate-200 h-14 px-4 sm:px-6 flex items-center justify-between sticky top-0 z-20">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-700 hover:bg-blue-50"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs">
              <Clock className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span className="font-bold text-[#172554] tabular-nums">{formattedClock}</span>
              <span className="hidden sm:inline text-slate-400">•</span>
              <span className="hidden sm:inline text-slate-500">{formattedDate}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleDarkMode}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F4F8FD] hover:bg-blue-100/70 text-xs font-semibold text-slate-700 transition"
            title={darkMode ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
          >
            {darkMode ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span>Mode Terang</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Mode Gelap</span>
              </>
            )}
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {user.role === 'admin' ? (
            <AdminView
              user={user}
              activeTab={adminMenu}
              setActiveTab={setAdminMenu}
              darkMode={darkMode}
            />
          ) : (
            <StaffView
              user={user}
              activeMenu={staffMenu}
              setActiveMenu={setStaffMenu}
              darkMode={darkMode}
            />
          )}
        </main>
      </div>
    </div>
  );
}