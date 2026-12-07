'use strict';

// Histogram phần dư: các khoảng có cùng độ rộng, trục số liên tục, vạch 0.
function vizResidual(values) {
    const a = values.filter(Number.isFinite);
    if (!a.length)
        return vizEmpty();
    const w = 620,
        h = 270,
        p = { l: 43, r: 15, t: 16, b: 48 },
        base = h - p.b,
        bh = base - p.t;
    const peak = Math.max(...a.map(Math.abs), 1),
        step = vizScale(peak / 3).step,
        bound = Math.ceil(peak / step) * step,
        k = Math.round(2 * bound / step),
        bins = Array(k).fill(0);
    a.forEach(v => bins[Math.min(k - 1, Math.max(0, Math.floor((v + bound) / step)))]++);
    const scale = vizScale(Math.max(...bins) * 1.1),
        x = v => p.l + (v + bound) / (2 * bound) * (w - p.l - p.r),
        y = v => base - bh * v / scale.max;
    let svg = '';
    for (let i = 0; i <= Math.round(scale.max / scale.step); i++) {
        const n = i * scale.step, yy = y(n);
        svg += `<line class="axis" x1="${p.l}" x2="${w - p.r}" y1="${yy}" y2="${yy}"/><text x="${p.l - 6}" y="${yy + 4}" text-anchor="end">${fmt(n)}</text>`;
    }
    bins.forEach((n, i) => {
        const lo = -bound + i * step, hi = lo + step;
        svg += vizPoint(
            `<rect x="${x(lo)}" y="${y(n)}" width="${Math.max(
                0,
                x(hi) - x(lo) - 1
            )}" height="${base - y(n)}" fill="#7184db"/>`,
            `${fmt(lo, 2)} đến ${fmt(hi, 2)}${i === k - 1 ? ' (gồm cận trên)' : ''} • ${n} ngày`
        );
    });
    for (let i = 0; i <= 4; i++) {
        const v = -bound + 2 * bound * i / 4;
        svg += `<text x="${x(v)}" y="${base + 16}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${esc(vizShort(v))}</text>`;
    }
    svg += `<line x1="${x(0)}" x2="${x(0)}" y1="${p.t}" y2="${base}" stroke="#34415c" stroke-width="1.4" stroke-dasharray="4 3"/><text x="${w / 2}" y="${h - 8}" text-anchor="middle">Phần dư (thực tế − dự báo)</text>`;
    const mean = a.reduce((s, v) => s + v, 0) / a.length;
    return vizSVG(w, h, svg, 'Phân bố phần dư theo số ngày') + `<div class="viz-key"><span>Phần dư TB <b>${money(mean)}</b></span><span>Số ngày <b>${fmt(a.length)}</b></span></div>`;
}
