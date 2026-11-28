import { useEffect, useState } from 'react';
import axios from 'axios';
import { Sparkles, Plus, Trash2, BarChart3, ClipboardList, CalendarPlus, RefreshCw } from 'lucide-react';
import api, { AI_BASE_URL } from '../api';

export default function AdminView() {
  const [activeTab, setActiveTab] = useState('monitoring');
  const [summary, setSummary] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [meta, setMeta] = useState({ staffs: [], categories: [], templates: [] });
  const [dsInsights, setDsInsights] = useState(null);
  const [filterRisk, setFilterRisk] = useState('ALL');
  const [generatingAi, setGeneratingAi] = useState(false);
  const [notice, setNotice] = useState('');

  // Form State: Template Checklist Dinamis
  const [tplCategory, setTplCategory] = useState('');
  const [tplTitle, setTplTitle] = useState('');
  const [tplDuration, setTplDuration] = useState(30);
  const [tplItems, setTplItems] = useState(['']);

  // Form State: Penjadwalan Tugas
  const [taskTpl, setTaskTpl] = useState('');
  const [taskStaff, setTaskStaff] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskStart, setTaskStart] = useState('');
  const [taskDue, setTaskDue] = useState('');

  const notify = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  };

  const loadAllData = async () => {
    try {
      const [sumRes, taskRes, metaRes] = await Promise.all([
        api.get('/dashboard/summary'),
        api.get('/tasks'),
        api.get('/meta'),
      ]);
      setSummary(sumRes.data.data);
      setTasks(taskRes.data.data);
      setMeta(metaRes.data.data);

      if (metaRes.data.data.categories.length > 0 && !tplCategory) {
        setTplCategory(metaRes.data.data.categories[0].id);
      }
      if (metaRes.data.data.templates.length > 0 && !taskTpl) {
        setTaskTpl(metaRes.data.data.templates[0].id);
      }
      if (metaRes.data.data.staffs.length > 0 && !taskStaff) {
        setTaskStaff(metaRes.data.data.staffs[0].id);
      }
    } catch (err) {
      console.error('Gagal memuat data admin:', err);
    }

    try {
      const dsRes = await axios.get(`${AI_BASE_URL}/ds-insights`);
      setDsInsights(dsRes.data.data);
    } catch (err) {
      console.warn('Layanan DS FastAPI belum merespons:', err.message);
    }
  };

  useEffect(() => {
    loadAllData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerateAiSummary = async () => {
    setGeneratingAi(true);
    try {
      await api.post('/dashboard/ai-summary');
      await loadAllData();
      notify('Ringkasan operasional Generative AI berhasil diperbarui.');
    } catch {
      notify('Gagal membuat ringkasan AI.');
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleCreateTemplate = async (e) => {
    e.preventDefault();
    const cleanItems = tplItems.map((i) => i.trim()).filter(Boolean);
    if (cleanItems.length === 0) return notify('Minimal isi 1 langkah checklist.');

    try {
      await api.post('/templates', {
        category_id: Number(tplCategory),
        title: tplTitle,
        estimated_duration_minutes: Number(tplDuration),
        items: cleanItems,
      });
      setTplTitle('');
      setTplItems(['']);
      await loadAllData();
      notify('Template checklist dinamis berhasil disimpan!');
    } catch (err) {
      notify(err.response?.data?.message || 'Gagal menyimpan template.');
    }
  };

  const handleAssignTask = async (e) => {
    e.preventDefault();
    try {
      await api.post('/tasks', {
        template_id: Number(taskTpl),
        assigned_to: Number(taskStaff),
        title: taskTitle,
        scheduled_start: new Date(taskStart).toISOString(),
        due_at: new Date(taskDue).toISOString(),
      });
      setTaskTitle('');
      setTaskStart('');
      setTaskDue('');
      await loadAllData();
      setActiveTab('monitoring');
      notify('Tugas berhasil dijadwalkan ke staf!');
    } catch (err) {
      notify(err.response?.data?.message || 'Gagal menjadwalkan tugas. Pastikan waktu selesai lebih akhir dari waktu mulai.');
    }
  };

  const filteredTasks = tasks.filter((t) => (filterRisk === 'ALL' ? true : t.risk_label === filterRisk));

  const getRiskStyle = (risk) => {
    if (risk === 'At Risk') return 'bg-red-100 text-red-700';
    if (risk === 'Need Attention') return 'bg-amber-100 text-amber-700';
    return 'bg-emerald-100 text-emerald-700';
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      {/* Navigasi Tab */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-xl shadow-sm border border-slate-200">
        <button
          onClick={() => setActiveTab('monitoring')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
            activeTab === 'monitoring' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <ClipboardList className="w-4 h-4" /> Dasbor Monitoring & AI
        </button>
        <button
          onClick={() => setActiveTab('manage')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
            activeTab === 'manage' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <CalendarPlus className="w-4 h-4" /> Template & Penjadwalan
        </button>
        <button
          onClick={() => setActiveTab('analytics')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition ${
            activeTab === 'analytics' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <BarChart3 className="w-4 h-4" /> Analisis Pola Keterlambatan (DS)
        </button>
      </div>

      {notice && (
        <div className="bg-indigo-600 text-white text-sm font-medium px-4 py-3 rounded-lg shadow">{notice}</div>
      )}

      {/* TAB 1: MONITORING & GENERATIVE AI */}
      {activeTab === 'monitoring' && (
        <div className="space-y-6">
          {summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs text-slate-500">Total Tugas</p>
                <p className="text-2xl font-bold text-slate-800 mt-1">{summary.stats.total_tasks}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs text-slate-500">Selesai</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">{summary.stats.completed_count}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs text-slate-500">Need Attention</p>
                <p className="text-2xl font-bold text-amber-600 mt-1">{summary.stats.need_attention_count}</p>
              </div>
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-xs text-slate-500">At Risk</p>
                <p className="text-2xl font-bold text-red-600 mt-1">{summary.stats.at_risk_count}</p>
              </div>
            </div>
          )}

          {/* Kartu Ringkasan Generative AI */}
          <div className="bg-gradient-to-r from-indigo-50 to-slate-50 border border-indigo-200 rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-indigo-800 font-bold text-sm">
                <Sparkles className="w-5 h-5 text-indigo-600" />
                Ringkasan Operasional Harian (Generative AI)
              </div>
              <button
                onClick={handleGenerateAiSummary}
                disabled={generatingAi}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${generatingAi ? 'animate-spin' : ''}`} />
                {generatingAi ? 'Menganalisis...' : 'Perbarui Ringkasan AI'}
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {summary?.latest_ai_summary?.summary_text ||
                'Belum ada ringkasan operasional hari ini. Klik tombol "Perbarui Ringkasan AI" untuk menghasilkan analisis otomatis.'}
            </p>
            <p className="text-[11px] text-slate-400">
              *Catatan: Ringkasan dihasilkan berdasarkan status tugas & model klasifikasi risiko; mohon tetap ditinjau oleh Admin.
            </p>
          </div>

          {/* Tabel Monitoring & Riwayat Pekerjaan */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-slate-800 text-sm sm:text-base">Daftar & Riwayat Tugas Operasional</h3>
              <select
                value={filterRisk}
                onChange={(e) => setFilterRisk(e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white text-slate-700"
              >
                <option value="ALL">Semua Tingkat Risiko</option>
                <option value="On Track">On Track</option>
                <option value="Need Attention">Need Attention</option>
                <option value="At Risk">At Risk</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 text-xs uppercase border-b border-slate-200">
                    <th className="p-3.5">Tugas & Kategori</th>
                    <th className="p-3.5">Staf</th>
                    <th className="p-3.5">Tenggat</th>
                    <th className="p-3.5">Checklist</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Klasifikasi Risiko AI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTasks.map((t) => {
                    const done = t.checklist_items.filter((i) => i.is_checked).length;
                    const total = t.checklist_items.length;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="p-3.5">
                          <p className="font-semibold text-slate-800">{t.title}</p>
                          <p className="text-xs text-slate-500">{t.category_name}</p>
                        </td>
                        <td className="p-3.5 text-slate-700">{t.staff_name}</td>
                        <td className="p-3.5 text-xs text-slate-600">
                          {new Date(t.due_at).toLocaleString('id-ID', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="p-3.5 text-xs font-medium text-slate-700">
                          {done}/{total} item
                        </td>
                        <td className="p-3.5">
                          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                            {t.status === 'completed'
                              ? 'Selesai'
                              : t.status === 'in_progress'
                              ? 'Dikerjakan'
                              : 'Pending'}
                          </span>
                        </td>
                        <td className="p-3.5">
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${getRiskStyle(t.risk_label)}`}>
                            {t.risk_label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MANAJEMEN TEMPLATE DINAMIS & PENJADWALAN */}
      {activeTab === 'manage' && (
        <div className="grid md:grid-cols-2 gap-6">
          {/* Form Template Checklist */}
          <form onSubmit={handleCreateTemplate} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-800">1. Buat Template Checklist Dinamis</h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Kategori Pekerjaan</label>
              <select
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-sm"
                required
              >
                {meta.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Nama Template Checklist</label>
              <input
                type="text"
                placeholder="Contoh: Cleaning Area Ruang Pilates"
                value={tplTitle}
                onChange={(e) => setTplTitle(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-sm"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Estimasi Durasi (Menit)</label>
              <input
                type="number"
                min="5"
                max="480"
                value={tplDuration}
                onChange={(e) => setTplDuration(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-sm"
                required
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600">Urutan Butir Checklist</label>
              {tplItems.map((item, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    type="text"
                    placeholder={`Langkah ${idx + 1}`}
                    value={item}
                    onChange={(e) => {
                      const copy = [...tplItems];
                      copy[idx] = e.target.value;
                      setTplItems(copy);
                    }}
                    className="flex-1 border border-slate-300 rounded-lg p-2 text-sm"
                    required
                  />
                  {tplItems.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setTplItems(tplItems.filter((_, i) => i !== idx))}
                      className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={() => setTplItems([...tplItems, ''])}
                className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-800"
              >
                <Plus className="w-4 h-4" /> Tambah Butir Langkah
              </button>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg transition"
            >
              Simpan Template Checklist
            </button>
          </form>

          {/* Form Penugasan ke Staf */}
          <form onSubmit={handleAssignTask} className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-800">2. Jadwalkan Tugas ke Staf</h3>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Pilih Template Checklist</label>
              <select
                value={taskTpl}
                onChange={(e) => setTaskTpl(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-sm"
                required
              >
                {meta.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.items.length} item)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Ditugaskan Kepada Staf</label>
              <select
                value={taskStaff}
                onChange={(e) => setTaskStaff(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-sm"
                required
              >
                {meta.staffs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Judul Penugasan Harian</label>
              <input
                type="text"
                placeholder="Contoh: Cleaning Pagi Ruang Utama - Sabtu"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full border border-slate-300 rounded-lg p-2 text-sm"
                required
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Waktu Mulai</label>
                <input
                  type="datetime-local"
                  value={taskStart}
                  onChange={(e) => setTaskStart(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Batas Waktu (Due At)</label>
                <input
                  type="datetime-local"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg p-2 text-sm"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg transition"
            >
              Kirim Penugasan ke Staf
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: ANALISIS DATA EKSPLORATIF (DS INSIGHTS) */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {!dsInsights ? (
            <div className="bg-white p-6 rounded-xl border border-slate-200 text-sm text-slate-600">
              Data analitik belum tersedia. Pastikan server Python FastAPI berjalan di port 8000.
            </div>
          ) : (
            <>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap justify-between items-center gap-4">
                <div>
                  <h3 className="font-bold text-slate-800">Analisis Pola Keterlambatan Operasional (Tingkat Tugas)</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Sumber: Dataset Operasional Gymnasyum ({dsInsights.dataset_size} sampel tugas bersih)
                  </p>
                </div>
                <div className="bg-amber-50 border border-amber-200 px-4 py-2 rounded-lg text-right">
                  <p className="text-xs text-amber-700">Rata-rata Keterlambatan Keseluruhan</p>
                  <p className="text-xl font-bold text-amber-800">{dsInsights.overall_delay_rate_pct}%</p>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                {/* Grafik Tingkat Keterlambatan per Jenis Tugas */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <h4 className="font-bold text-sm text-slate-800">Persentase Keterlambatan per Jenis Pekerjaan</h4>
                  <div className="space-y-3">
                    {dsInsights.by_task_title.map((row, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-xs font-medium text-slate-700">
                          <span>{row.task_title}</span>
                          <span>
                            {row.delay_rate_pct}% ({row.delayed}/{row.total})
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                          <div
                            className="bg-indigo-600 h-full rounded-full"
                            style={{ width: `${Math.min(row.delay_rate_pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Grafik Tingkat Keterlambatan per Shift */}
                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <h4 className="font-bold text-sm text-slate-800">Persentase Keterlambatan Berdasarkan Shift Waktu</h4>
                  <div className="space-y-3">
                    {dsInsights.by_shift.map((row, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex justify-between text-xs font-medium text-slate-700">
                          <span>{row.shift}</span>
                          <span>
                            {row.delay_rate_pct}% ({row.delayed}/{row.total})
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                          <div
                            className="bg-amber-500 h-full rounded-full"
                            style={{ width: `${Math.min(row.delay_rate_pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}