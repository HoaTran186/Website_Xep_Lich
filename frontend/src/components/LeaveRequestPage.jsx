import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Send,
  CheckCircle2,
  Clock,
  XCircle,
  Search,
  X,
  AlertTriangle,
  Ban
} from 'lucide-react';
import {
  fetchEmployees,
  fetchGroups,
  fetchLeaveRequests,
  fetchEmployeeLeaveSummary,
  checkLeaveRequest,
  createLeaveRequest,
  cancelLeaveRequest
} from '../api/client.js';
import { DEPARTMENT_GROUPS } from '../constants/groups.js';

const DAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

const TYPE_OPTIONS = [
  {
    value: 'OFF',
    label: 'Nghỉ ngày trong tuần',
    desc: 'Chọn 1 ngày nghỉ thường trong tuần để hệ thống tự động sắp lịch phù hợp'
  },
  {
    value: 'LEAVE',
    label: 'Nghỉ phép năm (P)',
    desc: 'Tính vào quỹ 13 ngày nghỉ phép có lương trong năm (hỗ trợ nhiều ngày liên tiếp)'
  },
  {
    value: 'NB',
    label: 'Nghỉ bù (NB)',
    desc: 'Trừ vào quỹ ngày Nghỉ bù đã tích lũy từ các tuần làm full 7/7'
  }
];

function getTomorrowIso() {
  const now = new Date();
  const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

function formatDateVi(iso) {
  if (!iso) return '';
  return iso.split('-').reverse().join('/');
}

function formatDateWithDowVi(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'Chọn ngày (dd/mm/yyyy)';
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const dowLabels = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return `${dd}/${mm}/${y} (${dowLabels[dow]})`;
}

function formatRangeVi(r) {
  const s = r.startDate || r.requestDate;
  const e = r.endDate || r.requestDate;
  if (!e || s === e) {
    return `${DAY_NAMES[r.dayIndex]} • ${formatDateVi(s)}`;
  }
  return `${formatDateVi(s)} → ${formatDateVi(e)} (${r.totalDays || 1} ngày)`;
}

function normalizeVi(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export default function LeaveRequestPage() {
  const [employees, setEmployees] = useState([]);
  const [groups, setGroups] = useState(DEPARTMENT_GROUPS);
  const [requests, setRequests] = useState([]);
  const [employeeId, setEmployeeId] = useState('');
  const [empSearch, setEmpSearch] = useState('');
  const [empDropdownOpen, setEmpDropdownOpen] = useState(false);
  const empBoxRef = useRef(null);

  const [startDate, setStartDate] = useState(getTomorrowIso);
  const [endDate, setEndDate] = useState(getTomorrowIso);
  const [requestType, setRequestType] = useState('OFF');
  const [reason, setReason] = useState('');

  const [summary, setSummary] = useState(null);
  const [preCheck, setPreCheck] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState(null);
  const [activeTab, setActiveTab] = useState('FORM'); // 'FORM' | 'HISTORY'
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadData = async () => {
    try {
      const [empRes, grpRes, reqRes] = await Promise.all([
        fetchEmployees(false),
        fetchGroups(),
        fetchLeaveRequests()
      ]);
      setEmployees(empRes.employees || []);
      if (grpRes.groups?.length) setGroups(grpRes.groups);
      setRequests(reqRes.requests || []);
    } catch (err) {
      setError(`Không thể tải dữ liệu: ${err.message}`);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (empBoxRef.current && !empBoxRef.current.contains(e.target)) {
        setEmpDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Load real-time leave & NB balance when employee changes
  useEffect(() => {
    if (!employeeId) {
      setSummary(null);
      setPreCheck(null);
      return;
    }
    let cancelled = false;
    const yr = Number((startDate || '').slice(0, 4)) || new Date().getFullYear();
    fetchEmployeeLeaveSummary(employeeId, yr)
      .then((res) => {
        if (!cancelled) setSummary(res.summary || null);
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [employeeId, startDate, requests.length]);

  // Run live pre-submission validation when employee / dates / type change
  useEffect(() => {
    if (!employeeId || !startDate) {
      setPreCheck(null);
      return;
    }
    let cancelled = false;
    const effectiveEnd = requestType === 'OFF' ? startDate : endDate < startDate ? startDate : endDate;
    checkLeaveRequest({
      employeeId: Number(employeeId),
      startDate,
      endDate: effectiveEnd,
      requestType
    })
      .then((res) => {
        if (!cancelled) setPreCheck(res);
      })
      .catch(() => {
        if (!cancelled) setPreCheck(null);
      });
    return () => {
      cancelled = true;
    };
  }, [employeeId, startDate, endDate, requestType, requests.length]);

  const groupedEmployees = useMemo(() => {
    const q = normalizeVi(empSearch);
    const selectedEmp = employees.find((e) => String(e.id) === String(employeeId));
    const effectiveQ = selectedEmp && normalizeVi(selectedEmp.fullName) === q ? '' : q;
    return groups
      .map((g) => ({
        group: g,
        members: employees.filter((e) => {
          if ((e.departmentGroup || 'NV_VAN_PHONG') !== g.code) return false;
          if (!effectiveQ) return true;
          return (
            normalizeVi(e.fullName).includes(effectiveQ) ||
            normalizeVi(e.shortName).includes(effectiveQ)
          );
        })
      }))
      .filter((sec) => sec.members.length > 0);
  }, [groups, employees, empSearch, employeeId]);

  const handleStartDateChange = (nextStart) => {
    setStartDate(nextStart);
    if (requestType === 'OFF' || !endDate || endDate < nextStart) {
      setEndDate(nextStart);
    }
  };

  const handleTypeChange = (nextType) => {
    setRequestType(nextType);
    if (nextType === 'OFF') {
      setEndDate(startDate);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!employeeId) {
      setError('Vui lòng chọn tên nhân viên.');
      return;
    }
    if (!reason.trim()) {
      setError('Vui lòng nhập lý do xin nghỉ.');
      return;
    }
    if (preCheck && !preCheck.ok && preCheck.errors?.length > 0) {
      setError(preCheck.errors[0]);
      return;
    }
    setSubmitting(true);
    try {
      const effectiveEnd = requestType === 'OFF' ? startDate : endDate < startDate ? startDate : endDate;
      const res = await createLeaveRequest({
        employeeId: Number(employeeId),
        startDate,
        endDate: effectiveEnd,
        requestType,
        reason: reason.trim()
      });
      setReason('');
      setSuccessMsg(
        `Đã gửi đơn xin nghỉ (${formatRangeVi(res.request)}) cho ${res.request.employeeName}. Đang chờ quản trị duyệt!`
      );
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelPending = async (req) => {
    if (!window.confirm(`Hủy đơn xin nghỉ (${formatRangeVi(req)})?`)) return;
    setCancellingId(req.id);
    setError('');
    try {
      await cancelLeaveRequest(req.id, 'Nhân viên tự hủy đơn chờ duyệt');
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId(null);
    }
  };

  const myRequests = useMemo(() => {
    if (!employeeId) return requests.slice(0, 15);
    return requests.filter((r) => r.employeeId === Number(employeeId)).slice(0, 15);
  }, [requests, employeeId]);

  const typeLabel = (t) =>
    t === 'LEAVE' ? 'Nghỉ phép (P)' : t === 'NB' ? 'Nghỉ bù (NB)' : 'Nghỉ trong tuần';

  return (
    <div className="portal-shell">
      <div className="portal-card">
        <div className="portal-banner-wrap">
          <img
            src="/logo-banner.png"
            alt="Trung tâm Đào tạo & Sát hạch Lái xe Sông Tiền"
            className="portal-banner-img"
          />
        </div>
        <div className="portal-header portal-header-centered">
          <h1>ĐĂNG KÝ XIN NGHỈ</h1>
          <p>Gửi ngày muốn nghỉ phép hoặc nghỉ trong tuần để hệ thống tự động sắp lịch</p>
        </div>

        <div className="portal-tabs">
          <button
            type="button"
            className={`portal-tab-btn ${activeTab === 'FORM' ? 'active' : ''}`}
            onClick={() => setActiveTab('FORM')}
          >
            📝 Gửi đơn mới
          </button>
          <button
            type="button"
            className={`portal-tab-btn ${activeTab === 'HISTORY' ? 'active' : ''}`}
            onClick={() => setActiveTab('HISTORY')}
          >
            📋 Đơn đã gửi ({myRequests.length})
          </button>
        </div>

        {activeTab === 'FORM' ? (
        <form className="portal-form" onSubmit={handleSubmit}>
          {error && <div className="form-error">{error}</div>}
          {successMsg && (
            <div className="portal-success">
              <CheckCircle2 size={16} />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="field" ref={empBoxRef}>
            <span>Họ và tên nhân viên *</span>
            <div className="portal-combo-wrap">
              <Search size={15} className="portal-combo-icon" />
              <input
                type="text"
                className="portal-combo-input"
                placeholder="Gõ tên để tìm nhanh (VD: Hòa, Mỹ, Duy...)"
                value={empSearch}
                onFocus={() => setEmpDropdownOpen(true)}
                onChange={(e) => {
                  setEmpSearch(e.target.value);
                  setEmployeeId('');
                  setEmpDropdownOpen(true);
                }}
                autoComplete="off"
              />
              {empSearch && (
                <button
                  type="button"
                  className="portal-combo-clear"
                  onClick={() => {
                    setEmpSearch('');
                    setEmployeeId('');
                    setEmpDropdownOpen(true);
                  }}
                  title="Xóa tìm kiếm"
                >
                  <X size={14} />
                </button>
              )}

              {empDropdownOpen && (
                <div className="portal-combo-menu">
                  {groupedEmployees.length === 0 ? (
                    <div className="portal-combo-empty">
                      Không tìm thấy nhân viên nào khớp "{empSearch}"
                    </div>
                  ) : (
                    groupedEmployees.map((sec) => (
                      <div key={sec.group.code} className="portal-combo-group">
                        <div className="portal-combo-group-title">
                          {sec.group.order}. {sec.group.shortLabel || sec.group.label}
                        </div>
                        {sec.members.map((e) => (
                          <button
                            key={e.id}
                            type="button"
                            className={`portal-combo-item ${String(employeeId) === String(e.id) ? 'selected' : ''}`}
                            onClick={() => {
                              setEmployeeId(String(e.id));
                              setEmpSearch(e.fullName);
                              setEmpDropdownOpen(false);
                            }}
                          >
                            {e.fullName}
                          </button>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          {summary && (
            <div className="portal-balance-bar">
              <div className="portal-balance-item">
                <span>Phép năm {summary.year}</span>
                <strong className={summary.annualLeaveRemaining <= 0 ? 'text-red' : 'text-blue'}>
                  Còn {summary.annualLeaveRemaining}/{summary.annualLeaveQuota} ngày
                </strong>
              </div>
              <div className="portal-balance-item">
                <span>Quỹ Nghỉ bù (NB)</span>
                <strong className={summary.nbBalance > 0 ? 'text-green' : ''}>
                  {summary.nbBalance} ngày
                </strong>
              </div>
              <div className="portal-balance-item">
                <span>Đơn chờ duyệt</span>
                <strong>{summary.pendingCount} đơn</strong>
              </div>
            </div>
          )}

          <div className="field">
            <span>Hình thức xin nghỉ *</span>
            <div className="portal-type-grid">
              {TYPE_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`portal-type-card ${requestType === opt.value ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="requestType"
                    value={opt.value}
                    checked={requestType === opt.value}
                    onChange={() => handleTypeChange(opt.value)}
                  />
                  <div>
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className={requestType === 'OFF' ? '' : 'form-grid-2'}>
            <div className="field">
              <span>{requestType === 'OFF' ? 'Ngày muốn nghỉ *' : 'Từ ngày *'}</span>
              <div className="portal-date-wrap">
                <div className="portal-date-display">
                  <span>{formatDateWithDowVi(startDate)}</span>
                  <CalendarDays size={16} />
                </div>
                <input
                  type="date"
                  required
                  className="portal-date-native"
                  value={startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.();
                    } catch {
                      // ignore
                    }
                  }}
                />
              </div>
            </div>

            {requestType !== 'OFF' && (
              <div className="field">
                <span>Đến ngày *</span>
                <div className="portal-date-wrap">
                  <div className="portal-date-display">
                    <span>{formatDateWithDowVi(endDate)}</span>
                    <CalendarDays size={16} />
                  </div>
                  <input
                    type="date"
                    required
                    min={startDate}
                    className="portal-date-native"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker?.();
                      } catch {
                        // ignore
                      }
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {preCheck && (preCheck.errors?.length > 0 || preCheck.warnings?.length > 0) && (
            <div className="portal-precheck-stack">
              {preCheck.errors?.map((msg, idx) => (
                <div key={`err-${idx}`} className="form-error">
                  {msg}
                </div>
              ))}
              {preCheck.warnings?.map((msg, idx) => (
                <div key={`warn-${idx}`} className="portal-warning-box">
                  <AlertTriangle size={15} />
                  <span>{msg}</span>
                </div>
              ))}
            </div>
          )}

          <label className="field">
            <span>Lý do xin nghỉ *</span>
            <textarea
              required
              rows={3}
              maxLength={300}
              placeholder="VD: Có việc gia đình, đi khám bệnh, xin nghỉ ngày Thứ 4 trong tuần..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>

          <button
            type="submit"
            className="btn btn-primary portal-submit-btn"
            disabled={submitting || (preCheck && !preCheck.ok)}
          >
            <Send size={16} />
            {submitting
              ? 'Đang gửi đơn...'
              : preCheck && preCheck.totalDays > 1
                ? `Gửi đơn xin nghỉ (${preCheck.totalDays} ngày)`
                : 'Gửi đơn xin nghỉ'}
          </button>
        </form>
        ) : (
        <div className="portal-history">
          <h3>{employeeId ? 'Đơn xin nghỉ của bạn' : 'Các đơn xin nghỉ gần đây'}</h3>
          {myRequests.length === 0 ? (
            <p className="empty-hint">Chưa có đơn xin nghỉ nào.</p>
          ) : (
            <div className="portal-req-list">
              {myRequests.map((r) => (
                <div key={r.id} className={`portal-req-item st-${r.status.toLowerCase()}`}>
                  <div className="portal-req-top">
                    <div className="portal-req-meta">
                      <strong>{r.employeeName}</strong>
                      <span className={`req-type-pill type-${r.requestType.toLowerCase()}`}>
                        {typeLabel(r.requestType)}
                      </span>
                      <span className="req-date-text">{formatRangeVi(r)}</span>
                    </div>
                    <div className="portal-req-actions">
                      <span className={`req-status-badge st-${r.status.toLowerCase()}`}>
                        {r.status === 'APPROVED' && (
                          <>
                            <CheckCircle2 size={12} /> Đã duyệt
                          </>
                        )}
                        {r.status === 'PENDING' && (
                          <>
                            <Clock size={12} /> Chờ duyệt
                          </>
                        )}
                        {r.status === 'REJECTED' && (
                          <>
                            <XCircle size={12} /> Từ chối
                          </>
                        )}
                        {r.status === 'CANCELLED' && (
                          <>
                            <Ban size={12} /> Đã hủy
                          </>
                        )}
                      </span>
                      {r.status === 'PENDING' && (
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          disabled={cancellingId === r.id}
                          onClick={() => handleCancelPending(r)}
                          title="Hủy đơn đang chờ duyệt"
                        >
                          Hủy đơn
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="portal-req-reason">Lý do: {r.reason}</p>
                  {r.adminNote && (
                    <p className="portal-req-admin-note">
                      Phản hồi quản trị: <strong>{r.adminNote}</strong>
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        )}
      </div>
    </div>
  );
}
