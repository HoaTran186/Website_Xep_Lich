import React, { useEffect, useState } from 'react';
import {
  FileText,
  Check,
  X,
  Trash2,
  Copy,
  ExternalLink,
  CheckCircle2,
  Clock,
  XCircle,
  Ban,
  RotateCcw
} from 'lucide-react';
import {
  fetchLeaveRequests,
  fetchEmployeeLeaveSummary,
  reviewLeaveRequest,
  cancelLeaveRequest,
  deleteLeaveRequest
} from '../api/client.js';

const DAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];

function formatDateVi(iso) {
  if (!iso) return '';
  return iso.split('-').reverse().join('/');
}

function formatRangeVi(r) {
  const s = r.startDate || r.requestDate;
  const e = r.endDate || r.requestDate;
  if (!e || s === e) {
    return `${DAY_NAMES[r.dayIndex]} • ${formatDateVi(s)}`;
  }
  return `${formatDateVi(s)} → ${formatDateVi(e)} (${r.totalDays || 1} ngày)`;
}

export default function LeaveRequestsModal({
  open,
  onClose,
  onChanged,
  onOpenPortal,
  onNotify
}) {
  const [requests, setRequests] = useState([]);
  const [summariesByEmp, setSummariesByEmp] = useState({});
  const [filter, setFilter] = useState('PENDING');
  const [busyId, setBusyId] = useState(null);
  const [rejectingId, setRejectingId] = useState(null);
  const [rejectNote, setRejectNote] = useState('');
  const [error, setError] = useState('');

  const loadRequests = async () => {
    try {
      const res = await fetchLeaveRequests();
      const list = res.requests || [];
      setRequests(list);

      // Fetch live leave/NB summary for unique employees in the list
      const empIds = [...new Set(list.map((r) => r.employeeId))];
      const entries = await Promise.all(
        empIds.map(async (id) => {
          try {
            const sRes = await fetchEmployeeLeaveSummary(id);
            return [id, sRes.summary];
          } catch {
            return [id, null];
          }
        })
      );
      const map = {};
      for (const [id, sum] of entries) {
        if (sum) map[id] = sum;
      }
      setSummariesByEmp(map);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    setRejectingId(null);
    setRejectNote('');
    loadRequests();
  }, [open]);

  if (!open) return null;

  const portalUrl = `${window.location.origin}/xin-nghi`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(portalUrl);
      onNotify?.('ok', `Đã copy link trang xin nghỉ: ${portalUrl}`);
    } catch {
      window.prompt('Copy link gửi nhân viên:', portalUrl);
    }
  };

  const handleApprove = async (req) => {
    setBusyId(req.id);
    setError('');
    try {
      await reviewLeaveRequest(req.id, 'APPROVED', '');
      await loadRequests();
      onChanged?.();
      onNotify?.(
        'ok',
        `Đã duyệt đơn của ${req.employeeName} (${formatRangeVi(req)}) và tự động cập nhật vào bảng lịch.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async (req) => {
    if (!rejectNote.trim()) {
      setError('Vui lòng nhập lý do từ chối đơn.');
      return;
    }
    setBusyId(req.id);
    setError('');
    try {
      await reviewLeaveRequest(req.id, 'REJECTED', rejectNote.trim());
      setRejectingId(null);
      setRejectNote('');
      await loadRequests();
      onChanged?.();
      onNotify?.('ok', `Đã từ chối đơn của ${req.employeeName}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRevokeApproved = async (req) => {
    if (
      !window.confirm(
        `Thu hồi duyệt đơn của ${req.employeeName} (${formatRangeVi(req)})? Ô lịch nghỉ sẽ được hoàn tác và quỹ phép/NB sẽ tự động hoàn lại.`
      )
    ) {
      return;
    }
    setBusyId(req.id);
    setError('');
    try {
      await cancelLeaveRequest(req.id, 'Admin thu hồi duyệt & hoàn tác ô lịch');
      await loadRequests();
      onChanged?.();
      onNotify?.('ok', `Đã thu hồi duyệt đơn của ${req.employeeName} và hoàn tác ô lịch.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (req) => {
    if (!window.confirm(`Xóa vĩnh viễn đơn xin nghỉ của ${req.employeeName} (${formatRangeVi(req)})?`)) {
      return;
    }
    setBusyId(req.id);
    try {
      await deleteLeaveRequest(req.id);
      await loadRequests();
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const filtered =
    filter === 'ALL' ? requests : requests.filter((r) => r.status === filter);
  const pendingCount = requests.filter((r) => r.status === 'PENDING').length;

  const typeLabel = (t) =>
    t === 'LEAVE' ? 'Nghỉ phép (P)' : t === 'NB' ? 'Nghỉ bù (NB)' : 'Nghỉ tuần';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <FileText size={19} className="text-blue" />
            <h2>Đơn xin nghỉ của nhân viên</h2>
          </div>
          <div className="modal-header-right">
            <button type="button" className="btn btn-outline btn-sm" onClick={handleCopyLink}>
              <Copy size={13} /> Copy link /xin-nghi
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                onClose();
                onOpenPortal?.();
              }}
            >
              <ExternalLink size={13} /> Mở trang NV
            </button>
            <button type="button" className="icon-close" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body">
          <p className="modal-desc">
            Gửi link <strong>{portalUrl}</strong> cho nhân viên để họ tự nhập ngày &amp; lý do xin nghỉ. Khi bạn bấm <strong>Duyệt</strong>, ngày nghỉ sẽ tự động điền vào lịch tuần, tự xếp lịch các ngày còn lại trong tuần và giữ cố định khi chạy <strong>Tự động xếp lịch</strong>.
          </p>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-tabs">
            {[
              { id: 'PENDING', label: `Chờ duyệt (${pendingCount})` },
              { id: 'APPROVED', label: 'Đã duyệt' },
              { id: 'REJECTED', label: 'Từ chối' },
              { id: 'CANCELLED', label: 'Đã hủy' },
              { id: 'ALL', label: `Tất cả (${requests.length})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`modal-tab-btn ${filter === tab.id ? 'active' : ''}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="portal-req-list">
            {filtered.length === 0 ? (
              <p className="empty-hint">Không có đơn xin nghỉ nào trong mục này.</p>
            ) : (
              filtered.map((r) => {
                const sum = summariesByEmp[r.employeeId];
                const isRejecting = rejectingId === r.id;
                return (
                  <div key={r.id} className={`portal-req-item st-${r.status.toLowerCase()}`}>
                    <div className="portal-req-top">
                      <div className="portal-req-meta">
                        <strong>{r.employeeName}</strong>
                        <span className={`req-type-pill type-${r.requestType.toLowerCase()}`}>
                          {typeLabel(r.requestType)}
                        </span>
                        <span className="req-date-text">{formatRangeVi(r)}</span>
                        {sum && (
                          <span className="req-balance-chip">
                            Phép: {sum.annualLeaveRemaining}/{sum.annualLeaveQuota} • NB: {sum.nbBalance}
                          </span>
                        )}
                      </div>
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
                    </div>

                    <p className="portal-req-reason">Lý do: {r.reason}</p>
                    {r.adminNote && (
                      <p className="portal-req-admin-note">
                        Ghi chú quản trị: <strong>{r.adminNote}</strong>
                      </p>
                    )}

                    {isRejecting && (
                      <div className="portal-reject-box">
                        <input
                          type="text"
                          placeholder="Nhập lý do từ chối bắt buộc (VD: Trùng ngày Sát hạch, trùng cặp nghỉ)..."
                          value={rejectNote}
                          onChange={(e) => setRejectNote(e.target.value)}
                          autoFocus
                        />
                        <button
                          type="button"
                          className="btn btn-danger-solid btn-xs"
                          disabled={busyId === r.id}
                          onClick={() => handleConfirmReject(r)}
                        >
                          Xác nhận từ chối
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => {
                            setRejectingId(null);
                            setRejectNote('');
                          }}
                        >
                          Hủy
                        </button>
                      </div>
                    )}

                    <div className="portal-req-footer">
                      <div className="portal-req-actions">
                        {r.status === 'PENDING' && !isRejecting && (
                          <>
                            <button
                              type="button"
                              className="btn btn-primary btn-xs"
                              disabled={busyId === r.id}
                              onClick={() => handleApprove(r)}
                            >
                              <Check size={13} /> Duyệt &amp; đưa vào lịch
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-xs"
                              disabled={busyId === r.id}
                              onClick={() => {
                                setRejectingId(r.id);
                                setRejectNote('');
                              }}
                            >
                              <X size={13} /> Từ chối
                            </button>
                          </>
                        )}
                        {r.status === 'APPROVED' && (
                          <button
                            type="button"
                            className="btn btn-outline btn-xs"
                            disabled={busyId === r.id}
                            onClick={() => handleRevokeApproved(r)}
                            title="Thu hồi duyệt, xóa ô nghỉ trên lịch & hoàn lại quỹ phép/NB"
                          >
                            <RotateCcw size={13} /> Thu hồi duyệt
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        className="btn-icon-danger"
                        disabled={busyId === r.id}
                        onClick={() => handleDelete(r)}
                        title="Xóa đơn này"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}
