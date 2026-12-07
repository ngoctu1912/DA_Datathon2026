'use strict';

// NV05 — TỒN KHO: snapshot độc lập; mức tồn chỉ tính tại ngày chốt.
function inventoryView(data, start, end) {
    // A. Lọc snapshot; tồn cuối kỳ chỉ lấy tại mốc gần nhất.
    const all = data.rows.filter(r => state.inventoryCategory === 'all' || r.category === state.inventoryCategory);
    const rows = bRange(all, 'snapshot_date', start, end);
    if (!rows.length)
        return bEmpty();
    const dates = [...new Set(rows.map(r => r.snapshot_date))].sort();
    const last = dates.at(-1), snapshot = rows.filter(r => r.snapshot_date === last);
    const keys = [
        'stock_on_hand',
        'units_received',
        'units_sold',
        'stockout_flag',
        'stockout_days',
        'fill_rate',
        'days_of_supply',
        'sell_through_rate',
        'overstock_flag',
        'reorder_flag',
        'n'
    ];

    // B. Tổng hợp chỉ số vận hành theo các chiều nghiệp vụ.
    const tagged = rows.map(r => ({ ...r, n: 1 }));
    const daily = bGroups(tagged, 'snapshot_date', keys).sort((a, b) => a.name.localeCompare(b.name));
    const categories = bGroups(snapshot, 'category', keys),
        segments = bGroups(snapshot, 'segment', keys);
    const products = new Map(data.products.map(r => [r.product_id, r.product_name]));
    const top = snapshot.map(r => ({ name: `${products.get(r.product_id) || r.product_id} (#${r.product_id})`, ...r }));
    const signals = bGroups(
        tagged.map(r => ({
            ...r,
            signal: r.reorder_flag && r.overstock_flag
                ? 'Cả hai cờ'
                : r.reorder_flag ? 'Có cờ bổ sung' : r.overstock_flag ? 'Có cờ dư tồn' : 'Không có tín hiệu'
        })),
        'signal',
        ['n']
    );
    bExport(daily.map(({ name, ...r }) => ({
        Date: name,
        Stock: r.stock_on_hand,
        Received: r.units_received,
        Sold: r.units_sold,
        SKU: r.n,
        Stockout: r.stockout_flag,
        MeanFillRate: r.fill_rate / r.n,
        MeanDaysOfSupply: r.days_of_supply / r.n,
        MeanSellThrough: r.sell_through_rate / r.n
    })));
    // 1. Chỉ số tồn kho
    const kpiCards = bMetrics(
        bKpi('TỒN KHO GHI NHẬN', fmt(bSum(snapshot, 'stock_on_hand')), `Snapshot ${date(last)}`, 'inventory'),
        bKpi(
            'MÃ HÀNG HẾT HÀNG',
            fmt(bSum(
                snapshot,
                'stockout_flag'
            )),
            `${fmt(snapshot.length)} mã quan sát cuối kỳ`,
            'inventory'
        ),
        bKpi(
            'TỶ LỆ ĐÁP ỨNG TB',
            bRate(bDiv(
                bSum(
                    rows,
                    'fill_rate'
                ),
                rows.length
            )),
            'Trung bình trên dòng snapshot',
            'verified'
        ),
        bKpi(
            'SỐ NGÀY DỰ TRỮ TB',
            bDays(bDiv(
                bSum(
                    rows,
                    'days_of_supply'
                ),
                rows.length
            )),
            `Trung vị: ${bDays(bMedian(rows.map(r => r.days_of_supply)))}`,
            'timer'
        )
    );

    // 2. Tồn kho tại các mốc snapshot
    const stockTrend = bTrend(
        'Tồn kho theo snapshot',
        'Không cộng tồn qua các tháng',
        daily.map(r => ({
            Date: r.name,
            'Tồn ghi nhận': r.stock_on_hand
        })),
        ['Tồn ghi nhận'],
        false,
        fmt
    );

    // 3. Lượng nhập và bán
    const movementTrend = bTrend(
        'Nhập và bán ghi nhận',
        'Units_received và Units_sold theo kỳ snapshot',
        daily.map(r => ({
            Date: r.name,
            'Nhập': r.units_received,
            'Bán': r.units_sold
        })),
        [
            'Nhập',
            'Bán'
        ],
        false,
        fmt
    );

    // 4. Cơ cấu tồn theo danh mục và Segment
    const categoryAndSegment = bGrid(
        card(
            'Tồn theo danh mục',
            'Snapshot ' + date(last),
            vizTreemap(
                bVizRows(categories, 'stock_on_hand'),
                'Số lượng tồn'
            )
        ),
        card(
            'Tồn theo Segment',
            'Snapshot ' + date(last),
            vizTreemap(
                bVizRows(
                    segments,
                    'stock_on_hand'
                ),
                'Số lượng tồn'
            )
        )
    );

    // 5. Tín hiệu tồn kho và sản phẩm tồn cao
    const signalsAndTopStock = bGrid(
        card('Tín hiệu tồn kho', 'Số dòng snapshot theo tổ hợp cờ', bVizDonut(signals, 'n')),
        card(
            'Top 10 mã có tồn cao',
            'Snapshot ' + date(last),
            bVizRank(
                top,
                'stock_on_hand',
                10,
                {
                    lollipop: true,
                    caption: 'Số lượng tồn'
                }
            )
        )
    );

    // 6. Chỉ báo vận hành
    const inventoryDetails = card(
        'Chỉ báo vận hành theo danh mục',
        'Trung bình trên các dòng quan sát trong kỳ',
        bTable(
            [
                'Danh mục',
                'Snapshot SKU',
                'Stockout days',
                'Fill Rate TB',
                'Days of Supply TB',
                'Sell-through TB',
                'Overstock',
                'Reorder'
            ],
            bGroups(
                tagged,
                'category',
                keys
            )
                .map(r => [
                    r.name,
                    fmt(r.n),
                    fmt(r.stockout_days),
                    bRate(bDiv(r.fill_rate, r.n)),
                    bDays(bDiv(r.days_of_supply, r.n)),
                    bRate(bDiv(r.sell_through_rate, r.n)),
                    fmt(r.overstock_flag),
                    fmt(r.reorder_flag)
                ])
        )
    );

    // 7. Độ phủ dữ liệu và tỷ lệ bán
    const coverageAndSellThrough = bGrid(
        card(
            'Độ phủ quan sát theo tháng',
            'Số mã có bản ghi tại từng mốc',
            lineChart(
                daily.map(r => ({
                    Date: r.name,
                    'SKU quan sát': r.n
                })),
                ['SKU quan sát'],
                220,
                colors,
                false,
                { axisFormat: fmt }
            )
        ),
        card(
            'Tỷ lệ bán trên lượng sẵn có',
            'Trung bình chỉ số nguồn theo danh mục',
            bVizColumns(
                bGroups(
                    tagged,
                    'category',
                    keys
                ).map(r => ({
                    ...r,
                    rate: 100 * bDiv(r.sell_through_rate, r.n)
                })),
                'rate',
                {
                    caption: 'Tỷ lệ bán',
                    format: v => fmt(v, 1) + '%',
                    axis: v => fmt(v) + '%',
                    oneColor: true
                }
            )
        )
    );

    // 8. Số ngày–sản phẩm hết hàng
    const stockoutChart = card(
        'Số ngày hết hàng ghi nhận',
        'Tổng ngày–sản phẩm trên các bản ghi trong kỳ',
        bVizRank(
            bGroups(
                tagged,
                'category',
                keys
            ),
            'stockout_days',
            4,
            {
                format: v => fmt(v) + ' ngày',
                caption: 'Ngày–sản phẩm'
            }
        )
    );

    // Ghép các phần theo thứ tự hiển thị trên dashboard.
    return [
        kpiCards,
        stockTrend,
        movementTrend,
        categoryAndSegment,
        signalsAndTopStock,
        inventoryDetails,
        coverageAndSellThrough,
        stockoutChart
    ].join('');
}
