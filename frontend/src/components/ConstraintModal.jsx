import React, { useEffect, useState } from 'react';
import { ShieldAlert, Plus, Trash2, X } from 'lucide-react';
import { DEPARTMENT_GROUPS, getGroupMeta } from '../constants/groups.js';
import {
  fetchConstraints,
  createConstraint,
  updateConstraint,
  deleteConstraint
} from '../api/client.js';

export default function ConstraintModal({
  open,
  employees = [],
  groups = DEPARTMENT_GROUPS,
  onClose,
  onChanged
}) {
  const [constraints, setConstraints] = useState([]);
  const [empA, setEmpA] = useState('');
  const [empB, setEmpB] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadConstraints = async () => {
    try {
      const data = await fetchConstraints(true);
      setConstraints(data.constraints || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    loadConstraints();
  }, [open]);

  if (!open) return null;

  const activeEmployees = employees.filter((e) => e.active !== false);
  const empById = Object.fromEntries(employees.map((e) => [e.id, e]));
  const groupedEmployeeOptions = groups
    .map((g) => ({
      group: g,
      members: activeEmployees.filter((e) => (e.departmentGroup || 'NV_VAN_PHONG') === g.code)
    }))
    .filter((sec) => sec.members.length > 0);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!empA || !empB) {
      setError('Vui lòng chọn đủ 2 nhân viên.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await createConstraint({
        employeeAId: Number(empA),
        employeeBId: Number(empB),
        note
      });
      setEmpA('');
      setEmpB('');
      setNote('');
      await loadConstraints();
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (c) => {
    setBusy(true);
    setError('');
    try {
      await updateConstraint(c.id, { active: !c.active });
      await loadConstraints();
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (c) => {
    if (!window.confirm(`Xóa ràng buộc không nghỉ chung giữa "${c.employeeAName}" và "${c.employeeBName}"?`)) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await deleteConstraint(c.id);
      await loadConstraints();
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <ShieldAlert size={19} className="text-red" />
            <h2>Ràng buộc không nghỉ chung ngày</h2>
          </div>
          <button type="button" className="icon-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p className="modal-desc">
            Các cặp nhân viên dưới đây <strong>không được nghỉ chung cùng 1 ngày</strong> (bao gồm Nghỉ tuần, Nghỉ bù NB và Nghỉ phép P). Hệ thống sẽ cảnh báo đỏ ngay trên bảng lịch khi vi phạm và tự động tránh trùng khi chạy <strong>Tự động đề xuất</strong>.
          </p>

          {error && <div className="form-error">{error}</div>}

          <form className="constraint-add-form" onSubmit={handleAdd}>
            <select value={empA} onChange={(e) => setEmpA(e.target.value)} required>
              <option value="">-- Chọn nhân viên 1 --</option>
              {groupedEmployeeOptions.map((sec) => (
                <optgroup key={`a-${sec.group.code}`} label={`${sec.group.order}. ${sec.group.label}`}>
                  {sec.members.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <span className="pair-sep">↔</span>

            <select value={empB} onChange={(e) => setEmpB(e.target.value)} required>
              <option value="">-- Chọn nhân viên 2 --</option>
              {groupedEmployeeOptions.map((sec) => (
                <optgroup key={`b-${sec.group.code}`} label={`${sec.group.order}. ${sec.group.label}`}>
                  {sec.members.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú (tùy chọn)"
            />

            <button type="submit" className="btn btn-primary" disabled={busy}>
              <Plus size={15} /> Thêm cặp
            </button>
          </form>

          <div className="constraint-list">
            {constraints.length === 0 ? (
              <p className="empty-hint">Chưa có ràng buộc cặp nhân viên nào.</p>
            ) : (
              constraints.map((c) => (
                <div
                  key={c.id}
                  className={`constraint-item ${!c.active ? 'constraint-paused' : ''}`}
                >
                  <div className="constraint-info">
                    <div className="constraint-pair-names">
                      <strong>{c.employeeAName}</strong>
                      <span className="mini-tag tag-grp">
                        {getGroupMeta(empById[c.employeeAId]?.departmentGroup, groups).shortLabel}
                      </span>
                      <span className="pair-badge">không nghỉ chung</span>
                      <strong>{c.employeeBName}</strong>
                      <span className="mini-tag tag-grp">
                        {getGroupMeta(empById[c.employeeBId]?.departmentGroup, groups).shortLabel}
                      </span>
                    </div>
                    {c.note && <div className="constraint-note">{c.note}</div>}
                  </div>
                  <div className="constraint-actions">
                    <label className="small-check">
                      <input
                        type="checkbox"
                        checked={c.active}
                        onChange={() => handleToggle(c)}
                        disabled={busy}
                      />
                      {c.active ? 'Đang bật' : 'Tạm tắt'}
                    </label>
                    <button
                      type="button"
                      className="btn-icon-danger"
                      onClick={() => handleDelete(c)}
                      disabled={busy}
                      title="Xóa ràng buộc"
                    >
                      <Trash2 size={15} />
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
