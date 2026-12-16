'use strict';
// ============================================================
// 2. PHÂN CỤM — K-MEANS TRÊN TOÀN TẬP
// ============================================================

// Đặt các biểu diễn TN1 và TN2 cùng trục K; giữ số liệu từng TN.
// Inertia chỉ có ý nghĩa Elbow trong cùng một biểu diễn đặc trưng.
function mlClusterByK(rows, field, title, line = false) {
    const groups = ['TN1', 'TN2'];
    const ks = [...new Set(rows.map(r => r.clusters))].sort((a, b) => a - b);
    const valid = rows.filter(r => Number.isFinite(r[field]));
    if (!ks.length || !valid.length) return mlEmpty();

    const w = line ? 1000 : 640;
    const h = line ? 300 : 285;
    const p = { l: 66, r: 24, t: 22, b: 42 };
    const scale = mlScale(valid.map(r => r[field]),
        field === 'silhouette' ? [0, 0.6, [0, 0.2, 0.4, 0.6]] : null);
    const slot = (w - p.l - p.r) / ks.length;
    const x = k => p.l + (ks.indexOf(k) + 0.5) * slot;
    const y = v => h - p.b - (v - scale.low) / (scale.high - scale.low) * (h - p.t - p.b);
    const axisFormat = v => line ? fmt(v) : fmt(v, 2);
    const valueFormat = v => line ? fmt(v, 2) : mlDecimal(v);

    let svg = scale.ticks.map(v => `
        <line class="axis" x1="${p.l}" x2="${w-p.r}" y1="${y(v)}" y2="${y(v)}"/>
        <text x="${p.l-9}" y="${y(v)+4}" text-anchor="end">${esc(axisFormat(v))}</text>
    `).join('');

    svg += ks.map(k => `<text x="${x(k)}" y="${h-20}" text-anchor="middle">${k}</text>`).join('');
    svg += `<text x="${(p.l+w-p.r)/2}" y="${h-3}" text-anchor="middle">Số cụm K</text>`;

    // Vẽ đường Elbow riêng cho từng biểu diễn, không nối hai TN với nhau.
    if (line) {
        for (const [i, name] of groups.entries()) {
            const series = valid.filter(r => r.representation === name)
                .sort((a, b) => a.clusters - b.clusters);
            const points = series.map(r => `${x(r.clusters)},${y(r[field])}`).join(' ');
            svg += `<polyline points="${points}" fill="none" stroke="${i ? mlMuted : mlBlue}"
                stroke-width="2.5" ${i ? 'stroke-dasharray="5 4"' : ''}/>`;
        }
    }

    // Vẽ điểm đã chọn sau cùng để không bị che khi TN1 và TN2 gần nhau.
    const ordered = [...valid].sort((a, b) =>
        Number(a.representation === 'TN1' && a.clusters === 3)
        - Number(b.representation === 'TN1' && b.clusters === 3)
    );

    for (const r of ordered) {
        const index = groups.indexOf(r.representation);
        const chosen = r.representation === 'TN1' && r.clusters === 3;
        const color = chosen ? mlGreen : index === 0 ? mlBlue : mlLight;
        const value = r[field];
        const readout = `${r.representation} | K = ${r.clusters} | ${title}: ${valueFormat(value)}${chosen ? ' | Đã chọn' : ''}`;

        if (line) {
            const cx = x(r.clusters);
            const cy = y(value);
            svg += mlPoint(readout, `
                <circle cx="${cx}" cy="${cy}" r="10" fill="transparent"/>
                <circle cx="${cx}" cy="${cy}" r="${chosen ? 6 : 4.5}"
                    fill="${chosen ? mlGreen : index === 0 ? mlBlue : mlMuted}"
                    stroke="white" stroke-width="1.5"/>
                ${chosen ? `<text x="${cx+12}" y="${cy-11}" style="fill:${mlGreen};font-weight:600">K = 3</text>` : ''}
            `);
        } else {
            const barWidth = Math.min(26, slot * 0.32);
            const cx = x(r.clusters) + (index === 0 ? -barWidth * .55 : barWidth * .55);
            const top = Math.min(y(value), y(0));
            svg += mlPoint(readout, `
                <rect x="${cx-barWidth/2}" y="${top}" width="${barWidth}"
                    height="${Math.abs(y(value)-y(0))}" rx="3" fill="${color}"/>
            `);
        }
    }

    return mlPlot(title, w, h, svg);
}

// ============================================================
// 3. PHÂN CỤM — CÁC THUẬT TOÁN ĐỐI CHỨNG TRÊN MẪU
// ============================================================

// Mỗi điểm là một cấu hình thực nghiệm; không xếp hạng theo một chỉ số.
// Điểm rỗng: cấu hình không đạt điều kiện sàng lọc của notebook.
function mlClusterScatter(rows) {
    const valid = rows.filter(r => Number.isFinite(r.silhouette) && Number.isFinite(r.davies_bouldin));
    if (!valid.length) return mlEmpty();

    const algorithms = ['K-Means', 'Hierarchical', 'GMM', 'DBSCAN'];
    const palette = [mlBlue, mlGreen, '#d9912d', '#a78bfa'];
    const w = 900;
    const h = 340;
    const p = { l: 67, r: 25, t: 22, b: 48 };
    const sx = mlScale(valid.map(r => r.davies_bouldin));
    const sy = mlScale(valid.map(r => r.silhouette), [-1, 1, [-1, -.5, 0, .5, 1]]);
    const x = v => p.l + (v-sx.low)/(sx.high-sx.low)*(w-p.l-p.r);
    const y = v => h-p.b-(v-sy.low)/(sy.high-sy.low)*(h-p.b-p.t);

    let svg = sy.ticks.map(v => `
        <line class="axis" x1="${p.l}" x2="${w-p.r}" y1="${y(v)}" y2="${y(v)}"/>
        <text x="${p.l-9}" y="${y(v)+4}" text-anchor="end">${fmt(v, 2)}</text>
    `).join('');
    svg += sx.ticks.map(v => `
        <line class="axis" x1="${x(v)}" x2="${x(v)}" y1="${p.t}" y2="${h-p.b}"/>
        <text x="${x(v)}" y="${h-25}" text-anchor="middle">${fmt(v, 2)}</text>
    `).join('');
    svg += `<text x="${(p.l+w-p.r)/2}" y="${h-5}" text-anchor="middle">Davies–Bouldin ↓</text>
        <text transform="translate(15 ${(p.t+h-p.b)/2}) rotate(-90)" text-anchor="middle">Silhouette ↑</text>`;

    for (const r of valid) {
        const color = palette[algorithms.indexOf(r.algorithm)] || mlMuted;
        const readout = `${r.algorithm} | ${clusterParameterLabel(r)} | Silhouette: ${mlDecimal(r.silhouette)} | Davies–Bouldin: ${mlDecimal(r.davies_bouldin)} | ${r.eligible ? 'Đạt' : 'Không đạt sàng lọc'}`;
        svg += mlPoint(readout, `
            <circle cx="${x(r.davies_bouldin)}" cy="${y(r.silhouette)}" r="6"
                fill="${r.eligible ? color : 'white'}" stroke="${color}" stroke-width="2"/>
        `);
    }

    const shown = algorithms.filter(name => rows.some(r => r.algorithm === name));
    return legend(shown, shown.map(name => palette[algorithms.indexOf(name)]))
        + mlPlot('Silhouette và Davies–Bouldin', w, h, svg);
}

function clusterModelResults() {
    const experiments = D.clusterExperiments;
    if (!experiments) {
        exportRows = [];
        return card('Đánh giá phân cụm', '', mlEmpty());
    }

    const isFull = state.modelClusterScope === 'full';
    const algorithm = state.modelClusterAlgorithm;
    const source = isFull ? experiments.full : experiments.sample;
    const rows = isFull || algorithm === 'all'
        ? source
        : source.filter(r => r.algorithm === algorithm);
    exportRows = rows;


    const chosen = experiments.full.find(r => r.representation === 'TN1' && r.clusters === 3);
    const summary = `<div class="grid three">
        ${metric('MÔ HÌNH ĐÃ CHỌN', 'K-Means | K = 3', 'TN1 | ' + fmt(D.cluster.n) + ' khách', 'verified')}
        ${metric('SILHOUETTE', mlDecimal(chosen?.silhouette), 'Mẫu 5.000 khách | Càng cao càng tốt', 'science')}
        ${metric('DAVIES–BOULDIN', mlDecimal(chosen?.davies_bouldin), 'Toàn tập | Càng thấp càng tốt', 'science')}
    </div>`;

    // KPI mô hình đã chọn giữ nguyên khi đổi phạm vi so sánh.
    const scope = isFull
        ? `${rows.length} cấu hình | ${fmt(D.cluster.n)} khách | Silhouette trên mẫu 5.000`
        : `${rows.length} cấu hình | Mẫu 5.000 khách | TN1`;

    let charts;
    let resultTable;

    if (isFull) {
        charts = card(
            'Phương pháp Elbow',
            'So sánh Inertia theo K trong từng biểu diễn TN1 và TN2',
            mlClusterByK(rows, 'inertia', 'Inertia', true),
            legend(['TN1', 'TN2', 'Đã chọn'], [mlBlue, mlMuted, mlGreen])
        ) + `<div class="grid two">
            ${card('Silhouette Score', 'Càng cao càng tốt',
                mlClusterByK(rows, 'silhouette', 'Silhouette'),
                legend(['TN1', 'TN2', 'Đã chọn'], [mlBlue, mlLight, mlGreen]))}
            ${card('Davies–Bouldin Index', 'Càng thấp càng tốt',
                mlClusterByK(rows, 'davies_bouldin', 'Davies–Bouldin'),
                legend(['TN1', 'TN2', 'Đã chọn'], [mlBlue, mlLight, mlGreen]))}
        </div>`;

        resultTable = table(
            ['THÍ NGHIỆM', 'SỐ CỤM', 'SILHOUETTE', 'DAVIES–BOULDIN', 'INERTIA', 'CỤM NHỎ NHẤT'],
            rows.map(r => [
                `K-Means | ${esc(r.representation)}${r === chosen ? ' <span class="badge green">Đã chọn</span>' : ''}`,
                fmt(r.clusters),
                mlDecimal(r.silhouette),
                mlDecimal(r.davies_bouldin),
                fmt(r.inertia, 2),
                pct(r.min_cluster_share)
            ])
        );
    } else {
        const missing = rows.filter(r => !Number.isFinite(r.silhouette) || !Number.isFinite(r.davies_bouldin)).length;
        charts = card(
            'So sánh chất lượng phân cụm',
            `Điểm đặc: đạt sàng lọc | Điểm rỗng: không đạt${missing ? ` | ${missing} cấu hình thiếu chỉ số (xem bảng)` : ''}`,
            mlClusterScatter(rows)
        );

        resultTable = table(
            ['THUẬT TOÁN', 'CẤU HÌNH', 'SỐ CỤM', 'SILHOUETTE', 'DAVIES–BOULDIN', 'CỤM NHỎ NHẤT', 'NHIỄU', 'SÀNG LỌC'],
            rows.map(r => [
                esc(r.algorithm),
                esc(clusterParameterLabel(r)),
                fmt(r.clusters),
                mlDecimal(r.silhouette),
                mlDecimal(r.davies_bouldin),
                fmt(r.min_cluster_share_all * 100, 2) + '%',
                fmt(r.noise_share * 100, 2) + '%',
                r.eligible ? 'Đạt' : 'Không đạt'
            ])
        );
    }

    return summary + charts + mlResultTable(scope, resultTable);
}

function clusterParameterLabel(row) {
    if (row.algorithm !== 'DBSCAN') return `k = ${row.clusters}`;
    const eps = row.params.match(/"eps"\s*:\s*([\d.]+)/);
    const min = row.params.match(/"min_samples"\s*:\s*(\d+)/);
    return eps && min ? `eps = ${fmt(Number(eps[1]), 4)} | min = ${min[1]}` : row.params;
}

