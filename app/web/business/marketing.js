'use strict';

// NV06 — MARKETING: tách giao dịch có mã, signup và web ở đúng cấp nguồn.
function pearson(a, b) {
    if (a.length < 3)
        return null;
    const am = a.reduce((s, x) => s + x, 0) / a.length,
        bm = b.reduce((s, x) => s + x, 0) / b.length;
    let num = 0, aa = 0, bb = 0;
    for (let i = 0; i < a.length; i++) {
        const x = a[i] - am, y = b[i] - bm;
        num += x * y;
        aa += x * x;
        bb += y * y;
    }
    return aa && bb ? num / Math.sqrt(aa * bb) : null;
}

function marketingView(data, start, end) {
    // A. Lọc dữ liệu đơn hàng, website và lượt tham chiếu mã.
    const d = bRange(data.daily, 'order_date', start, end),
        w = bRange(data.web, 'date', start, end),
        r = bRange(
            data.refs,
            'order_date',
            start,
            end
        );
    const fields = ['orders', 'Revenue', 'Net', 'Discount', 'Quantity'];
    const coded = bGroups(d, 'coded', fields).map(x => ({ ...x, name: x.name === 'true' ? 'Có mã' : 'Không mã' }));
    const n = bSum(d, 'orders'), withCode = coded.find(r => r.name === 'Có mã')?.orders || 0;

    // B. Ghép theo ngày để tính tương quan, không suy diễn nhân quả.
    const byDay = bGroups(d, 'order_date', fields);
    const map = new Map(byDay.map(r => [r.name, r.orders]));
    const paired = w.filter(r => map.has(r.date));
    const corr = pearson(paired.map(r => r.sessions), paired.map(r => map.get(r.date)));
    // Loại mức trung bình tháng-năm trên chính các ngày ghép được (NV06).
    const pairMonths = bGroups(
        paired.map(r => ({
            month: r.date.slice(0, 7),
            sessions: r.sessions,
            orders: map.get(r.date),
            n: 1
        })),
        'month',
        [
            'sessions',
            'orders',
            'n'
        ]
    );
    const monthMap = new Map(pairMonths.map(r => [r.name, r]));
    const adjusted = pearson(
        paired.map(r => r.sessions - monthMap.get(r.date.slice(0, 7)).sessions / monthMap.get(r.date.slice(
            0,
            7
        )).n),
        paired.map(r => map.get(r.date) - monthMap.get(r.date.slice(
            0,
            7
        )).orders / monthMap.get(r.date.slice(
            0,
            7
        )).n)
    );
    const webSeries = bTime(w, 'date', ['sessions', 'page_views'])
        .map(r => ({
            Date: r.Date,
            'Sessions': r.sessions,
            'Page views': r.page_views
        }));

    // C. Tổng hợp chương trình, nguồn truy cập và đăng ký.
    const promos = new Map(data.promos.map(r => [r.promo_id, r]));
    const refs = bGroups(r, 'promo', ['references']).map(r => ({ ...r, name: promos.get(r.name)?.promo_name || r.name }));
    const types = bGroups(
        r.map(x => ({ ...x, type: promos.get(x.promo)?.promo_type || 'Không xác định' })),
        'type',
        ['references']
    );
    const source = bGroups(w.map(x => ({ ...x, n: 1 })), 'traffic_source', ['n', 'sessions', 'page_views', 'bounce_rate']);
    const signup = bGroups(bRange(data.signups, 'signup_date', start, end), 'acquisition_channel', ['customers']);
    const bins = bGroups(bRange(data.discountBins, 'order_date', start, end), 'bucket', ['lines', 'Discount']);
    bExport(coded.map(x => ({
        Group: x.name,
        Orders: x.orders,
        Revenue: x.Revenue,
        Net: x.Net,
        Discount: x.Discount,
        Quantity: x.Quantity
    })));
    // 1. Chỉ số Marketing
    const kpiCards = bMetrics(
        bKpi('GIẢM GIÁ', money(bSum(d, 'Discount')), 'Ghi nhận một lần/dòng', 'local_offer'),
        bKpi(
            'ĐƠN CÓ MÃ',
            fmt(withCode),
            `${bPercent(withCode, n)} tổng đơn`,
            'shopping_bag'
        ),
        bKpi(
            'SESSIONS',
            w.length ? fmt(bSum(
                w,
                'sessions'
            )) : '—',
            `${fmt(w.length)} ngày web quan sát`,
            'monitoring'
        ),
        bKpi(
            'BOUNCE RATE TB (NGUỒN)',
            w.length ? fmt(
                bDiv(
                    bSum(
                        w,
                        'bounce_rate'
                    ),
                    w.length
                ),
                4
            ) : '—',
            'Thang đo nguồn chưa xác minh',
            'science'
        )
    );

    // 2. So sánh đơn có mã và không có mã
    const promoComparison = card(
        'So sánh đơn có mã và không có mã',
        'Có mã nếu ít nhất một trong hai vị trí mã được tham chiếu',
        bTable(
            [
                'Nhóm',
                'Đơn',
                'Gross',
                'Discount',
                'Net',
                'Lượng/đơn TB',
                'Net/đơn TB'
            ],
            coded.map(r => [
                r.name,
                fmt(r.orders),
                money(r.Revenue),
                money(r.Discount),
                money(r.Net),
                fmt(
                    bDiv(r.Quantity, r.orders),
                    2
                ),
                money(bDiv(r.Net, r.orders))
            ])
        )
    );

    // 3. Phân bố giảm giá và giá trị đơn
    const discountAndOrderValue = bGrid(
        card(
            'Phân bố mức giảm giá',
            'Số dòng hàng theo khoảng Discount (ĐVT)',
            bColumns(
                [
                    '0',
                    '(0; 1.000]',
                    '(1.000; 5.000]',
                    '(5.000; 10.000]',
                    '> 10.000'
                ].map(name => ({
                    name,
                    lines: bins.find(x => x.name === name)?.lines || 0
                })),
                'lines',
                {
                    format: fmt,
                    max: 5,
                    labelPrefix: 'Số dòng hàng',
                    unitMode: 'none'
                }
            )
        ),
        card(
            'Giá trị đơn theo nhóm khuyến mãi',
            'Net bình quân/đơn',
            bColumns(
                coded.map(r => ({
                    ...r,
                    aov: bDiv(r.Net, r.orders)
                })),
                'aov',
                {
                    format: money,
                    max: 4,
                    labelPrefix: 'Net bình quân/đơn'
                }
            )
        )
    );

    // 4. Xếp hạng và cơ cấu khuyến mãi
    const promoRankingAndTypes = bGrid(
        card(
            'Top chương trình khuyến mãi',
            'Lượt mã–dòng, có thể nhiều mã trên một dòng',
            bVizRank(
                refs,
                'references',
                5,
                {
                    lollipop: true,
                    caption: 'Lượt tham chiếu mã–dòng'
                }
            )
        ),
        card(
            'Loại khuyến mãi',
            'Lượt tham chiếu mã–dòng',
            types.length
                ? donut(
                    types.map(r => ({
                        name: bVizLabel(r.name),
                        n: r.references
                    })),
                    fmt(bSum(
                        types,
                        'references'
                    ))
                )
                : '<div class="empty">Không có dữ liệu phù hợp.</div>'
        )
    );

    // 5. Lưu lượng website
    const trafficTrend = bTrend('Lưu lượng website', 'Dữ liệu website từ năm 2013', webSeries, ['Sessions', 'Page views'], true, fmt);

    // 6. Nguồn truy cập và kênh đăng ký
    const trafficAndSignup = bGrid(
        card(
            'Nguồn truy cập',
            'Sessions theo nhãn traffic_source của ngày',
            vizTreemap(
                bVizRows(source, 'sessions'),
                'Sessions'
            )
        ),
        card(
            'Kênh đăng ký khách hàng',
            'Theo ngày đăng ký',
            bVizColumns(
                [...signup].sort((a, b) => b.customers - a.customers),
                'customers',
                { caption: 'Số đăng ký' }
            )
        )
    );

    // 7. Tương quan và độ phủ nguồn truy cập
    const correlationAndCoverage = bGrid(
        card(
            'Traffic và đơn hàng',
            'Pearson trên các ngày giao nhau · không suy nhân quả',
            bSignedBars(
                [
                    {
                        name: 'Dữ liệu ngày',
                        n: corr
                    },
                    {
                        name: 'Sau loại mức TB tháng',
                        n: adjusted
                    }
                ],
                v => fmt(v, 3),
                1
            ) + `<div class="chart-footer"><span>${fmt(paired.length)} ngày có cả hai nguồn</span></div>`
        ),
        card(
            'Độ phủ nguồn truy cập',
            'Số ngày và bình quân/ngày',
            bTable(
                [
                    'Nguồn',
                    'Ngày',
                    'Sessions/ngày',
                    'Bounce rate nguồn TB'
                ],
                source.map(x => [
                    x.name,
                    fmt(x.n),
                    fmt(
                        bDiv(x.sessions, x.n),
                        1
                    ),
                    fmt(
                        bDiv(x.bounce_rate, x.n),
                        4
                    )
                ])
            )
        )
    );

    // Ghép các phần theo thứ tự hiển thị trên dashboard.
    return [
        kpiCards,
        promoComparison,
        discountAndOrderValue,
        promoRankingAndTypes,
        trafficTrend,
        trafficAndSignup,
        correlationAndCoverage
    ].join('');
}
