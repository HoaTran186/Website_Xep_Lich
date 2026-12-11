import React from 'react';
import { MousePointerClick, Paintbrush, Search, Filter, Layers } from 'lucide-react';
import { DEPARTMENT_GROUPS } from '../constants/groups.js';

export const BRUSH_MODES = [
  { id: 'CYCLE', label: 'Bấm xoay vòng', hint: 'Ô trống → Tên GV/NV → DAT → NB → Phép P → Trống (Chuột phải mở menu)', color: 'cycle' },
  { id: 'WORK', label: 'Đi làm', hint: 'Tô trạng thái đi làm bình thường', color: 'work' },
  { id: 'DAT', label: 'DAT', hint: 'Tô ca DAT (xanh dương, tính công)', color: 'dat' },
  { id: 'OFF', label: 'Nghỉ tuần', hint: 'Tô ô trống (nghỉ thường 1 ngày/tuần)', color: 'off' },
  { id: 'NB', label: 'Nghỉ bù (NB)', hint: 'Tô ngày nghỉ bù (trừ quỹ NB)', color: 'nb' },
  { id: 'LEAVE', label: 'Nghỉ phép (P)', hint: 'Tô nghỉ phép P (màu đỏ)', color: 'leave' }
];

export default function PaintToolbar({
  groups = DEPARTMENT_GROUPS,
  brushMode,
  onSelectBrush,
  searchQuery,
  onSearchChange,
  groupFilter,
  onGroupFilterChange,
  filterMode,
  onFilterModeChange
}) {
  return (
    <div className="paint-toolbar no-print">
      <div className="brush-group">
        <span className="toolbar-label">
          {brushMode === 'CYCLE' ? <MousePointerClick size={15} /> : <Paintbrush size={15} />}
          Chế độ tô ô:
        </span>
        <div className="brush-pills">
          {BRUSH_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`brush-pill brush-${m.color} ${brushMode === m.id ? 'active' : ''}`}
              onClick={() => onSelectBrush(m.id)}
              title={m.hint}
            >
              <span className={`dot dot-${m.color}`} />
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="toolbar-right">
        <div className="search-box">
          <Search size={15} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm GV/NV..."
          />
        </div>

        <div className="filter-select">
          <Layers size={14} />
          <select value={groupFilter} onChange={(e) => onGroupFilterChange(e.target.value)}>
            <option value="ALL">Tất cả 4 nhóm</option>
            {groups.map((g) => (
              <option key={g.code} value={g.code}>
                {g.order}. {g.shortLabel}
              </option>
            ))}
          </select>
        </div>

        <div className="filter-select">
          <Filter size={14} />
          <select value={filterMode} onChange={(e) => onFilterModeChange(e.target.value)}>
            <option value="ALL">Tất cả NV</option>
            <option value="WARNINGS">Có cảnh báo</option>
            <option value="HAS_NB">Có quỹ / dùng NB</option>
            <option value="HAS_LEAVE">Đã nghỉ phép (P)</option>
            <option value="LEAVE_EXCEEDED">Vượt phép năm</option>
            <option value="FULL_WEEK">Đi làm full 7 ngày</option>
          </select>
        </div>
      </div>
    </div>
  );
}
