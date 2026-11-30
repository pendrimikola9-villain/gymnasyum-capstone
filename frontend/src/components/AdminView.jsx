import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sparkles,
  RefreshCw,
  Search,
  RotateCcw,
  Download,
  Eye,
  X,
  Plus,
  Trash2,
  BarChart3,
  MessageSquare,
  Calendar,
  Image as ImageIcon,
  ListTodo,
  CheckSquare,
  Square,
} from 'lucide-react';
import api from '../api';
import { formatDateTime } from '../utils/dateFormat';

const AI_SERVICE_URL = import.meta.env.VITE_AI_API_URL || 'http://127.0.0.1:8000';
const CARD_CLASS =
  'bg-white rounded-2xl border border-blue-200/90 shadow-[0_4px_20px_rgba(23,37,84,0.06)]';

export default function AdminView({ activeTab }) {
  const [tasks, setTasks] = useState([]);
  const [staffTodos, setStaffTodos] = useState([]);
  const [meta, setMeta] = useState({ staffs: [], categories: [], templates: [] });
  const [summaryData, setSummaryData] = useState({
    stats: {
      total_tasks: 0,
      completed_count: 0,
      incomplete_count: 0,
      on_track_count: 0,
      need_attention_count: 0,
      at_risk_count: 0,
      completion_rate: 0,
    },
    latest_ai_summary: null,
    last_updated: null,
  });
  const [dsInsights, setDsInsights] = useState(null);
  const [feedbacks, setFeedbacks] = useState([]);

  const [loading, setLoading] = useState(true);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [selectedTask, setSelectedTask] = useState(null);
  const [notice, setNotice] = useState({ text: '', error: false });

  // Pencarian & 5 Filter Monitoring
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStaff, setFilterStaff] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterRisk, setFilterRisk] = useState('all');
  const [filterDate, setFilterDate] = useState('');

  // Form Template Baru
  const [tplCategory, setTplCategory] = useState('');
  const [tplTitle, setTplTitle] = useState('');
  const [tplDuration, setTplDuration] = useState(30);
  const [tplItems, setTplItems] = useState(['']);

  // Form Penjadwalan Tugas Baru
  const [taskTemplate, setTaskTemplate] = useState('');
  const [taskStaff, setTaskStaff] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskStart, setTaskStart] = useState('');
  const [taskDue, setTaskDue] = useState('');

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [tasksRes, summaryRes, metaRes, fbRes, todosRes] = await Promise.all([
        api.get('/tasks'),
        api.get('/dashboard/summary'),
        api.get('/meta'),
        api.get('/feedbacks'),
        api.get('/todos'),
      ]);

      setTasks(tasksRes.data.data || []);
      setSummaryData(summaryRes.data.data);
      const metaPayload = metaRes.data.data || { staffs: [], categories: [], templates: [] };
      setMeta(metaPayload);
      setFeedbacks(fbRes.data.data || []);
      setStaffTodos(todosRes.data.data || []);

      if (!tplCategory && metaPayload.categories.length > 0) {
        setTplCategory(String(metaPayload.categories[0].id));
      }
      if (!taskTemplate && metaPayload.templates.length > 0) {
        setTaskTemplate(String(metaPayload.templates[0].id));
      }
      if (!taskStaff && metaPayload.staffs.length > 0) {
        setTaskStaff(String(metaPayload.staffs[0].id));
      }
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memuat data dasbor dari server.',
        error: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchDsInsights = async () => {
    try {
      const res = await axios.get(`${AI_SERVICE_URL}/ds-insights`);
      setDsInsights(res.data.data);
    } catch {
      setDsInsights(null);
    }
  };

  useEffect(() => {
    fetchAllData();
    fetchDsInsights();
  }, []);

  const handleGenerateAiSummary = async () => {
    setGeneratingAi(true);
    setNotice({ text: '', error: false });
    try {
      const res = await api.post('/dashboard/ai-summary');
      setSummaryData((prev) => ({
        ...prev,
        latest_ai_summary: res.data.data,
        last_updated: new Date().toISOString(),
      }));
      setNotice({ text: 'Ringkasan operasional AI berhasil diperbarui.', error: false });
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memperbarui ringkasan AI.',
        error: true,
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  const urgentTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.status !== 'completed' &&
          (t.risk_label === 'At Risk' || t.risk_label === 'Need Attention')
      ),
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchStaff = filterStaff === 'all' || String(t.assigned_to) === filterStaff;
      const matchCategory = filterCategory === 'all' || (t.category_name || '') === filterCategory;
      const matchStatus = filterStatus === 'all' || t.status === filterStatus;
      const matchRisk = filterRisk === 'all' || t.risk_label === filterRisk;
      const matchDate =
        !filterDate ||
        (t.scheduled_start && t.scheduled_start.slice(0, 10) === filterDate) ||
        (t.due_at && t.due_at.slice(0, 10) === filterDate);

      return matchSearch && matchStaff && matchCategory && matchStatus && matchRisk && matchDate;
    });
  }, [tasks, searchQuery, filterStaff, filterCategory, filterStatus, filterRisk, filterDate]);

  const resetFilters = () => {
    setSearchQuery('');
    setFilterStaff('all');
    setFilterCategory('all');
    setFilterStatus('all');
    setFilterRisk('all');
    setFilterDate('');
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Judul Tugas',
      'Kategori',
      'Staf Bertugas',
      'Waktu Mulai',
      'Batas Tenggat',
      'Waktu Selesai',
      'Status',
      'Tingkat Risiko',
    ];
    const rows = filteredTasks.map((t) => [
      t.id,
      `"${(t.title || '').replace(/"/g, '""')}"`,
      `"${t.category_name || '-'}"`,
      `"${t.staff_name || '-'}"`,
      `"${formatDateTime(t.scheduled_start)}"`,
      `"${formatDateTime(t.due_at)}"`,
      `"${formatDateTime(t.completed_at)}"`,
      t.status,
      t.risk_label,
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-tugas-gymnasyum-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateTemplate = async (e) => {
    e.preventDefault();
    const cleanedItems = tplItems.map((i) => i.trim()).filter(Boolean);
    if (cleanedItems.length === 0) {
      setNotice({ text: 'Minimal masukkan 1 langkah checklist.', error: true });
      return;
    }
    try {
      await api.post('/templates', {
        category_id: Number(tplCategory),
        title: tplTitle.trim(),
        estimated_duration_minutes: Number(tplDuration),
        items: cleanedItems,
      });
      setTplTitle('');
      setTplDuration(30);
      setTplItems(['']);
      setNotice({ text: 'Template checklist baru berhasil disimpan.', error: false });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menyimpan template.',
        error: true,
      });
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      await api.post('/tasks', {
        template_id: Number(taskTemplate),
        assigned_to: Number(taskStaff),
        title: taskTitle.trim(),
        scheduled_start: new Date(taskStart).toISOString(),
        due_at: new Date(taskDue).toISOString(),
      });
      setTaskTitle('');
      setTaskStart('');
      setTaskDue('');
      setNotice({ text: 'Jadwal tugas baru berhasil ditugaskan ke staf.', error: false });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menjadwalkan tugas.',
        error: true,
      });
    }
  };

  const getRiskBadge = (risk) => {
    if (risk === 'On Track') {
      return 'bg-teal-50 text-[#0D9488] border border-teal-200';
    }
    if (risk === 'Need Attention') {
      return 'bg-amber-50 text-[#F59E0B] border border-amber-200';
    }
    return 'bg-red-50 text-red-700 border border-red-200';
  };

  const getStatusLabel = (status) => {
    if (status === 'completed') return { text: 'Selesai', cls: 'bg-teal-100 text-[#0D9488]' };
    if (status === 'in_progress') return { text: 'Sedang Dikerjakan', cls: 'bg-blue-100 text-[#2563EB]' };
    return { text: 'Belum Dikerjakan', cls: 'bg-slate-100 text-slate-700' };
  };

  const stats = summaryData.stats || {};
  const attentionTotal = (stats.need_attention_count || 0) + (stats.at_risk_count || 0);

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

      {/* ==================== TAB 1: MONITORING & AI ==================== */}
      {activeTab === 'monitoring' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/85 backdrop-blur-xs p-4 sm:p-5 rounded-2xl border border-blue-200/80 shadow-xs">
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                Dasbor Monitoring Operasional
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Pembaruan data terakhir: {formatDateTime(summaryData.last_updated)}
              </p>
            </div>
            <button
              onClick={fetchAllData}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 transition shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan Data
            </button>
          </div>

          {/* Alert Banner Tugas Mendesak */}
          {urgentTasks.length > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex items-start gap-3 shadow-xs">
              <AlertTriangle className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm text-amber-950">
                <p className="font-bold">
                  Perhatian: Terdapat {urgentTasks.length} tugas aktif berstatus Need Attention / At Risk
                </p>
                <p className="text-amber-800 mt-0.5">
                  Prioritas pantauan:{' '}
                  <span className="font-semibold">
                    {urgentTasks.map((t) => `${t.title} (${t.risk_label})`).join(', ')}
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Kartu Statistik Utama */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className={`${CARD_CLASS} p-5`}>
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Total Tugas Terjadwal</span>
                <Clock className="w-4 h-4 text-[#2563EB]" />
              </div>
              <p className="text-3xl font-extrabold text-[#172554] mt-2">
                {stats.total_tasks || 0}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {stats.incomplete_count || 0} tugas masih aktif / berjalan
              </p>
            </div>

            <div className={`${CARD_CLASS} p-5`}>
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Tingkat Penyelesaian</span>
                <CheckCircle2 className="w-4 h-4 text-[#0D9488]" />
              </div>
              <div className="flex items-baseline gap-2 mt-2">
                <p className="text-3xl font-extrabold text-[#0D9488]">
                  {stats.completion_rate || 0}%
                </p>
                <span className="text-xs text-slate-500">
                  ({stats.completed_count || 0} dari {stats.total_tasks || 0} selesai)
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full mt-2.5 overflow-hidden">
                <div
                  className="h-full bg-[#0D9488] rounded-full transition-all"
                  style={{ width: `${stats.completion_rate || 0}%` }}
                />
              </div>
            </div>

            <div className={`${CARD_CLASS} p-5`}>
              <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                <span>Perlu Perhatian & Berisiko</span>
                <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
              </div>
              <p className="text-3xl font-extrabold text-[#F59E0B] mt-2">{attentionTotal}</p>
              <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1 text-[#0D9488]">
                  <span className="w-2 h-2 rounded-full bg-[#0D9488]" /> On Track ({stats.on_track_count || 0})
                </span>
                <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> Attention ({stats.need_attention_count || 0})
                </span>
                <span className="inline-flex items-center gap-1 text-red-600">
                  <span className="w-2 h-2 rounded-full bg-red-600" /> At Risk ({stats.at_risk_count || 0})
                </span>
              </div>
            </div>
          </div>

          {/* Ringkasan Operasional Harian (Generative AI) */}
          <div className="bg-gradient-to-r from-[#172554] to-blue-950 text-white rounded-2xl p-5 sm:p-6 shadow-[0_8px_28px_rgba(23,37,84,0.16)] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-blue-300" />
                <div>
                  <h2 className="font-bold text-base">Ringkasan Operasional Harian (AI)</h2>
                  {summaryData.latest_ai_summary?.created_at && (
                    <p className="text-[11px] text-blue-200">
                      Dibuat pada: {formatDateTime(summaryData.latest_ai_summary.created_at)}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={handleGenerateAiSummary}
                disabled={generatingAi}
                className="self-start sm:self-auto px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-xs font-semibold text-white transition"
              >
                {generatingAi ? 'Menyusun Ringkasan...' : 'Perbarui Ringkasan AI'}
              </button>
            </div>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed bg-white/10 p-4 rounded-xl border border-white/10">
              {summaryData.latest_ai_summary?.summary_text ||
                'Belum ada ringkasan AI tersimpan. Klik tombol "Perbarui Ringkasan AI" untuk menghasilkan analisis operasional terbaru.'}
            </p>
          </div>

          {/* Daftar Tugas Wajib Terjadwal */}
          <div className={`${CARD_CLASS} p-5 space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-bold text-base text-[#172554]">
                Daftar Tugas Operasional ({filteredTasks.length})
              </h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 text-xs font-semibold text-slate-600 hover:bg-blue-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset Filter
                </button>
                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-xs font-semibold text-white"
                >
                  <Download className="w-3.5 h-3.5" /> Ekspor CSV
                </button>
              </div>
            </div>

            {/* Pencarian & 5 Filter */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Cari nama tugas..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs bg-[#F8FAFC] focus:bg-white"
                />
              </div>

              <select
                value={filterStaff}
                onChange={(e) => setFilterStaff(e.target.value)}
                className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-[#F8FAFC]"
              >
                <option value="all">Semua Staf</option>
                {meta.staffs.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>

              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-[#F8FAFC]"
              >
                <option value="all">Semua Kategori</option>
                {meta.categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-[#F8FAFC]"
              >
                <option value="all">Semua Status</option>
                <option value="pending">Belum Dikerjakan</option>
                <option value="in_progress">Sedang Dikerjakan</option>
                <option value="completed">Selesai</option>
              </select>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={filterRisk}
                  onChange={(e) => setFilterRisk(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2 py-2 text-xs bg-[#F8FAFC]"
                >
                  <option value="all">Semua Risiko</option>
                  <option value="On Track">On Track</option>
                  <option value="Need Attention">Need Attention</option>
                  <option value="At Risk">At Risk</option>
                </select>
                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  className="border border-slate-300 rounded-lg px-2 py-2 text-xs bg-[#F8FAFC]"
                />
              </div>
            </div>

            {filteredTasks.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-8">
                Tidak ada tugas yang sesuai dengan kriteria pencarian atau filter.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-blue-100 text-[11px] uppercase text-slate-500 bg-[#F4F8FD]">
                      <th className="py-3 px-3 rounded-tl-lg">Tugas & Kategori</th>
                      <th className="py-3 px-2">Staf</th>
                      <th className="py-3 px-2">Batas Tenggat</th>
                      <th className="py-3 px-2">Status</th>
                      <th className="py-3 px-2">Risiko AI</th>
                      <th className="py-3 px-3 text-right rounded-tr-lg">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredTasks.map((task) => {
                      const st = getStatusLabel(task.status);
                      const checkedCount = (task.checklist_items || []).filter((i) => i.is_checked).length;
                      const totalItems = (task.checklist_items || []).length;
                      return (
                        <tr key={task.id} className="hover:bg-blue-50/50">
                          <td className="py-3 px-3">
                            <p className="font-semibold text-slate-900">{task.title}</p>
                            <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                              <span>{task.category_name || 'Operasional'}</span>
                              <span>•</span>
                              <span>
                                Checklist: {checkedCount}/{totalItems}
                              </span>
                              {task.proof_photo_url && (
                                <span className="inline-flex items-center gap-0.5 text-[#2563EB] font-medium">
                                  • <ImageIcon className="w-3 h-3" /> Foto Bukti
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-2 text-slate-700 font-medium">{task.staff_name}</td>
                          <td className="py-3 px-2 text-slate-600">{formatDateTime(task.due_at)}</td>
                          <td className="py-3 px-2">
                            <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${st.cls}`}>
                              {st.text}
                            </span>
                          </td>
                          <td className="py-3 px-2">
                            <span
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${getRiskBadge(
                                task.risk_label
                              )}`}
                            >
                              {task.risk_label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right">
                            <button
                              onClick={() => setSelectedTask(task)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-[#2563EB] hover:text-white text-[#2563EB] font-semibold transition"
                            >
                              <Eye className="w-3.5 h-3.5" /> Detail
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Kartu Pemantau Catatan Tugas Mandiri Staf (OB) */}
          <div className={`${CARD_CLASS} p-5 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-50 text-[#2563EB]">
                  <ListTodo className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-bold text-base text-[#172554]">
                    Catatan Tugas Mandiri Staf OB ({staffTodos.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pekerjaan tambahan inisiatif staf di luar jadwal checklist wajib.
                  </p>
                </div>
              </div>
            </div>

            {staffTodos.length === 0 ? (
              <p className="text-xs text-slate-500 bg-[#F4F8FD] p-4 rounded-xl border border-blue-100">
                Belum ada catatan tugas mandiri yang ditambahkan oleh staf OB.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {staffTodos.map((todo) => (
                  <div
                    key={todo.id}
                    className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
                      todo.is_done
                        ? 'bg-teal-50/50 border-teal-200'
                        : 'bg-[#F4F8FD] border-blue-100'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {todo.is_done ? (
                        <CheckSquare className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-xs font-semibold ${
                            todo.is_done ? 'line-through text-slate-500' : 'text-slate-900'
                          }`}
                        >
                          {todo.title}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Oleh: <span className="font-medium text-slate-700">{todo.staff_name}</span> •{' '}
                          {formatDateTime(todo.created_at)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        todo.is_done
                          ? 'bg-teal-100 text-[#0D9488]'
                          : 'bg-blue-100 text-[#2563EB]'
                      }`}
                    >
                      {todo.is_done ? 'Selesai' : 'Aktif'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: TEMPLATE & PENJADWALAN ==================== */}
      {activeTab === 'manage' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateTemplate} className={`${CARD_CLASS} p-6 space-y-4`}>
            <h2 className="font-bold text-base text-[#172554]">Buat Template Checklist Baru</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Kategori Pekerjaan</label>
              <select
                value={tplCategory}
                onChange={(e) => setTplCategory(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC]"
                required
              >
                {meta.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Template</label>
                <input
                  type="text"
                  placeholder="Contoh: Sanitasi Area Beban"
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Estimasi (Menit)</label>
                <input
                  type="number"
                  min="5"
                  max="480"
                  value={tplDuration}
                  onChange={(e) => setTplDuration(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC]"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Langkah-Langkah Checklist</label>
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
                    className="flex-1 border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-[#F8FAFC]"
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
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Langkah
              </button>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Simpan Template Checklist
            </button>
          </form>

          <form onSubmit={handleCreateTask} className={`${CARD_CLASS} p-6 space-y-4`}>
            <h2 className="font-bold text-base text-[#172554]">Jadwalkan Tugas ke Staf</h2>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pilih Template Checklist</label>
              <select
                value={taskTemplate}
                onChange={(e) => setTaskTemplate(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC]"
                required
              >
                {meta.templates.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.title} ({tpl.estimated_duration_minutes} menit)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Staf Bertugas (OB)</label>
              <select
                value={taskStaff}
                onChange={(e) => setTaskStaff(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC]"
                required
              >
                {meta.staffs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.email})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Penugasan</label>
              <input
                type="text"
                placeholder="Contoh: Cleaning Sore Area Kardio"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC]"
                required
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Waktu Mulai</label>
                <input
                  type="datetime-local"
                  value={taskStart}
                  onChange={(e) => setTaskStart(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Batas Tenggat</label>
                <input
                  type="datetime-local"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-[#F8FAFC]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#172554] hover:bg-blue-950 text-white text-sm font-semibold"
            >
              Tugaskan Sekarang
            </button>
          </form>
        </div>
      )}

      {/* ==================== TAB 3: ANALISIS KETERLAMBATAN ==================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className={`${CARD_CLASS} p-5`}>
            <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
              Analisis Pola Keterlambatan & Durasi Kerja
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Evaluasi kesesuaian alokasi waktu template terhadap durasi pengerjaan nyata di lapangan.
            </p>
          </div>

          <div className={`${CARD_CLASS} p-6 space-y-4`}>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#2563EB]" />
              <h2 className="font-bold text-base text-[#172554]">
                Perbandingan Rata-Rata Durasi Aktual vs. Estimasi Waktu (Menit)
              </h2>
            </div>

            {dsInsights?.duration_comparison && dsInsights.duration_comparison.length > 0 ? (
              <div className="space-y-4">
                {dsInsights.duration_comparison.map((item, idx) => {
                  const maxMin = Math.max(item.avg_estimated_min, item.avg_actual_min, 1);
                  const estPct = Math.round((item.avg_estimated_min / maxMin) * 100);
                  const actPct = Math.round((item.avg_actual_min / maxMin) * 100);
                  const isOver = item.diff_min > 0;
                  return (
                    <div key={idx} className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-100 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800">{item.task_title}</span>
                        <span
                          className={`font-semibold px-2 py-0.5 rounded ${
                            isOver ? 'bg-amber-100 text-[#F59E0B]' : 'bg-teal-100 text-[#0D9488]'
                          }`}
                        >
                          {isOver ? `+${item.diff_min} menit lebih lama` : `${Math.abs(item.diff_min)} menit lebih cepat`}
                        </span>
                      </div>
                      <div className="space-y-1.5 text-[11px]">
                        <div>
                          <div className="flex justify-between text-slate-500 mb-0.5">
                            <span>Target Estimasi Template</span>
                            <span className="font-semibold text-slate-700">{item.avg_estimated_min} menit</span>
                          </div>
                          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div className="h-full bg-[#2563EB] rounded-full" style={{ width: `${estPct}%` }} />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-500 mb-0.5">
                            <span>Rata-Rata Durasi Aktual</span>
                            <span className="font-semibold text-slate-700">{item.avg_actual_min} menit</span>
                          </div>
                          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${isOver ? 'bg-[#F59E0B]' : 'bg-[#0D9488]'}`}
                              style={{ width: `${actPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Data perbandingan durasi sedang dimuat atau layanan Python FastAPI di port 8000 belum aktif.
              </p>
            )}
          </div>

          {dsInsights && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(dsInsights)
                .filter(([key, val]) => key !== 'duration_comparison' && (typeof val === 'number' || typeof val === 'string'))
                .map(([key, val]) => (
                  <div key={key} className={`${CARD_CLASS} p-5`}>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      {key.replace(/_/g, ' ')}
                    </p>
                    <p className="text-2xl font-extrabold text-[#172554] mt-1">{String(val)}</p>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: KOTAK MASUKAN ==================== */}
      {activeTab === 'feedbacks' && (
        <div className="space-y-4">
          <div className={`${CARD_CLASS} p-5`}>
            <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
              Kotak Masukan & Saran Operasional ({feedbacks.length})
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Laporan kebutuhan perlengkapan dari staf lapangan maupun saran dari pengunjung Gymnasyum.
            </p>
          </div>

          {feedbacks.length === 0 ? (
            <div className={`${CARD_CLASS} p-8 text-center text-xs text-slate-500`}>
              Belum ada masukan atau saran yang dikirimkan.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 gap-4">
              {feedbacks.map((fb) => (
                <div key={fb.id} className={`${CARD_CLASS} p-5 space-y-2`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-lg bg-blue-50 text-[#2563EB]">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <p className="font-bold text-sm text-slate-900">{fb.sender_name}</p>
                        <p className="text-[11px] text-slate-500">{fb.sender_role}</p>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-400">{formatDateTime(fb.created_at)}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed pt-1">{fb.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal Detail Tugas */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-blue-200">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-semibold uppercase text-[#2563EB]">
                  {selectedTask.category_name || 'Operasional'}
                </span>
                <h3 className="text-lg font-bold text-[#172554]">{selectedTask.title}</h3>
                <p className="text-xs text-slate-500">Staf bertugas: {selectedTask.staff_name}</p>
              </div>
              <button
                onClick={() => setSelectedTask(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-[#F4F8FD] p-3.5 rounded-xl border border-blue-100 text-xs">
              <div>
                <p className="text-slate-400 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" /> Waktu Dijadwalkan
                </p>
                <p className="font-semibold text-slate-800 mt-0.5">
                  {formatDateTime(selectedTask.scheduled_start)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Batas Tenggat</p>
                <p className="font-semibold text-slate-800 mt-0.5">
                  {formatDateTime(selectedTask.due_at)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Mulai Dikerjakan</p>
                <p className="font-semibold text-slate-800 mt-0.5">
                  {formatDateTime(selectedTask.started_at)}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Waktu Selesai</p>
                <p className="font-semibold text-[#0D9488] mt-0.5">
                  {formatDateTime(selectedTask.completed_at)}
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">Rincian Langkah Checklist</p>
              {(selectedTask.checklist_items || []).map((item) => (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2 text-xs p-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC]"
                >
                  <span className={item.is_checked ? 'line-through text-slate-400' : 'text-slate-800'}>
                    {item.item_name}
                  </span>
                  <span
                    className={`shrink-0 font-semibold ${
                      item.is_checked ? 'text-[#0D9488]' : 'text-slate-400'
                    }`}
                  >
                    {item.is_checked ? 'Selesai' : 'Belum'}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-slate-700">Foto Bukti Penyelesaian</p>
              {selectedTask.proof_photo_url ? (
                <img
                  src={selectedTask.proof_photo_url}
                  alt="Bukti Penyelesaian Tugas"
                  className="w-full max-h-64 object-cover rounded-xl border border-slate-200"
                />
              ) : (
                <p className="text-xs text-slate-400 bg-[#F8FAFC] p-3 rounded-xl border border-dashed border-slate-300">
                  Belum ada foto bukti yang dilampirkan pada tugas ini.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}