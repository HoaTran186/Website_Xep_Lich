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
  XCircle
} from 'lucide-react';
import {
  fetchLeaveRequests,
  reviewLeaveRequest,
  deleteLeaveRequest
} from '../api/client.js';

const DAY_NAMES = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'CN'];

function formatDateVi(iso) {
  if (!iso) return '';
  return iso.split('-').reverse().join('/');
}

export default function LeaveRequestsModal({
  open,
  onClose,
  onChanged,
  onOpenPortal,
  onNotify
}) {
  const [requests, setRequests] = useState([]);
  const [filter, setFilter] = useState('PENDING');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const loadRequests = async () => {
    try {
      const res = await fetchLeaveRequests();
      setRequests(res.requests || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!open) return;
    setError('');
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

  const handleReview = async (req, nextStatus) => {
    setBusyId(req.id);
    setError('');
    try {
      await reviewLeaveRequest(req.id, nextStatus);
      await loadRequests();
      onChanged?.();
      onNotify?.(
        'ok',
        nextStatus === 'APPROVED'
          ? `Đã duyệt đơn của ${req.employeeName} (${formatDateVi(req.requestDate)}) và tự động cập nhật vào bảng lịch.`
          : `Đã từ chối đơn của ${req.employeeName}.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (req) => {
    if (!window.confirm(`Xóa đơn xin nghỉ của ${req.employeeName} (${formatDateVi(req.requestDate)})?`)) {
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
            Gửi link <strong>{portalUrl}</strong> cho nhân viên để họ tự nhập ngày &amp; lý do xin nghỉ. Khi bạn bấm <strong>Duyệt</strong>, ngày nghỉ sẽ tự động điền vào lịch tuần và được giữ cố định khi chạy <strong>Tự động xếp lịch</strong>.
          </p>

          {error && <div className="form-error">{error}</div>}

          <div className="modal-tabs">
            {[
              { id: 'PENDING', label: `Chờ duyệt (${pendingCount})` },
              { id: 'APPROVED', label: 'Đã duyệt' },
              { id: 'REJECTED', label: 'Từ chối' },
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
              filtered.map((r) => (
                <div key={r.id} className={`portal-req-item st-${r.status.toLowerCase()}`}>
                  <div className="portal-req-top">
                    <div className="portal-req-meta">
                      <strong>{r.employeeName}</strong>
                      <span>•</span>
                      <span>
                        {DAY_NAMES[r.dayIndex]} ({formatDateVi(r.requestDate)})
                      </span>
                      <span className={`req-type-tag t-${r.requestType.toLowerCase()}`}>
                        {typeLabel(r.requestType)}
                      </span>
                    </div>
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
                  <div className="portal-req-reason">Lý do: {r.reason}</div>
                  <div className="req-admin-actions">
                    {r.status !== 'APPROVED' && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={busyId === r.id}
                        onClick={() => handleReview(r, 'APPROVED')}
                      >
                        <Check size={13} /> Duyệt &amp; đưa vào lịch
                      </button>
                    )}
                    {r.status !== 'REJECTED' && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={busyId === r.id}
                        onClick={() => handleReview(r, 'REJECTED')}
                      >
                        <X size={13} /> Từ chối
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-icon-danger"
                      disabled={busyId === r.id}
                      onClick={() => handleDelete(r)}
                      title="Xóa đơn"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
