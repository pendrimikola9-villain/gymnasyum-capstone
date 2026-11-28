import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Play, CheckSquare, Square } from 'lucide-react';
import api from '../api';

export default function StaffView({ user }) {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ text: '', isError: false });

  const fetchTasks = async () => {
    try {
      const res = await api.get('/tasks');
      setTasks(res.data.data);
    } catch (err) {
      console.error('Gagal memuat tugas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, []);

  const showToast = (text, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast({ text: '', isError: false }), 4000);
  };

  const handleToggleItem = async (taskId, item) => {
    try {
      await api.patch(`/tasks/${taskId}/checklist/${item.id}`, {
        is_checked: !item.is_checked,
      });
      await fetchTasks();
      showToast('Progres checklist tersimpan.');
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal memperbarui butir checklist.', true);
    }
  };

  const handleChangeStatus = async (taskId, newStatus) => {
    try {
      await api.patch(`/tasks/${taskId}/status`, { status: newStatus });
      await fetchTasks();
      showToast(
        newStatus === 'completed'
          ? 'Tugas ditandai Selesai & waktu penyelesaian tercatat!'
          : 'Status tugas diubah menjadi Sedang Dikerjakan.'
      );
    } catch (err) {
      showToast(err.response?.data?.message || 'Gagal memperbarui status tugas.', true);
    }
  };

  const getRiskBadge = (risk) => {
    if (risk === 'At Risk') return 'bg-red-100 text-red-700 border-red-200';
    if (risk === 'Need Attention') return 'bg-amber-100 text-amber-700 border-amber-200';
    return 'bg-emerald-100 text-emerald-700 border-emerald-200';
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Memuat daftar tugas hari ini...</div>;
  }

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="bg-white rounded-xl p-5 shadow-sm border border-slate-200">
        <h2 className="text-lg font-bold text-slate-800">Halo, {user.name}</h2>
        <p className="text-sm text-slate-500 mt-1">
          Silakan kerjakan checklist operasional di bawah ini dan perbarui status pengerjaan secara berkala.
        </p>
      </div>

      {toast.text && (
        <div
          className={`${
            toast.isError ? 'bg-red-600' : 'bg-emerald-600'
          } text-white text-sm font-medium px-4 py-3 rounded-lg shadow`}
        >
          {toast.text}
        </div>
      )}

      {tasks.length === 0 ? (
        <div className="bg-white rounded-xl p-8 text-center text-slate-500 border border-slate-200">
          Belum ada tugas yang dijadwalkan untuk Anda hari ini.
        </div>
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => {
            const totalItems = task.checklist_items.length;
            const checkedItems = task.checklist_items.filter((i) => i.is_checked).length;

            return (
              <div key={task.id} className="bg-white rounded-xl p-5 shadow-sm border border-slate-200 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
                      {task.category_name || 'Operasional'}
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">{task.title}</h3>
                    <p className="text-xs text-slate-500 flex items-center gap-1 mt-1">
                      <Clock className="w-3.5 h-3.5" />
                      Tenggat:{' '}
                      {new Date(task.due_at).toLocaleString('id-ID', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${getRiskBadge(task.risk_label)}`}>
                      {task.risk_label}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                      {task.status === 'completed'
                        ? 'Selesai'
                        : task.status === 'in_progress'
                        ? 'Sedang Dikerjakan'
                        : 'Belum Dikerjakan'}
                    </span>
                  </div>
                </div>

                {totalItems > 0 && (
                  <div className="bg-slate-50 rounded-lg p-3.5 space-y-2.5 border border-slate-100">
                    <div className="flex justify-between text-xs font-medium text-slate-600">
                      <span>Daftar Langkah Checklist</span>
                      <span>
                        {checkedItems} / {totalItems} Selesai
                      </span>
                    </div>
                    <div className="space-y-2">
                      {task.checklist_items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleToggleItem(task.id, item)}
                          className="w-full flex items-start gap-3 text-left p-2 rounded-lg hover:bg-white transition"
                        >
                          {item.is_checked ? (
                            <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                          )}
                          <span className={`text-sm ${item.is_checked ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                            {item.item_name}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  {task.status === 'pending' && (
                    <button
                      onClick={() => handleChangeStatus(task.id, 'in_progress')}
                      className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition"
                    >
                      <Play className="w-4 h-4" /> Mulai Kerjakan
                    </button>
                  )}

                  {task.status !== 'completed' && (
                    <button
                      onClick={() => handleChangeStatus(task.id, 'completed')}
                      className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Tandai Selesai
                    </button>
                  )}

                  {task.status === 'completed' && (
                    <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" />
                      Tugas telah selesai dikerjakan
                      {task.completed_at
                        ? ` pada ${new Date(task.completed_at).toLocaleString('id-ID', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}`
                        : ''}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}