import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import { DAY_NAMES_VI } from '../domain/week-utils.js';
import { DEPARTMENT_GROUPS } from '../db/seed-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.resolve(__dirname, '../../node_modules/dejavu-fonts-ttf/ttf');
const FONT_REGULAR = path.join(FONT_DIR, 'DejaVuSansCondensed.ttf');
const FONT_BOLD = path.join(FONT_DIR, 'DejaVuSansCondensed-Bold.ttf');

const COLORS = {
  blue: '#1d4ed8',
  weekendRed: '#991b1b',
  text: '#0f172a',
  muted: '#475569',
  datBlue: '#0284c7',
  leaveRed: '#dc2626',
  leaveBg: '#fef2f2',
  nbPurple: '#7c3aed',
  nbBg: '#f5f3ff',
  rowAlt: '#eef2f7',
  timeBg: '#f1f5f9',
  nightTimeBg: '#e0e7ff',
  nightOnBg: '#eef2ff',
  slOkBg: '#e0f2fe',
  slLowBg: '#fee2e2',
  border: '#64748b',
  thickBorder: '#0f172a'
};

function shortVnDate(isoDate) {
  if (!isoDate) return '';
  const [, m, d] = isoDate.split('-');
  return `${Number(d)}/${Number(m)}`;
}

/**
 * Renders a crisp single-page A4 portrait PDF closely matching the user's
 * "LỊCH TRỰC TUẦN" schedule template with full Vietnamese Unicode support.
 *
 * @param {object} roster Output from ScheduleRepository.getWeekRoster()
 * @returns {Promise<Buffer>}
 */
export function buildWeeklyRosterPdfBuffer(roster) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'portrait',
      margin: 0,
      info: {
        Title: `Lịch Trực Tuần ${roster.weekStart}`,
        Author: 'Website Xếp Lịch'
      }
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.registerFont('Regular', FONT_REGULAR);
    doc.registerFont('Bold', FONT_BOLD);

    const pageW = doc.page.width; // 595.28
    const pageH = doc.page.height; // 841.89
    const marginX = 26;
    const marginTop = 22;
    const marginBottom = 20;
    const tableW = pageW - marginX * 2; // ~543.28

    // Column geometry
    const colTimeW = 32;
    const colCountW = 46;
    const colNameW = 70;
    const dayColW = (tableW - colTimeW - colCountW - colNameW) / 7;
    const colX = {
      time: marginX,
      count: marginX + colTimeW,
      name: marginX + colTimeW + colCountW,
      day: (i) => marginX + colTimeW + colCountW + colNameW + i * dayColW
    };

    // Order day employees by canonical 4 department groups + displayOrder
    const groupDefs = roster.groups?.length ? roster.groups : DEPARTMENT_GROUPS;
    const dayEmployees = [];
    const groupBoundaryIndices = new Set();

    for (const g of groupDefs) {
      const members = roster.employees.filter(
        (e) => e.canWorkDay && (e.departmentGroup || 'NV_VAN_PHONG') === g.code
      );
      if (members.length > 0) {
        if (dayEmployees.length > 0) {
          groupBoundaryIndices.add(dayEmployees.length);
        }
        dayEmployees.push(...members);
      }
    }

    const nightEmployees = roster.employees.filter((e) => e.canWorkNight);
    const totalEmpRows = Math.max(1, dayEmployees.length + nightEmployees.length);

    // Dynamic vertical sizing to fit cleanly on 1 A4 page when possible
    const dateRowH = 16;
    const dayHeaderH = 24;
    const nightHeaderH = 15;
    const slRowH = 15;
    const notesReserveH = 28;
    const availableForRows =
      pageH - marginTop - marginBottom - dateRowH - dayHeaderH - nightHeaderH - slRowH - notesReserveH;
    const rowH = Math.min(13.8, Math.max(10.5, availableForRows / totalEmpRows));
    const cellFontSize = rowH >= 12.2 ? 7.6 : 6.9;

    const drawCell = ({
      x,
      y,
      w,
      h,
      text = '',
      bg = null,
      color = COLORS.text,
      bold = false,
      fontSize = cellFontSize,
      align = 'center',
      padX = 2,
      stroke = true
    }) => {
      if (bg) {
        doc.save();
        doc.fillColor(bg).rect(x, y, w, h).fill();
        doc.restore();
      }
      if (stroke) {
        doc.save();
        doc.lineWidth(0.5).strokeColor(COLORS.border).rect(x, y, w, h).stroke();
        doc.restore();
      }
      if (text !== '' && text !== null && text !== undefined) {
        doc.save();
        doc.font(bold ? 'Bold' : 'Regular').fontSize(fontSize).fillColor(color);
        const textHeight = doc.currentLineHeight();
        const textY = y + Math.max(1, (h - textHeight) / 2);
        doc.text(String(text), x + padX, textY, {
          width: w - padX * 2,
          align,
          lineBreak: false,
          ellipsis: true
        });
        doc.restore();
      }
    };

    const drawThickDivider = (y, startX = colX.count, endX = marginX + tableW) => {
      doc.save();
      doc.lineWidth(1.5).strokeColor(COLORS.thickBorder).moveTo(startX, y).lineTo(endX, y).stroke();
      doc.restore();
    };

    let y = marginTop;
    const summaries = roster.evaluation?.employeeSummaries || {};
    const dates = roster.dates || [];
    const dayLabels = roster.meta?.dayLabels || {};

    // 1. Top title + date strip
    drawCell({
      x: marginX,
      y,
      w: colTimeW + colCountW + colNameW,
      h: dateRowH,
      text: 'LỊCH TRỰC TUẦN',
      color: COLORS.blue,
      bold: true,
      fontSize: 9.5,
      align: 'left',
      padX: 3,
      stroke: false
    });
    for (let i = 0; i < 7; i++) {
      drawCell({
        x: colX.day(i),
        y,
        w: dayColW,
        h: dateRowH,
        text: shortVnDate(dates[i]),
        color: i >= 5 ? COLORS.weekendRed : COLORS.blue,
        bold: true,
        fontSize: 8.5,
        stroke: false
      });
    }
    y += dateRowH;

    // 2. Block 1 Header (Giờ | Số ca | GV/ NV | Thứ 2..CN + sub-tags)
    drawCell({ x: colX.time, y, w: colTimeW, h: dayHeaderH, text: 'Giờ', bg: COLORS.blue, color: '#ffffff', bold: true, fontSize: 8 });
    drawCell({ x: colX.count, y, w: colCountW, h: dayHeaderH, text: 'Số ca', bg: COLORS.blue, color: '#ffffff', bold: true, fontSize: 8 });
    drawCell({ x: colX.name, y, w: colNameW, h: dayHeaderH, text: 'GV/ NV', bg: COLORS.blue, color: '#ffffff', bold: true, fontSize: 8 });

    for (let i = 0; i < 7; i++) {
      const bg = i >= 5 ? COLORS.weekendRed : COLORS.blue;
      const subTag = dayLabels[String(i)] || '';
      const x = colX.day(i);
      doc.save();
      doc.fillColor(bg).rect(x, y, dayColW, dayHeaderH).fill();
      doc.lineWidth(0.5).strokeColor(COLORS.border).rect(x, y, dayColW, dayHeaderH).stroke();
      doc.font('Bold').fontSize(8).fillColor('#ffffff');
      if (subTag) {
        doc.text(DAY_NAMES_VI[i], x + 2, y + 3, { width: dayColW - 4, align: 'center', lineBreak: false });
        doc.fontSize(6.8).fillColor('#e0f2fe').text(subTag, x + 2, y + 13.5, {
          width: dayColW - 4,
          align: 'center',
          lineBreak: false
        });
      } else {
        doc.text(DAY_NAMES_VI[i], x + 2, y + 7.5, { width: dayColW - 4, align: 'center', lineBreak: false });
      }
      doc.restore();
    }
    y += dayHeaderH;

    // 3. Block 1 Rows (Ca ngày 07:00 - 17:00)
    const dayBlockStartY = y;
    const dayBlockH = dayEmployees.length * rowH;

    for (let r = 0; r < dayEmployees.length; r++) {
      const emp = dayEmployees[r];
      const sum = summaries[emp.id] || { summaryLabel: '0', isFullWeek: false };
      const rowBg = r % 2 === 1 ? COLORS.rowAlt : '#ffffff';

      drawCell({
        x: colX.count,
        y,
        w: colCountW,
        h: rowH,
        text: sum.summaryLabel,
        bg: rowBg,
        color: sum.isFullWeek ? COLORS.leaveRed : COLORS.text,
        bold: sum.isFullWeek,
        fontSize: cellFontSize
      });

      drawCell({
        x: colX.name,
        y,
        w: colNameW,
        h: rowH,
        text: emp.fullName,
        bg: rowBg,
        color: COLORS.text,
        bold: true,
        fontSize: cellFontSize,
        align: 'left',
        padX: 4
      });

      for (let d = 0; d < 7; d++) {
        const cell = roster.dayGrid?.[emp.id]?.[d] || { status: 'OFF', customLabel: null };
        let text = '';
        let bg = rowBg;
        let color = COLORS.text;
        let bold = false;

        if (cell.status === 'WORK') {
          text = cell.customLabel || emp.shortName;
        } else if (cell.status === 'DAT') {
          text = 'DAT';
          color = COLORS.datBlue;
          bold = true;
        } else if (cell.status === 'LEAVE') {
          text = 'P';
          color = COLORS.leaveRed;
          bg = COLORS.leaveBg;
          bold = true;
        } else if (cell.status === 'NB') {
          text = 'NB';
          color = COLORS.nbPurple;
          bg = COLORS.nbBg;
          bold = true;
        }

        drawCell({
          x: colX.day(d),
          y,
          w: dayColW,
          h: rowH,
          text,
          bg,
          color,
          bold,
          fontSize: cellFontSize
        });
      }

      if (groupBoundaryIndices.has(r)) {
        drawThickDivider(y);
      }
      y += rowH;
    }

    // Merged vertical 07:00 - 17:00 column for Block 1
    if (dayBlockH > 0) {
      doc.save();
      doc.fillColor(COLORS.timeBg).rect(colX.time, dayBlockStartY, colTimeW, dayBlockH).fill();
      doc.lineWidth(0.5).strokeColor(COLORS.border).rect(colX.time, dayBlockStartY, colTimeW, dayBlockH).stroke();
      doc.font('Bold').fontSize(7.5).fillColor(COLORS.text);
      doc.text('07:00', colX.time + 1, dayBlockStartY + 3, { width: colTimeW - 2, align: 'center', lineBreak: false });
      doc.text('17:00', colX.time + 1, dayBlockStartY + dayBlockH - 11, { width: colTimeW - 2, align: 'center', lineBreak: false });
      doc.restore();
    }

    // 4. Block 2 Header (Ca trực đêm 17:00 - 06:30)
    drawThickDivider(y, marginX, marginX + tableW);
    drawCell({ x: colX.time, y, w: colTimeW, h: nightHeaderH, text: '', bg: COLORS.blue, stroke: true });
    drawCell({ x: colX.count, y, w: colCountW, h: nightHeaderH, text: 'Số ca', bg: COLORS.blue, color: '#ffffff', bold: true, fontSize: 7.5 });
    drawCell({ x: colX.name, y, w: colNameW, h: nightHeaderH, text: 'GV/ NV', bg: COLORS.blue, color: '#ffffff', bold: true, fontSize: 7.5 });
    for (let i = 0; i < 7; i++) {
      drawCell({
        x: colX.day(i),
        y,
        w: dayColW,
        h: nightHeaderH,
        text: DAY_NAMES_VI[i],
        bg: i >= 5 ? COLORS.weekendRed : COLORS.blue,
        color: '#ffffff',
        bold: true,
        fontSize: 7.5
      });
    }
    y += nightHeaderH;

    // 5. Block 2 Rows (Night shift 17:00 - 06:30)
    const nightBlockStartY = y;
    const nightBlockH = nightEmployees.length * rowH;

    for (let r = 0; r < nightEmployees.length; r++) {
      const emp = nightEmployees[r];
      const sum = summaries[emp.id] || { nightWorked: 0 };
      const rowBg = r % 2 === 1 ? COLORS.rowAlt : '#ffffff';

      drawCell({
        x: colX.count,
        y,
        w: colCountW,
        h: rowH,
        text: String(sum.nightWorked ?? 0),
        bg: rowBg,
        color: sum.nightWorked === 7 ? COLORS.leaveRed : COLORS.text,
        bold: sum.nightWorked === 7,
        fontSize: cellFontSize
      });

      drawCell({
        x: colX.name,
        y,
        w: colNameW,
        h: rowH,
        text: emp.fullName,
        bg: rowBg,
        color: COLORS.text,
        bold: true,
        fontSize: cellFontSize,
        align: 'left',
        padX: 4
      });

      for (let d = 0; d < 7; d++) {
        const isNight = Boolean(roster.nightGrid?.[emp.id]?.[d]);
        const nightText = isNight
          ? roster.nightLabels?.[emp.id]?.[d] || emp.shortName
          : '';
        drawCell({
          x: colX.day(d),
          y,
          w: dayColW,
          h: rowH,
          text: nightText,
          bg: isNight ? COLORS.nightOnBg : rowBg,
          color: COLORS.text,
          bold: isNight,
          fontSize: nightText.length > 11 ? Math.max(6.2, cellFontSize - 1) : cellFontSize
        });
      }
      y += rowH;
    }

    // Merged vertical 17:00 - 06:30 column for Block 2
    if (nightBlockH > 0) {
      doc.save();
      doc.fillColor(COLORS.nightTimeBg).rect(colX.time, nightBlockStartY, colTimeW, nightBlockH).fill();
      doc.lineWidth(0.5).strokeColor(COLORS.border).rect(colX.time, nightBlockStartY, colTimeW, nightBlockH).stroke();
      doc.font('Bold').fontSize(7.5).fillColor(COLORS.text);
      doc.text('17:00', colX.time + 1, nightBlockStartY + 3, { width: colTimeW - 2, align: 'center', lineBreak: false });
      doc.text('06:30', colX.time + 1, nightBlockStartY + nightBlockH - 11, { width: colTimeW - 2, align: 'center', lineBreak: false });
      doc.restore();
    }

    // 6. SL trực Summary Row
    drawCell({
      x: colX.name,
      y,
      w: colNameW,
      h: slRowH,
      text: 'SL trực',
      bg: COLORS.blue,
      color: '#ffffff',
      bold: true,
      fontSize: 8
    });

    const dailyNightCounts = roster.evaluation?.dailyNightCounts || [0, 0, 0, 0, 0, 0, 0];
    const nightTarget = roster.meta?.nightShiftTarget ?? 2;
    for (let d = 0; d < 7; d++) {
      const cnt = dailyNightCounts[d] ?? 0;
      const bg = cnt === nightTarget ? COLORS.slOkBg : COLORS.slLowBg;
      const color = cnt === nightTarget ? COLORS.text : COLORS.leaveRed;
      drawCell({
        x: colX.day(d),
        y,
        w: dayColW,
        h: slRowH,
        text: String(cnt),
        bg,
        color,
        bold: true,
        fontSize: 8.5
      });
    }
    y += slRowH + 5;

    // 7. Weekly Notes Footer
    const notesText = (roster.meta?.notes || '').trim();
    doc.save();
    doc.font('Bold').fontSize(8).fillColor(COLORS.text).text('- Ghi chú:', colX.name, y, { continued: notesText.length > 0 });
    if (notesText) {
      doc.font('Regular').fontSize(8).fillColor(COLORS.muted).text(` ${notesText}`, {
        width: tableW - colTimeW - colCountW - 4
      });
    }
    doc.restore();

    doc.end();
  });
}
