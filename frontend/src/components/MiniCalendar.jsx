import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function toIsoDate(year, monthIndex, day) {
  const yyyy = String(year).padStart(4, '0');
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getTodayIso() {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export default function MiniCalendar({
  weekStart,
  dates = [],
  monthlyEvents = {},
  onPickDate,
  onOpenMonthlyEvents
}) {
  const todayIso = useMemo(() => getTodayIso(), []);
  const activeDateSet = useMemo(() => new Set(dates || []), [dates]);

  const initialYearMonth = useMemo(() => {
    const base = weekStart || todayIso;
    const [y, m] = base.split('-').map(Number);
    return { year: y, month: m - 1 };
  }, [weekStart, todayIso]);

  const [viewYear, setViewYear] = useState(initialYearMonth.year);
  const [viewMonth, setViewMonth] = useState(initialYearMonth.month);

  // Sync displayed month whenever the user navigates to a week in another month
  useEffect(() => {
    if (!weekStart) return;
    const [y, m] = weekStart.split('-').map(Number);
    if (Number.isInteger(y) && Number.isInteger(m)) {
      setViewYear(y);
      setViewMonth(m - 1);
    }
  }, [weekStart]);

  const cells = useMemo(() => {
    const firstOfMonth = new Date(Date.UTC(viewYear, viewMonth, 1));
    // Monday = 0, ..., Sunday = 6
    const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const daysInPrevMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();

    const list = [];
    // Leading days from previous month
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevDt = new Date(Date.UTC(viewYear, viewMonth - 1, d));
      const iso = toIsoDate(prevDt.getUTCFullYear(), prevDt.getUTCMonth(), prevDt.getUTCDate());
      list.push({ day: d, iso, inMonth: false });
    }
    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ day: d, iso: toIsoDate(viewYear, viewMonth, d), inMonth: true });
    }
    // Trailing days to complete 6 rows (42 cells) or 5 rows (35 cells)
    const totalCells = list.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (list.length < totalCells) {
      const nextDt = new Date(Date.UTC(viewYear, viewMonth + 1, nextDay));
      const iso = toIsoDate(nextDt.getUTCFullYear(), nextDt.getUTCMonth(), nextDt.getUTCDate());
      list.push({ day: nextDay, iso, inMonth: false });
      nextDay++;
    }
    return list;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta) => {
    const dt = new Date(Date.UTC(viewYear, viewMonth + delta, 1));
    setViewYear(dt.getUTCFullYear());
    setViewMonth(dt.getUTCMonth());
  };

  const handleJumpToday = () => {
    const [y, m] = todayIso.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    onPickDate?.(todayIso);
  };

  const [ty, tm, td] = todayIso.split('-');

  return (
    <div className="mini-cal-card no-print">
      <div className="mini-cal-header">
        <div className="mini-cal-title">
          <CalendarDays size={15} className="text-blue" />
          <strong>
            Tháng {viewMonth + 1} / {viewYear}
          </strong>
        </div>
        <div className="mini-cal-nav">
          {onOpenMonthlyEvents && (
            <button
              type="button"
              className="mini-cal-plan-btn"
              onClick={onOpenMonthlyEvents}
              title="Nhập trước lịch Sát hạch / SH CĐ / KTM cho cả tháng"
            >
              + SH/KTM
            </button>
          )}
          <button
            type="button"
            className="mini-cal-today-btn"
            onClick={handleJumpToday}
            title={`Chuyển nhanh về tuần hôm nay (${td}/${tm}/${ty})`}
          >
            Hôm nay
          </button>
          <button
            type="button"
            className="mini-cal-icon-btn"
            onClick={() => shiftMonth(-1)}
            title="Tháng trước"
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            className="mini-cal-icon-btn"
            onClick={() => shiftMonth(1)}
            title="Tháng sau"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div className="mini-cal-grid">
        {WEEKDAY_HEADERS.map((lbl, idx) => (
          <div
            key={lbl}
            className={`mini-cal-dow ${idx >= 5 ? 'mini-cal-wknd-hdr' : ''}`}
          >
            {lbl}
          </div>
        ))}
        {cells.map((c, idx) => {
          const isToday = c.iso === todayIso;
          const isInActiveWeek = activeDateSet.has(c.iso);
          const isWeekend = idx % 7 >= 5;
          const ev = monthlyEvents[c.iso];
          return (
            <button
              key={c.iso}
              type="button"
              className={`mini-cal-day ${c.inMonth ? '' : 'outside'} ${
                isInActiveWeek ? 'in-active-week' : ''
              } ${isToday ? 'is-today' : ''} ${isWeekend ? 'is-wknd' : ''} ${
                ev ? `has-ev-${ev.eventType.toLowerCase()}` : ''
              }`}
              onClick={() => onPickDate?.(c.iso)}
              title={
                ev
                  ? `${c.iso.split('-').reverse().join('/')}: ${ev.label} • Bấm để mở tuần này`
                  : `Xem lịch tuần chứa ngày ${c.iso.split('-').reverse().join('/')}`
              }
            >
              <span>{c.day}</span>
              {ev && <i className={`mini-ev-dot dot-${ev.eventType.toLowerCase()}`} />}
            </button>
          );
        })}
      </div>

      <div className="mini-cal-footer">
        <span>
          Hôm nay: <strong>{td}/{tm}/{ty}</strong>
        </span>
        <span className="mini-cal-legend">
          <i className="legend-dot-week" /> Tuần đang xem
        </span>
      </div>
    </div>
  );
}
