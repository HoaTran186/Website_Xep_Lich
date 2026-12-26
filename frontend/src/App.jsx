import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchWeekRoster,
  saveWeekCells,
  updateWeekMeta,
  setExamDay,
  autoGenerateWeek,
  copyFromWeek,
  clearWeekShifts,
  undoWeekAction,
  restoreFullBackup,
  updateGroup,
  updateEmployee,
  fetchMonthlyEvents,
  checkAdminAuth,
  logoutAdmin,
  getAdminToken
} from './api/client.js';
import { DEPARTMENT_GROUPS } from './constants/groups.js';
import TopBar from './components/TopBar.jsx';
import PaintToolbar from './components/PaintToolbar.jsx';
import SummaryPanel from './components/SummaryPanel.jsx';
import ScheduleTable from './components/ScheduleTable.jsx';
import AutoScheduleModal from './components/AutoScheduleModal.jsx';
import EmployeeModal from './components/EmployeeModal.jsx';
import ConstraintModal from './components/ConstraintModal.jsx';
import MonthlyEventsModal from './components/MonthlyEventsModal.jsx';
import LeaveRequestPage from './components/LeaveRequestPage.jsx';
import LeaveRequestsModal from './components/LeaveRequestsModal.jsx';
import AdminLoginPage from './components/AdminLoginPage.jsx';
import MobileScheduleView from './components/MobileScheduleView.jsx';

function getCurrentWeekStartIso() {
  const now = new Date();
  // Local Monday of current week
  const dayOffset = (now.getDay() + 6) % 7;
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOffset);
  const yyyy = String(mon.getFullYear()).padStart(4, '0');
  const mm = String(mon.getMonth() + 1).padStart(2, '0');
  const dd = String(mon.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

const INITIAL_WEEK_START = getCurrentWeekStartIso();

function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yyyy = String(dt.getUTCFullYear()).padStart(4, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function App() {
  const [routePath, setRoutePath] = useState(() => window.location.pathname);
  const [authState, setAuthState] = useState({ checked: false, authenticated: false });
  const [weekStart, setWeekStart] = useState(INITIAL_WEEK_START);
  const [roster, setRoster] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const [brushMode, setBrushMode] = useState('CYCLE');
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('ALL');
  const [filterMode, setFilterMode] = useState('ALL');
  const [focusedEmployeeId, setFocusedEmployeeId] = useState(null);

  const [autoModalOpen, setAutoModalOpen] = useState(false);
  const [constraintModalOpen, setConstraintModalOpen] = useState(false);
  const [monthlyEventsModalOpen, setMonthlyEventsModalOpen] = useState(false);
  const [leaveRequestsModalOpen, setLeaveRequestsModalOpen] = useState(false);
  const [monthlyEventsMap, setMonthlyEventsMap] = useState({});
  const [employeeModal, setEmployeeModal] = useState({ open: false, employeeId: null });
  const [exportingPdf, setExportingPdf] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth <= 768 ? 'DAY' : 'TABLE'
  );
  const [theme, setTheme] = useState(() => {
    try {
      return window.localStorage.getItem('website_xep_lich_theme') || 'light';
    } catch {
      return 'light';
    }
  });
  const [summaryCollapsed, setSummaryCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('website_xep_lich_summary_collapsed') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('website_xep_lich_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const handleToggleSummary = useCallback(() => {
    setSummaryCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('website_xep_lich_summary_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const navigateTo = useCallback((nextPath) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setRoutePath(nextPath);
  }, []);

  useEffect(() => {
    const onPopState = () => setRoutePath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const showToast = useCallback((type, message, action = null) => {
    setToast({ type, message, action, id: Date.now() });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.action ? 7000 : 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadWeek = useCallback(
    async (targetDate) => {
      setLoading(true);
      try {
        const data = await fetchWeekRoster(targetDate);
        setRoster(data);
        setWeekStart(data.weekStart);
      } catch (err) {
        showToast('error', `Không thể tải lịch tuần: ${err.message}`);
      } finally {
        setLoading(false);
      }
    },
    [showToast]
  );

  const loadMonthlyEvents = useCallback(async () => {
    try {
      const res = await fetchMonthlyEvents();
      const map = {};
      for (const ev of res.events || []) {
        map[ev.eventDate] = ev;
      }
      setMonthlyEventsMap(map);
    } catch {
      // Non-blocking indicator fetch
    }
  }, []);

  useEffect(() => {
    if (routePath === '/xin-nghi') return;
    let cancelled = false;
    checkAdminAuth()
      .then((res) => {
        if (!cancelled) {
          setAuthState({ checked: true, authenticated: Boolean(res.authenticated) });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthState({ checked: true, authenticated: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [routePath]);

  useEffect(() => {
    if (routePath === '/xin-nghi' || !authState.checked || !authState.authenticated) return;
    loadWeek(INITIAL_WEEK_START);
    loadMonthlyEvents();
  }, [routePath, authState.checked, authState.authenticated, loadWeek, loadMonthlyEvents]);

  const handleBatchCellChange = useCallback(
    async (updates) => {
      if (!roster) return;
      try {
        const updated = await saveWeekCells(roster.weekStart, updates);
        setRoster(updated);
      } catch (err) {
        showToast('error', `Lỗi lưu ô lịch: ${err.message}`);
      }
    },
    [roster, showToast]
  );

  const handleMetaChange = useCallback(
    async (metaPatch) => {
      if (!roster) return;
      try {
        const updated = await updateWeekMeta(roster.weekStart, metaPatch);
        setRoster(updated);
        if (updated.autoFilledCount > 0) {
          showToast(
            'ok',
            `Đã bật ngày Sát hạch — tự động xếp làm full (+${updated.autoFilledCount} nhân viên).`
          );
        } else {
          showToast('ok', 'Đã lưu cài đặt tuần.');
        }
      } catch (err) {
        showToast('error', `Lỗi lưu ghi chú/nhãn ngày: ${err.message}`);
      }
    },
    [roster, showToast]
  );

  const handleToggleExamDay = useCallback(
    async (dayIndex, enabled, examType = 'FULL') => {
      if (!roster) return;
      const dayNames = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];
      const label =
        examType === 'COLLEGE' ? 'SH CĐ' : examType === 'KTM' ? 'KTM' : 'SH ST';
      try {
        const updated = await setExamDay(roster.weekStart, {
          dayIndex,
          enabled,
          examType,
          label
        });
        setRoster(updated);
        if (enabled) {
          if (examType === 'KTM') {
            showToast(
              'ok',
              updated.autoFilledCount > 0
                ? `Đã bật KTM ${dayNames[dayIndex]} — tự động full Nhóm 1, Nhóm 2, Nhóm 3 & Diệp/Thúy cả ngày trước (+${updated.autoFilledCount} ô).`
                : `Đã bật KTM ${dayNames[dayIndex]} — toàn bộ nhân sự bắt buộc đã làm full.`
            );
          } else if (examType === 'COLLEGE') {
            showToast(
              'ok',
              updated.autoFilledCount > 0
                ? `Đã bật Sát hạch Cao Đẳng ${dayNames[dayIndex]} (SH CĐ) — tự động full Nhóm 2 sân, CNTT, Cantin & Diệp/Thúy cả ngày trước (+${updated.autoFilledCount} ô).`
                : `Đã bật Sát hạch Cao Đẳng ${dayNames[dayIndex]} (SH CĐ) — toàn bộ nhân sự bắt buộc đã làm full.`
            );
          } else {
            showToast(
              'ok',
              updated.autoFilledCount > 0
                ? `Đã bật Sát hạch ${dayNames[dayIndex]} (SH ST) — tự động full Nhóm 1–3 & Diệp/Thúy cả ngày trước (+${updated.autoFilledCount} ô).`
                : `Đã bật Sát hạch ${dayNames[dayIndex]} (SH ST) — toàn bộ nhân sự bắt buộc đã đi làm full.`
            );
          }
        } else {
          showToast('ok', `Đã tắt ngày sự kiện ${dayNames[dayIndex]}.`);
        }
      } catch (err) {
        showToast('error', `Lỗi cập nhật ngày sự kiện: ${err.message}`);
      }
    },
    [roster, showToast]
  );

  const handleAutoGenerate = async (options) => {
    if (!roster) return;
    setBusy(true);
    try {
      const result = await autoGenerateWeek(roster.weekStart, options);
      setRoster(result);
      setAutoModalOpen(false);
      const gs = result.generationSummary || {};
      const activeGroups = result.groups?.length ? result.groups : DEPARTMENT_GROUPS;
      const scopeLabel = gs.targetGroups?.length
        ? gs.targetGroups
            .map((code) => activeGroups.find((g) => g.code === code)?.shortLabel || code)
            .join(', ')
        : 'toàn trung tâm';
      const conflictCnt = result.evaluation?.stats?.pairConflictCount || 0;
      showToast(
        'ok',
        `Đã tự động xếp ${gs.dayEmployeesScheduled || 0} NV (${scopeLabel}) • ${conflictCnt} trùng ràng buộc • ${
          gs.autoNbAssignedCount || 0
        } ngày NB.`
      );
    } catch (err) {
      showToast('error', `Không thể tự động đề xuất: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleAutoGenerateGroup = useCallback(
    async (group) => {
      if (!roster || busy) return;
      setBusy(true);
      try {
        const result = await autoGenerateWeek(roster.weekStart, {
          targetGroups: [group.code],
          avoidWeekendOff: true,
          autoUseNb: true,
          preserveSpecialCells: true,
          generateNightShifts: false
        });
        setRoster(result);
        const gs = result.generationSummary || {};
        const conflictCnt = result.evaluation?.stats?.pairConflictCount || 0;
        showToast(
          'ok',
          `Đã tự động xếp ${gs.dayEmployeesScheduled || 0} NV nhóm "${group.shortLabel || group.label}" theo ràng buộc (${conflictCnt} trùng ngày nghỉ${
            gs.autoNbAssignedCount > 0 ? ` • ${gs.autoNbAssignedCount} NB` : ''
          }). Các nhóm khác & ca đêm được giữ nguyên.`
        );
      } catch (err) {
        showToast('error', `Không thể tự động xếp nhóm: ${err.message}`);
      } finally {
        setBusy(false);
      }
    },
    [roster, busy, showToast]
  );

  const handleCopyPrevWeek = async () => {
    if (!roster) return;
    const prevWeek = addDaysIso(roster.weekStart, -7);
    if (
      !window.confirm(
        `Sao chép toàn bộ lịch từ tuần trước (${prevWeek}) đè lên tuần hiện tại (${roster.weekStart})?`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const updated = await copyFromWeek(roster.weekStart, prevWeek);
      setRoster(updated);
      showToast('ok', `Đã sao chép lịch từ tuần ${prevWeek}.`);
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = async () => {
    if (!roster) return;
    setExportingPdf(true);
    try {
      const token = getAdminToken();
      const res = await fetch(`/api/weeks/${encodeURIComponent(roster.weekStart)}/export/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error?.message || `HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Lich_Truc_Tuan_${roster.weekStart}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('ok', `Đã tải xuống file Lich_Truc_Tuan_${roster.weekStart}.pdf`);
    } catch (err) {
      showToast('error', `Không thể xuất PDF: ${err.message}`);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleUpdateEmployeeNb = useCallback(
    async (emp, nextInitialNb) => {
      try {
        await updateEmployee(emp.id, { initialNbBalance: nextInitialNb });
        await loadWeek(weekStart);
        showToast(
          'ok',
          `Đã cập nhật Quỹ Nghỉ bù (NB) tồn ban đầu của ${emp.fullName} thành ${nextInitialNb} ngày.`
        );
      } catch (err) {
        showToast('error', `Không thể cập nhật Quỹ NB: ${err.message}`);
      }
    },
    [loadWeek, weekStart, showToast]
  );

  const handleRenameGroup = useCallback(
    async (code, payload) => {
      try {
        const res = await updateGroup(code, payload);
        if (res.groups) {
          setRoster((prev) => (prev ? { ...prev, groups: res.groups } : prev));
        }
        showToast('ok', `Đã đổi tên nhóm thành "${res.group?.shortLabel || res.group?.label}".`);
        return res;
      } catch (err) {
        showToast('error', `Không thể đổi tên nhóm: ${err.message}`);
        throw err;
      }
    },
    [showToast]
  );

  const handleUndoWeek = useCallback(async () => {
    if (!roster) return;
    setBusy(true);
    try {
      const restored = await undoWeekAction(roster.weekStart);
      setRoster(restored);
      showToast('ok', `Đã hoàn tác về trạng thái "${restored.restoredFrom || 'trước đó'}".`);
    } catch (err) {
      showToast('error', `Không thể hoàn tác: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }, [roster, showToast]);

  const handleExportBackup = async () => {
    try {
      const token = getAdminToken();
      const res = await fetch('/api/backup/export', {
        headers: token ? { Authorization: `Bearer ${token}` } : {}
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `Sao_Luu_Lich_Truc_${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast('ok', `Đã tải xuống file sao lưu Sao_Luu_Lich_Truc_${stamp}.json`);
    } catch (err) {
      showToast('error', `Không thể sao lưu: ${err.message}`);
    }
  };

  const handleImportBackup = async (file) => {
    if (
      !window.confirm(
        `Khôi phục toàn bộ dữ liệu từ file "${file.name}"? Dữ liệu hiện tại sẽ được thay thế bằng bản sao lưu này.`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await restoreFullBackup(parsed);
      await loadWeek(weekStart);
      showToast(
        'ok',
        `Đã khôi phục thành công (${res.counts?.employees || 0} NV, ${res.counts?.weeks || 0} tuần, ${res.counts?.shiftAssignments || 0} ô lịch).`
      );
    } catch (err) {
      showToast('error', `Không thể khôi phục file sao lưu: ${err.message}`);
    } finally {
      setBusy(false);
    }
  };

  const handleClearWeek = async () => {
    if (!roster) return;
    if (!window.confirm(`Xóa trắng toàn bộ ô lịch của tuần ${roster.weekStart}?`)) {
      return;
    }
    setBusy(true);
    try {
      const updated = await clearWeekShifts(roster.weekStart);
      setRoster(updated);
      showToast('ok', 'Đã xóa trắng ô lịch tuần này.', {
        label: '↩ Hoàn tác ngay',
        onClick: handleUndoWeek
      });
    } catch (err) {
      showToast('error', err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleFocusEmployee = (empId) => {
    setFocusedEmployeeId(empId);
    const el = document.getElementById(`emp-row-${empId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setTimeout(() => {
      setFocusedEmployeeId((cur) => (cur === empId ? null : cur));
    }, 2400);
  };

  const { filteredDayEmployees, filteredNightEmployees, nbEligibleCount } = useMemo(() => {
    if (!roster) {
      return { filteredDayEmployees: [], filteredNightEmployees: [], nbEligibleCount: 0 };
    }
    const q = searchQuery.trim().toLowerCase();
    const summaries = roster.evaluation?.employeeSummaries || {};

    const matchEmployee = (emp) => {
      if (groupFilter !== 'ALL' && (emp.departmentGroup || 'NV_VAN_PHONG') !== groupFilter) {
        return false;
      }
      if (
        q &&
        !emp.fullName.toLowerCase().includes(q) &&
        !emp.shortName.toLowerCase().includes(q)
      ) {
        return false;
      }
      const sum = summaries[emp.id];
      if (!sum) return true;
      if (filterMode === 'WARNINGS') {
        return sum.warnings.some((w) => w !== 'FULL_WEEK_OVERTIME');
      }
      if (filterMode === 'HAS_NB') {
        return sum.openingNb !== 0 || sum.earnedNb > 0 || sum.usedNb > 0;
      }
      if (filterMode === 'HAS_LEAVE') {
        return (sum.annualLeaveUsedTotal || 0) > 0;
      }
      if (filterMode === 'LEAVE_EXCEEDED') {
        return Boolean(sum.isLeaveExceeded);
      }
      if (filterMode === 'FULL_WEEK') {
        return sum.isFullWeek;
      }
      return true;
    };

    const dayList = roster.employees.filter((e) => e.canWorkDay && matchEmployee(e));
    const nightList = roster.employees.filter((e) => e.canWorkNight && matchEmployee(e));
    const nbCount = roster.employees.filter(
      (e) => e.targetDayShifts === 6 && (summaries[e.id]?.openingNb ?? 0) >= 1
    ).length;

    return {
      filteredDayEmployees: dayList,
      filteredNightEmployees: nightList,
      nbEligibleCount: nbCount
    };
  }, [roster, searchQuery, groupFilter, filterMode]);

  if (routePath === '/xin-nghi') {
    return <LeaveRequestPage />;
  }

  if (!authState.checked) {
    return (
      <div className="portal-shell">
        <div className="loading-card">Đang kiểm tra phiên quản trị...</div>
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <AdminLoginPage
        onSuccess={() => setAuthState({ checked: true, authenticated: true })}
        onGoToLeavePortal={() => navigateTo('/xin-nghi')}
      />
    );
  }

  const handleLogout = () => {
    logoutAdmin();
    setRoster(null);
    setAuthState({ checked: true, authenticated: false });
  };

  return (
    <div className="app-shell">
      <TopBar
        weekStart={weekStart}
        dates={roster?.dates}
        employeeCount={roster?.employees?.length || 0}
        constraintCount={roster?.constraints?.length || 0}
        pairConflictCount={roster?.evaluation?.stats?.pairConflictCount || 0}
        pendingLeaveRequestCount={roster?.pendingLeaveRequestCount || 0}
        undoCount={roster?.undoCount || 0}
        lastUndoLabel={roster?.lastUndoLabel || null}
        loading={loading || busy}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onPrevWeek={() => loadWeek(addDaysIso(weekStart, -7))}
        onNextWeek={() => loadWeek(addDaysIso(weekStart, 7))}
        onPickDate={(d) => loadWeek(d)}
        onOpenAutoModal={() => setAutoModalOpen(true)}
        onCopyPrevWeek={handleCopyPrevWeek}
        onOpenEmployees={() => setEmployeeModal({ open: true, employeeId: null })}
        onOpenConstraints={() => setConstraintModalOpen(true)}
        onOpenLeaveRequests={() => setLeaveRequestsModalOpen(true)}
        onExportPdf={handleExportPdf}
        exportingPdf={exportingPdf}
        onUndoWeek={handleUndoWeek}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onClearWeek={handleClearWeek}
        onLogout={handleLogout}
      />

      {toast && (
        <div className={`toast toast-${toast.type} no-print`}>
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className="toast-action-btn"
              onClick={() => {
                const fn = toast.action.onClick;
                setToast(null);
                fn?.();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}

      <main className="main-container">
        <div className="summary-collapse-bar no-print">
          <button
            type="button"
            className="summary-collapse-btn"
            onClick={handleToggleSummary}
          >
            {summaryCollapsed
              ? '▸ Mở rộng Thống kê & Lịch tháng'
              : '▾ Thu gọn Thống kê & Lịch tháng (mở rộng bảng lịch)'}
          </button>
        </div>

        {!summaryCollapsed && (
          <SummaryPanel
            evaluation={roster?.evaluation}
            employees={roster?.employees || []}
            weekStart={weekStart}
            dates={roster?.dates || []}
            monthlyEvents={monthlyEventsMap}
            onPickDate={(d) => loadWeek(d)}
            onOpenMonthlyEvents={() => setMonthlyEventsModalOpen(true)}
            onFocusEmployee={handleFocusEmployee}
          />
        )}

        <PaintToolbar
          groups={roster?.groups?.length ? roster.groups : DEPARTMENT_GROUPS}
          brushMode={brushMode}
          onSelectBrush={setBrushMode}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          groupFilter={groupFilter}
          onGroupFilterChange={setGroupFilter}
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
        />

        {roster && !roster.exists && (
          <div className="empty-week-banner no-print">
            <span>
              Tuần <strong>{roster.weekStart}</strong> chưa có dữ liệu xếp lịch.
              {nbEligibleCount > 0 && (
                <>
                  {' '}
                  Hiện có <strong>{nbEligibleCount} nhân viên</strong> đang có quỹ Nghỉ bù (NB) tích từ tuần trước.
                </>
              )}
            </span>
            <div className="banner-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setAutoModalOpen(true)}
              >
                Tự động đề xuất ngay
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleCopyPrevWeek}
              >
                Sao chép tuần trước
              </button>
            </div>
          </div>
        )}

        <div className="mobile-view-toggle-bar no-print">
          <button
            type="button"
            className={`mvt-btn ${mobileViewMode === 'DAY' ? 'active' : ''}`}
            onClick={() => setMobileViewMode('DAY')}
          >
            📱 Xếp nhanh theo ngày
          </button>
          <button
            type="button"
            className={`mvt-btn ${mobileViewMode === 'TABLE' ? 'active' : ''}`}
            onClick={() => setMobileViewMode('TABLE')}
          >
            📊 Xem bảng cả tuần
          </button>
        </div>

        {loading && !roster ? (
          <div className="loading-card">Đang tải bảng lịch tuần...</div>
        ) : mobileViewMode === 'DAY' ? (
          <MobileScheduleView
            roster={roster}
            dayEmployees={filteredDayEmployees}
            nightEmployees={filteredNightEmployees}
            onApplyCells={handleBatchCellChange}
            onToggleExamDay={handleToggleExamDay}
            onAutoGenerateGroup={handleAutoGenerateGroup}
            onEditEmployee={(empId) => setEmployeeModal({ open: true, employeeId: empId })}
          />
        ) : (
          <ScheduleTable
            roster={roster}
            filteredDayEmployees={filteredDayEmployees}
            filteredNightEmployees={filteredNightEmployees}
            brushMode={brushMode}
            focusedEmployeeId={focusedEmployeeId}
            busy={busy}
            onBatchCellChange={handleBatchCellChange}
            onMetaChange={handleMetaChange}
            onToggleExamDay={handleToggleExamDay}
            onEditEmployee={(empId) => setEmployeeModal({ open: true, employeeId: empId })}
            onRenameGroup={handleRenameGroup}
            onAutoGenerateGroup={handleAutoGenerateGroup}
            onUpdateEmployeeNb={handleUpdateEmployeeNb}
            onNotify={showToast}
            onBlockedAction={(msg) => showToast('error', msg)}
          />
        )}
      </main>

      <AutoScheduleModal
        open={autoModalOpen}
        onClose={() => setAutoModalOpen(false)}
        onConfirm={handleAutoGenerate}
        groups={roster?.groups?.length ? roster.groups : DEPARTMENT_GROUPS}
        defaultNightTarget={roster?.meta?.nightShiftTarget ?? 2}
        nbEligibleCount={nbEligibleCount}
        constraints={roster?.constraints || []}
        initialExamDayTypes={roster?.meta?.examDayTypes || {}}
        busy={busy}
      />

      <ConstraintModal
        open={constraintModalOpen}
        employees={roster?.employees || []}
        groups={roster?.groups?.length ? roster.groups : DEPARTMENT_GROUPS}
        onClose={() => setConstraintModalOpen(false)}
        onChanged={() => loadWeek(weekStart)}
      />

      <EmployeeModal
        open={employeeModal.open}
        initialEmployeeId={employeeModal.employeeId}
        groups={roster?.groups?.length ? roster.groups : DEPARTMENT_GROUPS}
        onRenameGroup={handleRenameGroup}
        onClose={() => setEmployeeModal({ open: false, employeeId: null })}
        onChanged={() => loadWeek(weekStart)}
      />

      <MonthlyEventsModal
        open={monthlyEventsModalOpen}
        initialMonth={weekStart?.slice(0, 7)}
        onClose={() => setMonthlyEventsModalOpen(false)}
        onChanged={() => {
          loadMonthlyEvents();
          loadWeek(weekStart);
        }}
        onJumpToDate={(isoDate) => loadWeek(isoDate)}
      />

      <LeaveRequestsModal
        open={leaveRequestsModalOpen}
        onClose={() => setLeaveRequestsModalOpen(false)}
        onChanged={() => loadWeek(weekStart)}
        onOpenPortal={() => navigateTo('/xin-nghi')}
        onNotify={showToast}
      />
    </div>
  );
}
