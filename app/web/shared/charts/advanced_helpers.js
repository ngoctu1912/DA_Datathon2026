'use strict';
// BIỂU ĐỒ NGHIỆP VỤ — dùng chung thang đo, không lấy số liệu từ ảnh mẫu.
const vizBlue = '#4658cb';
const vizPalette = ['#4658cb', '#059669', '#e7a13e', '#9c80ea', '#64748b', '#dc6b82', '#668ee1', '#78b8b3'];
const vizFixed = (v, d = 2) => Number(v).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
const vizCount = v => fmt(v);
const vizShort = v => Math.abs(v) >= 1e9 ? fmt(v / 1e9, 1) + ' tỷ' : Math.abs(v) >= 1e6 ? fmt(v / 1e6, 1) + ' tr' : Math.abs(v) >= 1e3 ? fmt(v / 1e3, 1) + 'k' : fmt(v, 1);
const vizValid = rows => rows.filter(r => Number.isFinite(r.n) && r.n >= 0);
const vizEmpty = () => '<div class="empty">Không có dữ liệu phù hợp.</div>';

function vizTop(rows, limit = Infinity) { return vizValid(rows).sort((a, b) => b.n - a.n).slice(0, limit); }

function vizScale(peak) {
    const raw = (peak || 1) / 4, power = 10 ** Math.floor(Math.log10(raw));
    const step = ([1, 2, 2.5, 5, 10].find(v => v * power >= raw) || 10) * power;
    return { step, max: Math.ceil((peak || 1) / step) * step };
}

function vizPoint(body, readout, extra = '') {
    return `<g class="hover-point column-point viz-point ${extra}" tabindex="0" role="img" aria-label="${esc(readout)}" data-readout="${esc(readout)}">${body}</g>`;
}

function vizSVG(w, h, body, caption) {
    return `<div class="chart hover-host viz-chart"><svg viewBox="0 0 ${w} ${h}" role="group" aria-label="${esc(caption)}">${body}</svg><div class="chart-hover-value" hidden></div></div>`;
}
