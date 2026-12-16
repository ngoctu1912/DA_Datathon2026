'use strict';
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
