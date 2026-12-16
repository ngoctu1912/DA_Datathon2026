'use strict';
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
