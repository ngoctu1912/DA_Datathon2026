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
