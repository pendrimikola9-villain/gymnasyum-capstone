import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CheckCircle2,
  Clock,
  Play,
  CheckSquare,
  Square,
  Camera,
  Plus,
  Trash2,
  MessageSquare,
  Send,
  ListTodo,
  Timer,
  X,
  RefreshCw,
  RotateCcw,
  History,
} from 'lucide-react';
import api from '../api';
import { formatDateTime } from '../utils/dateFormat';
import OperationalCalendar from './OperationalCalendar';

const CARD_CLASS =
  'bg-white rounded-2xl border border-blue-200/90 shadow-[0_4px_20px_rgba(23,37,84,0.06)] transition-all duration-300 hover:shadow-[0_10px_28px_rgba(37,99,235,0.10)]';

function normalizeScale(rec) {
  if (rec === 'weekly') return 'weekly';
  if (rec === 'monthly') return 'monthly';
  return 'daily';
}

function parseTimeMs(value) {
  if (!value) return null;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 640;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.65));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatElapsedTimer(totalSeconds) {
  const safeSec = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export default function StaffView({
  activeMenu,
  activeTab,
  setActiveMenu,
  user: userProp,
  darkMode = false,
}) {
  const currentTab = activeMenu || activeTab || 'tasks';

  const currentUser = useMemo(() => {
    if (userProp?.name) return userProp;
    try {
      const saved =
        localStorage.getItem('gymnasyum_user') || localStorage.getItem('user');
      return saved ? JSON.parse(saved) : { name: 'Staf Operasional', role: 'staff' };
    } catch {
      return { name: 'Staf Operasional', role: 'staff' };
    }
  }, [userProp]);

  const [tasks, setTasks] = useState([]);
  const [todos, setTodos] = useState([]);
  const [feedbacks, setFeedbacks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [notice, setNotice] = useState({ text: '', error: false });

  // Pemisahan tab Tugas Aktif vs Riwayat Selesai
  const [taskViewTab, setTaskViewTab] = useState('active');
  const [taskRecFilter, setTaskRecFilter] = useState('all');
  const [photoDrafts, setPhotoDrafts] = useState({});
  const [updatingTaskId, setUpdatingTaskId] = useState(null);

  const [newTodoTitle, setNewTodoTitle] = useState('');
  const [newTodoFreq, setNewTodoFreq] = useState('daily');
  const [todoFreqFilter, setTodoFreqFilter] = useState('all');
  const [savingTodo, setSavingTodo] = useState(false);
  const [togglingTodoId, setTogglingTodoId] = useState(null);
  const [deletingTodoId, setDeletingTodoId] = useState(null);
  const [resettingTodos, setResettingTodos] = useState(false);

  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);

  const autoStartingTaskIdsRef = useRef(new Set());
  const scrollTimeoutRef = useRef(null);

  const hasInProgressTasks = useMemo(
    () => tasks.some((t) => t.status === 'in_progress'),
    [tasks]
  );

  // Ticker hanya berjalan di tab tugas dan saat ada tugas in_progress
  useEffect(() => {
    if (currentTab !== 'tasks' || !hasInProgressTasks) return undefined;
    setNowTick(Date.now());
    const interval = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [currentTab, hasInProgressTasks]);

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) {
        clearTimeout(scrollTimeoutRef.current);
      }
    };
  }, []);

  const fetchStaffData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [tasksRes, todosRes, fbRes] = await Promise.all([
        api.get('/tasks'),
        api.get('/todos'),
        api.get('/feedbacks'),
      ]);
      setTasks(tasksRes.data.data || []);
      setTodos(todosRes.data.data || []);
      setFeedbacks(fbRes.data.data || []);
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memuat daftar tugas staf.',
        error: true,
      });
    } finally {
      if (!silent) setLoading(false);
      setInitialLoaded(true);
    }
  }, []);

  useEffect(() => {
    fetchStaffData(false);
  }, [fetchStaffData]);

  const handleOpenTaskFromCalendar = (task) => {
    setTaskViewTab(task.status === 'completed' ? 'history' : 'active');
    setTaskRecFilter('all');
    if (typeof setActiveMenu === 'function') {
      setActiveMenu('tasks');
    }
    setNotice({
      text: `Membuka jadwal "${task.title}" pada daftar tugas.`,
      error: false,
    });
    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }
    scrollTimeoutRef.current = setTimeout(() => {
      document.getElementById(`staff-task-${task.id}`)?.scrollIntoView({ behavior: 'smooth' });
    }, 120);
  };

  const handleToggleChecklistItem = async (task, item) => {
    if (task.status === 'completed') return;
    const nextChecked = !item.is_checked;
    const shouldAutoStart =
      nextChecked &&
      task.status === 'pending' &&
      !autoStartingTaskIdsRef.current.has(task.id);

    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              checklist_items: (t.checklist_items || []).map((ci) =>
                ci.id === item.id ? { ...ci, is_checked: nextChecked } : ci
              ),
            }
          : t
      )
    );

    if (shouldAutoStart) {
      autoStartingTaskIdsRef.current.add(task.id);
    }

    try {
      await api.patch(`/tasks/${task.id}/checklist/${item.id}`, {
        is_checked: nextChecked,
      });

      if (shouldAutoStart) {
        await api.patch(`/tasks/${task.id}/status`, { status: 'in_progress' });
        await fetchStaffData(true);
      }
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memperbarui butir checklist.',
        error: true,
      });
      await fetchStaffData(true);
    } finally {
      if (shouldAutoStart) {
        autoStartingTaskIdsRef.current.delete(task.id);
      }
    }
  };

  const handlePhotoUpload = async (taskId, file) => {
    if (!file) return;
    if (!file.type || !file.type.startsWith('image/')) {
      setNotice({
        text: 'Format file tidak didukung. Gunakan gambar JPG, PNG, atau WebP.',
        error: true,
      });
      return;
    }

    try {
      const compressedDataUrl = await compressImageToDataUrl(file);
      setPhotoDrafts((prev) => ({ ...prev, [taskId]: compressedDataUrl }));
      setNotice({ text: 'Foto bukti siap dilampirkan saat menyelesaikan tugas.', error: false });
    } catch {
      setNotice({ text: 'Gagal memproses file gambar. Gunakan format JPG/PNG.', error: true });
    }
  };

  const handleRemovePhotoDraft = (taskId) => {
    setPhotoDrafts((prev) => {
      if (!(taskId in prev)) return prev;
      const next = { ...prev };
      delete next[taskId];
      return next;
    });
  };

  const handleChangeTaskStatus = async (task, nextStatus) => {
    if (updatingTaskId === task.id) return;

    const items = task.checklist_items || [];
    const checkedCount = items.filter((i) => i.is_checked).length;

    if (nextStatus === 'completed' && items.length > 0 && checkedCount < items.length) {
      setNotice({
        text: `Selesaikan dan centang seluruh butir checklist (${checkedCount}/${items.length}) terlebih dahulu.`,
        error: true,
      });
      return;
    }

    setUpdatingTaskId(task.id);
    setNotice({ text: '', error: false });
    try {
      const res = await api.patch(`/tasks/${task.id}/status`, {
        status: nextStatus,
        proof_photo_url: photoDrafts[task.id] || task.proof_photo_url || null,
      });
      const autoNext = res.data?.data?.auto_created_next;

      if (nextStatus === 'completed') {
        handleRemovePhotoDraft(task.id);
      }

      setNotice({
        text:
          nextStatus === 'completed'
            ? autoNext
              ? `Tugas "${task.title}" selesai & dipindahkan ke tab Riwayat Selesai! Jadwal berikutnya otomatis dibuat.`
              : `Tugas "${task.title}" selesai & dipindahkan ke tab Riwayat Selesai!`
            : `Timer kerja dimulai untuk tugas "${task.title}".`,
        error: false,
      });
      await fetchStaffData(true);
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memperbarui status tugas.',
        error: true,
      });
    } finally {
      setUpdatingTaskId(null);
    }
  };

  const handleAddTodo = async (e) => {
    e.preventDefault();
    if (savingTodo || !newTodoTitle.trim()) return;
    setSavingTodo(true);
    try {
      await api.post('/todos', {
        title: newTodoTitle.trim(),
        frequency: newTodoFreq,
      });
      setNewTodoTitle('');
      await fetchStaffData(true);
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menambah catatan mandiri.',
        error: true,
      });
    } finally {
      setSavingTodo(false);
    }
  };

  const handleToggleTodo = async (todo) => {
    if (togglingTodoId === todo.id || deletingTodoId === todo.id) return;
    setTogglingTodoId(todo.id);
    try {
      await api.patch(`/todos/${todo.id}`, { is_done: !todo.is_done });
      await fetchStaffData(true);
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memperbarui status catatan.',
        error: true,
      });
    } finally {
      setTogglingTodoId(null);
    }
  };

  const handleDeleteTodo = async (todoId) => {
    if (deletingTodoId === todoId) return;
    setDeletingTodoId(todoId);
    try {
      await api.delete(`/todos/${todoId}`);
      await fetchStaffData(true);
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menghapus catatan.',
        error: true,
      });
    } finally {
      setDeletingTodoId(null);
    }
  };

  const handleResetCompletedTodos = async () => {
    const completedItems = todos.filter((t) => t.is_done);
    if (resettingTodos || completedItems.length === 0) return;

    const confirmed = window.confirm(
      `Reset ${completedItems.length} catatan mandiri yang sudah selesai kembali ke status aktif?`
    );
    if (!confirmed) return;

    setResettingTodos(true);
    try {
      const results = await Promise.allSettled(
        completedItems.map((item) => api.patch(`/todos/${item.id}`, { is_done: false }))
      );
      const succeeded = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - succeeded;

      if (failed === 0) {
        setNotice({
          text: `${succeeded} catatan mandiri berhasil di-reset kembali ke status aktif.`,
          error: false,
        });
      } else {
        setNotice({
          text: `${succeeded} catatan berhasil di-reset, tetapi ${failed} gagal diperbarui.`,
          error: true,
        });
      }
      await fetchStaffData(true);
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal melakukan reset catatan mandiri.',
        error: true,
      });
      await fetchStaffData(true);
    } finally {
      setResettingTodos(false);
    }
  };

  const handleSendFeedback = async (e) => {
    e.preventDefault();
    if (sendingFeedback || !feedbackMessage.trim()) return;
    setSendingFeedback(true);
    try {
      await api.post('/feedbacks', {
        sender_name: currentUser.name || 'Staf Operasional',
        sender_role: 'Staf Operasional (OB)',
        message: feedbackMessage.trim(),
      });
      setFeedbackMessage('');
      setNotice({
        text: 'Laporan kendala / masukan berhasil dikirim ke Admin.',
        error: false,
      });
      await fetchStaffData(true);
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal mengirim masukan.',
        error: true,
      });
    } finally {
      setSendingFeedback(false);
    }
  };

  const tasksByViewTab = useMemo(() => {
    const list = tasks.filter((t) =>
      taskViewTab === 'history' ? t.status === 'completed' : t.status !== 'completed'
    );
    if (taskViewTab === 'history') {
      return [...list].sort(
        (a, b) =>
          (parseTimeMs(b.completed_at || b.due_at) || 0) -
          (parseTimeMs(a.completed_at || a.due_at) || 0)
      );
    }
    return list;
  }, [tasks, taskViewTab]);

  const filteredTasks = useMemo(() => {
    if (taskRecFilter === 'all') return tasksByViewTab;
    return tasksByViewTab.filter((t) => normalizeScale(t.recurrence) === taskRecFilter);
  }, [tasksByViewTab, taskRecFilter]);

  const filteredTodos = useMemo(() => {
    if (todoFreqFilter === 'all') return todos;
    return todos.filter((todo) => (todo.frequency || 'daily') === todoFreqFilter);
  }, [todos, todoFreqFilter]);

  const getRiskBadge = (risk) => {
    if (risk === 'On Track') {
      return darkMode
        ? 'bg-teal-950/80 text-teal-300 border border-teal-700'
        : 'bg-teal-50 text-[#0D9488] border border-teal-200';
    }
    if (risk === 'Need Attention') {
      return darkMode
        ? 'bg-amber-950/80 text-amber-300 border border-amber-700'
        : 'bg-amber-50 text-[#D97706] border border-amber-200';
    }
    return darkMode
      ? 'bg-red-950/80 text-red-300 border border-red-700'
      : 'bg-red-50 text-red-700 border border-red-200';
  };

  const getRecurrenceBadge = (rec) => {
    const scale = normalizeScale(rec);
    if (scale === 'weekly') {
      return {
        label: 'Mingguan',
        cls: darkMode
          ? 'bg-purple-950/80 text-purple-300 border border-purple-700'
          : 'bg-purple-50 text-purple-700 border border-purple-200',
      };
    }
    if (scale === 'monthly') {
      return {
        label: 'Bulanan',
        cls: darkMode
          ? 'bg-amber-950/80 text-amber-300 border border-amber-700'
          : 'bg-amber-50 text-amber-700 border border-amber-200',
      };
    }
    return {
      label: 'Harian',
      cls: darkMode
        ? 'bg-blue-950/80 text-blue-300 border border-blue-700'
        : 'bg-blue-50 text-[#2563EB] border border-blue-200',
    };
  };

  const getFrequencyBadge = (freq) => {
    if (freq === 'weekly') {
      return {
        label: 'Mingguan',
        cls: darkMode
          ? 'bg-purple-950/80 text-purple-300 border border-purple-700'
          : 'bg-purple-100 text-purple-700 border border-purple-200',
      };
    }
    if (freq === 'monthly') {
      return {
        label: 'Bulanan',
        cls: darkMode
          ? 'bg-amber-950/80 text-amber-300 border border-amber-700'
          : 'bg-amber-100 text-amber-800 border border-amber-200',
      };
    }
    return {
      label: 'Harian',
      cls: darkMode
        ? 'bg-blue-950/80 text-blue-300 border border-blue-700'
        : 'bg-blue-100 text-[#2563EB] border border-blue-200',
    };
  };

  const completedTasksCount = useMemo(
    () => tasks.filter((t) => t.status === 'completed').length,
    [tasks]
  );
  const activeTasksCount = tasks.length - completedTasksCount;
  const completedTodosCount = useMemo(
    () => todos.filter((t) => t.is_done).length,
    [todos]
  );

  const isInitialLoading = !initialLoaded && loading;

  const renderLoadingState = (message) => (
    <div className={`${CARD_CLASS} p-8 text-center text-xs text-slate-500 flex flex-col items-center justify-center gap-2.5`}>
      <RefreshCw className="w-5 h-5 animate-spin text-[#2563EB]" />
      <p className="font-medium">{message}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      {notice.text && (
        <div
          className={`p-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between gap-3 shadow-sm ${
            notice.error
              ? 'bg-red-50 text-red-700 border border-red-200'
              : 'bg-teal-50 text-[#0D9488] border border-teal-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            aria-label="Tutup notifikasi"
            onClick={() => setNotice({ text: '', error: false })}
            className="shrink-0 opacity-80 hover:opacity-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== TAB KALENDER JADWAL STAF ==================== */}
      {currentTab === 'calendar' && (
        <OperationalCalendar
          tasks={tasks}
          role="staff"
          darkMode={darkMode}
          onSelectTask={handleOpenTaskFromCalendar}
        />
      )}

      {/* ==================== TAB TO-DO LIST MANDIRI ==================== */}
      {currentTab === 'todos' && (
        <div className="space-y-5">
          <div className={`${CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-[#2563EB]">
                <ListTodo className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                  Catatan Tugas Mandiri (To-Do List)
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {todos.length - completedTodosCount} aktif • {completedTodosCount} selesai • Auto-reset otomatis sesuai skala Harian/Mingguan/Bulanan
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {completedTodosCount > 0 && (
                <button
                  type="button"
                  disabled={resettingTodos}
                  onClick={handleResetCompletedTodos}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-teal-50 border border-teal-200 text-[#0D9488] text-xs font-semibold hover:bg-[#0D9488] hover:text-white transition disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${resettingTodos ? 'animate-spin' : ''}`} />
                  {resettingTodos ? 'Mereset...' : `Reset Selesai (${completedTodosCount})`}
                </button>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={() => fetchStaffData(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 transition disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan Catatan
              </button>
            </div>
          </div>

          <div className={`${CARD_CLASS} p-5 sm:p-6 space-y-5`}>
            <form onSubmit={handleAddTodo} className="grid sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                placeholder="Tulis rencana kerja mandiri (misal: Bersihkan kaca besar area kardio)..."
                value={newTodoTitle}
                onChange={(e) => setNewTodoTitle(e.target.value)}
                className="sm:col-span-7 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-[#F8FAFC] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                required
              />
              <select
                value={newTodoFreq}
                onChange={(e) => setNewTodoFreq(e.target.value)}
                className="sm:col-span-3 border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-[#F8FAFC] focus:bg-white focus:border-[#2563EB] focus:outline-none"
              >
                <option value="daily">Skala: Harian</option>
                <option value="weekly">Skala: Mingguan</option>
                <option value="monthly">Skala: Bulanan</option>
              </select>
              <button
                type="submit"
                disabled={savingTodo}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" /> {savingTodo ? 'Menyimpan...' : 'Tambah'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `Semua (${todos.length})` },
                {
                  id: 'daily',
                  label: `Harian (${todos.filter((t) => (t.frequency || 'daily') === 'daily').length})`,
                },
                {
                  id: 'weekly',
                  label: `Mingguan (${todos.filter((t) => t.frequency === 'weekly').length})`,
                },
                {
                  id: 'monthly',
                  label: `Bulanan (${todos.filter((t) => t.frequency === 'monthly').length})`,
                },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTodoFreqFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    todoFreqFilter === pill.id
                      ? 'bg-[#172554] text-white shadow-sm'
                      : 'bg-[#F4F8FD] text-slate-600 border border-blue-100 hover:bg-blue-50'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {isInitialLoading ? (
              <div className="text-xs text-slate-500 text-center py-8 bg-[#F4F8FD] rounded-xl border border-blue-100 flex items-center justify-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Memuat catatan mandiri...</span>
              </div>
            ) : filteredTodos.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8 bg-[#F4F8FD] rounded-xl border border-blue-100">
                Belum ada catatan mandiri pada kategori skala ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {filteredTodos.map((todo) => {
                  const freqBadge = getFrequencyBadge(todo.frequency || 'daily');
                  const isBusy = togglingTodoId === todo.id || deletingTodoId === todo.id;
                  return (
                    <div
                      key={todo.id}
                      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition ${
                        todo.is_done
                          ? 'bg-teal-50/40 border-teal-200'
                          : 'bg-[#F4F8FD] border-blue-100'
                      }`}
                    >
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleToggleTodo(todo)}
                        className="flex items-center gap-3 text-left flex-1 min-w-0 disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {todo.is_done ? (
                          <CheckSquare className="w-5 h-5 text-[#0D9488] shrink-0" />
                        ) : (
                          <Square className="w-5 h-5 text-[#2563EB] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p
                              className={`text-xs sm:text-sm font-semibold ${
                                todo.is_done ? 'line-through text-slate-400' : 'text-slate-900'
                              }`}
                            >
                              {todo.title}
                            </p>
                            <span
                              className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold ${freqBadge.cls}`}
                            >
                              {freqBadge.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            {formatDateTime(todo.created_at)}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteTodo(todo.id)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Hapus catatan"
                        aria-label={`Hapus catatan ${todo.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB KOTAK MASUKAN & BALASAN ADMIN ==================== */}
      {(currentTab === 'feedback' || currentTab === 'feedbacks') && (
        <div className="space-y-5">
          <div className={`${CARD_CLASS} p-5 flex items-center gap-3`}>
            <div className="p-2.5 rounded-xl bg-amber-50 text-[#F59E0B]">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                Kirim Laporan Kendala / Masukan ke Admin
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Laporkan stok perlengkapan habis, kerusakan alat, atau kendala jadwal shift.
              </p>
            </div>
          </div>

          <form onSubmit={handleSendFeedback} className={`${CARD_CLASS} p-5 sm:p-6 space-y-4`}>
            <textarea
              rows="3"
              placeholder="Tuliskan kendala operasional di lapangan..."
              value={feedbackMessage}
              onChange={(e) => setFeedbackMessage(e.target.value)}
              className="w-full border border-slate-300 rounded-xl p-3.5 text-sm bg-[#F8FAFC] focus:bg-white focus:border-[#2563EB] focus:outline-none"
              required
            />

            <button
              type="submit"
              disabled={sendingFeedback}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#172554] hover:bg-blue-950 text-white text-xs sm:text-sm font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Send className="w-4 h-4" />
              {sendingFeedback ? 'Mengirim...' : 'Kirim Laporan Sekarang'}
            </button>
          </form>

          <div className={`${CARD_CLASS} p-5 sm:p-6 space-y-4`}>
            <h2 className="font-bold text-base text-[#172554]">
              Riwayat Laporan & Balasan Admin ({feedbacks.length})
            </h2>

            {isInitialLoading ? (
              <div className="text-xs text-slate-500 flex items-center gap-2 py-4">
                <RefreshCw className="w-4 h-4 animate-spin text-[#2563EB]" />
                <span>Memuat riwayat laporan...</span>
              </div>
            ) : feedbacks.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada laporan yang kamu kirimkan.</p>
            ) : (
              <div className="space-y-3">
                {feedbacks.map((fb) => {
                  const isResolved = (fb.status || 'pending') === 'resolved';
                  return (
                    <div
                      key={fb.id}
                      className={`p-4 rounded-xl border border-l-4 space-y-2 ${
                        isResolved
                          ? 'border-teal-200 border-l-[#0D9488] bg-teal-50/30'
                          : 'border-slate-200 border-l-[#F59E0B] bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-500">{formatDateTime(fb.created_at)}</span>
                        <span
                          className={`whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            isResolved
                              ? 'bg-teal-100 text-[#0D9488]'
                              : 'bg-amber-100 text-[#F59E0B]'
                          }`}
                        >
                          {isResolved ? 'Sudah Diatasi Admin' : 'Menunggu Tindak Lanjut'}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-800">{fb.message}</p>
                      {fb.admin_reply && (
                        <div className="p-3 rounded-lg bg-white border border-teal-200 text-xs space-y-1">
                          <p className="font-bold text-[#0D9488]">
                            Balasan Admin ({formatDateTime(fb.replied_at)}):
                          </p>
                          <p className="text-slate-700">{fb.admin_reply}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB TUGAS AKTIF & RIWAYAT SELESAI ==================== */}
      {currentTab === 'tasks' && (
        <div className="space-y-5">
          <div className={`${CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                Daftar Tugas Operasional — {currentUser.name || 'Staf Operasional'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeTasksCount} tugas aktif berjalan • {completedTasksCount} tugas tersimpan di riwayat selesai
              </p>
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => fetchStaffData(false)}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 transition disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan Tugas
            </button>
          </div>

          {/* Sakelar Utama: Tugas Aktif vs Riwayat Selesai */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex p-1 rounded-xl bg-white border border-blue-200 shadow-sm self-start">
              <button
                type="button"
                onClick={() => setTaskViewTab('active')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${
                  taskViewTab === 'active'
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-blue-50'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                Tugas Aktif
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] ${
                    taskViewTab === 'active'
                      ? 'bg-white/20 text-white'
                      : 'bg-blue-100 text-[#2563EB]'
                  }`}
                >
                  {activeTasksCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTaskViewTab('history')}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${
                  taskViewTab === 'history'
                    ? 'bg-[#0D9488] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-teal-50'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Riwayat Selesai
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] ${
                    taskViewTab === 'history'
                      ? 'bg-white/20 text-white'
                      : 'bg-teal-100 text-[#0D9488]'
                  }`}
                >
                  {completedTasksCount}
                </span>
              </button>
            </div>

            {/* Filter Skala Jadwal sesuai Tab Aktif */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `Semua (${tasksByViewTab.length})` },
                {
                  id: 'daily',
                  label: `Harian (${tasksByViewTab.filter((t) => normalizeScale(t.recurrence) === 'daily').length})`,
                },
                {
                  id: 'weekly',
                  label: `Mingguan (${tasksByViewTab.filter((t) => normalizeScale(t.recurrence) === 'weekly').length})`,
                },
                {
                  id: 'monthly',
                  label: `Bulanan (${tasksByViewTab.filter((t) => normalizeScale(t.recurrence) === 'monthly').length})`,
                },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setTaskRecFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    taskRecFilter === pill.id
                      ? 'bg-[#172554] text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-blue-200 hover:bg-blue-50'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          </div>

          {isInitialLoading ? (
            renderLoadingState('Memuat daftar tugas operasional...')
          ) : filteredTasks.length === 0 ? (
            <div className={`${CARD_CLASS} p-8 text-center text-xs text-slate-500 space-y-1`}>
              <p className="font-semibold text-slate-700">
                {taskViewTab === 'active'
                  ? 'Tidak ada tugas aktif yang menunggu dikerjakan pada kategori ini.'
                  : 'Belum ada tugas pada tab Riwayat Selesai untuk kategori ini.'}
              </p>
              <p>
                {taskViewTab === 'active'
                  ? 'Semua tugas yang sudah ditandai selesai otomatis tersimpan di tab Riwayat Selesai.'
                  : 'Selesaikan tugas aktif terlebih dahulu untuk mencatat riwayat pengerjaan.'}
              </p>
            </div>
          ) : (
            <div className="grid lg:grid-cols-2 gap-5">
              {filteredTasks.map((task) => {
                const items = task.checklist_items || [];
                const checkedCount = items.filter((i) => i.is_checked).length;
                const totalItems = items.length;
                const progressPct =
                  totalItems > 0 ? Math.round((checkedCount / totalItems) * 100) : 0;

                const scheduledMs = parseTimeMs(task.scheduled_start);
                const dueMs = parseTimeMs(task.due_at);
                const parsedEstimate = Number(task.estimated_duration_minutes);
                const fallbackTargetMin =
                  scheduledMs !== null && dueMs !== null && dueMs > scheduledMs
                    ? Math.max(Math.round((dueMs - scheduledMs) / 60000), 15)
                    : 30;
                const targetMinutes =
                  Number.isFinite(parsedEstimate) && parsedEstimate > 0
                    ? parsedEstimate
                    : fallbackTargetMin;

                const startReferenceMs = parseTimeMs(task.started_at);
                const completedEndMs = parseTimeMs(task.completed_at);
                const hasRecordedDuration =
                  startReferenceMs !== null &&
                  completedEndMs !== null &&
                  completedEndMs >= startReferenceMs;

                const elapsedSeconds =
                  task.status === 'in_progress'
                    ? startReferenceMs !== null
                      ? Math.max(0, (nowTick - startReferenceMs) / 1000)
                      : 0
                    : task.status === 'completed' && hasRecordedDuration
                    ? (completedEndMs - startReferenceMs) / 1000
                    : null;

                const elapsedMinutes = elapsedSeconds !== null ? elapsedSeconds / 60 : null;
                const isOverTarget =
                  task.status === 'in_progress' &&
                  elapsedMinutes !== null &&
                  elapsedMinutes > targetMinutes;
                const isNearTarget =
                  task.status === 'in_progress' &&
                  !isOverTarget &&
                  elapsedMinutes !== null &&
                  elapsedMinutes >= targetMinutes * 0.8;

                const draftPhoto = photoDrafts[task.id];
                const previewPhoto = draftPhoto || task.proof_photo_url;
                const recBadge = getRecurrenceBadge(task.recurrence);

                const topAccent =
                  task.status === 'completed'
                    ? 'from-[#0D9488] to-teal-400'
                    : task.status === 'in_progress'
                    ? 'from-[#2563EB] to-blue-400'
                    : 'from-[#F59E0B] to-amber-400';

                return (
                  <div
                    id={`staff-task-${task.id}`}
                    key={task.id}
                    className={`${CARD_CLASS} overflow-hidden flex flex-col justify-between`}
                  >
                    <div>
                      <div className={`h-1.5 w-full bg-gradient-to-r ${topAccent}`} />
                      <div className="p-5 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-[#2563EB] border border-blue-200">
                              {task.category_name || 'Operasional'}
                            </span>
                            <span
                              className={`whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${recBadge.cls}`}
                            >
                              {recBadge.label}
                            </span>
                          </div>
                          <span
                            className={`whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getRiskBadge(
                              task.risk_label
                            )}`}
                          >
                            {task.risk_label}
                          </span>
                        </div>

                        <div>
                          <h2 className="text-base sm:text-lg font-bold text-[#172554]">
                            {task.title}
                          </h2>
                          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            Batas Tenggat:{' '}
                            <strong className="text-slate-700">{formatDateTime(task.due_at)}</strong>
                          </p>
                        </div>

                        {/* TIMER DURASI KERJA REAL-TIME */}
                        <div
                          className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                            task.status === 'completed'
                              ? 'bg-teal-50/60 border-teal-200 text-[#0D9488]'
                              : task.status === 'in_progress'
                              ? isOverTarget
                                ? 'bg-red-50 border-red-200 text-red-700'
                                : isNearTarget
                                ? 'bg-amber-50 border-amber-200 text-[#D97706]'
                                : 'bg-blue-50 border-blue-200 text-[#2563EB]'
                              : 'bg-[#F8FAFC] border-slate-200 text-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <Timer className="w-4 h-4 shrink-0" />
                            <div>
                              <p className="font-bold tabular-nums">
                                {task.status === 'in_progress'
                                  ? `Timer Berjalan: ${formatElapsedTimer(elapsedSeconds || 0)}`
                                  : task.status === 'completed'
                                  ? hasRecordedDuration
                                    ? `Durasi Selesai: ${Math.max(1, Math.round(elapsedMinutes))} menit`
                                    : 'Durasi Selesai: Tidak tercatat'
                                  : 'Siap Dikerjakan'}
                              </p>
                              <p className="text-[11px] opacity-85">
                                Target Estimasi Template: {targetMinutes} menit
                              </p>
                            </div>
                          </div>

                          {task.status === 'in_progress' && (
                            <span
                              className={`whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                isOverTarget
                                  ? 'bg-red-100 text-red-700'
                                  : isNearTarget
                                  ? 'bg-amber-100 text-[#D97706]'
                                  : 'bg-blue-100 text-[#2563EB]'
                              }`}
                            >
                              {isOverTarget
                                ? 'Melebihi Target'
                                : isNearTarget
                                ? 'Mendekati Batas'
                                : 'Dalam Target'}
                            </span>
                          )}
                        </div>

                        {/* PROGRESS BAR CHECKLIST REAL-TIME */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">
                              Progres Checklist ({checkedCount}/{totalItems} langkah)
                            </span>
                            <span className="font-extrabold text-[#2563EB]">{progressPct}%</span>
                          </div>
                          <div className="w-full h-2.5 bg-slate-200/70 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                progressPct === 100
                                  ? 'bg-[#0D9488]'
                                  : 'bg-gradient-to-r from-[#2563EB] to-teal-400'
                              }`}
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                        </div>

                        {/* Daftar Butir Checklist */}
                        <div className="space-y-2 pt-1">
                          {items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              disabled={task.status === 'completed'}
                              onClick={() => handleToggleChecklistItem(task, item)}
                              className={`w-full p-2.5 rounded-xl border text-left text-xs flex items-start gap-2.5 transition disabled:cursor-default ${
                                item.is_checked
                                  ? 'bg-teal-50/50 border-teal-200 text-slate-500'
                                  : 'bg-[#F8FAFC] border-slate-200 hover:border-[#2563EB] text-slate-800'
                              }`}
                            >
                              {item.is_checked ? (
                                <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                              ) : (
                                <Square className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                              )}
                              <span className={item.is_checked ? 'line-through' : 'font-medium'}>
                                {item.item_name}
                              </span>
                            </button>
                          ))}
                        </div>

                        {/* Unggah Foto Bukti Penyelesaian */}
                        {task.status !== 'completed' && (
                          <div className="pt-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-blue-300 bg-[#F4F8FD] hover:bg-blue-50 text-[#2563EB] text-xs font-semibold cursor-pointer transition">
                                <Camera className="w-4 h-4" />
                                <span>
                                  {previewPhoto ? 'Ganti Foto Bukti Kerja' : 'Unggah Foto Bukti Kerja'}
                                </span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    e.target.value = '';
                                    handlePhotoUpload(task.id, file);
                                  }}
                                />
                              </label>

                              {draftPhoto && (
                                <button
                                  type="button"
                                  onClick={() => handleRemovePhotoDraft(task.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-semibold transition"
                                >
                                  <X className="w-3.5 h-3.5" /> Hapus Draft
                                </button>
                              )}
                            </div>

                            {previewPhoto && (
                              <img
                                src={previewPhoto}
                                alt="Pratinjau Foto Bukti"
                                className="w-full h-36 object-cover rounded-xl border border-blue-200"
                              />
                            )}
                          </div>
                        )}

                        {task.status === 'completed' && task.proof_photo_url && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-slate-500">
                              Foto Bukti Tersimpan:
                            </p>
                            <img
                              src={task.proof_photo_url}
                              alt="Foto Bukti Selesai"
                              className="w-full h-36 object-cover rounded-xl border border-teal-200"
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Tombol Aksi Status Tugas */}
                    <div className="px-5 pb-5 pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                      {task.status === 'pending' && (
                        <button
                          type="button"
                          disabled={updatingTaskId === task.id}
                          onClick={() => handleChangeTaskStatus(task, 'in_progress')}
                          className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <Play className="w-4 h-4" />
                          {updatingTaskId === task.id ? 'Memulai...' : 'Mulai Kerjakan'}
                        </button>
                      )}

                      {task.status === 'in_progress' && (
                        <button
                          type="button"
                          disabled={updatingTaskId === task.id}
                          onClick={() => handleChangeTaskStatus(task, 'completed')}
                          className="w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {updatingTaskId === task.id
                            ? 'Menyimpan...'
                            : 'Tandai Tugas Selesai'}
                        </button>
                      )}

                      {task.status === 'completed' && (
                        <div className="w-full py-2 rounded-xl bg-teal-50 border border-teal-200 text-[#0D9488] text-xs font-bold text-center flex items-center justify-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          {task.completed_at
                            ? `Selesai pada ${formatDateTime(task.completed_at)}`
                            : 'Tugas Selesai'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}