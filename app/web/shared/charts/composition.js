'use strict';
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

