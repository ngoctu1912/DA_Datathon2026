'use strict';

// Doanh thu bình quân mỗi ngày trong từng tháng, tránh so tháng thiếu ngày
// với tổng của tháng đầy đủ. Ô trống nghĩa là nằm ngoài khoảng đang chọn.
function bSeasonHeatmap(series) {
    const groups = bGroups(series.map(r => ({ ...r, month: r.Date.slice(0, 7), days: 1 })), 'month', ['Revenue', 'days']);
    const cells = new Map(groups.map(r => [r.name, r.Revenue / r.days]));
    const years = [...new Set(groups.map(r => r.name.slice(0, 4)))].sort();
    const max = Math.max(1, ...cells.values());
    const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
    return `<div class="business-heat-scroll"><div class="business-heatmap">
        <span></span>${months.map(m => `<span>T${+m}</span>`).join('')}
        ${years.map(y => `<b>${y}</b>${months.map(m => {
        const v = cells.get(y + '-' + m);
        if (v === undefined)
            return '<span class="heat-cell heat-empty">—</span>';
        const ratio = Math.max(0, Math.min(1, v / max));
        return `<span class="heat-cell" style="background:rgba(70,95,212,${0.09 + 0.86 * ratio});color:${ratio > 0.62 ? '#fff' : '#172b50'}">${fmt(v / 1e6, 2)}</span>`;
    })
        .join('')}`)
            .join('')}</div></div><div class="heat-legend"><span>Thấp</span><i></i><span>Cao</span></div>`;
}
// NV01 — BÁN HÀNG: ngày đặt, lọc theo danh mục / khu vực / trạng thái.
function salesView(data, start, end) {
    // A. Đọc dữ liệu theo bộ lọc ngày, khu vực, danh mục và trạng thái.
    const b = businessData();
    const first = Math.round((Date.parse(start) - Date.parse(D.dates.start)) / DAY_MS);
    const last = Math.round((Date.parse(end) - Date.parse(D.dates.start)) / DAY_MS);
    const region = state.region === 'all' ? -1 : data.regions.indexOf(state.region);
    const status = state.status === 'all' ? -1 : data.statuses.indexOf(state.status);
    const delivered = data.statuses.indexOf('delivered');
    const totals = new Map(), yearly = new Map(), del = new Map();
    for (let i = dayLowerBound(data.rows, first); i < data.rows.length && data.rows[i][0] <= last; i++) {
        const [day, r, s, p, Revenue, Net, Quantity] = data.rows[i];
        const product = data.products[p];
        if ((region !== -1 && r !== region) || (state.cat !== 'all' && product.category !== state.cat))
            continue;
        // Phần Pareto theo phạm vi riêng delivered, không áp dụng lọc trạng thái.
        if (s === delivered) {
            del.set(p, (del.get(p) || 0) + Quantity);
            const year = new Date(Date.parse(D.dates.start) + day * DAY_MS).getUTCFullYear();
            const key = `${p}|${year}`;
            yearly.set(key, (yearly.get(key) || 0) + Quantity);
        }
        if (status !== -1 && s !== status)
            continue;
        if (!totals.has(p))
            totals.set(p, { ...product, Revenue: 0, Net: 0, Quantity: 0 });
        const t = totals.get(p);
        t.Revenue += Revenue;
        t.Net += Net;
        t.Quantity += Quantity;
    }

    // B. Chuẩn bị dữ liệu bảng xếp hạng và xuất CSV.
    const rows = [...totals.values()];
    if (!b.orders || !rows.length)
        return bEmpty();
    const trend = group(b.series, state.grain);
    bExport(trend);
    const metricKey = state.salesMetric;
    const metricName = { Revenue: 'Revenue', Net: 'Net', Quantity: 'Số lượng' }[metricKey];
    const format = metricKey === 'Quantity' ? fmt : money;
    const rankType = state.rankingTab;
    const ranked = (rankType === 'products'
        ? rows.map(r => ({ ...r, name: `${r.product_name} (#${r.product_id})` }))
        : bGroups(rows, rankType === 'categories' ? 'category' : 'segment', [metricKey])).sort((a, b) => b[metricKey] - a[metricKey]);
    // Bảng xếp hạng: dùng cùng dữ liệu và bộ lọc đang chọn.
    const rank = salesRankingCard(ranked, metricKey, rankType, format);
    businessRankingRows = ranked.map(r => [r.name, format(r[metricKey])]);
    businessRankingTitle = metricName;

    // C. Tính mùa vụ, tăng trưởng và đường trung bình trượt.
    const seasonal = (key) => {
        const g = bGroups(
            b.series.map(r => ({
                ...r,
                season: key === 'month'
                    ? `Tháng ${+r.Date.slice(5, 7)}`
                    : [
                        'Chủ nhật',
                        'Thứ hai',
                        'Thứ ba',
                        'Thứ tư',
                        'Thứ năm',
                        'Thứ sáu',
                        'Thứ bảy'
                    ][new Date(r.Date + 'T00:00:00Z').getUTCDay()],
                n: 1
            })),
            'season',
            [
                'Revenue',
                'n'
            ]
        );
        return g.map(x => ({ ...x, mean: x.Revenue / x.n }));
    };
    const years = group(b.series, 'year');
    const negative = b.series.filter(r => r.COGS > r.Revenue).length;
    const smooth = b.series.map((r, i) => ({
        Date: r.Date,
        Revenue: r.Revenue,
        'MA7': i >= 6 ? bSum(
            b.series.slice(
                i - 6,
                i + 1
            ),
            'Revenue'
        ) / 7 : null,
        'MA30': i >= 29 ? bSum(
            b.series.slice(
                i - 29,
                i + 1
            ),
            'Revenue'
        ) / 30 : null
    }));
    const yoy = years.map((r, i) => {
        const complete = r.Date + '-01-01' >= start && r.Date + '-12-31' <= end;
        const prev = years[i - 1];
        const valid = complete && prev && prev.Date + '-01-01' >= start && prev.Date + '-12-31' <= end && +prev.Date + 1 === +r.Date;
        return { name: r.Date, n: valid && prev.Revenue ? 100 * (r.Revenue / prev.Revenue - 1) : null };
    });

    // D. Phân tích mức tập trung sản phẩm trên đơn đã giao.
    const dq = [...del.entries()].sort((a, b) => b[1] - a[1]);
    const total = dq.reduce((s, x) => s + x[1], 0);
    let cum = 0, k80 = 0;
    const pareto = dq.map(([p, q], i) => {
        cum += q;
        if (!k80 && cum >= .8 * total) {
            k80 = i + 1;
        }
        return { Date: String(i + 1), 'Lũy tích (%)': 100 * cum / total };
    });
    // Giữ đủ thứ hạng để trục Pareto không bị sai khoảng cách.
    const points = pareto;
    const top5 = dq.slice(0, 5);
    const names = top5.map(([p]) => `#${data.products[p].product_id}`);
    const topSeries = years.map(r => ({
        Date: r.Date,
        ...Object.fromEntries(top5.map(([p], i) => [
            names[i],
            yearly.get(`${p}|${r.Date}`) || 0
        ]))
    }));
    // 1. Chỉ số kinh doanh chính
    const kpiCards = bMetrics(
        bKpi('DOANH THU', money(b.revenue), 'Revenue trước giảm giá', 'payments'),
        bKpi(
            'GIÁ VỐN',
            money(b.cogs),
            `COGS / Revenue: ${bPercent(b.cogs, b.revenue)}`,
            'inventory'
        ),
        bKpi(
            'NET',
            money(b.net),
            `Giảm giá: ${money(b.discount)}`,
            'payments'
        ),
        bKpi(
            'ĐƠN HÀNG',
            fmt(b.orders),
            `${fmt(b.customers)} khách có giao dịch`,
            'shopping_bag'
        )
    );

    // 2. Doanh thu và giá vốn theo thời gian
    const revenueChart = card(
        'Doanh thu & giá vốn theo thời gian',
        'Theo ngày đặt hàng',
        lineChart(
            trend,
            ['Revenue', 'COGS'],
            290,
            colors,
            true,
            { overview: true }
        ),
        `<div class="business-chart-tools">${tabs(
            'grain',
            [
                [
                    'day',
                    'Ngày'
                ],
                [
                    'month',
                    'Tháng'
                ],
                [
                    'quarter',
                    'Quý'
                ],
                [
                    'year',
                    'Năm'
                ]
            ],
            state.grain
        )}${legend([
            'Doanh thu',
            'COGS'
        ])}</div>`
    );

    // 3. Xếp hạng sản phẩm và tăng trưởng năm
    const rankingAndGrowth = bGrid(rank, card('Tăng trưởng doanh thu theo năm', 'So với năm trước · chỉ so các năm đủ ngày', bSignedBars(yoy)));

    // 4. Mùa vụ theo năm và tháng
    const seasonHeatmap = card(
        'Mùa vụ bán hàng',
        'Doanh thu bình quân/ngày theo tháng và năm · triệu đơn vị tiền nguồn',
        bSeasonHeatmap(b.series)
    );

    // 5. Biến động và trung bình trượt
    const movingAverageChart = card(
        'Biến động doanh thu theo ngày',
        'Trung bình trượt 7 và 30 ngày',
        lineChart(
            smooth,
            [
                'Revenue',
                'MA7',
                'MA30'
            ],
            260,
            colors,
            false
        ),
        legend([
            'Revenue',
            'MA7',
            'MA30'
        ])
    );

    // 6. Doanh thu bình quân theo tháng và thứ
    const seasonCharts = bGrid(
        card(
            'Doanh thu theo tháng trong năm',
            'Doanh thu bình quân/ngày trong kỳ',
            verticalBarChart(seasonal('month').sort((a, b) => +a.name.slice(6) - +b.name.slice(6))
                .map(r => ({
                    name: r.name,
                    n: r.mean,
                    color: colors[0]
                })))
        ),
        card(
            'Doanh thu theo thứ trong tuần',
            'Doanh thu bình quân/ngày trong kỳ',
            verticalBarChart(seasonal('weekday')
                .sort((a, b) => [
                    'Thứ hai',
                    'Thứ ba',
                    'Thứ tư',
                    'Thứ năm',
                    'Thứ sáu',
                    'Thứ bảy',
                    'Chủ nhật'
                ].indexOf(a.name) - [
                    'Thứ hai',
                    'Thứ ba',
                    'Thứ tư',
                    'Thứ năm',
                    'Thứ sáu',
                    'Thứ bảy',
                    'Chủ nhật'
                ].indexOf(b.name))
                .map(r => ({
                    name: r.name,
                    n: r.mean,
                    color: colors[0]
                })))
        )
    );

    // 7. Mức tập trung lượng bán và xu hướng Top 5
    const paretoAndTopProducts = bGrid(
        card(
            'Mức tập trung sản phẩm bán chạy',
            'Xếp hạng theo lượng đơn đã giao · đường đứt: 80% · không lọc trạng thái',
            total
                ? `<div class="business-highlight"><strong>${fmt(k80)}</strong> / ${fmt(dq.length)} mã đạt 80% lượng bán</div>${lineChart(
                    points,
                    ['Lũy tích (%)'],
                    230,
                    colors,
                    false,
                    {
                        axisFormat: v => fmt(v, 0) + '%',
                        referenceValue: 80
                    }
                )}`
                : '<div class="empty">Không có lượng delivered.</div>'
        ),
        bTrend(
            'Xu hướng Top 5 mã theo năm',
            'Top theo lượng đơn đã giao trong kỳ',
            topSeries,
            names,
            false,
            fmt
        )
    );

    // 8. Chênh lệch doanh thu và giá vốn
    const marginSummary = card(
        'Chênh lệch doanh thu và giá vốn',
        'Revenue − COGS · không phải lợi nhuận ròng',
        `<div class="business-highlight"><strong>${fmt(negative)}</strong> ngày giá vốn cao hơn doanh thu</div>` + lineChart(
            b.series.map(r => ({
                Date: r.Date,
                'Chênh lệch': r.Revenue - r.COGS
            })),
            ['Chênh lệch'],
            230,
            colors,
            false
        )
    );

    // Ghép các phần theo thứ tự hiển thị trên dashboard.
    return [
        kpiCards,
        revenueChart,
        rankingAndGrowth,
        seasonHeatmap,
        movingAverageChart,
        seasonCharts,
        paretoAndTopProducts,
        marginSummary
    ].join('');
}
let businessRankingRows = [], businessRankingTitle = 'Revenue';
