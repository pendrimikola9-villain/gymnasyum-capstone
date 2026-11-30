import { useState, useEffect } from 'react';
import {
  Dumbbell,
  CheckCircle2,
  ShieldAlert,
  BarChart3,
  ArrowRight,
  MessageSquarePlus,
  Sparkles,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  CheckSquare,
  Square,
  Clock,
  Layers,
  X,
  Camera,
  ClipboardCheck,
} from 'lucide-react';
import api from '../api';

const HOLOGRAM_MODULES = [
  {
    id: 'kardio-monitor',
    pill: 'LIVE MONITOR',
    category: 'OPERASIONAL HARIAN • SHIFT PAGI',
    title: 'Monitoring Kebersihan Area Kardio & Treadmill',
    subtitle: 'Pelacakan checklist real-time, disinfeksi alat & status On Track',
    icon: ClipboardCheck,
    summary:
      'Memantau penyelesaian langkah pembersihan lantai karet treadmill, sepeda statis, dan sterilisasi konsol layar sebelum jam ramai pengunjung.',
    steps: [
      'Sapu dan pel seluruh lantai karet area treadmill & sepeda statis',
      'Lap konsol layar alat kardio menggunakan cairan disinfektan',
      'Pastikan handuk bersih dan tisu sanitasi tersedia di dispenser',
    ],
  },
  {
    id: 'ai-risk',
    pill: 'AI RISK ENGINE',
    category: 'PREDIKSI KETERLAMBATAN AI',
    title: 'Deteksi Dini Status Need Attention & At Risk',
    subtitle: 'Klasifikasi otomatis sisa waktu vs progres checklist lapangan',
    icon: ShieldAlert,
    summary:
      'Model Machine Learning membandingkan rasio waktu berjalan dengan persentase langkah checklist yang sudah dicentang untuk mencegah keterlambatan.',
    steps: [
      'Label On Track saat progres selaras dengan sisa waktu tenggat',
      'Peringatan Need Attention jika waktu terpakai >70% namun progres <50%',
      'Status At Risk otomatis muncul saat tugas melewati batas tenggat',
    ],
  },
  {
    id: 'proof-photo',
    pill: 'VERIFIKASI BUKTI',
    category: 'LAPORAN STAF LAPANGAN',
    title: 'Unggah Foto Bukti Penyelesaian Tugas',
    subtitle: 'Dokumentasi visual hasil sanitasi ruang ganti, loker & zona beban',
    icon: Camera,
    summary:
      'Staf lapangan dapat melampirkan foto bukti langsung dari ponsel saat menekan Tandai Selesai agar Admin dapat memverifikasi hasil kerja.',
    steps: [
      'Kompresi otomatis foto agar ringan dan cepat diunggah dari HP',
      'Tersimpan langsung pada riwayat tugas yang telah selesai',
      'Dapat diperiksa Admin melalui jendela Detail & Riwayat Tugas',
    ],
  },
  {
    id: 'smart-template',
    pill: 'SMART TEMPLATE',
    category: 'PENJADWALAN TERSTRUKTUR',
    title: 'Template Checklist & Estimasi Durasi Kerja',
    subtitle: 'Standarisasi langkah kerja OB dan pembagian jadwal tiap shift',
    icon: Clock,
    summary:
      'Admin dapat menyusun template checklist sekali saja lengkap dengan target estimasi menit pengerjaan, lalu menugaskannya berulang kali.',
    steps: [
      'Kelompokkan tugas berdasarkan kategori kebersihan atau pengecekan alat',
      'Tentukan estimasi durasi pengerjaan sebagai acuan evaluasi',
      'Salin otomatis seluruh butir checklist saat jadwal baru dibuat',
    ],
  },
  {
    id: 'ai-summary',
    pill: 'RINGKASAN AI',
    category: 'ANALISIS & EVALUASI ADMIN',
    title: 'Ringkasan Operasional Harian & Durasi Aktual',
    subtitle: 'Evaluasi perbandingan waktu nyata vs target template & ekspor CSV',
    icon: BarChart3,
    summary:
      'Generative AI menyusun ringkasan status seluruh tugas hari ini beserta rekomendasi penyesuaian jadwal bagi pengelola Gymnasyum.',
    steps: [
      'Sinkronisasi angka akurat dengan kartu statistik dasbor Admin',
      'Grafik perbandingan rata-rata durasi aktual vs estimasi waktu',
      'Unduh laporan daftar tugas terfilter dalam format CSV kapan saja',
    ],
  },
];

export default function LandingPage({ onEnterLogin }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [detailCard, setDetailCard] = useState(null);
  const [demoChecks, setDemoChecks] = useState([true, true, false]);

  const [senderName, setSenderName] = useState('');
  const [senderRole, setSenderRole] = useState('Pengunjung / Member Gym');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [feedbackAlert, setFeedbackAlert] = useState({ text: '', error: false });

  const total = HOLOGRAM_MODULES.length;

  useEffect(() => {
    if (isPaused || detailCard) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % total);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPaused, detailCard, total]);

  const handlePrev = () => setActiveIndex((prev) => (prev - 1 + total) % total);
  const handleNext = () => setActiveIndex((prev) => (prev + 1) % total);

  const getRelativeOffset = (index) => {
    let diff = index - activeIndex;
    if (diff > Math.floor(total / 2)) diff -= total;
    if (diff < -Math.floor(total / 2)) diff += total;
    return diff;
  };

  const checkedCount = demoChecks.filter(Boolean).length;
  const simProgress = Math.round((checkedCount / demoChecks.length) * 100);
  const simRisk =
    checkedCount === 3
      ? { label: 'On Track', cls: 'bg-teal-50 text-[#0D9488] border-teal-200' }
      : checkedCount === 2
      ? { label: 'Need Attention', cls: 'bg-amber-50 text-[#F59E0B] border-amber-200' }
      : { label: 'At Risk', cls: 'bg-red-50 text-red-700 border-red-200' };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    setSending(true);
    setFeedbackAlert({ text: '', error: false });
    try {
      await api.post('/feedbacks', {
        sender_name: senderName,
        sender_role: senderRole,
        message,
      });
      setSenderName('');
      setMessage('');
      setFeedbackAlert({
        text: 'Terima kasih! Masukan Anda telah tercatat dan akan ditinjau oleh Admin Gymnasyum.',
        error: false,
      });
    } catch (err) {
      setFeedbackAlert({
        text: err.response?.data?.message || 'Gagal mengirim masukan. Pastikan server Back-End aktif.',
        error: true,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#EEF4FB] text-slate-800 flex flex-col relative overflow-x-hidden"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(37, 99, 235, 0.065) 1px, transparent 1px), linear-gradient(to bottom, rgba(37, 99, 235, 0.065) 1px, transparent 1px)',
        backgroundSize: '36px 36px',
      }}
    >
      {/* Ambient Glow Lembut Biru & Teal di Bagian Atas + Belakang Hologram */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[760px] bg-[radial-gradient(ellipse_at_50%_18%,rgba(37,99,235,0.14),rgba(13,148,136,0.06)_45%,transparent_75%)]" />

      {/* Navbar Navy (#172554) */}
      <header className="sticky top-0 z-30 bg-[#172554] text-white shadow-sm border-b border-blue-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-[#2563EB] text-white shadow-sm">
              <Dumbbell className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base sm:text-lg tracking-tight block leading-none">
                Gymnasyum
              </span>
              <span className="text-[11px] text-blue-200">Operational Task Monitor</span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-blue-100">
            <a href="#modul-hologram" className="hover:text-white transition">Modul Sistem</a>
            <a href="#simulasi" className="hover:text-white transition">Simulasi Checklist</a>
            <a href="#fitur" className="hover:text-white transition">Fitur Utama</a>
            <a href="#masukan" className="hover:text-white transition">Kotak Masukan</a>
          </nav>

          <button
            onClick={onEnterLogin}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold transition shadow-sm"
          >
            Masuk / Daftar <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 pt-12 sm:pt-16 pb-6 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto text-center space-y-5">
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/90 border border-blue-200 text-[#2563EB] text-xs font-semibold shadow-2xs">
            <Sparkles className="w-3.5 h-3.5" /> Sistem Monitoring Operasional & Checklist Harian
          </span>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight text-[#172554]">
            Pastikan Kebersihan & Kesiapan Alat{' '}
            <span className="text-[#2563EB]">Gymnasyum</span> Terpantau Real-Time
          </h1>

          <p className="max-w-2xl mx-auto text-sm sm:text-base text-slate-600 leading-relaxed">
            Platform penjadwalan checklist staf operasional (OB), verifikasi foto bukti penyelesaian tugas, deteksi dini keterlambatan berbasis AI, serta ringkasan harian otomatis bagi pengelola gym.
          </p>

          <div className="pt-1 flex flex-wrap justify-center gap-3">
            <button
              onClick={onEnterLogin}
              className="flex items-center gap-2 px-6 py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-semibold text-sm shadow-md shadow-blue-600/25 transition transform hover:-translate-y-0.5"
            >
              Mulai Gunakan Aplikasi <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="#simulasi"
              className="px-6 py-3 rounded-xl bg-white hover:bg-blue-50/70 text-[#172554] font-semibold text-sm border border-blue-200 transition shadow-2xs"
            >
              Coba Simulasi Interaktif
            </a>
          </div>
        </div>
      </section>

      {/* ==================== HOLOGRAM 3D CAROUSEL DENGAN AMBIENT GLOW ==================== */}
      <section
        id="modul-hologram"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative z-10 py-8 sm:py-12 px-4 sm:px-6"
      >
        {/* Pendar Cahaya Proyeksi Hologram di Belakang Kartu Utama */}
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] sm:w-[680px] h-[240px] rounded-full bg-gradient-to-r from-[#2563EB]/20 via-[#0D9488]/15 to-[#2563EB]/20 blur-3xl" />

        <div className="relative max-w-6xl mx-auto">
          {/* Panggung 5 Kartu 3D dengan Kedalaman Rapi */}
          <div className="relative h-[250px] sm:h-[285px] flex items-center justify-center">
            {HOLOGRAM_MODULES.map((mod, idx) => {
              const offset = getRelativeOffset(idx);
              const Icon = mod.icon;
              const isCenter = offset === 0;
              const isOuter = Math.abs(offset) === 2;

              let translateX = 0;
              let scale = 1;
              let opacity = 1;
              let zIndex = 30;
              let filterBlur = 'none';

              if (offset === -1) {
                translateX = -275;
                scale = 0.86;
                opacity = 0.72;
                zIndex = 20;
                filterBlur = 'blur(0.6px)';
              } else if (offset === 1) {
                translateX = 275;
                scale = 0.86;
                opacity = 0.72;
                zIndex = 20;
                filterBlur = 'blur(0.6px)';
              } else if (offset === -2) {
                translateX = -475;
                scale = 0.74;
                opacity = 0.35;
                zIndex = 10;
                filterBlur = 'blur(1.4px)';
              } else if (offset === 2) {
                translateX = 475;
                scale = 0.74;
                opacity = 0.35;
                zIndex = 10;
                filterBlur = 'blur(1.4px)';
              }

              return (
                <div
                  key={mod.id}
                  onClick={() => {
                    if (isCenter) setDetailCard(mod);
                    else setActiveIndex(idx);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (isCenter) setDetailCard(mod);
                      else setActiveIndex(idx);
                    }
                  }}
                  style={{
                    transform: `translateX(${translateX}px) scale(${scale})`,
                    opacity,
                    zIndex,
                    filter: filterBlur,
                    transition:
                      'transform 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease, filter 500ms ease, box-shadow 500ms ease',
                  }}
                  className={`${isOuter ? 'hidden lg:block' : 'block'} absolute w-[92%] sm:w-[540px] md:w-[600px] rounded-3xl bg-white p-6 sm:p-8 cursor-pointer select-none ${
                    isCenter
                      ? 'border-2 border-[#2563EB] shadow-[0_24px_60px_rgba(37,99,235,0.18)]'
                      : 'border border-blue-200/80 shadow-md hover:opacity-90'
                  }`}
                >
                  <div className="flex items-center gap-5 sm:gap-7">
                    {/* Kotak Ikon Kiri dengan Lencana Pill */}
                    <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl bg-gradient-to-br from-blue-50 to-teal-50/70 border border-blue-100 flex flex-col items-center justify-center shrink-0 px-2">
                      <Icon className="w-9 h-9 sm:w-11 sm:h-11 text-[#2563EB] stroke-[2]" />
                      <span className="mt-2.5 px-2.5 py-0.5 rounded-md bg-[#2563EB] text-white text-[9px] sm:text-[10px] font-extrabold tracking-wider uppercase shadow-2xs">
                        {mod.pill}
                      </span>
                    </div>

                    {/* Konten Teks Kanan */}
                    <div className="flex-1 min-w-0 text-left space-y-1.5">
                      <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-[#2563EB] truncate">
                        {mod.category}
                      </p>
                      <h2 className="text-lg sm:text-2xl font-extrabold text-[#172554] leading-snug line-clamp-2">
                        {mod.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500 line-clamp-2">
                        {mod.subtitle}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Kontrol Panah & Indikator Pill di Bawah Carousel */}
          <div className="mt-5 flex flex-col items-center gap-3">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Kartu sebelumnya"
                className="w-10 h-10 rounded-full bg-white hover:bg-blue-50 border border-blue-200 text-slate-700 hover:text-[#2563EB] flex items-center justify-center shadow-sm transition"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2">
                {HOLOGRAM_MODULES.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-label={`Pilih modul ${i + 1}`}
                    onClick={() => setActiveIndex(i)}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      i === activeIndex
                        ? 'w-8 bg-[#2563EB]'
                        : 'w-2 bg-blue-200 hover:bg-blue-400'
                    }`}
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={handleNext}
                aria-label="Kartu berikutnya"
                className="w-10 h-10 rounded-full bg-white hover:bg-blue-50 border border-blue-200 text-slate-700 hover:text-[#2563EB] flex items-center justify-center shadow-sm transition"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500 text-center">
              Klik <span className="font-semibold text-[#2563EB]">card utama</span> untuk membuka detail modul & standar checklist, atau klik kartu samping untuk memutar
            </p>
          </div>
        </div>
      </section>

      {/* Simulasi Interaktif Checklist & Prediksi Risiko AI */}
      <section id="simulasi" className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-white rounded-3xl border border-blue-200/70 shadow-sm p-6 sm:p-8 grid md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-5 space-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2563EB]">
              <Clock className="w-4 h-4" /> Simulasi Interaktif
            </span>
            <h2 className="text-2xl font-bold text-[#172554]">
              Coba Checklist & Deteksi Risiko AI
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Centang langkah-langkah pekerjaan di samping untuk melihat bagaimana sistem menghitung progres dan memperbarui label risiko secara otomatis.
            </p>
          </div>

          <div className="md:col-span-7 bg-[#F4F8FD] border border-blue-100 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-[#172554]">Sanitasi Sore Area Beban</p>
                <p className="text-xs text-slate-500">Progres penyelesaian: {simProgress}%</p>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${simRisk.cls}`}>
                Status AI: {simRisk.label}
              </span>
            </div>

            <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#2563EB] transition-all duration-300"
                style={{ width: `${simProgress}%` }}
              />
            </div>

            <div className="space-y-2">
              {[
                'Susun kembali seluruh dumbbell & pelat beban sesuai urutan rak',
                'Lap matras latihan dan bangku bench press dengan cairan disinfektan',
                'Periksa ketegangan kabel mesin pulley & lampirkan foto bukti selesai',
              ].map((label, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    const next = [...demoChecks];
                    next[idx] = !next[idx];
                    setDemoChecks(next);
                  }}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left text-xs sm:text-sm transition ${
                    demoChecks[idx]
                      ? 'bg-teal-50/80 border-teal-200 text-slate-500'
                      : 'bg-white border-slate-200 text-slate-800 hover:border-[#2563EB]'
                  }`}
                >
                  {demoChecks[idx] ? (
                    <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <span className={demoChecks[idx] ? 'line-through' : ''}>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Fitur Utama */}
      <section id="fitur" className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#172554]">
            Fitur Utama Gymnasyum Task Monitor
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Seluruh alur kerja dirancang ringkas, jelas, dan mudah digunakan baik dari komputer maupun ponsel.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              icon: Smartphone,
              title: 'Checklist Staf & Foto Bukti',
              desc: 'Staf mencentang langkah kerja harian, melampirkan foto bukti selesai, dan mencatat to-do mandiri.',
              iconBg: 'bg-blue-50 text-[#2563EB]',
            },
            {
              icon: ShieldAlert,
              title: 'Deteksi Risiko Dini AI',
              desc: 'Klasifikasi otomatis On Track, Need Attention, dan At Risk agar keterlambatan segera tertangani.',
              iconBg: 'bg-teal-50 text-[#0D9488]',
            },
            {
              icon: BarChart3,
              title: 'Analisis Pola Keterlambatan',
              desc: 'Perbandingan durasi aktual vs estimasi template untuk membantu Admin menyusun jadwal optimal.',
              iconBg: 'bg-amber-50 text-[#F59E0B]',
            },
            {
              icon: CheckCircle2,
              title: 'Ringkasan Harian Otomatis',
              desc: 'Generative AI menyusun ringkasan kondisi tugas harian beserta saran tindakan praktis bagi Admin.',
              iconBg: 'bg-indigo-50 text-[#172554]',
            },
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="bg-white p-6 rounded-2xl border border-blue-200/70 hover:border-[#2563EB]/60 shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1 space-y-3"
              >
                <div className={`w-11 h-11 rounded-xl ${item.iconBg} flex items-center justify-center`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[#172554] text-base">{item.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Form Kotak Masukan */}
      <section id="masukan" className="relative z-10 py-14 px-4 sm:px-6 mt-auto">
        <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-blue-200/70 shadow-sm p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-1.5">
            <div className="inline-flex p-2.5 rounded-xl bg-blue-50 text-[#2563EB]">
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#172554]">Kotak Masukan & Saran Operasional</h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Sampaikan masukan terkait kebersihan fasilitas, peralatan gym, atau pengembangan sistem.
            </p>
          </div>

          {feedbackAlert.text && (
            <div
              className={`p-3.5 rounded-xl text-xs sm:text-sm font-medium ${
                feedbackAlert.error
                  ? 'bg-red-50 text-red-700 border border-red-200'
                  : 'bg-teal-50 text-[#0D9488] border border-teal-200'
              }`}
            >
              {feedbackAlert.text}
            </div>
          )}

          <form onSubmit={handleSubmitFeedback} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Anda</label>
                <input
                  type="text"
                  placeholder="Masukkan nama"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-[#F8FAFC] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Peran / Kategori</label>
                <select
                  value={senderRole}
                  onChange={(e) => setSenderRole(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-[#F8FAFC] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                >
                  <option value="Pengunjung / Member Gym">Pengunjung / Member Gym</option>
                  <option value="Staf Operasional">Staf Operasional</option>
                  <option value="Pengelola / Mitra">Pengelola / Mitra</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Masukan</label>
              <textarea
                rows="3"
                placeholder="Tuliskan saran atau masukan operasional di sini..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-[#F8FAFC] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                required
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="w-full py-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition shadow-sm"
            >
              {sending ? 'Mengirim Masukan...' : 'Kirim Masukan Sekarang'}
            </button>
          </form>
        </div>
      </section>

      <footer className="relative z-10 bg-[#172554] text-blue-200 text-xs text-center py-4 flex items-center justify-center gap-2">
        <Layers className="w-3.5 h-3.5 text-teal-300" />
        <span>© 2026 Gymnasyum Operational Task Monitor • Capstone Project</span>
      </footer>

      {/* Modal Detail Saat Card Utama Diklik */}
      {detailCard && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-xs font-bold uppercase text-[#2563EB]">{detailCard.category}</span>
                <h3 className="text-lg font-bold text-[#172554] mt-0.5">{detailCard.title}</h3>
              </div>
              <button
                onClick={() => setDetailCard(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{detailCard.summary}</p>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[#172554]">Alur & Standar Utama:</p>
              {detailCard.steps.map((step, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2.5 text-xs bg-[#F8FAFC] border border-slate-200 p-3 rounded-xl text-slate-700"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0" />
                  <span>{step}</span>
                </div>
              ))}
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                onClick={() => setDetailCard(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Tutup
              </button>
              <button
                onClick={() => {
                  setDetailCard(null);
                  onEnterLogin();
                }}
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold"
              >
                Masuk ke Sistem
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}