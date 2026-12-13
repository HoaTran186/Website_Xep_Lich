import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Trash2, X, ExternalLink } from 'lucide-react';
import { fetchMonthlyEvents, saveMonthlyEvent, deleteMonthlyEvent } from '../api/client.js';

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const DAY_FULL_VI = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

function toIsoDate(year, monthIndex, day) {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getWeekdayVi(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return DAY_FULL_VI[dt.getUTCDay()];
}

export default function MonthlyEventsModal({
  open,
  initialMonth = null,
  onClose,
  onChanged,
  onJumpToDate
}) {
  const defaultYM = useMemo(() => {
    const base = initialMonth && /^\d{4}-\d{2}$/.test(initialMonth)
      ? initialMonth
      : new Date().toISOString().slice(0, 7);
    const [y, m] = base.split('-').map(Number);
    return { year: y, month: m - 1 };
  }, [initialMonth]);

  const [viewYear, setViewYear] = useState(defaultYM.year);
  const [viewMonth, setViewMonth] = useState(defaultYM.month);
  const [events, setEvents] = useState([]);
  const [busyDate, setBusyDate] = useState(null);
  const [error, setError] = useState('');

  const monthKey = `${String(viewYear).padStart(4, '0')}-${String(viewMonth + 1).padStart(2, '0')}`;

  useEffect(() => {
    if (!open) return;
    setViewYear(defaultYM.year);
    setViewMonth(defaultYM.month);
  }, [open, defaultYM.year, defaultYM.month]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setError('');
    fetchMonthlyEvents(monthKey)
      .then((res) => {
        if (active) setEvents(res.events || []);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [open, monthKey]);

  const eventByDate = useMemo(
    () => Object.fromEntries(events.map((e) => [e.eventDate, e])),
    [events]
  );

  const cells = useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(viewYear, viewMonth, 1));
    const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

    const list = [];
    for (let i = 0; i < startOffset; i++) {
      list.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d) });
    }
    return list;
  }, [viewYear, viewMonth]);

  if (!open) return null;

  const shiftMonth = (delta) => {
    const dt = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
  };

  // Cycle: None -> FULL (SH ST) -> COLLEGE (SH CĐ) -> KTM -> None
  const handleCycleDate = async (iso) => {
    if (busyDate) return;
    setBusyDate(iso);
    setError('');
    try {
      const cur = eventByDate[iso];
      let res;
      if (!cur) {
        res = await saveMonthlyEvent(iso, { eventType: 'FULL', label: 'SH ST' });
      } else if (cur.eventType === 'FULL') {
        res = await saveMonthlyEvent(iso, { eventType: 'COLLEGE', label: 'SH CĐ' });
      } else if (cur.eventType === 'COLLEGE') {
        res = await saveMonthlyEvent(iso, { eventType: 'KTM', label: 'KTM' });
      } else {
        res = await deleteMonthlyEvent(iso);
      }
      setEvents(res.events || []);
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyDate(null);
    }
  };

  const handleRemove = async (iso) => {
    if (busyDate) return;
    setBusyDate(iso);
    setError('');
    try {
      const res = await deleteMonthlyEvent(iso);
      setEvents(res.events || []);
      onChanged?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyDate(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">
            <CalendarDays size={19} className="text-blue" />
            <h2>Nhập trước lịch Sát hạch &amp; KTM theo tháng</h2>
          </div>
          <button type="button" className="icon-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <p className="modal-desc">
            Bấm trực tiếp vào từng ngày trên lịch để đặt/đổi sự kiện (<strong>Trống → ★ SH ST → CĐ (SH CĐ) → KTM → Trống</strong>). Khi bạn chuyển sang bất kỳ tuần nào có ngày đã đặt, hệ thống sẽ <strong>tự động gắn nhãn và điền sẵn toàn bộ điều kiện nhân sự</strong> (Nhóm 1–3, Sân, CNTT, Cantin, Diệp/Thúy cả ngày trước).
          </p>

          {error && <div className="form-error">{error}</div>}

          <div className="monthly-planner-header">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => shiftMonth(-1)}>
              <ChevronLeft size={15} /> Tháng trước
            </button>
            <strong className="monthly-planner-title">
              Tháng {viewMonth + 1} / {viewYear}
            </strong>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => shiftMonth(1)}>
              Tháng sau <ChevronRight size={15} />
            </button>
          </div>

          <div className="monthly-planner-grid">
            {WEEKDAY_HEADERS.map((lbl, idx) => (
              <div
                key={lbl}
                className={`monthly-planner-dow ${idx >= 5 ? 'is-wknd' : ''}`}
              >
                {lbl}
              </div>
            ))}
            {cells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="monthly-planner-empty" />;
              }
              const ev = eventByDate[cell.iso];
              const isBusy = busyDate === cell.iso;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  disabled={Boolean(busyDate)}
                  onClick={() => handleCycleDate(cell.iso)}
                  className={`monthly-planner-cell ${
                    ev
                      ? ev.eventType === 'FULL'
                        ? 'ev-full'
                        : ev.eventType === 'COLLEGE'
                          ? 'ev-college'
                          : 'ev-ktm'
                      : ''
                  } ${isBusy ? 'is-busy' : ''}`}
                  title={`Bấm để đặt/đổi sự kiện ngày ${cell.iso.split('-').reverse().join('/')}`}
                >
                  <span className="mp-day-num">{cell.day}</span>
                  {ev && (
                    <span className="mp-ev-badge">
                      {ev.eventType === 'FULL'
                        ? '★ SH'
                        : ev.eventType === 'COLLEGE'
                          ? 'CĐ'
                          : 'KTM'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="monthly-events-list-box">
            <strong>
              Danh sách sự kiện đã lên lịch trong Tháng {viewMonth + 1}/{viewYear} ({events.length} ngày):
            </strong>
            {events.length === 0 ? (
              <p className="empty-hint">Chưa có ngày Sát hạch / KTM nào được đặt trong tháng này.</p>
            ) : (
              <div className="monthly-events-list">
                {events.map((ev) => (
                  <div key={ev.eventDate} className="monthly-event-row">
                    <div className="monthly-event-info">
                      <span
                        className={`mp-list-pill ${
                          ev.eventType === 'FULL'
                            ? 'ev-full'
                            : ev.eventType === 'COLLEGE'
                              ? 'ev-college'
                              : 'ev-ktm'
                        }`}
                      >
                        {ev.label}
                      </span>
                      <strong>{ev.eventDate.split('-').reverse().join('/')}</strong>
                      <span className="monthly-event-dow">({getWeekdayVi(ev.eventDate)})</span>
                    </div>
                    <div className="monthly-event-actions">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          onJumpToDate?.(ev.eventDate);
                          onClose();
                        }}
                      >
                        <ExternalLink size={13} /> Mở tuần này
                      </button>
                      <button
                        type="button"
                        className="btn-icon-danger"
                        disabled={Boolean(busyDate)}
                        onClick={() => handleRemove(ev.eventDate)}
                        title="Xóa sự kiện ngày này"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Xong
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
