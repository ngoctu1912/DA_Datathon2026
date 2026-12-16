'use strict';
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
