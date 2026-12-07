'use strict';
// BÀI TOÁN 1 — 6 nghiệp vụ, nạp dữ liệu riêng theo tab.
const businessTabs = [
    ['sales', 'Bán hàng'],
    ['people', 'Khách hàng'],
    ['orders', 'Đơn hàng'],
    ['returns', 'Hoàn trả'],
    ['inventory', 'Tồn kho'],
    ['marketing', 'Marketing']
];
const businessDetails = {}, detailLoading = new Set(), detailErrors = {};

async function loadBusinessDetail(tab) {
    if (businessDetails[tab] || detailLoading.has(tab))
        return;
    detailLoading.add(tab);
    delete detailErrors[tab];
    try {
        const data = await fetchBusinessJson(`business_${tab}.json`);
        if (data.schemaVersion !== 1 || !Array.isArray(data.snapshots))
            throw Error('Sai cấu trúc dữ liệu');
        businessDetails[tab] = data;
    }
    catch (error) {
        detailErrors[tab] = error.message;
    }
    finally {
        detailLoading.delete(tab);
        if (route === 'customers' && state.businessTab === tab)
            render();
    }
}
// HÀM TỔNG HỢP VÀ TRÌNH BÀY CHUNG
const bSum = (rows, field) => rows.reduce((sum, r) => sum + (Number.isFinite(r[field]) ? r[field] : 0), 0);
const bDiv = (a, b) => b ? a / b : null;
const bPercent = (a, b) => b ? pct(a / b) : '—';
const bNumber = n => fmt(n, 2);
const bMoney = n => money(n);
const bDays = n => n == null ? '—' : `${fmt(n, 1)} ngày`;
const bRate = n => n == null ? '—' : pct(n);
const bMedian = values => { const a = values.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? (a[Math.floor((a.length - 1) / 2)] + a[Math.ceil((a.length - 1) / 2)]) / 2 : null; };
const bRange = (rows, key, start, end) => rows.filter(r => r[key] >= start && r[key] <= end);
const bGrid = (...cards) => `<div class="grid two business-grid">${cards.join('')}</div>`;
const bMetrics = (...cards) => `<div class="grid four">${cards.join('')}</div>`;

function bKpi(title, value, note, ic = 'insights') { return metric(title, value, note, ic); }

function bGroups(rows, field, keys) {
    const groups = new Map();
    for (const r of rows) {
        const name = String(r[field]);
        if (!groups.has(name))
            groups.set(name, { name, ...Object.fromEntries(keys.map(k => [k, 0])) });
        const target = groups.get(name);
        keys.forEach(k => {
            if (Number.isFinite(r[k]))
                target[k] += r[k];
        });
    }
    return [...groups.values()];
}

function bTime(rows, field, keys, grain = state.grain) {
    return bGroups(
        rows.map(
            r => {
                const d = r[field];
                const key = grain === 'day' ? d : grain === 'year' ? d.slice(0, 4)
                    : grain === 'quarter' ? `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}` : d.slice(0, 7);
                return { ...r, period: key };
            }
        ),
        'period',
        keys
    ).sort(
        (a, b) => a.name.localeCompare(b.name)
    ).map(
        ({ name, ...r }) => ({ Date: name, ...r })
    );
}

function bBars(rows, field, format = fmt, max = 12) {
    const r = rows.filter(x => Number.isFinite(x[field]) && x[field] >= 0).sort((a, b) => b[field] - a[field]).slice(
        0,
        max
    );
    return r.length ? bars(r.map(x => ({ name: label(x.name), n: x[field], text: format(x[field]) })), { readout: false }) : '<div class="empty">Không có dữ liệu phù hợp.</div>';
}

function bOrderedBars(rows, field, format = fmt) {
    return rows.length ? bars(
        rows.map(x => ({ name: label(x.name), n: x[field], text: format(x[field]) })),
        { readout: false }
    ) : '<div class="empty">Không có dữ liệu phù hợp.</div>';
}

function bColumns(rows, field, { format = fmt, max = 8, labelPrefix = 'Giá trị', unitMode = 'auto', unitLabel = '' } = {}) {
    const r = rows.filter(x => Number.isFinite(x[field]) && x[field] >= 0).sort((a, b) => b[field] - a[field]).slice(
        0,
        max
    );
    return r.length
        ? verticalBarChart(
            r.map(
                (x, i) => ({ name: label(x.name), n: x[field], text: format(x[field]), color: colors[i % colors.length] })
            ),
            {
                labelPrefix,
                valueFormatter: format,
                unitMode,
                unitLabel
            }
        )
        : '<div class="empty">Không có dữ liệu phù hợp.</div>';
}

function bHorizontal(rows, field, { format = fmt, max = 8, labelPrefix = 'Giá trị', axisFormatter = null, singleHue = false, emphasizeFirst = false } = {}) {
    const r = rows.filter(x => Number.isFinite(x[field]) && x[field] >= 0).sort((a, b) => b[field] - a[field]).slice(
        0,
        max
    );
    if (!r.length)
        return '<div class="empty">Không có dữ liệu phù hợp.</div>';
    return horizontalBarChart(
        r.map(
            (x, i) => ({
                name: label(x.name),
                n: x[field],
                text: format(x[field]),
                color: singleHue
                    ? (emphasizeFirst && i === 0 ? '#3551d5' : '#cfd8fb')
                    : colors[i % colors.length]
            })
        ),
        {
            labelPrefix,
            valueFormatter: format,
            axisFormatter
        }
    );
}
// Chuyển dữ liệu đã tổng hợp sang dạng biểu đồ, không đổi công thức nghiệp vụ.
const bVizLabel = name => ({
    organic_search: 'Tìm kiếm tự nhiên',
    paid_search: 'Tìm kiếm trả phí',
    social_media: 'Mạng xã hội',
    email_campaign: 'Email',
    referral: 'Giới thiệu',
    direct: 'Trực tiếp',
    credit_card: 'Thẻ tín dụng',
    paypal: 'PayPal',
    cod: 'COD',
    apple_pay: 'Apple Pay',
    bank_transfer: 'Chuyển khoản',
    mobile: 'Điện thoại',
    desktop: 'Máy tính',
    tablet: 'Máy tính bảng',
    changed_mind: 'Đổi ý',
    percentage: 'Theo phần trăm',
    fixed: 'Số tiền cố định',
    East: 'Miền Đông',
    Central: 'Miền Trung',
    West: 'Miền Tây'
})[name] || label(name);
const bVizRows = (rows, field) => rows.filter(r => r[field] != null && Number.isFinite(r[field])).map(
    r => ({ name: bVizLabel(r.name), n: r[field] })
);
const bVizDonut = (rows, field) => { const items = vizValid(bVizRows(rows, field)); return items.some(r => r.n > 0) ? donut(items, fmt(bSum(items, 'n'))) : vizEmpty(); };
const bVizColumns = (rows, field, options = {}) => vizColumns(bVizRows(rows, field), options);
const bVizRank = (rows, field, limit, options = {}) => vizRank(vizTop(bVizRows(rows, field), limit), options);

function bCustomerValue(repeat, customers, net) {
    return `<div class="customer-value-layout">${[
        ['repeat', 'Tỷ lệ mua lại', bPercent(repeat, customers)],
        ['shopping_bag', 'Net/khách', money(bDiv(net, customers))],
        ['payments', 'Tổng Net', money(net)]
    ].map(
        ([ic, title, value]) => `<div class="customer-value-row"><span class="customer-value-icon">${icon(ic)}</span><span>${esc(title)}</span><strong>${esc(value)}</strong></div>`
    ).join(
        ''
    )}</div>`;
}

function bReturnPareto(rows) {
    const r = vizTop(bVizRows(rows, 'lines'));
    const total = bSum(r, 'n');
    if (!total)
        return vizEmpty();
    let acc = 0;
    return vizColumns(
        r,
        { caption: 'Số dòng hoàn trả', oneColor: true, cumulative: r.map(x => 100 * (acc += x.n) / total) }
    );
}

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
            cumulative: [...values, 100]
        }
    );
}

function bTable(headers, rows) {
    if (!rows.length)
        return '<div class="empty">Không có dữ liệu phù hợp.</div>';
    return table(headers, rows.map(r => r.map(esc)));
}

function bTrend(title, sub, rows, keys, controls = true, axisFormat = money) {
    return card(
        title,
        sub,
        lineChart(rows, keys, 280, colors, true, { axisFormat }),
        `<div class="business-chart-tools">${controls ? tabs(
            'grain',
            [['day', 'Ngày'], ['month', 'Tháng'], ['quarter', 'Quý'], ['year', 'Năm']],
            state.grain
        ) : ''}${legend(keys)}</div>`
    );
}

function bExport(rows) { exportRows = rows; }

function bEmpty() { bExport([]); return '<div class="card empty">Không có dữ liệu trong khoảng ngày đã chọn.</div>'; }
// Các biểu đồ bổ sung: số liệu hiển thị trực tiếp, không lặp tooltip.
// Các bảng lịch sử trong notebook chỉ dùng cho chỉ tiêu không thể tính lại
// từ dữ liệu tổng hợp. Không hiển thị chúng như kết quả của bộ lọc ngày.
const bFullPeriod = (start, end) => start === D.dates.start && end === D.dates.end;
const bSourceRows = (data, title) => data.snapshots.find(s => s.title === title)?.rows?.slice(1) || [];
const bParseVN = value => Number(String(value).replaceAll('.', '').replace(',', '.').replace('%', ''));
// Thanh so sánh có trục 0 ở giữa, dùng cho tăng trưởng và hệ số tương quan.

function bSignedBars(rows, format = value => fmt(value, 1) + '%', fixedMax = null) {
    const valid = rows.filter(r => Number.isFinite(r.n));
    if (!valid.length)
        return '<div class="empty">Không đủ dữ liệu để so sánh.</div>';
    const max = fixedMax || Math.max(...valid.map(r => Math.abs(r.n)), 0.01);
    return `<div class="business-signed">${valid.map(
        r => {
            const width = Math.min(50, 50 * Math.abs(r.n) / max);
            return `<div class="business-signed-row"><span>${esc(r.name)}</span>
            <div class="business-signed-track"><i class="${r.n < 0 ? 'negative' : 'positive'}"
                style="left:${r.n < 0 ? 50 - width : 50}%;width:${width}%"></i></div>
            <b>${esc(format(r.n))}</b></div>`;
        }
    ).join(
        ''
    )}</div>`;
}
// Doanh thu bình quân mỗi ngày trong từng tháng, tránh so tháng thiếu ngày
// với tổng của tháng đầy đủ. Ô trống nghĩa là nằm ngoài khoảng đang chọn.

function bSeasonHeatmap(series) {
    const groups = bGroups(
        series.map(r => ({ ...r, month: r.Date.slice(0, 7), days: 1 })),
        'month',
        ['Revenue', 'days']
    );
    const cells = new Map(groups.map(r => [r.name, r.Revenue / r.days]));
    const years = [...new Set(groups.map(r => r.name.slice(0, 4)))].sort();
    const max = Math.max(1, ...cells.values());
    const months = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
    return `<div class="business-heat-scroll"><div class="business-heatmap">
        <span></span>${months.map(m => `<span>T${+m}</span>`).join('')}
        ${years.map(
        y => `<b>${y}</b>${months.map(
            m => {
                const v = cells.get(y + '-' + m);
                if (v === undefined)
                    return '<span class="heat-cell heat-empty">—</span>';
                const ratio = Math.max(0, Math.min(1, v / max));
                return `<span class="heat-cell" style="background:rgba(70,95,212,${0.09 + 0.86 * ratio});color:${ratio > 0.62 ? '#fff' : '#172b50'}">${fmt(v / 1e6, 2)}</span>`;
            }
        ).join(
            ''
        )}`
    ).join(
        ''
    )}</div></div><div class="heat-legend"><span>Thấp</span><i></i><span>Cao</span></div>`;
}
// So sánh các nhóm trên cùng thang đo (không dùng chung trục cho khác đơn vị).

function bComparison(rows, field, formatter) {
    return bOrderedBars(
        rows.filter(r => Number.isFinite(r[field])).map(r => ({ ...r, name: r.name })),
        field,
        formatter
    );
}