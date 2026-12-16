'use strict';
// Biểu đồ cột dọc: dùng cho mùa vụ và các so sánh danh mục ít nhóm.
// options.labelPrefix: nhãn mặc định khi hover, ví dụ "Doanh thu bình quân/ngày".
// options.unitMode: "auto" (mặc định, tỷ/triệu/...), hoặc "none" để hiển thị nguyên giá trị.
// options.valueFormatter: định dạng giá trị khi hover / trên đỉnh cột.

function verticalBarChart(items, options = {}) {
    const rows = items.filter(item => Number.isFinite(item.n) && item.n >= 0);
    if (!rows.length)
        return '<div class="empty">Không có dữ liệu phù hợp.</div>';
    const w = Math.max(650, rows.length * 78);
    const h = 310;
    const p = { l: 56, r: 16, t: 34, b: 54 };
    const peak = Math.max(0, ...rows.map(row => row.n));
    const unitMode = options.unitMode || 'auto';
    const unit = unitMode === 'none' ? 1 : peak >= 1e9 ? 1e9 : peak >= 1e6 ? 1e6 : peak >= 1e3 ? 1e3 : 1;
    const unitLabel = unitMode === 'none' ? (options.unitLabel || '') : unit === 1e9 ? 'Tỷ' : unit === 1e6 ? 'Triệu' : unit === 1e3 ? 'Nghìn' : 'Đơn vị';
    const maxScaled = peak / unit;
    const rawStep = (maxScaled || 1) * 1.12 / 4;
    const power = 10 ** Math.floor(Math.log10(rawStep || 1));
    const tick = ([1, 2, 2.5, 5, 10].find(n => n * power >= rawStep) || 1) * power;
    const top = Math.ceil(((maxScaled || 1) * 1.12) / tick) * tick;
    const decimals = unitMode === 'none' ? 0 : Math.max(1, Math.min(3, Math.ceil(-Math.log10(tick || 1)) + 1));
    const y = v => h - p.b - v / top * (h - p.b - p.t);
    const slot = (w - p.l - p.r) / rows.length;
    const barWidth = Math.min(62, slot * 0.62);
    const hoverLabel = options.labelPrefix || 'Giá trị';
    const valueFormatter = options.valueFormatter || (n => fmt(n, 2));
    const displayFormatter = options.displayFormatter || (n => unitMode === 'none' ? fmt(n) : fmt(n / unit, decimals));
    const ariaLabel = options.ariaLabel || hoverLabel;
    let svg = unitLabel ? `<text x="${p.l}" y="15" class="column-unit">${esc(unitLabel)}</text>` : '';
    for (let i = 0; i <= Math.round(top / tick); i++) {
        const value = i * tick;
        const yy = y(value);
        const axisValue = unitMode === 'none' ? fmt(value) : fmt(value, decimals);
        svg += `<line class="axis" x1="${p.l}" x2="${w - p.r}" y1="${yy}" y2="${yy}"/>
            <text x="${p.l - 7}" y="${yy + 4}" text-anchor="end">${esc(axisValue)}</text>`;
    }
    rows.forEach(
        (row, i) => {
            const x = p.l + slot * (i + 0.5);
            const yy = y(row.n / unit);
            const name = String(row.name);
            const words = name.split(' ');
            const wrap = [];
            if (words.length > 2) {
                const half = Math.ceil(words.length / 2);
                wrap.push(words.slice(0, half).join(' '), words.slice(half).join(' '));
            }
            else
                wrap.push(name);
            const label = wrap.map((part, idx) => `<tspan x="${x}" ${idx ? 'dy="14"' : ''}>${esc(part)}</tspan>`).join('');
            const readout = row.readout || `${name} | ${hoverLabel}: ${valueFormatter(row.n)}`;
            const color = row.color || colors[i % colors.length];
            svg += `<g class="hover-point column-point" tabindex="0" role="img"
                aria-label="${esc(readout)}" data-readout="${esc(readout)}">
            <rect class="column-hit" x="${x - slot / 2}" y="${p.t - 12}" width="${slot}" height="${h - p.b - p.t + 12}" fill="transparent"/>
            <rect class="column-bar" style="fill:${color}" x="${x - barWidth / 2}" y="${yy}" width="${barWidth}" height="${Math.max(0, h - p.b - yy)}" rx="3"/>
            <text class="column-value" x="${x}" y="${yy - 7}" text-anchor="middle">${esc(row.text || displayFormatter(row.n))}</text>
            <text x="${x}" y="${h - p.b + 17}" text-anchor="middle">${label}</text>
        </g>`;
        }
    );
    return `<div class="chart hover-host column-chart">
        <svg viewBox="0 0 ${w} ${h}" role="group" aria-label="${esc(ariaLabel)}">${svg}</svg>
        <div class="chart-hover-value" hidden></div>
    </div>`;
}
// Biểu đồ thanh ngang có trục giá trị bắt đầu từ 0.
// Dùng khi cần so sánh trực tiếp giữa các nhóm mà không gây sai lệch thị giác.

function horizontalBarChart(items, options = {}) {
    const rows = items.filter(item => Number.isFinite(item.n) && item.n >= 0);
    if (!rows.length)
        return '<div class="empty">Không có dữ liệu phù hợp.</div>';
    const w = 860;
    const rowHeight = 42;
    const h = Math.max(180, 62 + rows.length * rowHeight);
    const p = { l: 190, r: 84, t: 34, b: 28 };
    const max = Math.max(1, ...rows.map(row => row.n));
    const rawStep = max / 4;
    const power = 10 ** Math.floor(Math.log10(rawStep || 1));
    const tick = ([1, 2, 2.5, 5, 10].find(n => n * power >= rawStep) || 1) * power;
    const top = Math.ceil(max / tick) * tick;
    const x = value => p.l + value / top * (w - p.l - p.r);
    const hoverLabel = options.labelPrefix || 'Giá trị';
    const valueFormatter = options.valueFormatter || (n => fmt(n, 2));
    const axisFormatter = options.axisFormatter || valueFormatter;
    const ariaLabel = options.ariaLabel || hoverLabel;
    let svg = '';
    for (let i = 0; i <= Math.round(top / tick); i++) {
        const value = i * tick;
        const xx = x(value);
        svg += `<line class="axis" x1="${xx}" x2="${xx}" y1="${p.t}" y2="${h - p.b}"/>`;
        svg += `<text x="${xx}" y="${h - 8}" text-anchor="middle">${esc(axisFormatter(value))}</text>`;
    }
    rows.forEach(
        (row, i) => {
            const y = p.t + i * rowHeight + 6;
            const barHeight = 12;
            const readout = row.readout || `${row.name} | ${hoverLabel}: ${valueFormatter(row.n)}`;
            const color = row.color || colors[i % colors.length];
            svg += `<g class="hover-point hbar-point" tabindex="0" role="img"
                aria-label="${esc(readout)}" data-readout="${esc(readout)}">
            <rect class="hbar-hit" x="0" y="${y - 10}" width="${w}" height="${rowHeight}" fill="transparent"/>
            <text class="hbar-label" x="12" y="${y + 4}">${esc(String(row.name))}</text>
            <rect class="hbar-track" x="${p.l}" y="${y - barHeight / 2}" width="${w - p.l - p.r}" height="${barHeight}" rx="6"/>
            <rect class="hbar-bar" style="fill:${color}" x="${p.l}" y="${y - barHeight / 2}" width="${Math.max(0, x(row.n) - p.l)}" height="${barHeight}" rx="6"/>
            <text class="hbar-value" x="${w - 12}" y="${y + 4}" text-anchor="end">${esc(row.text || valueFormatter(row.n))}</text>
        </g>`;
        }
    );
    return `<div class="chart hover-host hbar-chart">
        <svg viewBox="0 0 ${w} ${h}" role="group" aria-label="${esc(ariaLabel)}">${svg}</svg>
        <div class="chart-hover-value" hidden></div>
    </div>`;
}

