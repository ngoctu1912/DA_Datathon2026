'use strict';

// NV03 — ĐƠN HÀNG: một dòng mỗi đơn trước khi cộng tiền, shipment theo ngày đặt.
function ordersView(data, start, end) {
    // A. Lọc theo ngày đặt hàng và tổng hợp các chiều phân tích.
    const d = bRange(data.daily, 'order_date', start, end);
    if (!d.length)
        return bEmpty();
    const fields = [
        'orders',
        'Net',
        'cancelled',
        'returned',
        'has_return',
        'Refund',
        'shipped',
        'ship_sum',
        'ship_n',
        'delivery_sum',
        'delivery_n'
    ];
    const groupDim = field => bGroups(bRange(data.dims[field], 'order_date', start, end), field, fields);
    const status = groupDim('order_status'),
        payment = groupDim('payment_method'),
        device = groupDim('device_type'),
        cod = groupDim('cod');
    const n = bSum(d, 'orders'), shipped = bSum(d, 'shipped'), matched = bSum(d, 'matched');
    const net = bSum(d, 'Net'), paymentTotal = bSum(d, 'Payment');

    // B. Chuẩn bị xu hướng và dữ liệu xuất CSV.
    const series = bTime(d, 'order_date', ['orders']).map(r => ({ Date: r.Date, 'Số đơn': r.orders }));
    bExport(series);
    // 1. Chỉ số đơn hàng
    const kpiCards = bMetrics(
        bKpi('TỔNG ĐƠN', fmt(n), 'Mọi trạng thái', 'shopping_bag'),
        bKpi(
            'ĐÃ GIAO',
            fmt(status.find(x => x.name === 'delivered')?.orders || 0),
            'Nhãn trạng thái',
            'verified'
        ),
        bKpi(
            'CÓ NGÀY SHIP',
            bPercent(shipped, n),
            `${fmt(shipped)} đơn`,
            'timer'
        ),
        bKpi(
            'PAYMENT KHỚP NET',
            bPercent(matched, n),
            'Dung sai 0,05 ĐVT',
            'payments'
        )
    );

    // 2. Xu hướng số đơn
    const orderTrend = bTrend('Xu hướng đơn hàng', 'Theo ngày đặt', series, ['Số đơn'], true, fmt);

    // 3. Trạng thái và phương thức thanh toán
    const statusAndPayment = bGrid(
        card(
            'Trạng thái đơn hàng',
            'Nhãn tại snapshot',
            donut(
                status.map(r => ({ name: label(r.name), n: r.orders })),
                fmt(n)
            )
        ),
        card(
            'Phương thức thanh toán',
            'Số đơn theo phương thức ghi nhận',
            bVizDonut(
                payment,
                'orders'
            )
        )
    );

    // 4. Thiết bị và thời gian vận chuyển
    const deviceAndShipping = bGrid(
        card('Thiết bị đặt hàng', 'Số đơn', bVizDonut(device, 'orders')),
        card(
            'Thời gian ghi nhận vận chuyển',
            'Chỉ các đơn có đủ cặp ngày',
            bTable(
                [
                    'Khoảng thời gian',
                    'Số quan sát',
                    'Bình quân'
                ],
                [
                    [
                        'Đặt → ship',
                        fmt(bSum(
                            d,
                            'ship_n'
                        )),
                        bDays(bDiv(
                            bSum(
                                d,
                                'ship_sum'
                            ),
                            bSum(
                                d,
                                'ship_n'
                            )
                        ))
                    ],
                    [
                        'Ship → delivery',
                        fmt(bSum(
                            d,
                            'delivery_n'
                        )),
                        bDays(bDiv(
                            bSum(
                                d,
                                'delivery_sum'
                            ),
                            bSum(
                                d,
                                'delivery_n'
                            )
                        ))
                    ]
                ]
            )
        )
    );

    // 5. So sánh COD và đối chiếu thanh toán
    const codAndPaymentCheck = bGrid(
        card(
            'COD và Non-COD',
            'Cơ cấu số đơn theo phương thức thanh toán',
            vizStack(
                bVizRows(cod, 'orders'),
                { caption: 'Tỷ trọng đơn' }
            ) + bTable(
                [
                    'Nhóm',
                    'Tỷ lệ hủy',
                    'Tỷ lệ trả (trạng thái)'
                ],
                cod.map(r => [
                    r.name,
                    bPercent(r.cancelled, r.orders),
                    bPercent(r.returned, r.orders)
                ])
            )
        ),
        card(
            'Đối chiếu Payment & Net',
            'Giá trị ghi nhận, không phải tiền thực thu',
            bTable(
                [
                    'Chỉ tiêu',
                    'Giá trị'
                ],
                [
                    [
                        'Net',
                        money(net)
                    ],
                    [
                        'Payment',
                        money(paymentTotal)
                    ],
                    [
                        'Payment − Net',
                        fmt(paymentTotal - net, 2)
                    ],
                    [
                        'Có payment',
                        fmt(bSum(
                            d,
                            'has_payment'
                        ))
                    ],
                    [
                        'Khớp trong dung sai',
                        fmt(matched)
                    ]
                ]
            )
        )
    );

    // 6. Bảng giá trị và vận chuyển theo trạng thái
    const statusDetails = card(
        'Giá trị và độ phủ vận chuyển theo trạng thái',
        'Net và ngày ship ghi nhận',
        bTable(
            [
                'Trạng thái',
                'Đơn',
                'Net',
                'Net/đơn',
                'Có ngày ship',
                'Đặt → ship TB'
            ],
            status.map(r => [
                label(r.name),
                fmt(r.orders),
                money(r.Net),
                money(bDiv(r.Net, r.orders)),
                bPercent(r.shipped, r.orders),
                bDays(bDiv(r.ship_sum, r.ship_n))
            ])
        )
    );

    // Ghép các phần theo thứ tự hiển thị trên dashboard.
    return [
        kpiCards,
        orderTrend,
        statusAndPayment,
        deviceAndShipping,
        codAndPaymentCheck,
        statusDetails
    ].join('');
}
