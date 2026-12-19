import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Send, CheckCircle2, Clock, XCircle, ArrowLeft } from 'lucide-react';
import {
  fetchEmployees,
  fetchGroups,
  fetchLeaveRequests,
  createLeaveRequest
} from '../api/client.js';
import { DEPARTMENT_GROUPS } from '../constants/groups.js';

const DAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];

const TYPE_OPTIONS = [
  {
    value: 'OFF',
    label: 'Nghỉ ngày trong tuần',
    desc: 'Chọn ngày nghỉ thường trong tuần để hệ thống tự động sắp lịch phù hợp'
  },
  {
    value: 'LEAVE',
    label: 'Nghỉ phép năm (P)',
    desc: 'Tính vào quỹ 13 ngày nghỉ phép có lương trong năm'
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

export default function LeaveRequestPage({ onBackToRoster }) {
  const [employees, setEmployees] = useState([]);
  const [groups, setGroups] = useState(DEPARTMENT_GROUPS);
  const [requests, setRequests] = useState([]);
  const [employeeId, setEmployeeId] = useState('');
  const [requestDate, setRequestDate] = useState(getTomorrowIso);
  const [requestType, setRequestType] = useState('OFF');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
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

  const groupedEmployees = useMemo(() => {
    return groups
      .map((g) => ({
        group: g,
        members: employees.filter((e) => (e.departmentGroup || 'NV_VAN_PHONG') === g.code)
      }))
      .filter((sec) => sec.members.length > 0);
  }, [groups, employees]);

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
    setSubmitting(true);
    try {
      const res = await createLeaveRequest({
        employeeId: Number(employeeId),
        requestDate,
        requestType,
        reason: reason.trim()
      });
      setReason('');
      setSuccessMsg(
        `Đã gửi đơn xin nghỉ ngày ${formatDateVi(res.request.requestDate)} cho ${res.request.employeeName}. Đang chờ quản trị duyệt!`
      );
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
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
        <div className="portal-header">
          <div className="portal-brand">
            <div className="brand-icon">
              <CalendarDays size={20} />
            </div>
            <div>
              <h1>ĐĂNG KÝ XIN NGHỈ</h1>
              <p>Gửi ngày muốn nghỉ phép hoặc nghỉ trong tuần để hệ thống tự động sắp lịch</p>
            </div>
          </div>
        </div>

        <form className="portal-form" onSubmit={handleSubmit}>
          {error && <div className="form-error">{error}</div>}
          {successMsg && (
            <div className="portal-success">
              <CheckCircle2 size={16} />
              <span>{successMsg}</span>
            </div>
          )}

          <label className="field">
            <span>Họ và tên nhân viên *</span>
            <select
              required
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              <option value="">-- Chọn tên của bạn --</option>
              {groupedEmployees.map((sec) => (
                <optgroup
                  key={sec.group.code}
                  label={`${sec.group.order}. ${sec.group.shortLabel || sec.group.label}`}
                >
                  {sec.members.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <div className="field">
            <span>Ngày muốn nghỉ *</span>
            <div className="portal-date-wrap">
              <div className="portal-date-display">
                <span>{formatDateWithDowVi(requestDate)}</span>
                <CalendarDays size={16} />
              </div>
              <input
                type="date"
                required
                className="portal-date-native"
                value={requestDate}
                onChange={(e) => setRequestDate(e.target.value)}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker?.();
                  } catch {
                    // ignore if browser blocks showPicker
                  }
                }}
              />
            </div>
          </div>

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
                    onChange={() => setRequestType(opt.value)}
                  />
                  <div>
                    <strong>{opt.label}</strong>
                    <span>{opt.desc}</span>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <label className="field">
            <span>Lý do xin nghỉ *</span>
            <textarea
              rows={3}
              required
              maxLength={300}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="VD: Có việc gia đình, đi khám bệnh, xin nghỉ ngày Thứ 4 trong tuần..."
            />
          </label>

          <button type="submit" className="btn btn-primary portal-submit-btn" disabled={submitting}>
            <Send size={15} />
            {submitting ? 'Đang gửi đơn...' : 'Gửi đơn xin nghỉ'}
          </button>
        </form>

        <div className="portal-history">
          <h3>
            {employeeId ? 'Lịch sử đơn xin nghỉ của bạn' : 'Các đơn xin nghỉ gần đây'} ({myRequests.length})
          </h3>
          {myRequests.length === 0 ? (
            <p className="empty-hint">Chưa có đơn xin nghỉ nào.</p>
          ) : (
            <div className="portal-req-list">
              {myRequests.map((r) => (
                <div key={r.id} className={`portal-req-item st-${r.status.toLowerCase()}`}>
                  <div className="portal-req-top">
                    <strong>{r.employeeName}</strong>
                    <span className={`req-status-pill st-${r.status.toLowerCase()}`}>
                      {r.status === 'APPROVED' ? (
                        <>
                          <CheckCircle2 size={12} /> Đã duyệt
                        </>
                      ) : r.status === 'REJECTED' ? (
                        <>
                          <XCircle size={12} /> Từ chối
                        </>
                      ) : (
                        <>
                          <Clock size={12} /> Chờ duyệt
                        </>
                      )}
                    </span>
                  </div>
                  <div className="portal-req-meta">
                    <span>
                      {DAY_NAMES[r.dayIndex]} ({formatDateVi(r.requestDate)})
                    </span>
                    <span>•</span>
                    <span className={`req-type-tag t-${r.requestType.toLowerCase()}`}>
                      {typeLabel(r.requestType)}
                    </span>
                  </div>
                  <div className="portal-req-reason">Lý do: {r.reason}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
