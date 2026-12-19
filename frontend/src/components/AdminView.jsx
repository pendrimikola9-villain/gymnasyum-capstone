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
  Send,
  Target,
  Lightbulb,
  History,
  Copy,
  ClipboardList,
  Repeat,
  CalendarPlus,
  Pencil,
  Tag,
  Users,
  ShieldCheck,
  UserCheck,
  Lock,
} from 'lucide-react';
import api from '../api';
import { formatDateTime } from '../utils/dateFormat';
import OperationalCalendar from './OperationalCalendar';

const RAW_AI_SERVICE_URL = (import.meta.env.VITE_AI_API_URL || '').trim().replace(/\/+$/, '');
const AI_SERVICE_URL =
  RAW_AI_SERVICE_URL || (import.meta.env.DEV ? 'http://127.0.0.1:8000' : '');

const CARD_CLASS =
  'bg-white rounded-2xl border border-blue-200/90 shadow-[0_4px_20px_rgba(23,37,84,0.06)] transition-all duration-300 hover:shadow-[0_10px_28px_rgba(37,99,235,0.10)]';

function normalizeScale(rec) {
  if (rec === 'weekly') return 'weekly';
  if (rec === 'monthly') return 'monthly';
  return 'daily';
}

export default function AdminView({ user: currentUser, activeTab, setActiveTab, darkMode = false }) {
  const [tasks, setTasks] = useState([]);
  const [staffTodos, setStaffTodos] = useState([]);
  const [todoFreqFilter, setTodoFreqFilter] = useState('all');
  const [meta, setMeta] = useState({ staffs: [], categories: [], templates: [] });
  const [usersList, setUsersList] = useState([]);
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
    ai_history: [],
    last_updated: null,
  });
  const [dsInsights, setDsInsights] = useState(null);
  const [dsLoading, setDsLoading] = useState(false);
  const [dsError, setDsError] = useState(''); // 'unconfigured' | 'unreachable' | ''
  const [feedbacks, setFeedbacks] = useState([]);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [sendingReplyId, setSendingReplyId] = useState(null);

  const [loading, setLoading] = useState(true);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [showAiHistory, setShowAiHistory] = useState(false);
  const [duplicatingTaskId, setDuplicatingTaskId] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const [notice, setNotice] = useState({ text: '', error: false });

  // Pemisahan tab Tugas Aktif vs Riwayat Selesai vs Semua
  const [taskViewMode, setTaskViewMode] = useState('active');

  // Pencarian & Filter Monitoring
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStaff, setFilterStaff] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterRecurrence, setFilterRecurrence] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterRisk, setFilterRisk] = useState('all');
  const [filterDate, setFilterDate] = useState('');

  // Form Template Checklist (Create & Edit)
  const [editingTemplateId, setEditingTemplateId] = useState(null);
  const [tplCategory, setTplCategory] = useState('');
  const [tplTitle, setTplTitle] = useState('');
  const [tplDuration, setTplDuration] = useState(30);
  const [tplItems, setTplItems] = useState(['']);

  // Form Manajemen Kategori
  const [newCategoryName, setNewCategoryName] = useState('');

  // Form, Modal Pop-Up & Filter Manajemen Akun & Staf
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('secret');
  const [newUserRole, setNewUserRole] = useState('staff');
  const [resetPwdUserId, setResetPwdUserId] = useState(null);
  const [resetPwdValue, setResetPwdValue] = useState('');

  // Form Penjadwalan Tugas Baru (Skala Harian, Mingguan, Bulanan)
  const [taskTemplate, setTaskTemplate] = useState('');
  const [taskStaff, setTaskStaff] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskRecurrence, setTaskRecurrence] = useState('daily');
  const [taskStart, setTaskStart] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [customTaskItems, setCustomTaskItems] = useState(['']);

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const [tasksRes, summaryRes, metaRes, fbRes, todosRes, usersRes] = await Promise.all([
        api.get('/tasks'),
        api.get('/dashboard/summary'),
        api.get('/meta'),
        api.get('/feedbacks'),
        api.get('/todos'),
        api.get('/users'),
      ]);

      setTasks(tasksRes.data.data || []);
      if (summaryRes.data?.data) {
        setSummaryData(summaryRes.data.data);
      }
      const metaPayload = metaRes.data.data || { staffs: [], categories: [], templates: [] };
      setMeta(metaPayload);
      setFeedbacks(fbRes.data.data || []);
      setStaffTodos(todosRes.data.data || []);
      setUsersList(usersRes.data.data || []);

      if (!tplCategory && metaPayload.categories.length > 0) {
        setTplCategory(String(metaPayload.categories[0].id));
      }
      if (!taskTemplate) {
        if (metaPayload.templates.length > 0) {
          setTaskTemplate(String(metaPayload.templates[0].id));
        } else {
          setTaskTemplate('other');
        }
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
    if (!AI_SERVICE_URL) {
      setDsInsights(null);
      setDsError('unconfigured');
      return;
    }

    setDsLoading(true);
    setDsError('');
    try {
      const res = await axios.get(`${AI_SERVICE_URL}/ds-insights`);
      setDsInsights(res.data?.data || null);
    } catch {
      setDsInsights(null);
      setDsError('unreachable');
    } finally {
      setDsLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
    fetchDsInsights();
  }, []);

  useEffect(() => {
    if (!selectedTask && !showCreateUserModal) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (selectedTask) setSelectedTask(null);
        if (showCreateUserModal) setShowCreateUserModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTask, showCreateUserModal]);

  const handleQuickScheduleFromCalendar = (dateKey) => {
    if (dateKey) {
      setTaskStart(`${dateKey}T08:00`);
      setTaskDue(`${dateKey}T09:00`);
    }
    if (typeof setActiveTab === 'function') {
      setActiveTab('manage');
    }
    setNotice({
      text: `Tanggal ${dateKey} dipilih. Lengkapi detail penugasan pada formulir di bawah.`,
      error: false,
    });
    setTimeout(() => {
      document.getElementById('assign-task-form')?.scrollIntoView({ behavior: 'smooth' });
    }, 120);
  };

  const handleGenerateAiSummary = async () => {
    setGeneratingAi(true);
    setNotice({ text: '', error: false });
    try {
      const res = await api.post('/dashboard/ai-summary');
      setSummaryData((prev) => ({
        ...prev,
        latest_ai_summary: res.data.data,
        ai_history: [res.data.data, ...(prev.ai_history || [])].slice(0, 10),
        last_updated: new Date().toISOString(),
      }));
      setNotice({ text: 'Ringkasan 3 kartu operasional AI berhasil diperbarui.', error: false });
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal memperbarui ringkasan AI.',
        error: true,
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleDuplicateTaskTomorrow = async (task) => {
    setDuplicatingTaskId(task.id);
    setNotice({ text: '', error: false });
    try {
      const oneDayMs = 24 * 60 * 60 * 1000;
      const nextStart = new Date(new Date(task.scheduled_start).getTime() + oneDayMs).toISOString();
      const nextDue = new Date(new Date(task.due_at).getTime() + oneDayMs).toISOString();
      const resolvedTemplateId = task.template_id || meta.templates[0]?.id;
      const isAdhoc = task.category_name === 'Lainnya / Tugas Dadakan' || !resolvedTemplateId;

      await api.post('/tasks', {
        template_id: isAdhoc ? 'other' : Number(resolvedTemplateId),
        assigned_to: Number(task.assigned_to),
        title: task.title,
        recurrence: normalizeScale(task.recurrence),
        scheduled_start: nextStart,
        due_at: nextDue,
        custom_items: isAdhoc
          ? (task.checklist_items || []).map((i) => i.item_name)
          : undefined,
      });

      setNotice({
        text: `Jadwal "${task.title}" berhasil diduplikasi untuk besok (+24 jam)!`,
        error: false,
      });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menduplikasi jadwal tugas.',
        error: true,
      });
    } finally {
      setDuplicatingTaskId(null);
    }
  };

  const handleReplyFeedback = async (fbId) => {
    const replyText = (replyDrafts[fbId] || '').trim();
    if (!replyText) {
      setNotice({ text: 'Tuliskan pesan balasan terlebih dahulu sebelum mengirim.', error: true });
      return;
    }

    setSendingReplyId(fbId);
    try {
      await api.patch(`/feedbacks/${fbId}/reply`, { admin_reply: replyText });
      setReplyDrafts((prev) => ({ ...prev, [fbId]: '' }));
      setNotice({
        text: 'Balasan terkirim dan laporan staf telah ditandai Sudah Diatasi.',
        error: false,
      });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal mengirim balasan masukan.',
        error: true,
      });
    } finally {
      setSendingReplyId(null);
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

  const pendingFeedbacks = useMemo(
    () => feedbacks.filter((fb) => (fb.status || 'pending') !== 'resolved'),
    [feedbacks]
  );

  const activeTasksTotal = useMemo(
    () => tasks.filter((t) => t.status !== 'completed').length,
    [tasks]
  );

  const completedTasksTotal = useMemo(
    () => tasks.filter((t) => t.status === 'completed').length,
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    const list = tasks.filter((t) => {
      const matchViewMode =
        taskViewMode === 'all'
          ? true
          : taskViewMode === 'history'
          ? t.status === 'completed'
          : t.status !== 'completed';
      const matchSearch = t.title.toLowerCase().includes(searchQuery.toLowerCase());
      const matchStaff = filterStaff === 'all' || String(t.assigned_to) === filterStaff;
      const matchCategory = filterCategory === 'all' || (t.category_name || '') === filterCategory;
      const matchRecurrence =
        filterRecurrence === 'all' || normalizeScale(t.recurrence) === filterRecurrence;
      const matchStatus = filterStatus === 'all' || t.status === filterStatus;
      const matchRisk = filterRisk === 'all' || t.risk_label === filterRisk;
      const matchDate =
        !filterDate ||
        (t.scheduled_start && t.scheduled_start.slice(0, 10) === filterDate) ||
        (t.due_at && t.due_at.slice(0, 10) === filterDate);

      return (
        matchViewMode &&
        matchSearch &&
        matchStaff &&
        matchCategory &&
        matchRecurrence &&
        matchStatus &&
        matchRisk &&
        matchDate
      );
    });

    if (taskViewMode === 'history') {
      return [...list].sort(
        (a, b) =>
          new Date(b.completed_at || b.due_at).getTime() -
          new Date(a.completed_at || a.due_at).getTime()
      );
    }
    return list;
  }, [
    tasks,
    taskViewMode,
    searchQuery,
    filterStaff,
    filterCategory,
    filterRecurrence,
    filterStatus,
    filterRisk,
    filterDate,
  ]);

  const filteredStaffTodos = useMemo(() => {
    if (todoFreqFilter === 'all') return staffTodos;
    return staffTodos.filter((todo) => (todo.frequency || 'daily') === todoFreqFilter);
  }, [staffTodos, todoFreqFilter]);

  const adminUsersCount = useMemo(
    () => usersList.filter((u) => u.role === 'admin').length,
    [usersList]
  );

  const staffUsersCount = useMemo(
    () => usersList.filter((u) => u.role === 'staff').length,
    [usersList]
  );

  const filteredUsers = useMemo(() => {
    return usersList.filter((u) => {
      const matchRole = userRoleFilter === 'all' || u.role === userRoleFilter;
      const q = userSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q);
      return matchRole && matchSearch;
    });
  }, [usersList, userRoleFilter, userSearch]);

  const resetFilters = () => {
    setTaskViewMode('active');
    setSearchQuery('');
    setFilterStaff('all');
    setFilterCategory('all');
    setFilterRecurrence('all');
    setFilterStatus('all');
    setFilterRisk('all');
    setFilterDate('');
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Judul Tugas',
      'Kategori',
      'Skala Jadwal',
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
      `"${(t.category_name || '-').replace(/"/g, '""')}"`,
      `"${getRecurrenceBadge(t.recurrence).label}"`,
      `"${(t.staff_name || '-').replace(/"/g, '""')}"`,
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

  // CRUD Template Checklist (Create & Update)
  const resetTemplateForm = () => {
    setEditingTemplateId(null);
    setTplTitle('');
    setTplDuration(30);
    setTplItems(['']);
    if (meta.categories.length > 0) {
      setTplCategory(String(meta.categories[0].id));
    }
  };

  const handleStartEditTemplate = (tpl) => {
    setEditingTemplateId(tpl.id);
    setTplCategory(String(tpl.category_id || meta.categories[0]?.id || ''));
    setTplTitle(tpl.title || '');
    setTplDuration(Number(tpl.estimated_duration_minutes || 30));
    const stepNames = (tpl.items || []).map((i) => i.item_name);
    setTplItems(stepNames.length > 0 ? stepNames : ['']);
    document.getElementById('template-crud-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSaveTemplate = async (e) => {
    e.preventDefault();
    const cleanedItems = tplItems.map((i) => i.trim()).filter(Boolean);
    if (cleanedItems.length === 0) {
      setNotice({ text: 'Minimal masukkan 1 langkah checklist.', error: true });
      return;
    }

    const payload = {
      category_id: Number(tplCategory),
      title: tplTitle.trim(),
      estimated_duration_minutes: Number(tplDuration),
      items: cleanedItems,
    };

    try {
      if (editingTemplateId) {
        await api.put(`/templates/${editingTemplateId}`, payload);
        setNotice({ text: 'Perubahan template checklist berhasil disimpan.', error: false });
      } else {
        await api.post('/templates', payload);
        setNotice({ text: 'Template checklist baru berhasil disimpan.', error: false });
      }
      resetTemplateForm();
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menyimpan template.',
        error: true,
      });
    }
  };

  const handleDeleteTemplate = async (tpl) => {
    if (!window.confirm(`Hapus template checklist "${tpl.title}"? Riwayat tugas lama tetap tersimpan aman.`)) {
      return;
    }
    try {
      await api.delete(`/templates/${tpl.id}`);
      if (editingTemplateId === tpl.id) resetTemplateForm();
      if (String(taskTemplate) === String(tpl.id)) setTaskTemplate('other');
      setNotice({ text: `Template "${tpl.title}" berhasil dihapus.`, error: false });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menghapus template.',
        error: true,
      });
    }
  };

  // CRUD Kategori Pekerjaan
  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;
    try {
      await api.post('/categories', { name: newCategoryName.trim() });
      setNewCategoryName('');
      setNotice({ text: 'Kategori pekerjaan baru berhasil ditambahkan.', error: false });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menambah kategori.',
        error: true,
      });
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Hapus kategori "${cat.name}"?`)) return;
    try {
      await api.delete(`/categories/${cat.id}`);
      setNotice({ text: `Kategori "${cat.name}" berhasil dihapus.`, error: false });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menghapus kategori.',
        error: true,
      });
    }
  };

  // CRUD Manajemen Akun & Staf
  const handleCreateUser = async (e) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserEmail.trim()) return;
    try {
      await api.post('/users', {
        name: newUserName.trim(),
        email: newUserEmail.trim(),
        password: newUserPassword || 'secret',
        role: newUserRole,
      });
      const roleLabel = newUserRole === 'admin' ? 'Admin Pengelola' : 'Staf Operasional (OB)';
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('secret');
      setNewUserRole('staff');
      setShowCreateUserModal(false);
      setNotice({ text: `Akun ${roleLabel} baru berhasil ditambahkan.`, error: false });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menambahkan akun baru.',
        error: true,
      });
    }
  };

  const handleToggleUserRole = async (targetUser) => {
    const nextRole = targetUser.role === 'admin' ? 'staff' : 'admin';
    const label = nextRole === 'admin' ? 'Admin Pengelola' : 'Staf Operasional (OB)';
    if (!window.confirm(`Ubah peran "${targetUser.name}" menjadi ${label}?`)) return;
    try {
      await api.patch(`/users/${targetUser.id}`, { role: nextRole });
      setNotice({
        text: `Peran "${targetUser.name}" berhasil diubah menjadi ${label}.`,
        error: false,
      });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal mengubah peran akun.',
        error: true,
      });
    }
  };

  const handleSaveResetPassword = async (userId) => {
    const trimmed = resetPwdValue.trim();
    if (trimmed.length < 4) {
      setNotice({ text: 'Kata sandi baru minimal 4 karakter.', error: true });
      return;
    }
    try {
      await api.patch(`/users/${userId}`, { password: trimmed });
      setResetPwdUserId(null);
      setResetPwdValue('');
      setNotice({ text: 'Kata sandi akun berhasil diperbarui.', error: false });
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal mereset kata sandi.',
        error: true,
      });
    }
  };

  const handleDeleteUser = async (targetUser) => {
    if (!window.confirm(`Hapus permanen akun "${targetUser.name}" (${targetUser.email})?`)) return;
    try {
      await api.delete(`/users/${targetUser.id}`);
      setNotice({ text: `Akun "${targetUser.name}" berhasil dihapus.`, error: false });
      fetchAllData();
    } catch (err) {
      setNotice({
        text: err.response?.data?.message || 'Gagal menghapus akun pengguna.',
        error: true,
      });
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    const isOtherTemplate = taskTemplate === 'other';
    const cleanedCustomItems = customTaskItems.map((i) => i.trim()).filter(Boolean);

    if (isOtherTemplate && cleanedCustomItems.length === 0) {
      setNotice({
        text: 'Minimal masukkan 1 langkah checklist untuk Tugas Dadakan / Lainnya.',
        error: true,
      });
      return;
    }

    try {
      await api.post('/tasks', {
        template_id: isOtherTemplate ? 'other' : Number(taskTemplate),
        assigned_to: Number(taskStaff),
        title: taskTitle.trim(),
        recurrence: taskRecurrence,
        scheduled_start: new Date(taskStart).toISOString(),
        due_at: new Date(taskDue).toISOString(),
        custom_items: isOtherTemplate ? cleanedCustomItems : undefined,
      });
      const recLabel = getRecurrenceBadge(taskRecurrence).label;
      setTaskTitle('');
      setTaskStart('');
      setTaskDue('');
      setCustomTaskItems(['']);
      setNotice({
        text: `Jadwal tugas skala ${recLabel} berhasil ditugaskan ke staf.`,
        error: false,
      });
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

  const getStatusLabel = (status) => {
    if (status === 'completed') {
      return {
        text: 'Selesai',
        cls: darkMode ? 'bg-teal-950/80 text-teal-300 border border-teal-800' : 'bg-teal-100 text-[#0D9488]',
      };
    }
    if (status === 'in_progress') {
      return {
        text: 'Sedang Dikerjakan',
        cls: darkMode ? 'bg-blue-950/80 text-blue-300 border border-blue-800' : 'bg-blue-100 text-[#2563EB]',
      };
    }
    return {
      text: 'Belum Dikerjakan',
      cls: darkMode ? 'bg-slate-800 text-slate-300 border border-slate-700' : 'bg-slate-100 text-slate-700',
    };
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

  const stats = summaryData.stats || {};
  const attentionTotal = (stats.need_attention_count || 0) + (stats.at_risk_count || 0);
  const aiHistoryList = summaryData.ai_history || [];

  const aiCards = summaryData.latest_ai_summary?.cards || {
    focus_tasks: urgentTasks.map((t) => ({
      title: t.title,
      risk_label: t.risk_label,
      status: t.status,
      action:
        t.risk_label === 'At Risk'
          ? 'Segera cek progres lapangan dan selesaikan checklist tersisa.'
          : 'Pantau penyelesaian sebelum batas tenggat.',
    })),
    pending_messages: pendingFeedbacks.map((fb) => ({
      id: fb.id,
      sender_name: fb.sender_name,
      message: fb.message,
    })),
    evaluation: summaryData.latest_ai_summary?.summary_text
      ? [summaryData.latest_ai_summary.summary_text]
      : [
          'Klik tombol "Perbarui Analisis AI" untuk menyusun rekomendasi efisiensi jadwal kerja terbaru.',
        ],
  };

  const delayPct = Number(dsInsights?.overall_delay_rate_pct || 0);
  const onTimePct = Math.max(0, Number((100 - delayPct).toFixed(1)));
  const donutRadius = 52;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const delayStroke = (delayPct / 100) * donutCircumference;

  return (
    <div className="space-y-6">
      {notice.text && (
        <div
          className={`p-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between shadow-xs transition-all ${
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
          <div className={`${CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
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
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 transition shadow-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan Data
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className={`${CARD_CLASS} overflow-hidden hover:-translate-y-0.5`}>
              <div className="h-1.5 w-full bg-gradient-to-r from-[#2563EB] to-blue-400" />
              <div className="p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                  <span>Total Tugas Terjadwal</span>
                  <div className="p-2 rounded-xl bg-blue-50 text-[#2563EB]">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#172554] mt-2">
                  {stats.total_tasks || 0}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {stats.incomplete_count || 0} tugas masih aktif / berjalan
                </p>
              </div>
            </div>

            <div className={`${CARD_CLASS} overflow-hidden hover:-translate-y-0.5`}>
              <div className="h-1.5 w-full bg-gradient-to-r from-[#0D9488] to-teal-400" />
              <div className="p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                  <span>Tingkat Penyelesaian</span>
                  <div className="p-2 rounded-xl bg-teal-50 text-[#0D9488]">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                </div>
                <div className="flex items-baseline gap-2 mt-2">
                  <p className="text-3xl font-extrabold text-[#0D9488]">
                    {stats.completion_rate || 0}%
                  </p>
                  <span className="text-xs text-slate-500">
                    ({stats.completed_count || 0} dari {stats.total_tasks || 0} selesai)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-200/70 rounded-full mt-2.5 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#0D9488] to-teal-400 rounded-full transition-all duration-700"
                    style={{ width: `${stats.completion_rate || 0}%` }}
                  />
                </div>
              </div>
            </div>

            <div className={`${CARD_CLASS} overflow-hidden hover:-translate-y-0.5`}>
              <div className="h-1.5 w-full bg-gradient-to-r from-[#F59E0B] to-amber-400" />
              <div className="p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                  <span>Perlu Perhatian & Berisiko</span>
                  <div className="p-2 rounded-xl bg-amber-50 text-[#F59E0B]">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#F59E0B] mt-2">{attentionTotal}</p>
                <div className="flex flex-wrap items-center gap-2.5 mt-2 text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1 text-[#0D9488]">
                    <span className="w-2 h-2 rounded-full bg-[#0D9488]" /> On Track ({stats.on_track_count || 0})
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                    <span className="w-2 h-2 rounded-full bg-[#F59E0B]" /> Attention ({stats.need_attention_count || 0})
                  </span>
                  <span className="inline-flex items-center gap-1 text-red-500">
                    <span className="w-2 h-2 rounded-full bg-red-500" /> At Risk ({stats.at_risk_count || 0})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Asisten Operasional AI — 3 Card Berwarna */}
          <div className="bg-gradient-to-br from-[#172554] via-blue-950 to-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-[0_10px_30px_rgba(23,37,84,0.18)] space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-500/20 border border-blue-400/30">
                  <Sparkles className="w-5 h-5 text-blue-300" />
                </div>
                <div>
                  <h2 className="font-bold text-base sm:text-lg">
                    Asisten Ringkasan & Evaluasi Operasional (AI)
                  </h2>
                  <p className="text-[11px] text-blue-200">
                    {summaryData.latest_ai_summary?.created_at
                      ? `Diperbarui pada: ${formatDateTime(summaryData.latest_ai_summary.created_at)}`
                      : 'Ringkasan prioritas tugas, pesan staf, dan evaluasi alur kerja'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAiHistory((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-blue-100 transition"
                >
                  <History className="w-3.5 h-3.5" />
                  Riwayat Audit AI ({aiHistoryList.length})
                </button>
                <button
                  onClick={handleGenerateAiSummary}
                  disabled={generatingAi}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-500 text-xs font-semibold text-white transition shadow-sm"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${generatingAi ? 'animate-spin' : ''}`} />
                  {generatingAi ? 'Menganalisis...' : 'Perbarui Analisis AI'}
                </button>
              </div>
            </div>

            <div className="grid lg:grid-cols-3 gap-4">
              <div className="bg-white/10 rounded-xl p-4 border border-amber-400/35 space-y-3 transition-all duration-300 hover:bg-white/15">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-300">
                    <Target className="w-4 h-4" /> 1. Tugas Fokus Utama
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-200">
                    {aiCards.focus_tasks?.length || 0} Prioritas
                  </span>
                </div>

                {aiCards.focus_tasks && aiCards.focus_tasks.length > 0 ? (
                  <div className="space-y-2.5">
                    {aiCards.focus_tasks.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-slate-950/50 border border-white/10 space-y-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-semibold text-white leading-snug">
                            {item.title}
                          </p>
                          <span
                            className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded text-[10px] font-bold ${
                              item.risk_label === 'At Risk'
                                ? 'bg-red-500/30 text-red-200'
                                : 'bg-amber-500/30 text-amber-200'
                            }`}
                          >
                            {item.risk_label}
                          </span>
                        </div>
                        <p className="text-[11px] text-blue-200 leading-relaxed">{item.action}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-teal-200 bg-teal-500/15 p-3 rounded-lg border border-teal-400/20">
                    Semua tugas aktif dalam kondisi On Track. Tidak ada tugas kritis saat ini.
                  </p>
                )}
              </div>

              <div className="bg-white/10 rounded-xl p-4 border border-blue-400/35 space-y-3 transition-all duration-300 hover:bg-white/15">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-blue-300">
                    <MessageSquare className="w-4 h-4" /> 2. Pesan Perlu Dibalas
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-400/20 text-blue-200">
                    {aiCards.pending_messages?.length || 0} Menunggu
                  </span>
                </div>

                {aiCards.pending_messages && aiCards.pending_messages.length > 0 ? (
                  <div className="space-y-2.5">
                    {aiCards.pending_messages.map((msg, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-slate-950/50 border border-white/10 space-y-1"
                      >
                        <p className="text-[11px] font-bold text-blue-200">{msg.sender_name}</p>
                        <p className="text-xs text-white/95 leading-relaxed">“{msg.message}”</p>
                        <p className="text-[10px] text-amber-300 pt-0.5">
                          → Balas di menu Kotak Masukan untuk menandai sudah diatasi.
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-teal-200 bg-teal-500/15 p-3 rounded-lg border border-teal-400/20">
                    Seluruh pesan masukan dari staf sudah dibalas dan ditindaklanjuti.
                  </p>
                )}
              </div>

              <div className="bg-white/10 rounded-xl p-4 border border-teal-400/35 space-y-3 transition-all duration-300 hover:bg-white/15">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-300">
                    <Lightbulb className="w-4 h-4" /> 3. Evaluasi & Rekomendasi
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-400/20 text-teal-200">
                    Task-Level
                  </span>
                </div>

                <ul className="space-y-2">
                  {(aiCards.evaluation || []).map((point, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-blue-50 bg-slate-950/40 p-2.5 rounded-lg border border-white/10 leading-relaxed flex items-start gap-2"
                    >
                      <span className="w-4 h-4 rounded-full bg-teal-500/30 text-teal-200 text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {showAiHistory && (
              <div className="bg-slate-950/65 border border-blue-400/25 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-blue-200 flex items-center gap-1.5">
                    <History className="w-4 h-4" /> Log Riwayat Analisis AI Tersimpan (10 Terbaru)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAiHistory(false)}
                    className="text-xs text-blue-300 hover:text-white"
                  >
                    Tutup
                  </button>
                </div>

                {aiHistoryList.length === 0 ? (
                  <p className="text-xs text-blue-200/80">Belum ada riwayat analisis tersimpan.</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {aiHistoryList.map((log, index) => (
                      <div
                        key={log.id || index}
                        className="p-3 rounded-lg bg-white/5 border border-white/10 text-xs space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-teal-300">
                            Log #{log.id || aiHistoryList.length - index} •{' '}
                            {formatDateTime(log.created_at)}
                          </span>
                          <span className="text-amber-300 font-semibold">
                            {log.cards?.focus_tasks?.length ?? 0} Tugas Prioritas •{' '}
                            {log.cards?.pending_messages?.length ?? 0} Pesan Menunggu
                          </span>
                        </div>
                        <p className="text-blue-100/90 leading-relaxed">{log.summary_text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Daftar Tugas Operasional + Pemisahan Aktif vs Riwayat Selesai */}
          <div className={`${CARD_CLASS} p-5 space-y-4`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-base text-[#172554]">
                  {taskViewMode === 'history'
                    ? `Riwayat Tugas Selesai (${filteredTasks.length})`
                    : taskViewMode === 'all'
                    ? `Semua Tugas Terjadwal (${filteredTasks.length})`
                    : `Daftar Tugas Aktif Berjalan (${filteredTasks.length})`}
                </h2>
                <p className="text-xs text-slate-500">
                  {taskViewMode === 'history'
                    ? 'Menampilkan tugas yang sudah dituntaskan staf lengkap dengan waktu penyelesaian dan foto bukti.'
                    : 'Tugas yang telah diselesaikan otomatis berpindah ke tab Riwayat Selesai agar pantauan harian tetap bersih.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
              <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#F4F8FD] border border-blue-200/80 self-start">
                <button
                  type="button"
                  onClick={() => {
                    setTaskViewMode('active');
                    if (filterStatus === 'completed') setFilterStatus('all');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    taskViewMode === 'active'
                      ? 'bg-[#2563EB] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-blue-50'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  Tugas Aktif ({activeTasksTotal})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTaskViewMode('history');
                    setFilterStatus('all');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    taskViewMode === 'history'
                      ? 'bg-[#0D9488] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-teal-50'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  Riwayat Selesai ({completedTasksTotal})
                </button>

                <button
                  type="button"
                  onClick={() => setTaskViewMode('all')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                    taskViewMode === 'all'
                      ? 'bg-[#172554] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/60'
                  }`}
                >
                  Semua ({tasks.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: 'Semua Skala' },
                  { id: 'daily', label: 'Harian' },
                  { id: 'weekly', label: 'Mingguan' },
                  { id: 'monthly', label: 'Bulanan' },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setFilterRecurrence(pill.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                      filterRecurrence === pill.id
                        ? 'bg-[#172554] text-white shadow-xs'
                        : 'bg-[#F4F8FD] text-slate-600 border border-blue-100 hover:bg-blue-50'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>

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
                disabled={taskViewMode === 'history'}
                className="border border-slate-300 rounded-lg px-2.5 py-2 text-xs bg-[#F8FAFC] disabled:opacity-60"
              >
                <option value="all">Semua Status</option>
                {taskViewMode !== 'history' && (
                  <>
                    <option value="pending">Belum Dikerjakan</option>
                    <option value="in_progress">Sedang Dikerjakan</option>
                  </>
                )}
                {taskViewMode !== 'active' && <option value="completed">Selesai</option>}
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
                Tidak ada tugas yang sesuai dengan kriteria tampilan atau filter saat ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-blue-100 text-[11px] uppercase text-slate-500 bg-[#F4F8FD]">
                      <th className="py-3 px-3 rounded-tl-lg">Tugas & Kategori</th>
                      <th className="py-3 px-2 whitespace-nowrap">Skala</th>
                      <th className="py-3 px-2 whitespace-nowrap">Staf</th>
                      <th className="py-3 px-2 whitespace-nowrap">
                        {taskViewMode === 'history' ? 'Waktu Selesai & Tenggat' : 'Batas Tenggat'}
                      </th>
                      <th className="py-3 px-2 whitespace-nowrap">Status</th>
                      <th className="py-3 px-2 whitespace-nowrap">Risiko AI</th>
                      <th className="py-3 px-3 text-right rounded-tr-lg whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredTasks.map((task) => {
                      const st = getStatusLabel(task.status);
                      const recBadge = getRecurrenceBadge(task.recurrence);
                      const checkedCount = (task.checklist_items || []).filter((i) => i.is_checked).length;
                      const totalItems = (task.checklist_items || []).length;
                      return (
                        <tr key={task.id} className="hover:bg-blue-50/60 transition-colors">
                          <td className="py-3 px-3 min-w-[200px]">
                            <p className="font-semibold text-slate-900">{task.title}</p>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                              <span>{task.category_name || 'Operasional'}</span>
                              <span>•</span>
                              <span>
                                Checklist: {checkedCount}/{totalItems}
                              </span>
                              {task.proof_photo_url && (
                                <span className="inline-flex items-center gap-0.5 text-[#2563EB] font-medium">
                                  <ImageIcon className="w-3 h-3" /> Foto Bukti
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-2 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold ${recBadge.cls}`}
                            >
                              {recBadge.label}
                            </span>
                          </td>
                          <td className="py-3 px-2 text-slate-700 font-medium whitespace-nowrap">
                            {task.staff_name}
                          </td>
                          <td className="py-3 px-2 text-slate-600 whitespace-nowrap">
                            {task.status === 'completed' && task.completed_at ? (
                              <div>
                                <p className="font-semibold text-[#0D9488]">
                                  Selesai: {formatDateTime(task.completed_at)}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  Tenggat: {formatDateTime(task.due_at)}
                                </p>
                              </div>
                            ) : (
                              formatDateTime(task.due_at)
                            )}
                          </td>
                          <td className="py-3 px-2 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold ${st.cls}`}
                            >
                              {st.text}
                            </span>
                          </td>
                          <td className="py-3 px-2 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold ${getRiskBadge(
                                task.risk_label
                              )}`}
                            >
                              {task.risk_label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                title="Duplikat jadwal tugas ini untuk besok (+24 jam)"
                                disabled={duplicatingTaskId === task.id}
                                onClick={() => handleDuplicateTaskTomorrow(task)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-[#0D9488] hover:text-white text-[#0D9488] font-semibold transition"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                {duplicatingTaskId === task.id ? '...' : 'Besok'}
                              </button>
                              <button
                                onClick={() => setSelectedTask(task)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-[#2563EB] hover:text-white text-[#2563EB] font-semibold transition"
                              >
                                <Eye className="w-3.5 h-3.5" /> Detail
                              </button>
                            </div>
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-50 text-[#2563EB]">
                  <ListTodo className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-bold text-base text-[#172554]">
                    Catatan Tugas Mandiri Staf OB ({filteredStaffTodos.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Pekerjaan tambahan inisiatif staf di luar jadwal checklist wajib.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'Semua' },
                  { id: 'daily', label: 'Harian' },
                  { id: 'weekly', label: 'Mingguan' },
                  { id: 'monthly', label: 'Bulanan' },
                ].map((freq) => (
                  <button
                    key={freq.id}
                    type="button"
                    onClick={() => setTodoFreqFilter(freq.id)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                      todoFreqFilter === freq.id
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'bg-[#F4F8FD] text-slate-600 border border-blue-100 hover:bg-blue-50'
                    }`}
                  >
                    {freq.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredStaffTodos.length === 0 ? (
              <p className="text-xs text-slate-500 bg-[#F4F8FD] p-4 rounded-xl border border-blue-100">
                Belum ada catatan tugas mandiri untuk kategori filter ini.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {filteredStaffTodos.map((todo) => {
                  const freqBadge = getFrequencyBadge(todo.frequency || 'daily');
                  return (
                    <div
                      key={todo.id}
                      className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 transition-all ${
                        todo.is_done
                          ? 'bg-teal-50/40 border-teal-200'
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p
                              className={`text-xs font-semibold ${
                                todo.is_done ? 'line-through text-slate-500' : 'text-slate-900'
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
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Oleh: <span className="font-medium text-slate-700">{todo.staff_name}</span> •{' '}
                            {formatDateTime(todo.created_at)}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`shrink-0 whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          todo.is_done
                            ? 'bg-teal-100 text-[#0D9488]'
                            : 'bg-blue-100 text-[#2563EB]'
                        }`}
                      >
                        {todo.is_done ? 'Selesai' : 'Aktif'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB KALENDER OPERASIONAL ==================== */}
      {activeTab === 'calendar' && (
        <OperationalCalendar
          tasks={tasks}
          role="admin"
          staffs={meta.staffs}
          darkMode={darkMode}
          onSelectTask={(task) => setSelectedTask(task)}
          onQuickSchedule={handleQuickScheduleFromCalendar}
        />
      )}

      {/* ==================== TAB 2: KATEGORI (ATAS), TEMPLATE (CRUD), & PENJADWALAN ==================== */}
      {activeTab === 'manage' && (
        <div className="space-y-6">
          <div className={`${CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-[#2563EB]">
                <CalendarPlus className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                  Manajemen Template & Penjadwalan Tugas
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur kategori pekerjaan, kelola template checklist SOP, dan jadwalkan tugas ke staf.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="px-3 py-1 rounded-full bg-amber-50 text-[#D97706] border border-amber-200">
                {meta.categories.length} Kategori
              </span>
              <span className="px-3 py-1 rounded-full bg-blue-50 text-[#2563EB] border border-blue-200">
                {meta.templates.length} Template SOP
              </span>
            </div>
          </div>

          {/* BAGIAN ATAS: Kategori Pekerjaan */}
          <div className={`${CARD_CLASS} p-5 space-y-4`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-blue-100 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-50 text-[#F59E0B]">
                  <Tag className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-bold text-base text-[#172554]">
                    Kategori Pekerjaan ({meta.categories.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Siapkan pengelompokan jenis tugas terlebih dahulu sebelum membuat template SOP.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAddCategory} className="flex gap-2 w-full lg:w-auto lg:min-w-[380px]">
                <input
                  type="text"
                  placeholder="Nama kategori baru (misal: Perawatan Kolam & Sauna)..."
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm bg-[#F8FAFC]"
                  required
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition shrink-0"
                >
                  <Plus className="w-4 h-4" /> Tambah
                </button>
              </form>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {meta.categories.map((cat) => {
                const isSystem = cat.name.toLowerCase() === 'lainnya / tugas dadakan';
                return (
                  <div
                    key={cat.id}
                    className="px-3.5 py-2.5 rounded-xl bg-[#F4F8FD] border border-blue-100 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-semibold text-slate-800 truncate">{cat.name}</span>
                    {isSystem ? (
                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-semibold ${
                          darkMode
                            ? 'bg-slate-700 text-slate-200 border border-slate-600'
                            : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        Bawaan Sistem
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat)}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition shrink-0"
                        title="Hapus kategori"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* BAGIAN TENGAH: Form Create/Edit Template & Form Penjadwalan Tugas */}
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            <form
              id="template-crud-form"
              onSubmit={handleSaveTemplate}
              className={`${CARD_CLASS} overflow-hidden`}
            >
              <div
                className={`h-1.5 w-full bg-gradient-to-r ${
                  editingTemplateId ? 'from-[#F59E0B] to-amber-400' : 'from-[#2563EB] to-blue-400'
                }`}
              />
              <div className="p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold text-base text-[#172554]">
                    {editingTemplateId
                      ? `Edit Template Checklist #${editingTemplateId}`
                      : 'Buat Template Checklist Baru'}
                  </h2>
                  {editingTemplateId && (
                    <button
                      type="button"
                      onClick={resetTemplateForm}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
                    >
                      <X className="w-3.5 h-3.5" /> Batal Edit
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Kategori Pekerjaan
                  </label>
                  <select
                    value={tplCategory}
                    onChange={(e) => setTplCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-[#F8FAFC]"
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
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Template
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Sanitasi Area Beban"
                      value={tplTitle}
                      onChange={(e) => setTplTitle(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-[#F8FAFC]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Estimasi (Menit)
                    </label>
                    <input
                      type="number"
                      min="5"
                      max="480"
                      value={tplDuration}
                      onChange={(e) => setTplDuration(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-[#F8FAFC]"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Langkah-Langkah Checklist
                  </label>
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
                        className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-sm bg-[#F8FAFC]"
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
                  className={`w-full py-2.5 rounded-xl text-white text-sm font-semibold transition ${
                    editingTemplateId
                      ? 'bg-[#F59E0B] hover:bg-amber-600'
                      : 'bg-[#2563EB] hover:bg-blue-700'
                  }`}
                >
                  {editingTemplateId ? 'Simpan Perubahan Template' : 'Simpan Template Checklist'}
                </button>
              </div>
            </form>

            <form
              id="assign-task-form"
              onSubmit={handleCreateTask}
              className={`${CARD_CLASS} overflow-hidden`}
            >
              <div className="h-1.5 w-full bg-gradient-to-r from-[#0D9488] to-teal-400" />
              <div className="p-6 space-y-4">
                <h2 className="font-bold text-base text-[#172554]">Jadwalkan Tugas ke Staf</h2>

                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Repeat className="w-3.5 h-3.5 text-[#0D9488]" /> Skala & Otomatisasi Jadwal:
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'daily', label: 'Harian' },
                      { id: 'weekly', label: 'Mingguan' },
                      { id: 'monthly', label: 'Bulanan' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTaskRecurrence(opt.id)}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border transition ${
                          taskRecurrence === opt.id
                            ? 'bg-[#0D9488] text-white border-[#0D9488] shadow-xs'
                            : 'bg-[#F8FAFC] text-slate-600 border-slate-200 hover:border-teal-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Otomatis dijadwalkan ulang (
                    {taskRecurrence === 'daily'
                      ? 'setiap hari'
                      : taskRecurrence === 'weekly'
                      ? 'setiap minggu'
                      : 'setiap bulan'}
                    ) saat staf menyelesaikan tugas ini.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Pilih Template Checklist
                  </label>
                  <select
                    value={taskTemplate}
                    onChange={(e) => setTaskTemplate(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-[#F8FAFC]"
                    required
                  >
                    {meta.templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.title} ({tpl.estimated_duration_minutes} menit)
                      </option>
                    ))}
                    <option value="other">Lainnya / Tugas Dadakan (Input Checklist Manual)</option>
                  </select>
                </div>

                {taskTemplate === 'other' && (
                  <div className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-200 space-y-2">
                    <label className="block text-xs font-bold text-[#2563EB]">
                      Langkah Checklist Tugas Dadakan / Lainnya:
                    </label>
                    {customTaskItems.map((step, idx) => (
                      <div key={idx} className="flex gap-2">
                        <input
                          type="text"
                          placeholder={`Langkah lapangan ${idx + 1}`}
                          value={step}
                          onChange={(e) => {
                            const copy = [...customTaskItems];
                            copy[idx] = e.target.value;
                            setCustomTaskItems(copy);
                          }}
                          className="flex-1 border border-slate-300 rounded-xl px-3 py-1.5 text-xs bg-white"
                          required
                        />
                        {customTaskItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCustomTaskItems(customTaskItems.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setCustomTaskItems([...customTaskItems, ''])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Langkah Tugas Dadakan
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Staf Bertugas (OB)
                  </label>
                  <select
                    value={taskStaff}
                    onChange={(e) => setTaskStaff(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-[#F8FAFC]"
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Judul Penugasan
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Cleaning Sore Area Kardio"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-[#F8FAFC]"
                    required
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Waktu Mulai
                    </label>
                    <input
                      type="datetime-local"
                      value={taskStart}
                      onChange={(e) => setTaskStart(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-[#F8FAFC]"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batas Tenggat
                    </label>
                    <input
                      type="datetime-local"
                      value={taskDue}
                      onChange={(e) => setTaskDue(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm bg-[#F8FAFC]"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#172554] hover:bg-blue-950 text-white text-sm font-semibold transition"
                >
                  Tugaskan Sekarang
                </button>
              </div>
            </form>
          </div>

          {/* BAGIAN BAWAH: Katalog Template Checklist Tersedia */}
          <div className={`${CARD_CLASS} p-6 space-y-4`}>
            <div className="flex items-center gap-2.5 border-b border-blue-100 pb-3">
              <div className="p-2 rounded-xl bg-blue-50 text-[#2563EB]">
                <ClipboardList className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-bold text-base text-[#172554]">
                  Katalog Template Checklist Tersedia ({meta.templates.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Gunakan template untuk penugasan cepat, atau ubah dan hapus sesuai kebutuhan SOP.
                </p>
              </div>
            </div>

            {meta.templates.length === 0 ? (
              <p className="text-xs text-slate-500">Belum ada template checklist tersimpan.</p>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {meta.templates.map((tpl) => {
                  const isEditingThis = editingTemplateId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between space-y-3 transition ${
                        isEditingThis
                          ? 'bg-amber-50/70 border-[#F59E0B] ring-2 ring-amber-200'
                          : 'bg-[#F4F8FD] border-blue-100 hover:border-[#2563EB]'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-[#2563EB]">
                            {tpl.category_name || 'Operasional'}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-500">
                            Target: {tpl.estimated_duration_minutes} menit
                          </span>
                        </div>

                        <h3 className="font-bold text-sm text-[#172554]">{tpl.title}</h3>

                        <ul className="space-y-1 text-xs text-slate-600 pt-1">
                          {(tpl.items || []).map((step, sIdx) => (
                            <li key={step.id || sIdx} className="flex items-start gap-1.5">
                              <span className="text-[#0D9488] font-bold">{sIdx + 1}.</span>
                              <span>{step.item_name}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-2 border-t border-blue-200/60 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setTaskTemplate(String(tpl.id));
                            if (!taskTitle) setTaskTitle(tpl.title);
                            document
                              .getElementById('assign-task-form')
                              ?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="flex-1 py-2 px-2.5 rounded-lg bg-white border border-blue-200 hover:bg-[#2563EB] hover:text-white text-[#2563EB] text-xs font-semibold transition"
                        >
                          Gunakan
                        </button>
                        <button
                          type="button"
                          onClick={() => handleStartEditTemplate(tpl)}
                          title="Edit template checklist"
                          className="py-2 px-2.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-[#F59E0B] hover:text-white text-[#D97706] text-xs font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTemplate(tpl)}
                          title="Hapus template checklist"
                          className="p-2 rounded-lg bg-red-50 border border-red-200 hover:bg-red-600 hover:text-white text-red-600 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: ANALISIS KETERLAMBATAN ==================== */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className={`${CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2`}>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                Analisis Pola Keterlambatan & Durasi Kerja
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Visualisasi hasil analisis data eksploratif (EDA) pada tingkat tugas operasional Gymnasyum.
              </p>
            </div>
            <span className="self-start sm:self-auto px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-[#2563EB] border border-blue-200">
              {dsInsights?.dataset_size
                ? `Dataset Bersih: ${dsInsights.dataset_size} Tugas`
                : dsLoading
                ? 'Memuat Dataset...'
                : 'Dataset Belum Terhubung'}
            </span>
          </div>

          {dsInsights ? (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl p-5 bg-gradient-to-br from-[#2563EB] to-blue-700 text-white shadow-md hover:-translate-y-1 transition-all duration-300">
                  <p className="text-xs font-semibold text-blue-100 uppercase">Total Sampel Tugas</p>
                  <p className="text-3xl font-extrabold mt-2">{dsInsights.dataset_size}</p>
                  <p className="text-[11px] text-blue-200 mt-1">Catatan valid hasil data cleaning</p>
                </div>

                <div className="rounded-2xl p-5 bg-gradient-to-br from-[#F59E0B] to-amber-600 text-white shadow-md hover:-translate-y-1 transition-all duration-300">
                  <p className="text-xs font-semibold text-amber-100 uppercase">Tingkat Keterlambatan</p>
                  <p className="text-3xl font-extrabold mt-2">{dsInsights.overall_delay_rate_pct}%</p>
                  <p className="text-[11px] text-amber-100 mt-1">Rata-rata melebihi estimasi waktu</p>
                </div>

                <div className="rounded-2xl p-5 bg-gradient-to-br from-[#0D9488] to-teal-700 text-white shadow-md hover:-translate-y-1 transition-all duration-300">
                  <p className="text-xs font-semibold text-teal-100 uppercase">Tugas Tepat Waktu</p>
                  <p className="text-3xl font-extrabold mt-2">{onTimePct}%</p>
                  <p className="text-[11px] text-teal-100 mt-1">Selesai sesuai target template</p>
                </div>

                <div className="rounded-2xl p-5 bg-gradient-to-br from-[#172554] to-slate-800 text-white shadow-md hover:-translate-y-1 transition-all duration-300">
                  <p className="text-xs font-semibold text-blue-200 uppercase">Kategori Dipantau</p>
                  <p className="text-3xl font-extrabold mt-2">
                    {dsInsights.by_category?.length ?? 0}
                  </p>
                  <p className="text-[11px] text-blue-200 mt-1">Cleaning, Alat & Tugas Dadakan</p>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-6">
                <div className={`${CARD_CLASS} p-6 flex flex-col justify-between space-y-4`}>
                  <div>
                    <h2 className="font-bold text-base text-[#172554]">
                      Proporsi Ketepatan Waktu Penyelesaian Tugas
                    </h2>
                    <p className="text-xs text-slate-500">
                      Perbandingan persentase tugas tepat waktu terhadap tugas terlambat.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-6 py-2">
                    <div className="relative w-36 h-36 flex items-center justify-center">
                      <svg className="w-36 h-36 -rotate-90" viewBox="0 0 128 128">
                        <circle
                          cx="64"
                          cy="64"
                          r={donutRadius}
                          fill="transparent"
                          stroke="#0D9488"
                          strokeWidth="16"
                        />
                        <circle
                          cx="64"
                          cy="64"
                          r={donutRadius}
                          fill="transparent"
                          stroke="#F59E0B"
                          strokeWidth="16"
                          strokeDasharray={`${delayStroke} ${donutCircumference}`}
                          strokeLinecap="round"
                        />
                      </svg>
                      <div className="absolute text-center">
                        <p className="text-xl font-extrabold text-[#172554]">{delayPct}%</p>
                        <p className="text-[10px] font-semibold text-slate-400 uppercase">Terlambat</p>
                      </div>
                    </div>

                    <div className="space-y-3 text-xs w-full sm:w-auto">
                      <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-between gap-4">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                          <span className="w-3 h-3 rounded-full bg-[#0D9488]" /> Tepat Waktu
                        </span>
                        <span className="font-extrabold text-[#0D9488]">{onTimePct}%</span>
                      </div>
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-4">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-800">
                          <span className="w-3 h-3 rounded-full bg-[#F59E0B]" /> Melebihi Estimasi
                        </span>
                        <span className="font-extrabold text-[#F59E0B]">{delayPct}%</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={`${CARD_CLASS} p-6 space-y-4`}>
                  <div>
                    <h2 className="font-bold text-base text-[#172554]">
                      Grafik Tingkat Keterlambatan per Shift (%)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Identifikasi jam shift operasional dengan beban keterlambatan tertinggi.
                    </p>
                  </div>

                  {dsInsights.by_shift && dsInsights.by_shift.length > 0 ? (
                    <div className="grid grid-cols-4 gap-3 items-end h-48 pt-6 px-2 bg-[#F4F8FD] rounded-xl border border-blue-100 pb-3">
                      {dsInsights.by_shift.map((sh, idx) => {
                        const pct = Number(sh.delay_rate_pct || 0);
                        const barColors = [
                          'from-[#2563EB] to-blue-400',
                          'from-[#0D9488] to-teal-400',
                          'from-[#F59E0B] to-amber-400',
                          'from-[#172554] to-blue-800',
                        ];
                        return (
                          <div key={idx} className="flex flex-col items-center h-full justify-end">
                            <span className="text-xs font-extrabold text-[#172554] mb-1.5">
                              {pct}%
                            </span>
                            <div className="w-full max-w-[44px] h-28 bg-slate-200/80 rounded-t-xl flex items-end overflow-hidden p-0.5">
                              <div
                                className={`w-full rounded-t-lg bg-gradient-to-t ${
                                  barColors[idx % barColors.length]
                                }`}
                                style={{ height: `${Math.min(100, Math.max(12, pct * 1.8))}%` }}
                              />
                            </div>
                            <p className="text-[10px] font-semibold text-slate-600 text-center mt-2 leading-tight line-clamp-2">
                              {sh.shift}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Data shift belum tersedia.</p>
                  )}
                </div>
              </div>

              {dsInsights.by_task_title && dsInsights.by_task_title.length > 0 && (
                <div className={`${CARD_CLASS} p-6 space-y-4`}>
                  <div>
                    <h2 className="font-bold text-base text-[#172554]">
                      Peringkat Tingkat Keterlambatan per Jenis Pekerjaan (%)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Persentase keterlambatan pada tingkat jenis tugas (task-level).
                    </p>
                  </div>

                  <div className="grid md:grid-cols-2 gap-3">
                    {dsInsights.by_task_title.map((tItem, idx) => {
                      const pct = Number(tItem.delay_rate_pct || 0);
                      const isHigh = pct >= 36;
                      return (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-100 hover:border-blue-300 transition space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-800">{tItem.task_title}</span>
                            <span
                              className={`whitespace-nowrap px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                isHigh
                                  ? 'bg-amber-100 text-[#F59E0B]'
                                  : 'bg-blue-100 text-[#2563EB]'
                              }`}
                            >
                              {pct}% ({tItem.delayed}/{tItem.total} tugas)
                            </span>
                          </div>
                          <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isHigh
                                  ? 'bg-gradient-to-r from-[#F59E0B] to-amber-400'
                                  : 'bg-gradient-to-r from-[#2563EB] to-blue-400'
                              }`}
                              style={{ width: `${Math.min(100, pct * 1.8)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : null}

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
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-[#F4F8FD] border border-blue-100 space-y-2 hover:border-blue-300 transition"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800">{item.task_title}</span>
                        <span
                          className={`whitespace-nowrap font-semibold px-2.5 py-0.5 rounded-full ${
                            isOver ? 'bg-amber-100 text-[#F59E0B]' : 'bg-teal-100 text-[#0D9488]'
                          }`}
                        >
                          {isOver
                            ? `+${item.diff_min} menit lebih lama`
                            : `${Math.abs(item.diff_min)} menit lebih cepat`}
                        </span>
                      </div>
                      <div className="space-y-1.5 text-[11px]">
                        <div>
                          <div className="flex justify-between text-slate-500 mb-0.5">
                            <span>Target Estimasi Template</span>
                            <span className="font-semibold text-slate-700">
                              {item.avg_estimated_min} menit
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[#2563EB] rounded-full"
                              style={{ width: `${estPct}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-slate-500 mb-0.5">
                            <span>Rata-Rata Durasi Aktual</span>
                            <span className="font-semibold text-slate-700">
                              {item.avg_actual_min} menit
                            </span>
                          </div>
                          <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isOver ? 'bg-[#F59E0B]' : 'bg-[#0D9488]'
                              }`}
                              style={{ width: `${actPct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : dsError === 'unconfigured' ? (
              <p className="text-xs text-slate-500">
                Layanan analitik AI belum dikonfigurasi (variabel VITE_AI_API_URL belum diatur).
              </p>
            ) : dsLoading ? (
              <p className="text-xs text-slate-500">
                Memuat data perbandingan durasi...
              </p>
            ) : dsError === 'unreachable' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  Gagal terhubung ke layanan analitik AI ({AI_SERVICE_URL}). Pastikan service FastAPI aktif dan CORS sudah diizinkan.
                </span>
                <button
                  type="button"
                  onClick={fetchDsInsights}
                  className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-semibold transition"
                >
                  Coba Lagi
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Data perbandingan durasi belum tersedia.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: KOTAK MASUKAN + BALASAN ADMIN ==================== */}
      {activeTab === 'feedbacks' && (
        <div className="space-y-5">
          <div className={`${CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                Kotak Masukan & Tindak Lanjut Operasional ({feedbacks.length})
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Balas laporan kendala dari staf OB agar staf mengetahui kendala sudah diatasi.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="px-3 py-1 rounded-full bg-amber-50 text-[#F59E0B] border border-amber-200">
                Menunggu: {pendingFeedbacks.length}
              </span>
              <span className="px-3 py-1 rounded-full bg-teal-50 text-[#0D9488] border border-teal-200">
                Selesai: {feedbacks.length - pendingFeedbacks.length}
              </span>
            </div>
          </div>

          {feedbacks.length === 0 ? (
            <div className={`${CARD_CLASS} p-8 text-center text-xs text-slate-500`}>
              Belum ada masukan atau saran yang dikirimkan.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {feedbacks.map((fb) => {
                const isResolved = (fb.status || 'pending') === 'resolved';
                return (
                  <div
                    key={fb.id}
                    className={`${CARD_CLASS} p-5 space-y-3 border-l-4 ${
                      isResolved ? 'border-l-[#0D9488]' : 'border-l-[#F59E0B]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`p-2 rounded-xl ${
                            isResolved
                              ? 'bg-teal-50 text-[#0D9488]'
                              : 'bg-amber-50 text-[#F59E0B]'
                          }`}
                        >
                          <MessageSquare className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="font-bold text-sm text-slate-900">{fb.sender_name}</p>
                          <p className="text-[11px] text-slate-500">
                            {fb.sender_role} • {formatDateTime(fb.created_at)}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                          isResolved
                            ? 'bg-teal-50 text-[#0D9488] border border-teal-200'
                            : 'bg-amber-50 text-[#F59E0B] border border-amber-200'
                        }`}
                      >
                        {isResolved ? 'Sudah Diatasi' : 'Perlu Balasan'}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-800 leading-relaxed bg-[#F8FAFC] p-3 rounded-xl border border-slate-200/80">
                      {fb.message}
                    </p>

                    {isResolved && fb.admin_reply ? (
                      <div className="p-3 rounded-xl bg-teal-50/80 border border-teal-200 space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold text-[#0D9488]">
                          <span>Balasan Tindak Lanjut Admin</span>
                          <span>{formatDateTime(fb.replied_at)}</span>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">{fb.admin_reply}</p>
                      </div>
                    ) : (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows="2"
                          placeholder="Tulis balasan tindak lanjut untuk staf..."
                          value={replyDrafts[fb.id] || ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [fb.id]: e.target.value }))
                          }
                          className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs bg-[#F8FAFC] focus:bg-white focus:border-[#2563EB] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={sendingReplyId === fb.id}
                          onClick={() => handleReplyFeedback(fb.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold transition"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {sendingReplyId === fb.id
                            ? 'Mengirim Balasan...'
                            : 'Kirim Balasan & Tandai Diatasi'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: MANAJEMEN AKUN & STAF ==================== */}
      {activeTab === 'users' && (
        <div className="space-y-6">
          <div className={`${CARD_CLASS} p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-50 text-[#2563EB]">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-[#172554]">
                  Manajemen Akun & Staf Operasional
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pantau seluruh akun pengelola dan staf OB yang terdaftar, tambah karyawan baru, atau ubah peran akses.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setShowCreateUserModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold transition shadow-xs"
              >
                <Plus className="w-4 h-4" /> Tambah Akun
              </button>
              <button
                type="button"
                onClick={fetchAllData}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-blue-700 transition shadow-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Segarkan Data
              </button>
            </div>
          </div>

          {/* 3 Kartu Ringkasan Akun */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="h-1.5 w-full bg-gradient-to-r from-[#2563EB] to-blue-400" />
              <div className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Total Akun Terdaftar</span>
                  <div className="p-2 rounded-xl bg-blue-50 text-[#2563EB]">
                    <Users className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#172554] mt-2">{usersList.length}</p>
                <p className="text-xs text-slate-500 mt-1">
                  Seluruh pengelola & karyawan aktif dalam sistem
                </p>
              </div>
            </div>

            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="h-1.5 w-full bg-gradient-to-r from-[#172554] to-indigo-500" />
              <div className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Admin Pengelola</span>
                  <div className="p-2 rounded-xl bg-blue-50 text-[#2563EB]">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#2563EB] mt-2">{adminUsersCount}</p>
                <p className="text-xs text-slate-500 mt-1">
                  Memiliki akses penuh penjadwalan & audit AI
                </p>
              </div>
            </div>

            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="h-1.5 w-full bg-gradient-to-r from-[#0D9488] to-teal-400" />
              <div className="p-5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Staf Operasional (OB)</span>
                  <div className="p-2 rounded-xl bg-teal-50 text-[#0D9488]">
                    <UserCheck className="w-4 h-4" />
                  </div>
                </div>
                <p className="text-3xl font-extrabold text-[#0D9488] mt-2">{staffUsersCount}</p>
                <p className="text-xs text-slate-500 mt-1">
                  Tersedia otomatis di pilihan jadwal tugas
                </p>
              </div>
            </div>
          </div>

          {/* Daftar Seluruh Akun Terdaftar */}
          <div className={`${CARD_CLASS} p-5 space-y-4`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="inline-flex flex-wrap p-1 rounded-xl bg-[#F4F8FD] border border-blue-200/80 self-start">
                {[
                  { id: 'all', label: `Semua Akun (${usersList.length})` },
                  { id: 'admin', label: `Admin Pengelola (${adminUsersCount})` },
                  { id: 'staff', label: `Staf OB (${staffUsersCount})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setUserRoleFilter(tab.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                      userRoleFilter === tab.id
                        ? 'bg-[#2563EB] text-white shadow-xs'
                        : 'text-slate-600 hover:bg-blue-50'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Cari nama atau email akun..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs bg-[#F8FAFC]"
                />
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <p className="text-center text-xs text-slate-500 py-8">
                Tidak ada akun yang cocok dengan filter pencarian.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-blue-100 text-[11px] uppercase text-slate-500 bg-[#F4F8FD]">
                      <th className="py-3 px-3 rounded-tl-lg">Nama & Email</th>
                      <th className="py-3 px-2 whitespace-nowrap">Peran Akses</th>
                      <th className="py-3 px-2 whitespace-nowrap">Beban Tugas</th>
                      <th className="py-3 px-2 whitespace-nowrap">Terdaftar Sejak</th>
                      <th className="py-3 px-3 text-right rounded-tr-lg whitespace-nowrap">Aksi Pengelolaan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredUsers.map((u) => {
                      const isSelf = Number(u.id) === Number(currentUser?.id);
                      const isDemoCore = ['admin@gymnasyum.id', 'budi@gymnasyum.id'].includes(
                        (u.email || '').toLowerCase()
                      );
                      const isResettingThis = resetPwdUserId === u.id;

                      return (
                        <tr key={u.id} className="hover:bg-blue-50/60 transition-colors">
                          <td className="py-3 px-3 min-w-[200px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900">{u.name}</span>
                              {isSelf && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-[#2563EB]">
                                  Akun Anda
                                </span>
                              )}
                              {isDemoCore && !isSelf && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-700">
                                  Akun Demo Utama
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">{u.email}</p>

                            {isResettingThis && (
                              <div className="mt-2 flex items-center gap-1.5 max-w-xs">
                                <input
                                  type="text"
                                  placeholder="Kata sandi baru (min. 4)"
                                  value={resetPwdValue}
                                  onChange={(e) => setResetPwdValue(e.target.value)}
                                  className="flex-1 border border-slate-300 rounded-lg px-2.5 py-1 text-xs bg-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveResetPassword(u.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#0D9488] text-white text-[11px] font-semibold"
                                >
                                  Simpan
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetPwdUserId(null);
                                    setResetPwdValue('');
                                  }}
                                  className="p-1 text-slate-400 hover:text-slate-700"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-2 whitespace-nowrap">
                            {u.role === 'admin' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-[#2563EB] border border-blue-200">
                                <ShieldCheck className="w-3.5 h-3.5" /> Admin Pengelola
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-50 text-[#0D9488] border border-teal-200">
                                <UserCheck className="w-3.5 h-3.5" /> Staf OB
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-2 whitespace-nowrap text-slate-600">
                            {u.role === 'admin' ? (
                              <span className="text-slate-400">Pengelola Sistem</span>
                            ) : (
                              <span className="font-semibold text-slate-800">
                                {u.total_tasks || 0} tugas terdaftar
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-2 whitespace-nowrap text-slate-500">
                            {u.created_at ? formatDateTime(u.created_at) : '-'}
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {!isSelf && !isDemoCore && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserRole(u)}
                                  className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-[#2563EB] hover:text-white text-[#2563EB] text-[11px] font-semibold transition"
                                >
                                  {u.role === 'admin' ? 'Jadikan Staf OB' : 'Jadikan Admin'}
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setResetPwdUserId(isResettingThis ? null : u.id);
                                  setResetPwdValue('');
                                }}
                                title="Reset kata sandi akun"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-[#F59E0B] hover:text-white text-[#D97706] text-[11px] font-semibold transition"
                              >
                                <Lock className="w-3 h-3" /> Sandi
                              </button>

                              {!isSelf && !isDemoCore && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
                                  title="Hapus akun pengguna"
                                  className="p-1.5 rounded-lg bg-red-50 hover:bg-red-600 hover:text-white text-red-600 transition"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Pop-Up Tambah Karyawan / Akun Pengelola */}
      {showCreateUserModal && (
        <div
          onClick={() => setShowCreateUserModal(false)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-2xl border border-blue-200"
          >
            <div className="h-1.5 w-full bg-gradient-to-r from-[#0D9488] to-teal-400" />
            <form onSubmit={handleCreateUser} className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-[#172554]">
                    Tambah Akun Karyawan / Pengelola
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Akun Staf OB langsung muncul di pilihan jadwal tugas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    placeholder="Contoh: Siti Rahma (OB)"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-[#F8FAFC]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Alamat Email Login
                  </label>
                  <input
                    type="email"
                    placeholder="siti@gymnasyum.id"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-[#F8FAFC]"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kata Sandi Awal
                    </label>
                    <input
                      type="text"
                      placeholder="Minimal 4 karakter"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-[#F8FAFC]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Peran Akun
                    </label>
                    <select
                      value={newUserRole}
                      onChange={(e) => setNewUserRole(e.target.value)}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2.5 text-sm bg-[#F8FAFC]"
                    >
                      <option value="staff">Staf Operasional (OB)</option>
                      <option value="admin">Admin Pengelola</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-600 hover:bg-slate-100 transition"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold transition shadow-xs"
                >
                  <Plus className="w-4 h-4" /> Simpan Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Tugas */}
      {selectedTask && (
        <div
          onClick={() => setSelectedTask(null)}
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-blue-200"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase text-[#2563EB]">
                    {selectedTask.category_name || 'Operasional'}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-[#2563EB]">
                    {getRecurrenceBadge(selectedTask.recurrence).label}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-[#172554] mt-0.5">{selectedTask.title}</h3>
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
                    className={`shrink-0 whitespace-nowrap font-semibold ${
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