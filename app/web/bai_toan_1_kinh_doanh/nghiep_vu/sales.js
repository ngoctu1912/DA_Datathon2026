'use strict';

// NV01 — BÁN HÀNG: ngày đặt, lọc theo danh mục / khu vực / trạng thái.

function salesView(data, start, end) {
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
    const rows = [...totals.values()];
    if (!b.orders || !rows.length)
        return bEmpty();
    const trend = group(b.series, state.grain);
    bExport(trend);
    const metricKey = state.salesMetric;
    const metricName = { Revenue: 'Revenue', Net: 'Net', Quantity: 'Số lượng' }[metricKey];
    const format = metricKey === 'Quantity' ? fmt : money;
    const rankType = state.rankingTab;
    const ranked = (rankType === 'products' ? rows.map(r => ({ ...r, name: `${r.product_name} (#${r.product_id})` }))
        : bGroups(rows, rankType === 'categories' ? 'category' : 'segment', [metricKey])).sort(
            (a, b) => b[metricKey] - a[metricKey]
        );
    // Dữ liệu hiển thị trên bảng xếp hạng.
    const rankingItems = ranked
        .filter(r => Number.isFinite(r[metricKey]) && r[metricKey] >= 0)
        .slice(
            0,
            rankType === 'products' ? 5 : 12
        );
    const maxRankValue = Math.max(1, ...rankingItems.map(r => r[metricKey]));
    // Mỗi thanh bắt đầu từ 0 và dùng chung một thang đo.
    const rankingContent = rankingItems.length
        ? rankingItems.map(
            (r, i) => `
            <div class="sales-ranking-item">
                <span class="sales-rank-number ${i === 0 ? 'first' : ''}">
                    ${String(i + 1).padStart(2, '0')}
                </span>
                <div class="sales-ranking-info">
                    <div class="sales-ranking-label">
                        <span>${esc(label(r.name))}</span>
                        <strong>${esc(format(r[metricKey]))}</strong>
                    </div>
                    <div class="sales-ranking-track">
                        <div class="sales-ranking-fill"
                            style="width: ${r[metricKey] / maxRankValue * 100}%">
                        </div>
                    </div>
                </div>
            </div>
        `
        ).join(
            ''
        )
        : '<div class="empty">Không có dữ liệu phù hợp.</div>';
    // Chuyển chỉ tiêu sang dropdown, giữ tab danh mục và Segment.
    const rank = card(
        'Top sản phẩm & danh mục bán chạy',
        '',
        `
        <div class="sales-ranking-toolbar">
            ${tabs(
            'rankingTab',
            [
                ['products', 'Top 5 sản phẩm'],
                ['categories', 'Danh mục'],
                ['segments', 'Segment']
            ],
            rankType
        )}
            ${option(
            'salesMetric',
            [
                ['Revenue', 'Revenue'],
                ['Net', 'Net'],
                ['Quantity', 'Số lượng']
            ],
            metricKey
        )}
        </div>
        <div class="bar-hover-group sales-ranking-list">
            ${rankingContent}
        </div>
        <div class="chart-footer sales-ranking-footer">
            <button class="link" data-action="businessRankDetails">
                Xem xếp hạng →
            </button>
        </div>
        `
    );
    businessRankingRows = ranked.map(r => [r.name, format(r[metricKey])]);
    businessRankingTitle = metricName;
    const seasonal = (key) => {
        const g = bGroups(
            b.series.map(
                r => ({
                    ...r,
                    season: key === 'month' ? `Tháng ${+r.Date.slice(5, 7)}` : ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'][new Date(r.Date + 'T00:00:00Z').getUTCDay()],
                    n: 1
                })
            ),
            'season',
            ['Revenue', 'n']
        );
        return g.map(x => ({ ...x, mean: x.Revenue / x.n }));
    };
    const years = group(b.series, 'year');
    const negative = b.series.filter(r => r.COGS > r.Revenue).length;
    const smooth = b.series.map(
        (r, i) => ({
            Date: r.Date,
            Revenue: r.Revenue,
            'MA7': i >= 6 ? bSum(b.series.slice(i - 6, i + 1), 'Revenue') / 7 : null,
            'MA30': i >= 29 ? bSum(b.series.slice(i - 29, i + 1), 'Revenue') / 30 : null
        })
    );
    const yoy = years.map(
        (r, i) => {
            const complete = r.Date + '-01-01' >= start && r.Date + '-12-31' <= end;
            const prev = years[i - 1];
            const valid = complete && prev && prev.Date + '-01-01' >= start && prev.Date + '-12-31' <= end && +prev.Date + 1 === +r.Date;
            return { name: r.Date, n: valid && prev.Revenue ? 100 * (r.Revenue / prev.Revenue - 1) : null };
        }
    );
    const dq = [...del.entries()].sort((a, b) => b[1] - a[1]);
    const total = dq.reduce((s, x) => s + x[1], 0);
    let cum = 0, k80 = 0;
    const pareto = dq.map(
        ([p, q], i) => {
            cum += q;

            if (!k80 && cum >= .8 * total) {
                k80 = i + 1;
            }

            return {
                Date: String(i + 1),
                'Lũy tích (%)': 100 * cum / total
            };
        }
    );
    // Giữ đủ thứ hạng để trục Pareto không bị sai khoảng cách.
    const points = pareto;
    const top5 = dq.slice(0, 5);
    const names = top5.map(([p]) => `#${data.products[p].product_id}`);
    const topSeries = years.map(
        r => ({
            Date: r.Date,
            ...Object.fromEntries(top5.map(([p], i) => [names[i], yearly.get(`${p}|${r.Date}`) || 0]))
        })
    );
    return bMetrics(
        bKpi('DOANH THU', money(b.revenue), 'Revenue trước giảm giá', 'payments'),
        bKpi('GIÁ VỐN', money(b.cogs), `COGS / Revenue: ${bPercent(b.cogs, b.revenue)}`, 'inventory'),
        bKpi('NET', money(b.net), `Giảm giá: ${money(b.discount)}`, 'payments'),
        bKpi('ĐƠN HÀNG', fmt(b.orders), `${fmt(b.customers)} khách có giao dịch`, 'shopping_bag')
    )
        + card(
            'Doanh thu & giá vốn theo thời gian',
            'Theo ngày đặt hàng',
            lineChart(trend, ['Revenue', 'COGS'], 290, colors, true, { overview: true }),
            `<div class="business-chart-tools">${tabs(
                'grain',
                [['day', 'Ngày'], ['month', 'Tháng'], ['quarter', 'Quý'], ['year', 'Năm']],
                state.grain
            )}${legend(['Doanh thu', 'COGS'])}</div>`
        )
        + bGrid(
            rank,
            card(
                'Tăng trưởng doanh thu theo năm',
                '',
                bSignedBars(yoy)
            )
        )
        + card(
            'Mùa vụ bán hàng',
            'Doanh thu bình quân/ngày theo tháng và năm - triệu đơn vị tiền nguồn',
            bSeasonHeatmap(b.series)
        )
        + card(
            'Biến động doanh thu theo ngày',
            'Trung bình trượt 7 và 30 ngày',
            lineChart(smooth, ['Revenue', 'MA7', 'MA30'], 260, colors, false),
            legend(['Revenue', 'MA7', 'MA30'])
        )
        + bGrid(
            card(
                'Doanh thu theo tháng trong năm',
                'Doanh thu bình quân/ngày trong kỳ',
                verticalBarChart(
                    seasonal('month').sort((a, b) => +a.name.slice(6) - +b.name.slice(6)).map(
                        r => ({ name: r.name, n: r.mean, color: colors[0] })
                    )
                )
            ),
            card(
                'Doanh thu theo thứ trong tuần',
                'Doanh thu bình quân/ngày trong kỳ',
                verticalBarChart(
                    seasonal('weekday').sort(
                        (a, b) => ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'].indexOf(a.name) - ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'].indexOf(b.name)
                    ).map(
                        r => ({ name: r.name, n: r.mean, color: colors[0] })
                    )
                )
            )
        )
        + bGrid(
            card(
                'Mức tập trung sản phẩm bán chạy',
                'Xếp hạng theo lượng đơn đã giao',
                total ? `<div class="business-highlight"><strong>${fmt(k80)}</strong> / ${fmt(dq.length)} mã đạt 80% lượng bán</div>${lineChart(
                    points,
                    ['Lũy tích (%)'],
                    230,
                    colors,
                    false,
                    { axisFormat: v => fmt(v, 0) + '%', referenceValue: 80 }
                )}` : '<div class="empty">Không có lượng delivered.</div>'
            ),
            bTrend(
                'Xu hướng Top 5 mã theo năm',
                'Top theo lượng đơn đã giao trong kỳ',
                topSeries,
                names,
                false,
                fmt
            )
        )
        + card(
            'Chênh lệch doanh thu và giá vốn',
            '',
            `<div class="business-highlight"><strong>${fmt(negative)}</strong> ngày giá vốn cao hơn doanh thu</div>` + lineChart(
                b.series.map(r => ({ Date: r.Date, 'Chênh lệch': r.Revenue - r.COGS })),
                ['Chênh lệch'],
                230,
                colors,
                false
            )
        );
}
let businessRankingRows = [], businessRankingTitle = 'Revenue';