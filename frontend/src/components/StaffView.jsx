import { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Clock,
  Play,
  Camera,
  Plus,
  Trash2,
  Send,
  X,
  CheckSquare,
  Square,
} from 'lucide-react';
import api from '../api';
import { formatDateTime } from '../utils/dateFormat';

const CARD_CLASS =
  'bg-white rounded-2xl border border-blue-200/90 shadow-[0_4px_20px_rgba(23,37,84,0.06)]';

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 900;
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = reject;
      img.src = event.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function StaffView({ user, activeMenu }) {
  const [tasks, setTasks] = useState([]);
  const [todos, setTodos] = useState([]);
  const [newTodo, setNewTodo] = useState('');
  const [photoPreviews, setPhotoPreviews] = useState({});
  const [submittingTaskId, setSubmittingTaskId] = useState(null);

  const [feedbackMsg, setFeedbackMsg] = useState('');
  const [sendingFeedback, setSendingFeedback] = useState(false);
  const [notice, setNotice] = useState({ text: '', error: false });

  const fetchTasks = async () => {
    try {
      const res = await api.get('/tasks');
      setTasks(res.data.data || []);
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memuat daftar tugas.',
        error: true,
      });
    }
  };

  const fetchTodos = async () => {
    try {
      const res = await api.get('/todos');
      setTodos(res.data.data || []);
    } catch {
      setTodos([]);
    }
  };

  useEffect(() => {
    fetchTasks();
    fetchTodos();
  }, []);

  const handleToggleChecklist = async (taskId, itemId, currentChecked) => {
    try {
      await api.patch(`/tasks/${taskId}/checklist/${itemId}`, {
        is_checked: !currentChecked,
      });
      fetchTasks();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memperbarui langkah checklist.',
        error: true,
      });
    }
  };

  const handleSelectPhoto = async (taskId, file) => {
    if (!file) return;
    try {
      const compressedDataUrl = await compressImageFile(file);
      setPhotoPreviews((prev) => ({ ...prev, [taskId]: compressedDataUrl }));
    } catch {
      setNotice({ text: 'Gagal memproses file foto. Coba pilih gambar lain.', error: true });
    }
  };

  const handleUpdateTaskStatus = async (taskId, newStatus) => {
    setSubmittingTaskId(taskId);
    setNotice({ text: '', error: false });
    try {
      const payload = { status: newStatus };
      if (newStatus === 'completed' && photoPreviews[taskId]) {
        payload.proof_photo_url = photoPreviews[taskId];
      }
      await api.patch(`/tasks/${taskId}/status`, payload);
      setNotice({
        text:
          newStatus === 'completed'
            ? 'Tugas berhasil ditandai selesai dan dipindahkan ke riwayat!'
            : 'Status tugas diubah menjadi Sedang Dikerjakan.',
        error: false,
      });
      fetchTasks();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memperbarui status tugas.',
        error: true,
      });
    } finally {
      setSubmittingTaskId(null);
    }
  };

  const handleAddTodo = async (e) => {
    e.preventDefault();
    if (!newTodo.trim()) return;
    try {
      await api.post('/todos', { title: newTodo.trim() });
      setNewTodo('');
      fetchTodos();
    } catch (err) {
      setNotice({ text: err.response?.data?.message || 'Gagal menambah catatan.', error: true });
    }
  };

  const handleToggleTodo = async (todo) => {
    try {
      await api.patch(`/todos/${todo.id}`, { is_done: !todo.is_done });
      fetchTodos();
    } catch {
      // Abaikan sementara
    }
  };

  const handleDeleteTodo = async (id) => {
    try {
      await api.delete(`/todos/${id}`);
      fetchTodos();
    } catch {
      // Abaikan sementara
    }
  };

  const handleSendFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackMsg.trim()) return;
    setSendingFeedback(true);
    try {
      await api.post('/feedbacks', {
        sender_name: user.name,
        sender_role: 'Staf Operasional (OB)',
        message: feedbackMsg.trim(),
      });
      setFeedbackMsg('');
      setNotice({
        text: 'Masukan Anda berhasil dikirim ke Kotak Masukan Admin.',
        error: false,
      });
    } catch (err) {
      setNotice({ text: err.response?.data?.message || 'Gagal mengirim masukan.', error: true });
    } finally {
      setSendingFeedback(false);
    }
  };

  const activeTasks = tasks.filter((t) => t.status !== 'completed');
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  return (
    <div className="space-y-6">
      {notice.text && (
        <div
          className={`p-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between shadow-xs ${
            notice.error
              ? 'bg-red-50 text-red-700 border border-red-200'
              : 'bg-teal-50 text-[#0D9488] border border-teal-200'
          }`}
        >
          <span>{notice.text}</span>
          <button onClick={() => setNotice({ text: '', error: false })}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== MENU 1: TUGAS WAJIB HARIAN ==================== */}
      {activeMenu === 'tasks' && (
        <div className="space-y-8">
          <section className="space-y-4">
            <div className={`${CARD_CLASS} p-5`}>
              <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                Tugas Wajib Aktif ({activeTasks.length})
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Centang seluruh langkah pekerjaan, lampirkan foto bukti, lalu tekan Tandai Selesai.
              </p>
            </div>

            {activeTasks.length === 0 ? (
              <div className={`${CARD_CLASS} p-8 text-center space-y-2`}>
                <CheckCircle2 className="w-8 h-8 text-[#0D9488] mx-auto" />
                <p className="font-bold text-sm text-slate-800">Semua Tugas Wajib Sudah Selesai!</p>
                <p className="text-xs text-slate-500">
                  Tidak ada tugas aktif yang tersisa saat ini.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {activeTasks.map((task) => {
                  const items = task.checklist_items || [];
                  const checkedCount = items.filter((i) => i.is_checked).length;
                  const allChecked = items.length > 0 && checkedCount === items.length;

                  return (
                    <div key={task.id} className={`${CARD_CLASS} p-5 space-y-4`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-semibold uppercase text-[#2563EB]">
                            {task.category_name || 'Operasional'}
                          </span>
                          <h2 className="font-bold text-base text-[#172554]">{task.title}</h2>
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3.5 h-3.5" /> Tenggat: {formatDateTime(task.due_at)}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                            task.risk_label === 'On Track'
                              ? 'bg-teal-50 text-[#0D9488] border border-teal-200'
                              : task.risk_label === 'Need Attention'
                              ? 'bg-amber-50 text-[#F59E0B] border border-amber-200'
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}
                        >
                          {task.risk_label}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {items.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleToggleChecklist(task.id, item.id, item.is_checked)}
                            className={`w-full flex items-start gap-2.5 p-3 rounded-xl border text-left text-xs sm:text-sm transition ${
                              item.is_checked
                                ? 'bg-teal-50/70 border-teal-200 text-slate-500'
                                : 'bg-[#F4F8FD] border-blue-100 text-slate-800 hover:border-[#2563EB]'
                            }`}
                          >
                            {item.is_checked ? (
                              <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                            ) : (
                              <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <span className={item.is_checked ? 'line-through' : ''}>
                              {item.item_name}
                            </span>
                          </button>
                        ))}
                      </div>

                      <div className="bg-[#F4F8FD] p-3.5 rounded-xl border border-dashed border-blue-300 space-y-2.5">
                        <label className="flex items-center justify-between cursor-pointer text-xs font-semibold text-slate-700">
                          <span className="inline-flex items-center gap-1.5 text-[#2563EB]">
                            <Camera className="w-4 h-4" />
                            {photoPreviews[task.id]
                              ? 'Ganti Foto Bukti Penyelesaian'
                              : 'Lampirkan Foto Bukti Penyelesaian (Opsional)'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleSelectPhoto(task.id, e.target.files?.[0])}
                            className="hidden"
                          />
                        </label>

                        {photoPreviews[task.id] && (
                          <img
                            src={photoPreviews[task.id]}
                            alt="Pratinjau Bukti"
                            className="h-36 w-full object-cover rounded-lg border border-blue-200"
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2.5 pt-1">
                        {task.status === 'pending' && (
                          <button
                            type="button"
                            disabled={submittingTaskId === task.id}
                            onClick={() => handleUpdateTaskStatus(task.id, 'in_progress')}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition"
                          >
                            <Play className="w-3.5 h-3.5" /> Mulai Kerjakan
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={submittingTaskId === task.id || !allChecked}
                          onClick={() => handleUpdateTaskStatus(task.id, 'completed')}
                          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold transition ${
                            allChecked
                              ? 'bg-[#0D9488] hover:bg-teal-700 text-white'
                              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {allChecked
                            ? 'Tandai Selesai'
                            : `Selesaikan Checklist (${checkedCount}/${items.length})`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-3 pt-4 border-t border-blue-200/80">
            <h2 className="text-base sm:text-lg font-bold text-[#172554]">
              Riwayat Tugas Selesai ({completedTasks.length})
            </h2>

            {completedTasks.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada riwayat tugas yang diselesaikan.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {completedTasks.map((task) => (
                  <div key={task.id} className={`${CARD_CLASS} p-4 space-y-2.5`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-slate-900">{task.title}</p>
                        <p className="text-[11px] text-[#0D9488] font-medium mt-0.5">
                          Selesai pada: {formatDateTime(task.completed_at)}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 text-[#0D9488] border border-teal-200">
                        Selesai
                      </span>
                    </div>

                    {task.proof_photo_url && (
                      <img
                        src={task.proof_photo_url}
                        alt="Bukti Selesai"
                        className="h-32 w-full object-cover rounded-xl border border-slate-200"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== MENU 2: TO-DO LIST MANDIRI ==================== */}
      {activeMenu === 'todos' && (
        <div className="max-w-2xl space-y-5">
          <div className={`${CARD_CLASS} p-5`}>
            <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">To-Do List Mandiri Staf</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan pekerjaan tambahan pribadi Anda di luar jadwal checklist wajib (juga dapat dipantau Admin).
            </p>
          </div>

          <form onSubmit={handleAddTodo} className="flex gap-2">
            <input
              type="text"
              placeholder="Tulis catatan pekerjaan tambahan (misal: Rapikan gudang alat pel)..."
              value={newTodo}
              onChange={(e) => setNewTodo(e.target.value)}
              className="flex-1 border border-blue-200 rounded-xl px-3.5 py-2.5 text-sm bg-white shadow-xs focus:border-[#2563EB] focus:outline-none"
              required
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold shadow-xs"
            >
              <Plus className="w-4 h-4" /> Tambah
            </button>
          </form>

          <div className="space-y-2.5">
            {todos.length === 0 ? (
              <p className={`${CARD_CLASS} text-xs text-slate-500 p-6 text-center`}>
                Belum ada catatan to-do mandiri.
              </p>
            ) : (
              todos.map((todo) => (
                <div
                  key={todo.id}
                  className={`${CARD_CLASS} p-3.5 flex items-center justify-between gap-3`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleTodo(todo)}
                    className="flex items-center gap-2.5 text-left text-xs sm:text-sm flex-1"
                  >
                    {todo.is_done ? (
                      <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span className={todo.is_done ? 'line-through text-slate-400' : 'text-slate-800'}>
                      {todo.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTodo(todo.id)}
                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== MENU 3: KIRIM MASUKAN KE ADMIN ==================== */}
      {activeMenu === 'feedback' && (
        <div className="max-w-xl space-y-5">
          <div className={`${CARD_CLASS} p-5`}>
            <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">Kirim Masukan ke Admin</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Laporkan kendala perlengkapan kebersihan, kerusakan alat gym, atau saran jadwal kerja.
            </p>
          </div>

          <form onSubmit={handleSendFeedback} className={`${CARD_CLASS} p-6 space-y-4`}>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pengirim</label>
              <input
                type="text"
                value={`${user.name} (Staf Operasional)`}
                disabled
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-[#F4F8FD] text-slate-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Isi Laporan / Masukan</label>
              <textarea
                rows="4"
                placeholder="Contoh: Cairan pembersih kaca dan kain lap mikrofiber di lantai 2 perlu ditambah..."
                value={feedbackMsg}
                onChange={(e) => setFeedbackMsg(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                required
              />
            </div>

            <button
              type="submit"
              disabled={sendingFeedback}
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              <Send className="w-4 h-4" />
              {sendingFeedback ? 'Mengirim...' : 'Kirim Masukan Sekarang'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}