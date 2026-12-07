'use strict';
// TỔNG HỢP DỮ LIỆU VÀ BIỂU ĐỒ SVG

function group(rows, grain) {
    const m = new Map();
    for (const r of rows) {
        const d = r.Date.slice(0, 10);
        const y = d.slice(0, 4);
        const month = +d.slice(5, 7);
        const key = grain === 'day'
            ? d
            : grain === 'year'
                ? y
                : grain === 'quarter'
                    ? `${y}-Q${Math.ceil(month / 3)}`
                    : d.slice(0, 7);
        if (!m.has(key)) {
            m.set(key, { Date: key, Revenue: 0, COGS: 0 });
        }
        const a = m.get(key);
        a.Revenue += r.Revenue;
        a.COGS += r.COGS;
    }
    return [...m.values()].sort((a, b) => a.Date.localeCompare(b.Date));
}
// Định dạng nhãn trục thời gian cho Tổng quan, tránh thiếu năm.

function overviewAxisDate(value) {
    if (value.length === 10)
        return date(value);
    if (value.length === 7)
        return `${value.slice(5)}/${value.slice(0, 4)}`;
    return value;
}
// Định dạng nhãn chung cho các biểu đồ đường.

function chartDateLabel(value) {
    if (String(value).startsWith('Fold '))
        return String(value);
    if (String(value).length === 10)
        return date(value);
    if (String(value).length === 7)
        return `${value.slice(5)}/${value.slice(0, 4)}`;
    return String(value);
}

function hoverReadout(labelText, pairs) {
    return `${labelText}  |  ${pairs.join('  |  ')}`;
}

function lineChart(rows, keys = ['Revenue', 'COGS'], height = 280, cs = colors, area = true, options = {}) {
    if (!rows.length) {
        return '<div class="empty">Không có dữ liệu phù hợp.</div>';
    }
    const w = 900;
    const h = height;
    const p = { l: 75, r: 18, t: 16, b: 37 };
    if (options.overview) {
        p.l = 90;
        p.r = 26;
    }
    const values = rows.flatMap(r => keys.map(k => r[k])).filter(Number.isFinite);
    if (!values.length) {
        return '<div class="empty">Chưa có dữ liệu.</div>';
    }
    const low = Math.min(0, ...values);
    const max = Math.max(...values, 1);
    const range = max - low || 1;
    const x = i => rows.length === 1
        ? (p.l + w - p.r) / 2
        : p.l + i * (w - p.l - p.r) / Math.max(1, rows.length - 1);
    const y = v => p.t + (max - v) * (h - p.t - p.b) / range;
    let svg = '';
    for (let j = 0; j <= 4; j++) {
        const val = max - range * j / 4;
        const yy = y(val);
        svg += `<line class="axis" x1="${p.l}" x2="${w - p.r}" y1="${yy}" y2="${yy}"/>`;
        svg += `<text x="${p.l - 8}" y="${yy + 4}" text-anchor="end">${esc((options.axisFormat || money)(val))}</text>`;
    }
    if (Number.isFinite(options.referenceValue) && options.referenceValue >= low && options.referenceValue <= max) {
        const refY = y(options.referenceValue);
        svg += `<line x1="${p.l}" x2="${w - p.r}" y1="${refY}" y2="${refY}" stroke="#e49a3b" stroke-width="1.4" stroke-dasharray="5 4"/>`;
    }
    const step = Math.max(1, Math.ceil(rows.length / 8));
    const indices = [];
    if (options.overview) {
        const count = Math.min(rows.length, 7);
        for (let i = 0; i < count; i++) {
            indices.push(count === 1 ? 0 : Math.round(i * (rows.length - 1) / (count - 1)));
        }
    }
    else {
        for (let i = 0; i < rows.length; i += step)
            indices.push(i);
    }
    for (const i of indices) {
        const anchor = options.overview && rows.length > 1
            ? (i === 0 ? 'start' : i === rows.length - 1 ? 'end' : 'middle')
            : 'middle';
        const label = options.overview
            ? overviewAxisDate(rows[i].Date)
            : (rows[i].Date.length === 10 ? rows[i].Date.slice(5) : rows[i].Date);
        svg += `<text x="${x(i)}" y="${h - 12}" text-anchor="${anchor}">${esc(label)}</text>`;
    }
    keys.forEach(
        (k, j) => {
            const groups = [];
            let g = [];
            rows.forEach(
                (r, i) => {
                    if (Number.isFinite(r[k])) {
                        g.push([x(i), y(r[k])]);
                    }
                    else if (g.length) {
                        groups.push(g);
                        g = [];
                    }
                }
            );
            if (g.length)
                groups.push(g);
            for (const segment of groups) {
                const pts = segment.map(a => a.join(',')).join(' ');
                if (area && j === 0) {
                    svg += `<polygon points="${segment[0][0]},${y(0)} ${pts} ${segment.at(-1)[0]},${y(0)}" fill="${cs[j]}" opacity=".075"/>`;
                }
                svg += `<polyline points="${pts}" fill="none" stroke="${cs[j]}" stroke-width="2.3" stroke-linejoin="round" ${j === 1 && keys[1] === 'Dự báo' ? 'stroke-dasharray="6 3"' : ''}/>`;
                if (rows.length <= 24) {
                    for (const [cx, cy] of segment) {
                        svg += `<circle cx="${cx}" cy="${cy}" r="3" fill="${cs[j]}"/>`;
                    }
                }
            }
        }
    );
    if (options.overview) {
        const hit = rows.map(
            (row, i) => {
                const left = i === 0 ? p.l : (x(i - 1) + x(i)) / 2;
                const right = i === rows.length - 1 ? w - p.r : (x(i) + x(i + 1)) / 2;
                const label = overviewAxisDate(row.Date);
                const revenue = fmt(row.Revenue, 2);
                const cogs = fmt(row.COGS, 2);
                return `<rect class="point overview-point" x="${left}" y="${p.t}"
                width="${right - left}" height="${h - p.t - p.b}" fill="transparent"
                data-date="${esc(label)}" data-revenue="${esc(revenue)}" data-cogs="${esc(cogs)}"
                data-x="${x(i)}"></rect>`;
            }
        ).join(
            ''
        );
        svg += `<line class="overview-crosshair" x1="0" x2="0" y1="${p.t}" y2="${h - p.b}" visibility="hidden"/>`;
        return `<div class="chart overview-revenue-plot">
            <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Biểu đồ Doanh thu và COGS">${svg}${hit}</svg>
            <div class="overview-hover-value" hidden></div>
        </div>`;
    }
    const hit = rows.map(
        (row, i) => {
            const left = i === 0 ? p.l : (x(i - 1) + x(i)) / 2;
            const right = i === rows.length - 1 ? w - p.r : (x(i) + x(i + 1)) / 2;
            const label = chartDateLabel(row.Date);
            const pairs = keys
                .filter(key => Number.isFinite(row[key]))
                .map(
                    key => `${key}: ${fmt(row[key], 2)}`
                );
            return `<rect class="point hover-point chart-point" x="${left}" y="${p.t}"
            width="${right - left}" height="${h - p.t - p.b}" fill="transparent"
            data-readout="${esc(hoverReadout(label, pairs))}" data-x="${x(i)}"></rect>`;
        }
    ).join(
        ''
    );
    svg += `<line class="chart-crosshair" x1="0" x2="0" y1="${p.t}" y2="${h - p.b}" visibility="hidden"/>`;
    return `<div class="chart hover-host interactive-plot">
        <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Biểu đồ chuỗi thời gian">${svg}${hit}</svg>
        <div class="chart-hover-value" hidden></div>
    </div>`;
}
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

function donut(items, totalText) {
    const sum = items.reduce((s, x) => s + x.n, 0);
    const size = 220;
    const cx = 110;
    const cy = 110;
    const r = 70;
    const stroke = 32;
    const circumference = 2 * Math.PI * r;
    let acc = 0;
    const rings = items.map(
        (x, i) => {
            const part = sum ? x.n / sum : 0;
            const dash = `${part * circumference} ${circumference}`;
            const dashOffset = -acc * circumference;
            acc += part;
            const readout = hoverReadout(
                x.name,
                [
                    `Số lượng: ${fmt(x.n)}`,
                    `Tỷ trọng: ${pct(sum ? x.n / sum : 0)}`
                ]
            );
            return `<circle class="donut-segment hover-point donut-point" cx="${cx}" cy="${cy}" r="${r}"
            fill="none" stroke="${(x.color || colors[i % colors.length])}" stroke-width="${stroke}"
            stroke-linecap="butt" stroke-dasharray="${dash}" stroke-dashoffset="${dashOffset}"
            transform="rotate(-90 ${cx} ${cy})" data-readout="${esc(readout)}"></circle>`;
        }
    ).join(
        ''
    );
    const rows = items.map(
        (x, i) => {
            const readout = hoverReadout(
                x.name,
                [
                    `Số lượng: ${fmt(x.n)}`,
                    `Tỷ trọng: ${pct(sum ? x.n / sum : 0)}`
                ]
            );
            return `<div class="donut-item hover-point donut-point" data-readout="${esc(readout)}">
            <div class="list-row"><span><i class="dot" style="background:${(x.color || colors[i % colors.length])}"></i>${esc(x.name)}</span><b>${pct(sum ? x.n / sum : 0)}</b></div>
            <div class="bar-track"><div class="bar-fill" style="background:${(x.color || colors[i % colors.length])};width:${sum ? 100 * x.n / sum : 0}%"></div></div>
        </div>`;
        }
    ).join(
        ''
    );
    return `<div class="donut-block hover-host">
        <div class="donut-row">
            <div class="chart donut-chart">
                <svg viewBox="0 0 ${size} ${size}" role="img" aria-label="Biểu đồ tròn tỷ trọng phân khúc khách hàng">
                    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e9edf6" stroke-width="${stroke}"></circle>
                    ${rings}
                    <circle cx="${cx}" cy="${cy}" r="48" fill="white"></circle>
                    <text x="${cx}" y="108" text-anchor="middle" class="donut-value">${esc(totalText)}</text>
                    <text x="${cx}" y="128" text-anchor="middle" class="donut-caption">Tổng số</text>
                </svg>
            </div>
            <div>${rows}</div>
        </div>
        <div class="chart-hover-value" hidden></div>
    </div>`;
}
// readout = false: thanh đã có đầy đủ nhãn và giá trị, không cần dòng lặp.

function bars(items, { readout = true } = {}) {
    const max = Math.max(1, ...items.map(item => item.n));
    const rows = items.map(
        (item, index) => {
            const name = item.name || item.label;
            const value = item.text ?? fmt(item.n);
            const color = item.color || colors[index % colors.length];
            const width = Math.max(0, 100 * item.n / max);
            const hoverData = readout
                ? `class="bar-item hover-point bar-hover-point" data-readout="${esc(hoverReadout(name, [value]))}"`
                : 'class="bar-item bar-highlight"';
            return `<div ${hoverData}>
            <div class="list-row"><span>${esc(name)}</span><b>${esc(value)}</b></div>
            <div class="bar-track">
                <div class="bar-fill" style="width:${width}%;background:${color}"></div>
            </div>
        </div>`;
        }
    ).join(
        ''
    );
    const detail = readout ? '<div class="chart-hover-value" hidden></div>' : '';
    return `<div class="bar-hover-group${readout ? ' hover-host' : ''}">${rows}${detail}</div>`;
}

function pcaChart(c = D.cluster) {
    const pts = c.pca;
    const w = 900;
    const h = 360;
    const px = 60;
    const py = 24;
    const xs = [...pts.map(p => p[0]), ...c.segments.map(s => s.center[0])];
    const ys = [...pts.map(p => p[1]), ...c.segments.map(s => s.center[1])];
    let xmin = Math.min(...xs);
    let xmax = Math.max(...xs);
    let ymin = Math.min(...ys);
    let ymax = Math.max(...ys);
    // Tổ hợp có một khách hoặc tọa độ trùng nhau vẫn vẽ được.
    if (xmin === xmax) { xmin -= 0.5; xmax += 0.5; }
    if (ymin === ymax) { ymin -= 0.5; ymax += 0.5; }
    const x = v => px + (v - xmin) / (xmax - xmin) * (w - px - 25);
    const y = v => py + (ymax - v) / (ymax - ymin) * (h - py - 45);
    let svg = '';
    for (let i = 0; i <= 5; i++) {
        const xx = px + i * (w - px - 25) / 5;
        const yy = py + i * (h - py - 45) / 5;
        svg += `<line class="axis" x1="${xx}" x2="${xx}" y1="${py}" y2="${h - 45}"/>`;
        svg += `<line class="axis" x1="${px}" x2="${w - 25}" y1="${yy}" y2="${yy}"/>`;
        svg += `<text x="${xx}" y="${h - 25}" text-anchor="middle">${fmt(xmin + i * (xmax - xmin) / 5, 1)}</text>`;
        svg += `<text x="${px - 8}" y="${yy + 4}" text-anchor="end">${fmt(ymax - i * (ymax - ymin) / 5, 1)}</text>`;
    }
    svg += pts.map(
        p => {
            const readout = hoverReadout(
                `Khách mẫu | ${c.segments.find(s => s.cluster === p[2])?.name || `Cụm ${p[2]}`}`,
                [
                    `PC1: ${fmt(p[0], 2)}`,
                    `PC2: ${fmt(p[1], 2)}`
                ]
            );
            return `<circle class="hover-point pca-point" cx="${x(p[0]).toFixed(1)}" cy="${y(p[1]).toFixed(1)}" r="2.4"
            fill="${colors[p[2] % colors.length]}" opacity=".42" data-readout="${esc(readout)}"></circle>`;
        }
    ).join(
        ''
    );
    c.segments.forEach(
        s => {
            const readout = hoverReadout(
                s.name,
                [
                    `Số khách: ${fmt(s.n)}`,
                    `Tỷ trọng: ${pct(s.n / c.n)}`,
                    `Net: ${money(s.net)}`
                ]
            );
            svg += `<circle class="hover-point pca-point" cx="${x(s.center[0])}" cy="${y(s.center[1])}" r="7"
            fill="${colors[s.cluster % colors.length]}" stroke="white" stroke-width="2"
            data-readout="${esc(readout)}"></circle>`;
        }
    );
    return `<div class="chart hover-host">
        <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="PCA phân cụm khách hàng">
            ${svg}
            <text x="${w / 2}" y="${h - 5}" text-anchor="middle">PC1 (${pct(c.variance[0])} phương sai)</text>
            <text x="15" y="${h / 2}" transform="rotate(-90 15 ${h / 2})" text-anchor="middle">PC2 (${pct(c.variance[1])})</text>
        </svg>
        <div class="chart-hover-value" hidden></div>
    </div>`;
}

function histChart(values, c = D.cluster) {
    const histogram = bars(
        values.map(x => ({
            ...x,
            text: `${fmt(x.n)} (${pct(x.n / c.n)})`
        })),
        { readout: false }
    );
    return histogram + `<div class="chart-footer"><span>Trung vị: ${fmt(c.median[state.hist], 1)}</span><span>Toàn bộ ${fmt(c.n)} khách</span></div>`;
}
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
// Thanh ngang/lollipop: độ dài tỷ lệ trực tiếp với số liệu, gốc luôn bằng 0.

function vizRank(items, { lollipop = false, format = vizCount, axis = vizShort, highlight = false, caption = 'Giá trị' } = {}) {
    const rows = vizValid(items);
    if (!rows.length)
        return vizEmpty();
    const w = 650, left = 190, right = 118, plot = w - left - right, top = 12, rh = 32, bottom = top + rh * rows.length, h = bottom + 31;
    const scale = vizScale(Math.max(...rows.map(r => r.n))), x = n => left + plot * n / scale.max;
    let svg = '';
    for (let j = 0; j <= Math.round(scale.max / scale.step); j++) {
        const n = j * scale.step, xx = x(n);
        svg += `<line class="axis" x1="${xx}" x2="${xx}" y1="${top}" y2="${bottom}"/><text x="${xx}" y="${bottom + 18}" text-anchor="middle">${esc(axis(n))}</text>`;
    }
    rows.forEach(
        (r, i) => {
            const y = top + rh * (i + .5), color = highlight && i > 0 ? '#91a3df' : vizBlue, end = x(r.n);
            const mark = lollipop ? `<line x1="${left}" x2="${end}" y1="${y}" y2="${y}" stroke="${color}" stroke-width="2.5"/><circle cx="${end}" cy="${y}" r="4.5" fill="${color}"/>` : `<rect x="${left}" y="${y - 8}" width="${end - left}" height="16" rx="3" fill="${color}"/>`;
            svg += vizPoint(
                `<rect x="0" y="${y - rh / 2}" width="${w}" height="${rh}" fill="transparent"/><text class="viz-label" x="0" y="${y + 4}">${esc(r.name)}</text>${mark}<text class="viz-value" x="${w - 2}" y="${y + 4}" text-anchor="end">${esc(format(r.n))}</text>`,
                `${r.name} | ${caption}: ${format(r.n)}`
            );
        }
    );
    return vizSVG(w, h, svg, caption);
}
// Cột đứng, cột nhóm, và Pareto. Các nhóm rời nhau dùng cột; các khoảng mở
// hoặc không đều vẫn là nhóm phân loại, không giả định mật độ histogram.

function vizColumns(items, { format = vizCount, axis = vizShort, caption = 'Giá trị', reference = null, referenceLabel = 'AOV toàn kỳ', percent = false, cumulative = null, oneColor = false, joined = false } = {}) {
    const rows = vizValid(items);
    if (!rows.length)
        return vizEmpty();
    const w = Math.max(620, rows.length * 38 + 112), h = 280, p = { l: 57, r: cumulative ? 52 : 18, t: 30, b: 55 };
    const bw = w - p.l - p.r, bh = h - p.t - p.b, base = h - p.b;
    const peak = Math.max(...rows.map(r => r.n), Number.isFinite(reference) ? reference : 0);
    const scale = vizScale(peak * 1.1), max = percent ? 100 : scale.max, step = percent ? 25 : scale.step, y = n => base - bh * n / max;
    const slot = bw / rows.length, width = Math.min(72, slot * (joined ? 0.96 : reference !== null ? 0.34 : 0.64));
    let svg = '';
    for (let i = 0; i <= Math.round(max / step); i++) {
        const val = i * step, yy = y(val);
        svg += `<line class="axis" x1="${p.l}" x2="${w - p.r}" y1="${yy}" y2="${yy}"/><text x="${p.l - 7}" y="${yy + 4}" text-anchor="end">${esc(axis(val))}</text>`;
    }
    if (cumulative)
        for (let i = 0; i <= 4; i++)
            svg += `<text x="${w - p.r + 7}" y="${base - bh * i / 4 + 4}">${i * 25}%</text>`;
    rows.forEach(
        (r, i) => {
            const x = p.l + slot * (i + .5), grouped = Number.isFinite(reference), xx = x - (grouped ? width : width / 2), yy = y(r.n), color = oneColor ? vizBlue : vizPalette[i % vizPalette.length];
            const short = String(r.name).replaceAll('_', ' '), words = short.split(' ');
            let lines = [short];
            if (short.length > 11 && words.length > 1) {
                const mid = Math.ceil(words.length / 2);
                lines = [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
            }
            let body = `<rect x="${p.l + slot * i}" y="${p.t}" width="${slot}" height="${bh}" fill="transparent"/><rect x="${xx}" y="${yy}" width="${width}" height="${Math.max(0, base - yy)}" rx="${joined ? 0 : 3}" fill="${color}"/><text class="viz-value" x="${xx + width / 2}" y="${yy - 7}" text-anchor="middle">${esc(format(r.n))}</text>`;
            if (grouped) {
                const yr = y(reference);
                body += `<rect x="${x + 2}" y="${yr}" width="${width}" height="${base - yr}" rx="3" fill="#b3a6e8"/><text class="viz-value" x="${x + 2 + width / 2}" y="${yr - 7}" text-anchor="middle">${esc(format(reference))}</text>`;
            }
            body += `<text x="${x}" y="${base + 17}" text-anchor="middle">${lines.map((s, j) => `<tspan x="${x}" dy="${j ? 13 : 0}">${esc(s)}</tspan>`).join('')}</text>`;
            svg += vizPoint(
                body,
                `${r.name} | ${caption}: ${format(r.n)}${grouped ? ' | ' + referenceLabel + ': ' + format(reference) : ''}${cumulative ? ' | Lũy kế: ' + fmt(cumulative[i], 2) + '%' : ''}`
            );
        }
    );
    if (cumulative) {
        const pts = cumulative.map((v, i) => [p.l + slot * (i + .5), base - bh * v / 100]);
        svg += `<polyline points="${pts.map(p => p.join(',')).join(' ')}" stroke="#059669" stroke-width="2.4" fill="none" pointer-events="none"/>` + pts.map(
            ([x, y], i) => `<circle cx="${x}" cy="${y}" r="4" stroke="#059669" stroke-width="2" fill="white" pointer-events="none"/><text class="viz-cumulative" x="${x}" y="${y - 9}" text-anchor="middle" pointer-events="none">${fmt(cumulative[i], 1)}%</text>`
        ).join(
            ''
        );
    }
    return vizSVG(w, h, svg, caption) + (cumulative ? legend([caption, 'Tỷ trọng lũy kế'], [vizBlue, '#059669']) : Number.isFinite(reference) ? legend([caption, referenceLabel], [vizBlue, '#b3a6e8']) : '');
}
// Thanh 100%: chỉ dùng các nhóm không giao nhau, có mẫu số rõ ràng.

function vizStack(items, { format = vizCount, caption = 'Tỷ trọng' } = {}) {
    const rows = vizValid(items), total = rows.reduce((s, r) => s + r.n, 0);
    if (!total)
        return vizEmpty();
    const w = 620, h = 105, x0 = 12, bw = w - 24;
    let x = x0, svg = '';
    rows.forEach(
        (r, i) => {
            const share = r.n / total, ww = bw * share, color = vizPalette[i % vizPalette.length];
            svg += vizPoint(
                `<rect x="${x}" y="17" width="${ww}" height="42" fill="${color}"/>${ww > 48 ? `<text x="${x + ww / 2}" y="43" class="viz-inverse" text-anchor="middle">${pct(share)}</text>` : ''}`,
                `${r.name} | ${format(r.n)} | ${pct(share)}`
            );
            x += ww;
        }
    );
    for (let i = 0; i <= 4; i++)
        svg += `<text x="${x0 + bw * i / 4}" y="80" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${i * 25}%</text>`;
    return vizSVG(w, h, svg, caption) + `<div class="viz-key">${rows.map(
        (r, i) => `<span><i class="dot" style="background:${vizPalette[i % vizPalette.length]}"></i>${esc(r.name)} <b>${pct(r.n / total)}</b></span>`
    ).join(
        ''
    )}</div>`;
}
// Treemap: chia hình chữ nhật theo trọng số thật. Không thêm nhóm "Khác" giả.

function vizTreemap(items, caption = 'Số lượng') {
    const rows = vizTop(items).filter(r => r.n > 0), total = rows.reduce((s, r) => s + r.n, 0);
    if (!total)
        return vizEmpty();
    const w = 620, h = 245, tiles = [];
    rows.forEach((r, i) => r.color = vizPalette[i % vizPalette.length]);
    function split(a, x, y, ww, hh) {
        if (a.length === 1) {
            tiles.push({ ...a[0], x, y, w: ww, h: hh });
            return;
        }
        const sum = a.reduce((s, r) => s + r.n, 0);
        let k = 1, part = a[0].n;
        while (k < a.length - 1 && Math.abs(sum / 2 - (part + a[k].n)) < Math.abs(sum / 2 - part)) {
            part += a[k++].n;
        }
        const q = part / sum;
        if (ww >= hh) {
            split(a.slice(0, k), x, y, ww * q, hh);
            split(a.slice(k), x + ww * q, y, ww * (1 - q), hh);
        }
        else {
            split(a.slice(0, k), x, y, ww, hh * q);
            split(a.slice(k), x, y + hh * q, ww, hh * (1 - q));
        }
    }
    split(rows, 0, 0, w, h);
    const svg = tiles.map(
        r => {
            const text = r.w > 100 && r.h > 47 ? `<text x="${r.x + 10}" y="${r.y + 20}" class="viz-inverse">${esc(r.name)}</text><text x="${r.x + 10}" y="${r.y + 39}" class="viz-inverse">${pct(r.n / total)}</text>` : '';
            return vizPoint(
                `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${r.color}" stroke="white" stroke-width="2"/>${text}`,
                `${r.name} | ${caption}: ${fmt(r.n)} | ${pct(r.n / total)}`
            );
        }
    ).join(
        ''
    );
    return vizSVG(w, h, svg, caption) + `<div class="viz-key">${rows.map(
        r => `<span><i class="dot" style="background:${r.color}"></i>${esc(r.name)} <b>${fmt(r.n)} (${pct(r.n / total)})</b></span>`
    ).join(
        ''
    )}</div>`;
}
// Histogram phần dư: các khoảng có cùng độ rộng, trục số liên tục, vạch 0.

function vizResidual(values) {
    const a = values.filter(Number.isFinite);
    if (!a.length)
        return vizEmpty();
    const w = 620, h = 270, p = { l: 43, r: 15, t: 16, b: 48 }, base = h - p.b, bh = base - p.t;
    const peak = Math.max(...a.map(Math.abs), 1), step = vizScale(peak / 3).step, bound = Math.ceil(peak / step) * step, k = Math.round(2 * bound / step), bins = Array(k).fill(0);
    a.forEach(v => bins[Math.min(k - 1, Math.max(0, Math.floor((v + bound) / step)))]++);
    const scale = vizScale(Math.max(...bins) * 1.1), x = v => p.l + (v + bound) / (2 * bound) * (w - p.l - p.r), y = v => base - bh * v / scale.max;
    let svg = '';
    for (let i = 0; i <= Math.round(scale.max / scale.step); i++) {
        const n = i * scale.step, yy = y(n);
        svg += `<line class="axis" x1="${p.l}" x2="${w - p.r}" y1="${yy}" y2="${yy}"/><text x="${p.l - 6}" y="${yy + 4}" text-anchor="end">${fmt(n)}</text>`;
    }
    bins.forEach(
        (n, i) => {
            const lo = -bound + i * step, hi = lo + step;
            svg += vizPoint(
                `<rect x="${x(lo)}" y="${y(n)}" width="${Math.max(0, x(hi) - x(lo) - 1)}" height="${base - y(n)}" fill="#7184db"/>`,
                `${fmt(lo, 2)} đến ${fmt(hi, 2)}${i === k - 1 ? ' (gồm cận trên)' : ''} | ${n} ngày`
            );
        }
    );
    for (let i = 0; i <= 4; i++) {
        const v = -bound + 2 * bound * i / 4;
        svg += `<text x="${x(v)}" y="${base + 16}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${esc(vizShort(v))}</text>`;
    }
    svg += `<line x1="${x(0)}" x2="${x(0)}" y1="${p.t}" y2="${base}" stroke="#34415c" stroke-width="1.4" stroke-dasharray="4 3"/><text x="${w / 2}" y="${h - 8}" text-anchor="middle">Phần dư (thực tế − dự báo)</text>`;
    const mean = a.reduce((s, v) => s + v, 0) / a.length;
    return vizSVG(w, h, svg, 'Phân bố phần dư theo số ngày') + `<div class="viz-key"><span>Phần dư TB <b>${money(mean)}</b></span><span>Số ngày <b>${fmt(a.length)}</b></span></div>`;
}
