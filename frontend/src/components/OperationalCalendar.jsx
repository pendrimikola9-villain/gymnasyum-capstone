import { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Plus,
  User,
  Image as ImageIcon,
} from 'lucide-react';
import { formatDateTime } from '../utils/dateFormat';

const DAY_NAMES = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function toLocalDateKey(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatReadableDate(dateKey) {
  if (!dateKey) return '-';
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  return `${d} ${MONTH_NAMES[m - 1]} ${y}`;
}

function normalizeScale(rec) {
  if (rec === 'weekly') return 'weekly';
  if (rec === 'monthly') return 'monthly';
  return 'daily';
}

export default function OperationalCalendar({
  tasks = [],
  role = 'staff',
  staffs = [],
  darkMode = false,
  onSelectTask,
  onQuickSchedule,
}) {
  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  // Filter kalender
  const [filterStaff, setFilterStaff] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterScale, setFilterScale] = useState('all');

  const cardSurface = darkMode
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-blue-200/90 text-slate-900 shadow-[0_4px_20px_rgba(23,37,84,0.06)]';

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchStaff =
        role !== 'admin' || filterStaff === 'all' || String(t.assigned_to) === filterStaff;
      const matchStatus =
        filterStatus === 'all'
          ? true
          : filterStatus === 'completed'
          ? t.status === 'completed'
          : t.status !== 'completed';
      const matchScale =
        filterScale === 'all' || normalizeScale(t.recurrence) === filterScale;
      return matchStaff && matchStatus && matchScale;
    });
  }, [tasks, role, filterStaff, filterStatus, filterScale]);

  // Kelompokkan tugas berdasarkan tanggal lokal (scheduled_start)
  const tasksByDate = useMemo(() => {
    const map = {};
    filteredTasks.forEach((task) => {
      const startKey = toLocalDateKey(task.scheduled_start || task.due_at);
      if (!startKey) return;
      if (!map[startKey]) map[startKey] = [];
      map[startKey].push(task);
    });

    Object.keys(map).forEach((k) => {
      map[k].sort(
        (a, b) =>
          new Date(a.scheduled_start || a.due_at).getTime() -
          new Date(b.scheduled_start || b.due_at).getTime()
      );
    });
    return map;
  }, [filteredTasks]);

  // Susun sel kalender (Senin sebagai hari pertama)
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    // JS getDay(): 0 = Minggu, 1 = Senin ... 6 = Sabtu -> ubah ke 0 = Senin ... 6 = Minggu
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const totalDays = lastDayOfMonth.getDate();

    const cells = [];

    // Hari dari bulan sebelumnya
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      cells.push({
        date: d,
        dateKey: toLocalDateKey(d),
        inCurrentMonth: false,
      });
    }

    // Hari pada bulan aktif
    for (let day = 1; day <= totalDays; day++) {
      const d = new Date(year, month, day);
      cells.push({
        date: d,
        dateKey: toLocalDateKey(d),
        inCurrentMonth: true,
      });
    }

    // Lengkapi sisa baris hingga kelipatan 7
    while (cells.length % 7 !== 0) {
      const nextIndex = cells.length - (startOffset + totalDays) + 1;
      const d = new Date(year, month + 1, nextIndex);
      cells.push({
        date: d,
        dateKey: toLocalDateKey(d),
        inCurrentMonth: false,
      });
    }

    return cells;
  }, [currentMonth]);

  const selectedDayTasks = useMemo(
    () => tasksByDate[selectedDateKey] || [],
    [tasksByDate, selectedDateKey]
  );

  // Ringkasan jumlah tugas di bulan yang sedang dibuka
  const monthlyStats = useMemo(() => {
    const ymPrefix = `${currentMonth.getFullYear()}-${String(
      currentMonth.getMonth() + 1
    ).padStart(2, '0')}`;
    const inMonth = filteredTasks.filter((t) =>
      toLocalDateKey(t.scheduled_start || t.due_at).startsWith(ymPrefix)
    );
    const completed = inMonth.filter((t) => t.status === 'completed').length;
    const active = inMonth.length - completed;
    return { total: inMonth.length, completed, active };
  }, [filteredTasks, currentMonth]);

  const goPrevMonth = () => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const goNextMonth = () => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const goToday = () => {
    const now = new Date();
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDateKey(toLocalDateKey(now));
  };

  const getTaskPillStyle = (task) => {
    if (task.status === 'completed') {
      return darkMode
        ? 'bg-teal-950/90 text-teal-300 border-teal-800'
        : 'bg-teal-50 text-[#0D9488] border-teal-200';
    }
    if (task.risk_label === 'At Risk') {
      return darkMode
        ? 'bg-red-950/90 text-red-300 border-red-800'
        : 'bg-red-50 text-red-700 border-red-200';
    }
    if (task.risk_label === 'Need Attention') {
      return darkMode
        ? 'bg-amber-950/90 text-amber-300 border-amber-800'
        : 'bg-amber-50 text-[#D97706] border-amber-200';
    }
    return darkMode
      ? 'bg-blue-950/90 text-blue-300 border-blue-800'
      : 'bg-blue-50 text-[#2563EB] border-blue-200';
  };

  const getScaleLabel = (rec) => {
    const s = normalizeScale(rec);
    if (s === 'weekly') return 'Mingguan';
    if (s === 'monthly') return 'Bulanan';
    return 'Harian';
  };

  return (
    <div className="space-y-6">
      {/* Header & Ringkasan Bulan */}
      <div
        className={`rounded-2xl border p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${cardSurface}`}
      >
        <div className="flex items-center gap-3">
          <div
            className={`p-2.5 rounded-xl ${
              darkMode ? 'bg-blue-950 text-blue-300' : 'bg-blue-50 text-[#2563EB]'
            }`}
          >
            <CalendarIcon className="w-5 h-5" />
          </div>
          <div>
            <h1
              className={`text-xl sm:text-2xl font-bold ${
                darkMode ? 'text-white' : 'text-[#172554]'
              }`}
            >
              Kalender Jadwal Operasional
            </h1>
            <p className={`text-xs mt-0.5 ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
              {role === 'admin'
                ? 'Pantau distribusi jadwal shift seluruh staf OB dan klik tanggal untuk menambah penugasan.'
                : 'Lihat jadwal kebersihan dan perawatan alat harian, mingguan, serta bulanan dalam tampilan kalender.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span
            className={`px-3 py-1.5 rounded-full border ${
              darkMode
                ? 'bg-slate-800 border-slate-700 text-slate-200'
                : 'bg-[#F4F8FD] border-blue-200 text-[#172554]'
            }`}
          >
            Bulan Ini: {monthlyStats.total} Tugas
          </span>
          <span
            className={`px-3 py-1.5 rounded-full border ${
              darkMode
                ? 'bg-blue-950/80 border-blue-800 text-blue-300'
                : 'bg-blue-50 border-blue-200 text-[#2563EB]'
            }`}
          >
            Aktif: {monthlyStats.active}
          </span>
          <span
            className={`px-3 py-1.5 rounded-full border ${
              darkMode
                ? 'bg-teal-950/80 border-teal-800 text-teal-300'
                : 'bg-teal-50 border-teal-200 text-[#0D9488]'
            }`}
          >
            Selesai: {monthlyStats.completed}
          </span>
        </div>
      </div>

      {/* Bar Kontrol Bulan & Filter */}
      <div
        className={`rounded-2xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${cardSurface}`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrevMonth}
            className={`p-2 rounded-xl border transition ${
              darkMode
                ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                : 'border-blue-200 hover:bg-blue-50 text-[#172554]'
            }`}
            title="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <h2
            className={`min-w-[165px] text-center font-bold text-base ${
              darkMode ? 'text-white' : 'text-[#172554]'
            }`}
          >
            {MONTH_NAMES[currentMonth.getMonth()]} {currentMonth.getFullYear()}
          </h2>

          <button
            type="button"
            onClick={goNextMonth}
            className={`p-2 rounded-xl border transition ${
              darkMode
                ? 'border-slate-700 hover:bg-slate-800 text-slate-200'
                : 'border-blue-200 hover:bg-blue-50 text-[#172554]'
            }`}
            title="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={goToday}
            className="ml-1 px-3 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition"
          >
            Hari Ini
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {role === 'admin' && staffs.length > 0 && (
            <select
              value={filterStaff}
              onChange={(e) => setFilterStaff(e.target.value)}
              className={`border rounded-xl px-3 py-2 text-xs font-medium ${
                darkMode
                  ? 'bg-slate-800 border-slate-700 text-slate-200'
                  : 'bg-[#F8FAFC] border-slate-300 text-slate-700'
              }`}
            >
              <option value="all">Semua Staf OB</option>
              {staffs.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={filterScale}
            onChange={(e) => setFilterScale(e.target.value)}
            className={`border rounded-xl px-3 py-2 text-xs font-medium ${
              darkMode
                ? 'bg-slate-800 border-slate-700 text-slate-200'
                : 'bg-[#F8FAFC] border-slate-300 text-slate-700'
            }`}
          >
            <option value="all">Semua Skala</option>
            <option value="daily">Harian</option>
            <option value="weekly">Mingguan</option>
            <option value="monthly">Bulanan</option>
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className={`border rounded-xl px-3 py-2 text-xs font-medium ${
              darkMode
                ? 'bg-slate-800 border-slate-700 text-slate-200'
                : 'bg-[#F8FAFC] border-slate-300 text-slate-700'
            }`}
          >
            <option value="all">Semua Status</option>
            <option value="active">Belum Selesai</option>
            <option value="completed">Sudah Selesai</option>
          </select>
        </div>
      </div>

      {/* Layout Utama: Grid Kalender (Kiri/Atas) + Agenda Tanggal Terpilih (Kanan/Bawah) */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* Grid Kalender 7 Kolom */}
        <div className={`xl:col-span-8 rounded-2xl border overflow-hidden ${cardSurface}`}>
          <div
            className={`grid grid-cols-7 border-b text-center text-[11px] font-bold uppercase py-2.5 ${
              darkMode
                ? 'bg-slate-950 border-slate-800 text-slate-400'
                : 'bg-[#F4F8FD] border-blue-100 text-slate-600'
            }`}
          >
            {DAY_NAMES.map((dayName, idx) => (
              <div key={dayName} className={idx >= 5 ? 'text-[#2563EB]' : ''}>
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {calendarDays.map((cell, idx) => {
              const dayTasks = tasksByDate[cell.dateKey] || [];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDateKey;

              return (
                <button
                  key={`${cell.dateKey}-${idx}`}
                  type="button"
                  onClick={() => setSelectedDateKey(cell.dateKey)}
                  className={`min-h-[86px] sm:min-h-[102px] p-1.5 sm:p-2 border-b border-r text-left flex flex-col justify-between transition relative ${
                    darkMode ? 'border-slate-800' : 'border-slate-100'
                  } ${
                    !cell.inCurrentMonth
                      ? darkMode
                        ? 'bg-slate-950/60 text-slate-600'
                        : 'bg-slate-50/80 text-slate-400'
                      : darkMode
                      ? 'bg-slate-900 hover:bg-slate-800/80'
                      : 'bg-white hover:bg-blue-50/40'
                  } ${
                    isSelected
                      ? darkMode
                        ? 'ring-2 ring-inset ring-blue-500 bg-blue-950/30'
                        : 'ring-2 ring-inset ring-[#2563EB] bg-blue-50/50'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                        isToday
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : isSelected
                          ? darkMode
                            ? 'text-blue-300'
                            : 'text-[#2563EB]'
                          : ''
                      }`}
                    >
                      {cell.date.getDate()}
                    </span>

                    {dayTasks.length > 0 && (
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                          darkMode
                            ? 'bg-slate-800 text-slate-300'
                            : 'bg-blue-100/80 text-[#172554]'
                        }`}
                      >
                        {dayTasks.length}
                      </span>
                    )}
                  </div>

                  {/* Preview hingga 2 tugas di sel kalender */}
                  <div className="w-full space-y-1 mt-1 overflow-hidden">
                    {dayTasks.slice(0, 2).map((t) => (
                      <div
                        key={t.id}
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold truncate ${getTaskPillStyle(
                          t
                        )}`}
                      >
                        {t.title}
                      </div>
                    ))}
                    {dayTasks.length > 2 && (
                      <p
                        className={`text-[10px] font-semibold pl-1 ${
                          darkMode ? 'text-blue-300' : 'text-[#2563EB]'
                        }`}
                      >
                        +{dayTasks.length - 2} lainnya
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Legenda Warna */}
          <div
            className={`px-4 py-3 flex flex-wrap items-center gap-4 text-[11px] font-medium ${
              darkMode
                ? 'bg-slate-950/70 text-slate-400'
                : 'bg-[#F4F8FD] text-slate-600'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0D9488]" /> Selesai
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" /> On Track
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" /> Need Attention
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> At Risk
            </span>
          </div>
        </div>

        {/* Panel Agenda Detail Tanggal Terpilih */}
        <div className={`xl:col-span-4 rounded-2xl border p-5 space-y-4 ${cardSurface}`}>
          <div className="flex items-start justify-between gap-2 border-b border-blue-100/70 dark:border-slate-800 pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#2563EB]">
                Agenda Tanggal Terpilih
              </p>
              <h3
                className={`text-base font-bold mt-0.5 ${
                  darkMode ? 'text-white' : 'text-[#172554]'
                }`}
              >
                {formatReadableDate(selectedDateKey)}
              </h3>
            </div>

            {role === 'admin' && typeof onQuickSchedule === 'function' && (
              <button
                type="button"
                onClick={() => onQuickSchedule(selectedDateKey)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold transition shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" /> Jadwalkan
              </button>
            )}
          </div>

          {selectedDayTasks.length === 0 ? (
            <div
              className={`p-6 rounded-xl border border-dashed text-center space-y-2 ${
                darkMode
                  ? 'border-slate-700 bg-slate-950/50 text-slate-400'
                  : 'border-blue-200 bg-[#F4F8FD] text-slate-500'
              }`}
            >
              <p className="text-xs font-medium">
                Tidak ada jadwal tugas pada tanggal {formatReadableDate(selectedDateKey)}.
              </p>
              {role === 'admin' && typeof onQuickSchedule === 'function' && (
                <button
                  type="button"
                  onClick={() => onQuickSchedule(selectedDateKey)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah tugas di tanggal ini
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {selectedDayTasks.map((task) => {
                const isDone = task.status === 'completed';
                const checkedCount = (task.checklist_items || []).filter((i) => i.is_checked).length;
                const totalItems = (task.checklist_items || []).length;

                return (
                  <div
                    key={task.id}
                    className={`p-3.5 rounded-xl border space-y-2.5 transition ${
                      darkMode
                        ? 'bg-slate-950/70 border-slate-800 hover:border-blue-700'
                        : 'bg-[#F4F8FD] border-blue-100 hover:border-[#2563EB]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getTaskPillStyle(
                              task
                            )}`}
                          >
                            {isDone ? 'Selesai' : task.risk_label || 'On Track'}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              darkMode
                                ? 'bg-slate-800 text-slate-300'
                                : 'bg-white text-slate-600 border border-slate-200'
                            }`}
                          >
                            {getScaleLabel(task.recurrence)}
                          </span>
                        </div>
                        <h4
                          className={`text-sm font-bold pt-1 ${
                            darkMode ? 'text-white' : 'text-[#172554]'
                          }`}
                        >
                          {task.title}
                        </h4>
                      </div>

                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-1" />
                      ) : task.risk_label === 'At Risk' ? (
                        <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-1" />
                      ) : (
                        <Clock className="w-4 h-4 text-[#2563EB] shrink-0 mt-1" />
                      )}
                    </div>

                    <div
                      className={`text-[11px] space-y-1 ${
                        darkMode ? 'text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      {role === 'admin' && task.staff_name && (
                        <p className="flex items-center gap-1.5 font-medium">
                          <User className="w-3.5 h-3.5 text-[#2563EB]" /> Staf: {task.staff_name}
                        </p>
                      )}
                      <p>
                        Mulai: <span className="font-semibold">{formatDateTime(task.scheduled_start)}</span>
                      </p>
                      <p>
                        Tenggat: <span className="font-semibold">{formatDateTime(task.due_at)}</span>
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <span>
                          Progres Checklist:{' '}
                          <strong className={isDone ? 'text-[#0D9488]' : 'text-[#2563EB]'}>
                            {checkedCount}/{totalItems}
                          </strong>
                        </span>
                        {task.proof_photo_url && (
                          <span className="inline-flex items-center gap-1 text-[#0D9488] font-semibold">
                            <ImageIcon className="w-3.5 h-3.5" /> Ada Bukti
                          </span>
                        )}
                      </div>
                    </div>

                    {typeof onSelectTask === 'function' && (
                      <button
                        type="button"
                        onClick={() => onSelectTask(task)}
                        className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition ${
                          darkMode
                            ? 'bg-slate-800 hover:bg-blue-600 text-blue-300 hover:text-white'
                            : 'bg-white border border-blue-200 hover:bg-[#2563EB] hover:text-white text-[#2563EB]'
                        }`}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {role === 'admin' ? 'Lihat Rincian & Foto Bukti' : 'Buka Tugas'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}