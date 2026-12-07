'use strict';

// ============================================================
// TRANG MÔ HÌNH ML — Trực quan hóa kết quả thực nghiệm đã lưu.
// Không huấn luyện lại hoặc thay đổi chỉ số đánh giá.
// ============================================================

const mlBlue = '#465fd4';
const mlGreen = '#059669';
const mlLight = '#a9b9ed';
const mlMuted = '#64748b';

function models() {
    const taskTabs = tabs(
        'modelTask',
        [
            ['cluster', 'Phân cụm khách hàng'],
            ['forecast', 'Dự báo doanh thu']
        ],
        state.modelTask
    );

    // Đặt bộ lọc cạnh thanh tab, tránh thêm một hàng trống.
    const toolbar = `<div class="controls" style="margin-left:auto;justify-content:flex-end">
        ${mlModelControls()}
    </div>`;

    return head('Đánh giá mô hình', '', taskTabs + toolbar)
        + (state.modelTask === 'cluster'
            ? clusterModelResults()
            : forecastModelResults());
}

// Bộ lọc của mỗi tab sử dụng đúng trạng thái và sự kiện có sẵn.
function mlModelControls() {
    if (state.modelTask === 'cluster') {
        const isFull = state.modelClusterScope === 'full';
        const algorithm = state.modelClusterAlgorithm;
        return option('modelClusterScope', [
            ['full', 'K-Means toàn tập'],
            ['sample', 'Đối chứng trên mẫu']
        ], state.modelClusterScope)
            + (isFull ? '' : option('modelClusterAlgorithm', [
                ['all', 'Tất cả thuật toán'],
                ...['K-Means', 'Hierarchical', 'GMM', 'DBSCAN'].map(name => [name, name])
            ], algorithm));
    }

    const split = state.modelSplit;
    const target = state.modelTarget;
    const selected = state.modelFilter;
    const all = scores(split, target);
    return option('modelSplit', [
        ['validation', 'Validation'], ['test', 'Test']
    ], split)
        + option('modelTarget', [['Revenue', 'Revenue'], ['COGS', 'COGS']], target)
        + option('modelFilter', [
            ['all', 'Tất cả mô hình'],
            ...all.map(r => [r.method, mlMethodName(r.method)])
        ], selected);
}

// ============================================================
// 1. THÀNH PHẦN HIỂN THỊ DÙNG RIÊNG CHO TRANG ML
// ============================================================

// Dùng lại hệ thống hover và phóng to biểu đồ của Analytix.
function mlPlot(title, width, height, content) {
    return `<div class="chart hover-host">
        <svg viewBox="0 0 ${width} ${height}"
            role="group" aria-label="${esc(title)}">
            ${content}
        </svg>
        <div class="chart-hover-value" hidden></div>
    </div>`;
}

function mlPoint(readout, content) {
    return `<g class="hover-point column-point" tabindex="0"
        role="img" aria-label="${esc(readout)}"
        data-readout="${esc(readout)}">
        ${content}
    </g>`;
}

// Định dạng cố định cho các chỉ số đánh giá.
function mlDecimal(value, digits = 4) {
    return Number.isFinite(value)
        ? value.toLocaleString('vi-VN', {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
        })
        : '—';
}

// Tạo trục có gốc 0; không bỏ mất điểm âm khi R² hoặc Silhouette âm.
function mlScale(values, fixed = null) {
    const finite = values.filter(Number.isFinite);
    const min = Math.min(0, ...finite);
    const max = Math.max(0, ...finite);

    if (fixed) {
        return { low: fixed[0], high: fixed[1], ticks: fixed[2] };
    }

    const raw = (max - min || 1) / 4;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = ([1, 2, 2.5, 5, 10].find(v => v * power >= raw) || 10) * power;
    const low = Math.floor(min / step) * step;
    const high = Math.ceil(max / step) * step || step;
    const ticks = Array.from(
        { length: Math.round((high - low) / step) + 1 },
        (_, i) => Number((low + i * step).toPrecision(12))
    );

    return { low, high, ticks };
}

function mlEmpty() {
    return '<div class="empty">Không có dữ liệu phù hợp.</div>';
}

// Bảng vẫn xuất CSV được ngay cả khi đang thu gọn.
function mlResultTable(subtitle, content) {
    return `<section class="card">
        <div class="card-head">
            <div>
                <h2>Kết quả thực nghiệm</h2>
                <p class="subtitle">${esc(subtitle)}</p>
            </div>
            <button type="button" class="outline" data-action="export">
                ${icon('file_download')} Xuất CSV
            </button>
        </div>
        <details style="margin-top:14px">
            <summary style="cursor:pointer;color:var(--primary);font-weight:500;padding:8px 0">
                Xem bảng chi tiết
            </summary>
            ${content}
        </details>
    </section>`;
}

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

// ============================================================
// 4. DỰ BÁO — SO SÁNH MAE, RMSE VÀ R²
// ============================================================

function mlMethodName(method) {
    if (method === D.forecast.best) return 'Hybrid Ensemble';
    if (method === D.forecast.validationBest) return 'Mùa vụ + hiệu ứng thứ';
    if (method === 'Mùa vụ, mức gốc cố định') return 'Mùa vụ, mức gốc cố định';
    return method;
}

// Thanh ngang cho danh sách dài; hỗ trợ cả R² âm khi xem Validation.
function mlForecastBars(rows, field, title, horizontal = true) {
    const valid = rows.filter(r => Number.isFinite(r[field]));
    if (!valid.length) return mlEmpty();

    const isR2 = field === 'r2';
    const valueFormat = v => isR2 ? mlDecimal(v) : fmt(v, 0);
    const axisFormat = v => isR2 ? fmt(v, 2) : money(v);
    const scale = mlScale(valid.map(r => r[field]));
    const color = r => r.method === D.forecast.best ? mlGreen : mlBlue;
    let svg = '';

    if (horizontal) {
        const w = 920;
        const h = 55 + valid.length * 35;
        const p = { l: 260, r: 100, t: 12, b: 30 };
        const x = v => p.l + (v-scale.low)/(scale.high-scale.low)*(w-p.l-p.r);

        svg = scale.ticks.map(v => `
            <line class="axis" x1="${x(v)}" x2="${x(v)}" y1="${p.t}" y2="${h-p.b}"/>
            <text x="${x(v)}" y="${h-8}" text-anchor="middle">${esc(axisFormat(v))}</text>
        `).join('');
        svg += `<line x1="${x(0)}" x2="${x(0)}" y1="${p.t}" y2="${h-p.b}" stroke="#94a3b8"/>`;

        valid.forEach((r, i) => {
            const v = r[field];
            const cy = p.t + i * 35 + 17;
            const readout = `${r.method} | ${title}: ${valueFormat(v)}`;
            svg += mlPoint(readout, `
                <rect x="0" y="${cy-17}" width="${w}" height="35" fill="transparent"/>
                <text x="${p.l-12}" y="${cy+4}" text-anchor="end" style="fill:#26334c;font-size:12px">${esc(mlMethodName(r.method))}</text>
                <rect x="${Math.min(x(v), x(0))}" y="${cy-10}" width="${Math.abs(x(v)-x(0))}"
                    height="20" rx="3" fill="${color(r)}"/>
                <text x="${w-10}" y="${cy+4}" text-anchor="end" style="fill:#26334c;font-weight:600;font-size:12px">${esc(valueFormat(v))}</text>
            `);
        });

        return mlPlot(title, w, h, svg);
    }

    // Với 4 mô hình Test, cột dọc cho phép so sánh nhanh mà không chật nhãn.
    const w = 640;
    const h = 285;
    const p = { l: 70, r: 20, t: 25, b: 55 };
    const slot = (w-p.l-p.r)/valid.length;
    const y = v => h-p.b-(v-scale.low)/(scale.high-scale.low)*(h-p.t-p.b);

    svg = scale.ticks.map(v => `
        <line class="axis" x1="${p.l}" x2="${w-p.r}" y1="${y(v)}" y2="${y(v)}"/>
        <text x="${p.l-8}" y="${y(v)+4}" text-anchor="end">${esc(axisFormat(v))}</text>
    `).join('');
    svg += `<line x1="${p.l}" x2="${w-p.r}" y1="${y(0)}" y2="${y(0)}" stroke="#94a3b8"/>`;

    valid.forEach((r, i) => {
        const v = r[field];
        const cx = p.l+slot*(i+.5);
        const bw = Math.min(65, slot*.55);
        const name = mlMethodName(r.method);
        const words = name.split(' ');
        const mid = Math.ceil(words.length/2);
        const lines = words.length > 2 ? [words.slice(0,mid).join(' '), words.slice(mid).join(' ')] : [name];
        const top = Math.min(y(v),y(0));
        svg += mlPoint(`${r.method} | ${title}: ${valueFormat(v)}`, `
            <rect x="${cx-bw/2}" y="${top}" width="${bw}" height="${Math.abs(y(v)-y(0))}" rx="3" fill="${color(r)}"/>
            <text x="${cx}" y="${v>=0 ? y(v)-7 : y(v)+14}" text-anchor="middle" style="fill:#26334c;font-weight:600">${esc(valueFormat(v))}</text>
            <text x="${cx}" y="${h-p.b+17}" text-anchor="middle">${lines.map((l,j)=>`<tspan x="${cx}" ${j ? 'dy="14"' : ''}>${esc(l)}</tspan>`).join('')}</text>
        `);
    });

    return mlPlot(title, w, h, svg);
}

function forecastModelResults() {
    const split = state.modelSplit;
    const target = state.modelTarget;
    const all = scores(split, target);
    const selected = state.modelFilter;
    const list = all.filter(r => selected === 'all' || r.method === selected);
    const best = all[0];
    const chosen = all.find(r => r.method === D.forecast.best);
    const splitLabel = split === 'validation' ? 'Validation' : 'Test';
    exportRows = list;


    const summary = `<div class="grid three">
        ${metric('MÔ HÌNH ĐÃ CHỌN', mlMethodName(D.forecast.best), 'Mô hình bàn giao', 'verified')}
        ${metric('MAE ' + splitLabel.toUpperCase(), money(chosen?.mae), `${target} | Mô hình đã chọn`, 'science')}
        ${metric('R² ' + splitLabel.toUpperCase(), mlDecimal(chosen?.r2), `${target} | Mô hình đã chọn`, 'science')}
    </div>`;

    const scope = `${splitLabel} | ${target} | ${list.length} phương pháp`;
    const chosenLegend = legend(['Mô hình khác', 'Mô hình đã chọn'], [mlBlue, mlGreen]);

    const maeChart = card(
        'So sánh sai số MAE',
        `${scope} | Càng thấp càng tốt`,
        mlForecastBars(list, 'mae', 'MAE'),
        chosenLegend
    );

    // Danh sách Validation dài được đặt mỗi biểu đồ một hàng để nhãn không quá nhỏ.
    const longList = list.length > 5;
    const rmseChart = card('So sánh RMSE', 'Càng thấp càng tốt',
        mlForecastBars(list, 'rmse', 'RMSE', longList));
    const r2Chart = card('So sánh R²', 'Càng cao càng tốt',
        mlForecastBars(list, 'r2', 'R²', longList));
    const comparisons = longList ? rmseChart + r2Chart
        : `<div class="grid two">${rmseChart}${r2Chart}</div>`;

    const resultTable = table(
        ['MÔ HÌNH', 'MAE', 'RMSE', 'R²', 'CHI TIẾT'],
        list.map(r => [
            `<b>${esc(r.method)}</b>${r === best ? ' <span class="badge green">MAE thấp nhất</span>' : ''}`,
            fmt(r.mae, 2),
            fmt(r.rmse, 2),
            mlDecimal(r.r2),
            `<button type="button" class="outline small" data-model="${esc(r.method)}">Xem</button>`
        ])
    );

    // Giữ biểu đồ validation cũ, chỉ hiển thị khi đang xem tập Validation.
    const method = selected === 'all' ? scores('validation', target)[0]?.method : selected;
    const folds = D.forecast.folds.filter(r =>
        r.split === 'validation' && r.target === target && r.method === method
    ).sort((a, b) => a.fold - b.fold);

    const validationChart = split === 'validation' && folds.length ? card(
        'Sai số qua các lượt validation',
        `${mlMethodName(method)} | ${target}`,
        lineChart(folds.map(r => ({
            Date: `Fold ${r.fold}`, MAE: r.mae, RMSE: r.rmse
        })), ['MAE', 'RMSE'], 250),
        legend(['MAE', 'RMSE'])
    ) : '';

    return summary + maeChart + comparisons + validationChart
        + mlResultTable(scope, resultTable);
}

// Xem chi tiết một phương pháp trên các tập đánh giá đã lưu.
function details(method) {
    const rows = D.forecast.scores.filter(r => r.method === method);
    dialog(method, table(['TẬP', 'CHỈ TIÊU', 'MAE', 'RMSE', 'R²'], rows.map(r => [
        esc(r.split), esc(r.target), fmt(r.mae, 2), fmt(r.rmse, 2), mlDecimal(r.r2)
    ])));
}
