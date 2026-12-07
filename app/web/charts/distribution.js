'use strict';

// Thanh 100%: chỉ dùng các nhóm không giao nhau, có mẫu số rõ ràng.
function vizStack(items, { format = vizCount, caption = 'Tỷ trọng' } = {}) {
    const rows = vizValid(items), total = rows.reduce((s, r) => s + r.n, 0);
    if (!total)
        return vizEmpty();
    const w = 620, h = 105, x0 = 12, bw = w - 24;
    let x = x0, svg = '';
    rows.forEach((r, i) => {
        const share = r.n / total, ww = bw * share, color = vizPalette[i % vizPalette.length];
        svg += vizPoint(
            `<rect x="${x}" y="17" width="${ww}" height="42" fill="${color}"/>${ww > 48 ? `<text x="${x + ww / 2}" y="43" class="viz-inverse" text-anchor="middle">${pct(share)}</text>` : ''}`,
            `${r.name} • ${format(r.n)} • ${pct(share)}`
        );
        x += ww;
    });
    for (let i = 0; i <= 4; i++)
        svg += `<text x="${x0 + bw * i / 4}" y="80" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${i * 25}%</text>`;
    return (
        vizSVG(w, h, svg, caption)
        + `<div class="viz-key">${rows.map((r, i) => `<span><i class="dot" style="background:${vizPalette[i % vizPalette.length]}"></i>${esc(r.name)} <b>${pct(r.n / total)}</b></span>`)
            .join('')}</div>`
    );
}
// Treemap: chia hình chữ nhật theo trọng số thật. Không thêm nhóm "Khác" giả.
function vizTreemap(items, caption = 'Số lượng') {
    const rows = vizTop(items).filter(r => r.n > 0),
        total = rows.reduce((s, r) => s + r.n, 0);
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
    const svg = tiles.map(r => {
        const text = r.w > 100 && r.h > 47
            ? `<text x="${r.x + 10}" y="${r.y + 20}" class="viz-inverse">${esc(r.name)}</text><text x="${r.x + 10}" y="${r.y + 39}" class="viz-inverse">${pct(r.n / total)}</text>`
            : '';
        return vizPoint(
                `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${r.color}" stroke="white" stroke-width="2"/>${text}`,
                `${r.name} • ${caption}: ${fmt(r.n)} • ${pct(r.n / total)}`
            );
    })
        .join('');
    return vizSVG(w, h, svg, caption) + `<div class="viz-key">${rows.map(r => `<span><i class="dot" style="background:${r.color}"></i>${esc(r.name)} <b>${fmt(r.n)} (${pct(r.n / total)})</b></span>`)
        .join('')}</div>`;
}
