'use strict';

function bConcentration(rows, net) {
    if (!rows.length || !net)
        return vizEmpty();
    const values = rows.map(r => r.share), names = ['Top 1%', '1–5%', '5–10%', '90% còn lại'];
    const shares = [values[0], values[1] - values[0], values[2] - values[1], 100 - values[2]];
    return vizColumns(
        shares.map((n, i) => ({ name: names[i], n })),
        {
            caption: 'Tỷ trọng Net từng nhóm',
            format: v => vizFixed(v, 2) + '%',
            axis: v => fmt(v) + '%',
            percent: true,
            oneColor: true,
            cumulative: [
                ...values,
                100
            ]
        }
    );
}

function bCustomerValue(repeat, customers, net) {
    return `<div class="customer-value-layout">${[
        ['repeat', 'Tỷ lệ mua lại', bPercent(repeat, customers)],
        [
            'shopping_bag',
            'Net / khách',
            money(bDiv(net, customers))
        ],
        [
            'payments',
            'Tổng Net',
            money(net)
        ]
    ].map(([ic, title, value]) => `<div class="customer-value-row"><span class="customer-value-icon">${icon(ic)}</span><span>${esc(title)}</span><strong>${esc(value)}</strong></div>`)
        .join('')}</div>`;
}
// NV02 — KHÁCH HÀNG: đếm chính xác khách duy nhất theo nhóm hồ sơ.
function profileGroups(rows, start, end) {
    const first = Math.round((Date.parse(start) - Date.parse(D.dates.start)) / DAY_MS);
    const last = Math.round((Date.parse(end) - Date.parse(D.dates.start)) / DAY_MS);
    const g = new Map();
    for (let i = dayLowerBound(rows, first); i < rows.length && rows[i][0] <= last; i++) {
        const [, name, orders, Net, previous] = rows[i];
        if (!g.has(name))
            g.set(name, { name, orders: 0, Net: 0, customers: 0 });
        const t = g.get(name);
        t.orders += orders;
        t.Net += Net;
        t.customers += countBefore(previous, first);
    }
    return [...g.values()].map(r => ({ ...r, AOV: bDiv(r.Net, r.orders), netCustomer: bDiv(r.Net, r.customers) }));
}

function peopleView(data, start, end) {
    // A. Tổng hợp theo các thuộc tính hồ sơ trong kỳ.
    const age = profileGroups(data.profiles.age_group, start, end);
    const genders = profileGroups(data.profiles.gender, start, end);
    const channels = profileGroups(data.profiles.acquisition_channel, start, end);
    const regions = profileGroups(data.profiles.region_customer, start, end);
    const cities = profileGroups(data.profiles.city, start, end);
    const customers = bSum(age, 'customers'),
        orders = bSum(age, 'orders'),
        Net = bSum(age, 'Net');
    const first = Math.round((Date.parse(start) - Date.parse(D.dates.start)) / DAY_MS),
        last = Math.round((Date.parse(end) - Date.parse(D.dates.start)) / DAY_MS);

    // B. Đếm khách mua lại, không đếm trùng khách.
    let repeat = 0;
    for (let i = dayLowerBound(data.repeatDaily, first); i < data.repeatDaily.length && data.repeatDaily[i][0] <= last; i++) {
        const [, prev, prev2] = data.repeatDaily[i];
        repeat += countBefore(prev2, first) - countBefore(prev, first);
    }
    // Phân bố toàn kỳ là kết quả đã lưu NV02, không áp bộ lọc ngày.
    const freq = bSourceRows(data, 'Phân bố số đơn/khách').map(r => ({
        name: r[0] + ' đơn',
        n: Number(r[1].replaceAll(
            '.',
            ''
        ))
    }));
    const recent = bSourceRows(data, 'Recency cuối kỳ').map(r => ({
        name: r[0] + ' ngày',
        n: Number(r[1].replaceAll('.', ''))
    }));
    const signups = bRange(data.signups, 'signup_date', start, end);
    const signup = bGroups(signups, 'acquisition_channel', ['customers']);
    bExport(cities.map(r => ({ City: r.name, Customers: r.customers, Orders: r.orders, Net: r.Net, AOV: r.AOV })));

    // C. Chuẩn bị các kết quả chỉ có phạm vi toàn kỳ.
    const full = bFullPeriod(start, end);
    const valueGroups = bSourceRows(data, 'Tần suất và giá trị giao dịch')
        .map(r => ({
            name: r[0] + ' đơn',
            share: bParseVN(r[4]),
            aov: bParseVN(r[9])
        }));
    const concentration = bSourceRows(data, 'Mức tập trung giá trị khách hàng').filter(r => r[0] === 'A — Tất cả đơn')
        .map(r => ({
            name: 'Top ' + r[1] + ' khách',
            share: bParseVN(r[4])
        }));
    const gap = bSourceRows(data, 'Khoảng cách giữa các đơn').find(r => r[0] === 'Median');
    const profile = {
        age_group: age,
        gender: genders,
        acquisition_channel: channels,
        region_customer: regions,
        city: cities
    }[state.profileDim];
    // 1. Chỉ số khách hàng trong kỳ
    const kpiCards = bMetrics(
        bKpi('KHÁCH CÓ ĐƠN', fmt(customers), 'Đếm không trùng trong kỳ', 'groups'),
        bKpi(
            'ĐƠN / KHÁCH',
            fmt(
                bDiv(orders, customers),
                2
            ),
            'Khách phát sinh giao dịch',
            'shopping_bag'
        ),
        bKpi(
            'AOV NET',
            money(bDiv(Net, orders)),
            'Net / tổng đơn',
            'payments'
        ),
        bKpi(
            'HỒ SƠ ĐĂNG KÝ',
            fmt(bSum(
                signups,
                'customers'
            )),
            'Theo ngày đăng ký',
            'groups'
        )
    );

    // 2. Khách mua lại và giá trị khách hàng
    const repeatAndValue = bGrid(
        card(
            'Khách mua lại',
            'Ít nhất 2 đơn trong kỳ · mọi trạng thái',
            customers
                ? donut(
                    [
                        {
                            name: 'Mua một lần',
                            n: customers - repeat
                        },
                        {
                            name: 'Mua lại',
                            n: repeat
                        }
                    ],
                    fmt(customers)
                )
                : '<div class="empty">Không có giao dịch.</div>'
        ),
        card(
            'Giá trị khách hàng',
            'Trong kỳ đã chọn',
            bCustomerValue(repeat, customers, Net)
        )
    );

    // 3. Nhóm tuổi và giới tính
    const demographics = bGrid(
        card(
            'Nhóm tuổi',
            'Khách có đơn trong kỳ',
            bVizColumns(
                [...age].sort((a, b) => parseInt(a.name) - parseInt(b.name)),
                'customers',
                { caption: 'Số khách' }
            )
        ),
        card(
            'Giới tính',
            'Khách có đơn trong kỳ',
            genders.length
                ? donut(
                    genders.map(r => ({
                        name: r.name,
                        n: r.customers
                    })),
                    fmt(customers)
                )
                : '<div class="empty">Không có dữ liệu.</div>'
        )
    );

    // 4. Kênh thu hút và khu vực
    const acquisitionAndRegion = bGrid(
        card(
            'Kênh thu hút khách',
            'Thuộc tính hồ sơ của khách có đơn',
            bVizRank(
                channels,
                'customers',
                6,
                { caption: 'Khách có đơn' }
            )
        ),
        card(
            'Phân bố khu vực',
            'Địa lý hồ sơ khách hàng',
            bVizDonut(
                regions,
                'customers'
            )
        )
    );

    // 5. Bảng giá trị và hành vi theo nhóm
    const profileTable = card(
        'Giá trị & hành vi theo nhóm khách',
        'Khách phân biệt, tần suất bình quân và AOV Net',
        bTable(
            [
                'Nhóm',
                'Khách có đơn',
                'Đơn',
                'Đơn/khách',
                'Net',
                'Net/khách',
                'AOV'
            ],
            profile.sort((a, b) => b.Net - a.Net)
                .map(r => [
                    r.name,
                    fmt(r.customers),
                    fmt(r.orders),
                    fmt(
                        bDiv(r.orders, r.customers),
                        2
                    ),
                    money(r.Net),
                    money(r.netCustomer),
                    money(r.AOV)
                ])
        ),
        tabs(
            'profileDim',
            [
                [
                    'age_group',
                    'Tuổi'
                ],
                [
                    'gender',
                    'Giới tính'
                ],
                [
                    'acquisition_channel',
                    'Kênh'
                ],
                [
                    'region_customer',
                    'Khu vực'
                ],
                [
                    'city',
                    'Thành phố'
                ]
            ],
            state.profileDim
        )
    );

    // 6. Xếp hạng thành phố và đăng ký mới
    const cityAndSignup = bGrid(
        card(
            'Top thành phố theo Net',
            'Top 5 thành phố · Net (triệu)',
            bVizRank(
                cities,
                'Net',
                5,
                {
                    lollipop: true,
                    highlight: true,
                    format: v => vizFixed(v / 1e6, 2) + ' triệu',
                    axis: v => fmt(v / 1e6),
                    caption: 'Net'
                }
            )
        ),
        card(
            'Đăng ký mới theo kênh',
            'Theo ngày đăng ký, không quy thuộc doanh thu',
            bVizColumns(
                [...signup].sort((a, b) => b.customers - a.customers),
                'customers',
                { caption: 'Số đăng ký' }
            )
        )
    );

    // 7. Biểu đồ chỉ sử dụng kết quả toàn kỳ từ notebook
    const fullPeriodCharts = (full
        ? bGrid(
            card(
                'Phân bố số đơn/khách',
                'Toàn kỳ · gồm khách chưa có đơn',
                vizColumns(
                    freq,
                    {
                        caption: 'Số khách',
                        oneColor: true
                    }
                )
            ),
            card(
                'Thời gian từ lần đặt gần nhất',
                'Tại 31/12/2022 · mọi trạng thái',
                vizColumns(
                    recent,
                    {
                        caption: 'Số khách',
                        oneColor: true
                    }
                )
            )
        )
        + bGrid(
            card(
                'Nhóm khách đóng góp nhiều giá trị',
                'Toàn kỳ · tỷ trọng Net',
                vizStack(
                    valueGroups.map(r => ({
                        name: r.name,
                        n: r.share
                    })),
                    {
                        format: v => vizFixed(v, 2) + '%',
                        caption: 'Tỷ trọng Net'
                    }
                )
            ),
            card(
                'Giá trị trung bình mỗi đơn theo tần suất',
                'Toàn kỳ · Net bình quân/đơn',
                bVizColumns(
                    valueGroups,
                    'aov',
                    {
                        caption: 'Net bình quân/đơn',
                        reference: bDiv(Net, orders),
                        format: fmt,
                        oneColor: true
                    }
                )
            )
        )
        + bGrid(
            card(
                'Mức tập trung giá trị khách hàng',
                'Toàn kỳ · tỷ trọng Net của nhóm đứng đầu',
                bConcentration(concentration, Net)
            ),
            card(
                'Khoảng cách giữa các đơn liên tiếp',
                'Toàn kỳ · số cặp đơn theo khoảng ngày',
                data.gapBins?.length
                    ? vizColumns(
                        data.gapBins,
                        {
                            caption: 'Số cặp đơn',
                            oneColor: true
                        }
                    ) + (gap
                        ? `<div class="chart-footer"><span>Trung vị mọi đơn: ${bDays(bParseVN(gap[1]))}</span><span>Đơn đã giao: ${bDays(bParseVN(gap[3]))}</span></div>`
                        : '')
                    : gap
                        ? vizColumns(
                            [
                                {
                                    name: 'Mọi trạng thái',
                                    n: bParseVN(gap[1])
                                },
                                {
                                    name: 'Đơn đã giao',
                                    n: bParseVN(gap[3])
                                }
                            ],
                            {
                                caption: 'Trung vị',
                                format: v => fmt(v) + ' ngày'
                            }
                        )
                        : vizEmpty()
            )
        )
        : '');

    // Ghép các phần theo thứ tự hiển thị trên dashboard.
    return [
        kpiCards,
        repeatAndValue,
        demographics,
        acquisitionAndRegion,
        profileTable,
        cityAndSignup,
        fullPeriodCharts
    ].join('');
}
