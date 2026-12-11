import React, { useEffect, useState } from 'react';
import { Users, Plus, Trash2, Save, X, RotateCcw, Layers, Check } from 'lucide-react';
import { DEPARTMENT_GROUPS, getGroupMeta } from '../constants/groups.js';
import {
  fetchEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee
} from '../api/client.js';

const DAY_OPTIONS = [
  { value: '', label: 'Linh hoạt (T2–T6)' },
  { value: '0', label: 'Cố định Thứ 2' },
  { value: '1', label: 'Cố định Thứ 3' },
  { value: '2', label: 'Cố định Thứ 4' },
  { value: '3', label: 'Cố định Thứ 5' },
  { value: '4', label: 'Cố định Thứ 6' },
  { value: '5', label: 'Cố định Thứ 7' },
  { value: '6', label: 'Cố định Chủ nhật' }
];
const SHORT_DAY_LABEL = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const EMPTY_FORM = {
  fullName: '',
  shortName: '',
  displayOrder: '',
  departmentGroup: 'NV_VAN_PHONG',
  canWorkDay: true,
  canWorkNight: false,
  canDoDat: false,
  targetDayShifts: 6,
  initialNbBalance: 0,
  annualLeaveQuota: 13,
  initialLeaveUsed: 0,
  requiredOnCollegeExam: false,
  defaultFullNight: false,
  fixedOffDay: ''
};

export default function EmployeeModal({
  open,
  initialEmployeeId = null,
  groups = DEPARTMENT_GROUPS,
  onRenameGroup,
  onClose,
  onChanged
}) {
  const [activeTab, setActiveTab] = useState('employees');
  const [list, setList] = useState([]);
  const [showInactive, setShowInactive] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [groupDrafts, setGroupDrafts] = useState({});
  const [savingGroupCode, setSavingGroupCode] = useState(null);
  const [savedGroupCode, setSavedGroupCode] = useState(null);

  const loadList = async (incInactive = showInactive) => {
    try {
      const data = await fetchEmployees(incInactive);
      setList(data.employees || []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    if (initialEmployeeId) {
      setActiveTab('employees');
    }
    loadList(showInactive);
  }, [open, showInactive, initialEmployeeId]);

  useEffect(() => {
    if (!open) return;
    const drafts = {};
    for (const g of groups) {
      drafts[g.code] = {
        shortLabel: g.shortLabel || g.label || '',
        description: g.description || ''
      };
    }
    setGroupDrafts(drafts);
  }, [open, groups]);

  useEffect(() => {
    if (!open) return;
    if (initialEmployeeId) {
      const found = list.find((e) => e.id === initialEmployeeId);
      if (found) {
        selectEmployee(found);
      }
    } else if (selectedId === null) {
      setForm(EMPTY_FORM);
    }
  }, [open, initialEmployeeId, list.length]);

  if (!open) return null;

  const selectEmployee = (emp) => {
    setSelectedId(emp.id);
    setError('');
    setForm({
      fullName: emp.fullName,
      shortName: emp.shortName,
      displayOrder: String(emp.displayOrder),
      departmentGroup: emp.departmentGroup || 'NV_VAN_PHONG',
      canWorkDay: emp.canWorkDay,
      canWorkNight: emp.canWorkNight,
      canDoDat: emp.canDoDat,
      targetDayShifts: emp.targetDayShifts,
      initialNbBalance: emp.initialNbBalance,
      annualLeaveQuota: emp.annualLeaveQuota ?? 13,
      initialLeaveUsed: emp.initialLeaveUsed ?? 0,
      requiredOnCollegeExam:
        emp.departmentGroup === 'GV_SAN' || Boolean(emp.requiredOnCollegeExam),
      defaultFullNight: Boolean(emp.defaultFullNight),
      fixedOffDay:
        emp.fixedOffDay === null || emp.fixedOffDay === undefined ? '' : String(emp.fixedOffDay)
    });
  };

  const startNew = () => {
    setSelectedId(null);
    setError('');
    setForm(EMPTY_FORM);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        fullName: form.fullName.trim(),
        shortName: form.shortName.trim() || form.fullName.trim(),
        departmentGroup: form.departmentGroup,
        canWorkDay: form.canWorkDay,
        canWorkNight: form.canWorkNight,
        canDoDat: getGroupMeta(form.departmentGroup, groups).allowsDat ? form.canDoDat : false,
        targetDayShifts: Number(form.targetDayShifts),
        initialNbBalance: Number(form.initialNbBalance),
        annualLeaveQuota: Number(form.annualLeaveQuota),
        initialLeaveUsed: Number(form.initialLeaveUsed),
        requiredOnCollegeExam:
          form.departmentGroup === 'GV_SAN' ? true : Boolean(form.requiredOnCollegeExam),
        defaultFullNight: Boolean(form.defaultFullNight),
        fixedOffDay: form.fixedOffDay === '' ? null : Number(form.fixedOffDay)
      };
      if (form.displayOrder !== '') {
        payload.displayOrder = Number(form.displayOrder);
      }

      if (selectedId) {
        await updateEmployee(selectedId, payload);
      } else {
        const res = await createEmployee(payload);
        setSelectedId(res.employee.id);
      }
      await loadList(showInactive);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (emp) => {
    if (!window.confirm(`Ẩn/ngừng hoạt động nhân viên "${emp.fullName}" khỏi các tuần mới?`)) {
      return;
    }
    setSaving(true);
    setError('');
    try {
      await deleteEmployee(emp.id);
      if (selectedId === emp.id) startNew();
      await loadList(showInactive);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (emp) => {
    setSaving(true);
    setError('');
    try {
      await updateEmployee(emp.id, { active: true });
      await loadList(showInactive);
      onChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveGroup = async (code) => {
    if (!onRenameGroup) return;
    const draft = groupDrafts[code];
    const cleanName = (draft?.shortLabel || '').trim();
    if (!cleanName) {
      setError('Tên nhóm không được để trống.');
      return;
    }
    setSavingGroupCode(code);
    setError('');
    try {
      await onRenameGroup(code, {
        label: cleanName,
        shortLabel: cleanName,
        description: (draft?.description || '').trim()
      });
      setSavedGroupCode(code);
      setTimeout(() => {
        setSavedGroupCode((cur) => (cur === code ? null : cur));
      }, 2000);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingGroupCode(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <Users size={19} className="text-blue" />
            <h2>Quản lý danh sách GV / Nhân viên</h2>
          </div>
          <div className="modal-header-right">
            <div className="modal-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'employees'}
                className={`modal-tab-btn ${activeTab === 'employees' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('employees');
                  setError('');
                }}
              >
                <Users size={14} /> Nhân viên ({list.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'groups'}
                className={`modal-tab-btn ${activeTab === 'groups' ? 'active' : ''}`}
                onClick={() => {
                  setActiveTab('groups');
                  setError('');
                }}
              >
                <Layers size={14} /> Sửa tên nhóm ({groups.length})
              </button>
            </div>
            <button type="button" className="icon-close" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        {activeTab === 'groups' ? (
          <div className="group-editor-panel">
            <p className="modal-desc">
              Đổi tên hiển thị cho từng nhóm bộ phận. Tên mới sẽ cập nhật ngay trên bảng lịch, bộ lọc và các danh sách chọn mà vẫn giữ nguyên toàn bộ quy tắc DAT / Sát hạch / KTM của từng nhóm.
            </p>
            {error && <div className="form-error">{error}</div>}
            <div className="group-editor-list">
              {groups.map((g) => {
                const draft = groupDrafts[g.code] || {
                  shortLabel: g.shortLabel || g.label,
                  description: g.description || ''
                };
                const memberCount = list.filter(
                  (e) => e.active !== false && (e.departmentGroup || 'NV_VAN_PHONG') === g.code
                ).length;
                const isSavingThis = savingGroupCode === g.code;
                const isSavedThis = savedGroupCode === g.code;
                return (
                  <div key={g.code} className={`group-editor-card group-card-${g.code}`}>
                    <div className="group-editor-head">
                      <div className="group-editor-badges">
                        <span className="group-order-pill">Nhóm {g.order}</span>
                        <span className={`group-dat-pill ${g.allowsDat ? 'dat-yes' : 'dat-no'}`}>
                          {g.allowsDat ? 'Có DAT' : 'Không DAT'}
                        </span>
                        <span className="group-member-cnt">{memberCount} nhân viên</span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={isSavingThis}
                        onClick={() => handleSaveGroup(g.code)}
                      >
                        {isSavedThis ? (
                          <>
                            <Check size={14} /> Đã lưu
                          </>
                        ) : (
                          <>
                            <Save size={14} /> {isSavingThis ? 'Đang lưu...' : 'Lưu tên nhóm'}
                          </>
                        )}
                      </button>
                    </div>
                    <div className="group-editor-fields">
                      <label className="field">
                        <span>Tên nhóm hiển thị *</span>
                        <input
                          type="text"
                          maxLength={60}
                          value={draft.shortLabel}
                          onChange={(e) =>
                            setGroupDrafts((prev) => ({
                              ...prev,
                              [g.code]: { ...draft, shortLabel: e.target.value }
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveGroup(g.code);
                            }
                          }}
                          placeholder="Nhập tên nhóm..."
                        />
                      </label>
                      <label className="field">
                        <span>Mô tả / Ghi chú nhóm</span>
                        <input
                          type="text"
                          maxLength={240}
                          value={draft.description}
                          onChange={(e) =>
                            setGroupDrafts((prev) => ({
                              ...prev,
                              [g.code]: { ...draft, description: e.target.value }
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveGroup(g.code);
                            }
                          }}
                          placeholder="Mô tả ngắn (tùy chọn)"
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <div className="emp-modal-grid">
          <div className="emp-list-pane">
            <div className="emp-list-header">
              <button type="button" className="btn btn-primary btn-sm" onClick={startNew}>
                <Plus size={14} /> Thêm nhân viên
              </button>
              <label className="small-check">
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => setShowInactive(e.target.checked)}
                />
                Hiện đã ẩn
              </label>
            </div>

            <div className="emp-scroll">
              {list.map((emp) => (
                <div
                  key={emp.id}
                  className={`emp-item ${selectedId === emp.id ? 'selected' : ''} ${!emp.active ? 'inactive' : ''}`}
                  onClick={() => selectEmployee(emp)}
                >
                  <div>
                    <div className="emp-item-name">
                      <span className="emp-ord">#{emp.displayOrder}</span> {emp.fullName}
                    </div>
                    <div className="emp-item-tags">
                      <span className={`mini-tag tag-group-${emp.departmentGroup || 'NV_VAN_PHONG'}`}>
                        {getGroupMeta(emp.departmentGroup, groups).shortLabel}
                      </span>
                      <span>Ô: {emp.shortName}</span>
                      <span>• {emp.targetDayShifts} ca/tuần</span>
                      {emp.defaultFullNight ? (
                        <span className="mini-tag tag-full-night">Đêm 7/7</span>
                      ) : (
                        emp.canWorkNight && <span className="mini-tag tag-night">Trực đêm</span>
                      )}
                      {emp.canDoDat && <span className="mini-tag tag-dat">DAT</span>}
                      {(emp.departmentGroup === 'GV_SAN' || emp.requiredOnCollegeExam) && (
                        <span className="mini-tag tag-cd">SH CĐ</span>
                      )}
                      {emp.fixedOffDay !== null && emp.fixedOffDay !== undefined && (
                        <span className="mini-tag tag-fixed-off">
                          Nghỉ {SHORT_DAY_LABEL[emp.fixedOffDay]}
                        </span>
                      )}
                      {!emp.active && <span className="mini-tag tag-off">Đã ẩn</span>}
                    </div>
                  </div>
                  {emp.active ? (
                    <button
                      type="button"
                      className="btn-icon-danger"
                      title="Ẩn nhân viên"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeactivate(emp);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-icon-ok"
                      title="Khôi phục nhân viên"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRestore(emp);
                      }}
                    >
                      <RotateCcw size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <form className="emp-form-pane" onSubmit={handleSave}>
            <h3>{selectedId ? 'Chỉnh sửa nhân viên' : 'Thêm nhân viên mới'}</h3>
            {error && <div className="form-error">{error}</div>}

            <div className="form-grid-2">
              <label className="field">
                <span>Tên hiển thị cột GV/NV *</span>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="VD: Thiên Hòa"
                />
              </label>

              <label className="field">
                <span>Tên ngắn trong ô lịch</span>
                <input
                  value={form.shortName}
                  onChange={(e) => setForm({ ...form, shortName: e.target.value })}
                  placeholder="Để trống sẽ lấy theo tên chính"
                />
              </label>

              <label className="field">
                <span>Số ca ngày chuẩn / tuần (0–7)</span>
                <input
                  type="number"
                  min={0}
                  max={7}
                  value={form.targetDayShifts}
                  onChange={(e) => setForm({ ...form, targetDayShifts: e.target.value })}
                />
              </label>

              <label className="field">
                <span>Quỹ Nghỉ bù (NB) ban đầu</span>
                <input
                  type="number"
                  min={-30}
                  max={60}
                  value={form.initialNbBalance}
                  onChange={(e) => setForm({ ...form, initialNbBalance: e.target.value })}
                />
              </label>

              <label className="field">
                <span>Hạn mức nghỉ phép / năm</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={form.annualLeaveQuota}
                  onChange={(e) => setForm({ ...form, annualLeaveQuota: e.target.value })}
                />
              </label>

              <label className="field">
                <span>Phép đã nghỉ trước đó (trong năm)</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={form.initialLeaveUsed}
                  onChange={(e) => setForm({ ...form, initialLeaveUsed: e.target.value })}
                />
              </label>

              <label className="field">
                <span>Nhóm / Bộ phận</span>
                <select
                  value={form.departmentGroup}
                  onChange={(e) => {
                    const nextGroup = e.target.value;
                    const allowsDat = getGroupMeta(nextGroup, groups).allowsDat;
                    setForm({
                      ...form,
                      departmentGroup: nextGroup,
                      canDoDat: allowsDat,
                      requiredOnCollegeExam:
                        nextGroup === 'GV_SAN' ? true : form.requiredOnCollegeExam
                    });
                  }}
                >
                  {groups.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.order}. {g.shortLabel || g.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Ngày nghỉ cố định trong tuần</span>
                <select
                  value={form.fixedOffDay}
                  onChange={(e) => setForm({ ...form, fixedOffDay: e.target.value })}
                >
                  {DAY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span>Thứ tự hiển thị</span>
                <input
                  type="number"
                  min={0}
                  value={form.displayOrder}
                  onChange={(e) => setForm({ ...form, displayOrder: e.target.value })}
                  placeholder="Tự động xếp cuối"
                />
              </label>
            </div>

            <div className="form-checks">
              <label className="small-check">
                <input
                  type="checkbox"
                  checked={form.canWorkDay}
                  onChange={(e) => setForm({ ...form, canWorkDay: e.target.checked })}
                />
                Xếp lịch Ca ngày (07:00 – 17:00)
              </label>
              <label className="small-check">
                <input
                  type="checkbox"
                  checked={form.canWorkNight || form.defaultFullNight}
                  disabled={form.defaultFullNight}
                  onChange={(e) => setForm({ ...form, canWorkNight: e.target.checked })}
                />
                Đủ điều kiện Ca trực đêm (17:00 – 06:30)
              </label>
              <label className="small-check">
                <input
                  type="checkbox"
                  checked={Boolean(form.defaultFullNight)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      defaultFullNight: e.target.checked,
                      canWorkNight: e.target.checked ? true : form.canWorkNight
                    })
                  }
                />
                Mặc định trực đêm full tuần (7/7 đêm)
              </label>
              <label className="small-check">
                <input
                  type="checkbox"
                  checked={getGroupMeta(form.departmentGroup, groups).allowsDat ? form.canDoDat : false}
                  disabled={!getGroupMeta(form.departmentGroup, groups).allowsDat}
                  onChange={(e) => setForm({ ...form, canDoDat: e.target.checked })}
                />
                {getGroupMeta(form.departmentGroup, groups).allowsDat
                  ? 'Có lựa chọn chạy DAT'
                  : 'Không có mục chọn DAT (nhóm văn phòng)'}
              </label>
              <label className="small-check">
                <input
                  type="checkbox"
                  checked={
                    form.departmentGroup === 'GV_SAN' ? true : Boolean(form.requiredOnCollegeExam)
                  }
                  disabled={form.departmentGroup === 'GV_SAN'}
                  onChange={(e) =>
                    setForm({ ...form, requiredOnCollegeExam: e.target.checked })
                  }
                />
                {form.departmentGroup === 'GV_SAN'
                  ? 'Bắt buộc làm full Sát hạch Cao Đẳng (mặc định Nhóm 2 sân)'
                  : 'Bắt buộc làm full Sát hạch Cao Đẳng (CNTT / Cantin / Hỗ trợ)'}
              </label>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-outline" onClick={onClose}>
                Đóng
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Save size={15} />
                {saving ? 'Đang lưu...' : selectedId ? 'Lưu thay đổi' : 'Thêm vào lịch'}
              </button>
            </div>
          </form>
        </div>
        )}
      </div>
    </div>
  );
}
