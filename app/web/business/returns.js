'use strict';

function bReturnPareto(rows) {
    const r = vizTop(bVizRows(rows, 'lines'));
    const total = bSum(r, 'n');
    if (!total)
        return vizEmpty();
    let acc = 0;
    return vizColumns(
            r,
            {
                caption: 'Số dòng hoàn trả',
                oneColor: true,
                cumulative: r.map(x => 100 * (acc += x.n) / total)
            }
        );
}
// NV04 — HOÀN TRẢ: dùng ngày trả cho Refund; tỷ lệ dùng cohort ngày đặt.
function returnsView(data, start, end) {
    // A. Tách ngày hoàn trả và ngày đặt hàng để tính đúng mẫu số.
    const d = bRange(data.daily, 'return_date', start, end);
    const cohort = bRange(data.cohort, 'order_date', start, end);
    const first = Math.round((Date.parse(start) - Date.parse(D.dates.start)) / DAY_MS);
    const unique = d.reduce((n, r) => n + countBefore(r.previous, first), 0);
    const lines = bSum(d, 'lines'),
        refund = bSum(d, 'Refund'),
        n = bSum(cohort, 'orders'),
        withReturn = bSum(
            cohort,
            'returned_orders'
        );
    const groups = field => bGroups(
        bRange(data.dims[field], 'return_date', start, end),
        field,
        [
            'lines',
            'Refund',
            'quantity'
        ]
    );

    // B. Ghép tên sản phẩm với số lượng hoàn trả ghi nhận.
    const prodNames = new Map(data.products.map(r => [String(r.product_id), r.product_name]));
    const prod = groups('product_id').map(r => ({ ...r, name: `${prodNames.get(r.name) || r.name} (#${r.name})` }));
    const series = bTime(d, 'return_date', ['Refund', 'lines', 'quantity']);
    bExport(series);
    const pay = bGroups(
        bRange(data.payment_cohort, 'order_date', start, end),
        'payment_method',
        [
            'orders',
            'has_return',
            'Refund'
        ]
    );
    // 1. Chỉ số hoàn trả
    const kpiCards = bMetrics(
        bKpi('REFUND GHI NHẬN', money(refund), 'Theo ngày trả hàng', 'payments'),
        bKpi(
            'DÒNG HOÀN TRẢ',
            fmt(lines),
            `${fmt(unique)} đơn phân biệt theo ngày trả`,
            'repeat'
        ),
        bKpi(
            'TỶ LỆ ĐƠN CÓ HOÀN TRẢ',
            bPercent(withReturn, n),
            `${fmt(withReturn)} / ${fmt(n)} đơn đặt trong kỳ`,
            'repeat'
        ),
        bKpi(
            'REFUND VƯỢT PAYMENT',
            fmt(bSum(
                cohort,
                'exceed'
            )),
            `Phần vượt: ${money(bSum(
                cohort,
                'excess'
            ))} - theo ngày đặt`,
            'science'
        )
    );

    // 2. Xu hướng giá trị hoàn tiền
    const refundTrend = bTrend('Giá trị hoàn tiền theo thời gian', 'Theo ngày trả hàng', series, ['Refund']);

    // 3. Xu hướng số dòng hoàn trả
    const returnTrend = bTrend(
        'Số dòng hoàn trả theo thời gian',
        'Theo ngày trả hàng',
        series.map(r => ({
            Date: r.Date,
            'Dòng hoàn trả': r.lines
        })),
        ['Dòng hoàn trả'],
        false,
        fmt
    );

    // 4. Lý do và danh mục hoàn trả
    const reasonAndCategory = bGrid(
        card('Lý do hoàn trả', 'Số dòng hoàn trả', bReturnPareto(groups('return_reason'))),
        card(
            'Hoàn trả theo danh mục',
            'Giá trị Refund ghi nhận (triệu)',
            bVizColumns(
                vizTop(bVizRows(
                    groups('category'),
                    'Refund'
                )).map(r => ({
                    name: r.name,
                    value: r.n
                })),
                'value',
                {
                    caption: 'Refund',
                    format: v => fmt(v / 1e6, 2),
                    axis: v => fmt(v / 1e6),
                    oneColor: true
                }
            )
        )
    );

    // 5. Sản phẩm hoàn trả và khoảng thời gian
    const productsAndDelay = bGrid(
        card(
            'Top 5 sản phẩm hoàn trả',
            'Theo số lượng trả ghi nhận',
            bVizRank(
                prod,
                'quantity',
                5,
                {
                    lollipop: true,
                    caption: 'Số lượng trả'
                }
            )
        ),
        card(
            'Khoảng cách đặt → trả',
            'Theo ngày trả, đơn vị ngày',
            vizColumns(
                Array.from(
                    { length: 9 },
                    (_, i) => ({
                        name: `${5 + i * 3}–${7 + i * 3}`,
                        n: bSum(
                            groups('delay').filter(r => +r.name >= 5 + i * 3 && +r.name <= 7 + i * 3),
                            'lines'
                        )
                    })
                ),
                {
                    caption: 'Số dòng hoàn trả',
                    oneColor: true,
                    joined: true
                }
            )
        )
    );

    // 6. Đơn có Refund vượt Payment
    const refundExcess = card(
        'Hoàn tiền vượt giá trị thanh toán',
        'Đơn đặt trong kỳ có bản ghi hoàn trả',
        withReturn
            ? donut(
                [
                    {
                        name: 'Refund vượt Payment',
                        n: bSum(
                            cohort,
                            'exceed'
                        )
                    },
                    {
                        name: 'Các đơn hoàn trả còn lại',
                        n: withReturn - bSum(
                            cohort,
                            'exceed'
                        )
                    }
                ],
                fmt(withReturn)
            )
            : '<div class="empty">Không có đơn hoàn trả.</div>'
    );

    // 7. Hoàn trả theo phương thức thanh toán
    const paymentDetails = card(
        'Tỷ lệ hoàn trả theo phương thức thanh toán',
        'Đơn đặt trong kỳ; returns ghi nhận đến cuối lịch sử',
        bTable(
            [
                'Phương thức',
                'Đơn',
                'Đơn có returns',
                'Tỷ lệ',
                'Refund theo đơn'
            ],
            pay.map(r => [
                r.name,
                fmt(r.orders),
                fmt(r.has_return),
                bPercent(r.has_return, r.orders),
                money(r.Refund)
            ])
        )
    );

    // Ghép các phần theo thứ tự hiển thị trên dashboard.
    return [
        kpiCards,
        refundTrend,
        returnTrend,
        reasonAndCategory,
        productsAndDelay,
        refundExcess,
        paymentDetails
    ].join('');
}
