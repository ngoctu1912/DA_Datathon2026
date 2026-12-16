'use strict';
// BÀI TOÁN 1 — Dữ liệu tổng hợp theo ngày, tải khi mở trang lần đầu.
let rangeData = null;
let rangeLoading = false;
let rangeError = null;
let lastBusinessQuery = null;
const DAY_MS = 86400000;
// Nạp file tổng hợp nén GZIP, giúp triển khai web tĩnh không quá nặng.
// Hỗ trợ trình duyệt hiện đại; nếu server tự giải nén, đọc JSON trực tiếp.

async function fetchBusinessJson(filename) {
    const res = await fetch('data/' + filename + '.gz', { cache: 'no-store' });
    if (!res.ok)
        throw new Error(`HTTP ${res.status}`);
    const bytes = await res.arrayBuffer();
    const header = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
    if (header[0] === 31 && header[1] === 139) {
        if (typeof DecompressionStream === 'undefined')
            throw new Error('Trình duyệt chưa hỗ trợ giải nén GZIP. Vui lòng cập nhật trình duyệt.');
        const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Response(stream).json();
    }
    return JSON.parse(new TextDecoder().decode(bytes));
}

async function loadBusinessRanges() {
    if (rangeData || rangeLoading)
        return;
    rangeLoading = true;
    rangeError = null;
    try {
        const data = await fetchBusinessJson('business_data.json');
        if (data.schemaVersion !== 2 || data.start !== D.dates.start || data.end !== D.dates.end
            || !data.orderCounts || !Array.isArray(data.productDaily) || !Array.isArray(data.promoDaily)) {
            throw new Error('Dữ liệu bộ lọc không tương thích với dashboard.');
        }
        rangeData = data;
        lastBusinessQuery = null;
    }
    catch (error) {
        rangeError = error.message;
    }
    finally {
        rangeLoading = false;
        if (route === 'customers')
            render();
    }
}
// Tìm các dòng nằm trong khoảng ngày (cả hai đầu mốc).

function dayLowerBound(rows, day) {
    let left = 0;
    let right = rows.length;
    while (left < right) {
        const middle = Math.floor((left + right) / 2);
        if (rows[middle][0] < day)
            left = middle + 1;
        else
            right = middle;
    }
    return left;
}

function businessRange(start, end, category, region, status) {
    const data = rangeData;
    const key = [start, end, category, region, status].join('|');
    if (lastBusinessQuery?.key === key)
        return lastBusinessQuery.result;
    const origin = Date.parse(data.start);
    const first = (Date.parse(start) - origin) / DAY_MS;
    const last = (Date.parse(end) - origin) / DAY_MS;
    if (!Number.isInteger(first) || !Number.isInteger(last) || first < 0 || first > last || end > data.end) {
        throw new Error('Khoảng ngày không hợp lệ.');
    }
    const categoryCode = category === 'all' ? -1 : data.categories.indexOf(category);
    const regionCode = region === 'all' ? -1 : data.regions.indexOf(region);
    const statusCode = status === 'all' ? -1 : data.statuses.indexOf(status);
    const match = (value, selected) => selected === -1 || value === selected;
    // 1. Đếm đơn, khách, đơn hoàn trả và lý do hoàn trả không nhân bản.
    const result = {
        start,
        end,
        orders: 0,
        customers: 0,
        returns: 0,
        revenue: 0,
        cogs: 0,
        discount: 0,
        net: 0,
        status: {},
        reasons: {},
        top: [],
        categoryRevenue: [],
        series: [],
        topCategory: 'Không ghi nhận',
        topShare: 0,
        promo: 'Không ghi nhận',
        promoRevenue: 0,
        stockout: null,
        inventoryDate: null
    };
    const statusCounts = new Array(data.statuses.length).fill(0);
    const reasonCounts = new Array(data.reasons.length).fill(0);
    const orderRows = data.orderCounts[[category, region, status].join('|')] || [];
    for (let i = dayLowerBound(orderRows, first); i < orderRows.length && orderRows[i][0] <= last; i++) {
        const row = orderRows[i];
        result.orders += row[1];
        result.returns += row[2];
        for (let j = 0; j < statusCounts.length; j++)
            statusCounts[j] += row[3 + j];
        for (let j = 0; j < reasonCounts.length; j++)
            reasonCounts[j] += row[3 + statusCounts.length + j];
        // Ngày xuất hiện trước nhỏ hơn đầu kỳ => khách xuất hiện lần đầu trong kỳ.
        result.customers += row.at(-2) + countBefore(row.at(-1), first);
    }
    const rankedCounts = (names, counts) => Object.fromEntries(
        names.map((name, i) => [name, counts[i]])
            .filter(([, n]) => n > 0).sort(
                (a, b) => b[1] - a[1]
            )
    );
    result.status = rankedCounts(data.statuses, statusCounts);
    result.reasons = rankedCounts(data.reasons, reasonCounts);
    // 2. Doanh thu, giá vốn và giảm giá theo dòng hàng đã tổng hợp.
    const daily = Array.from(
        { length: last - first + 1 },
        (_, i) => ({
            Date: new Date(origin + (first + i) * DAY_MS).toISOString().slice(0, 10),
            Revenue: 0,
            COGS: 0
        })
    );
    const productTotals = new Float64Array(data.productKeys.length);
    const productSeen = new Uint8Array(data.productKeys.length);
    const categoryTotals = new Float64Array(data.categories.length);
    const categorySeen = new Uint8Array(data.categories.length);
    const rows = data.productDaily;
    for (let i = dayLowerBound(rows, first); i < rows.length && rows[i][0] <= last; i++) {
        const [day, r, s, product, revenue, cogs, discount] = rows[i];
        const cat = data.productKeys[product][1];
        if (!match(r, regionCode) || !match(s, statusCode) || !match(cat, categoryCode))
            continue;
        daily[day - first].Revenue += revenue;
        daily[day - first].COGS += cogs;
        result.revenue += revenue;
        result.cogs += cogs;
        result.discount += discount;
        productTotals[product] += revenue;
        productSeen[product] = 1;
        categoryTotals[cat] += revenue;
        categorySeen[cat] = 1;
    }
    result.net = result.revenue - result.discount;
    result.series = daily;
    result.top = data.productKeys.map(
        ([name, cat], i) => ({
            product_name: name,
            category: data.categories[cat],
            Revenue: productTotals[i],
            index: i
        })
    ).filter(
        item => productSeen[item.index]
    ).sort(
        (a, b) => b.Revenue - a.Revenue
    ).slice(
        0,
        12
    );
    result.categoryRevenue = data.categories.map((name, i) => ({ name, n: categoryTotals[i], index: i }))
        .filter(
            item => categorySeen[item.index]
        ).sort(
            (a, b) => b.n - a.n
        );
    if (result.categoryRevenue.length) {
        result.topCategory = result.categoryRevenue[0].name;
        result.topShare = result.revenue ? result.categoryRevenue[0].n / result.revenue : 0;
    }
    // 3. Khuyến mãi: cộng đúng các dòng có promo_id trong kỳ.
    const promoTotals = new Float64Array(data.promoNames.length);
    const promoSeen = new Uint8Array(data.promoNames.length);
    const promoRows = data.promoDaily;
    for (let i = dayLowerBound(promoRows, first); i < promoRows.length && promoRows[i][0] <= last; i++) {
        const [, c, r, s, promo, revenue] = promoRows[i];
        if (!match(c, categoryCode) || !match(r, regionCode) || !match(s, statusCode))
            continue;
        promoTotals[promo] += revenue;
        promoSeen[promo] = 1;
    }
    for (let i = 0; i < promoTotals.length; i++) {
        if (promoSeen[i] && (result.promo === 'Không ghi nhận' || promoTotals[i] > result.promoRevenue)) {
            result.promo = data.promoNames[i];
            result.promoRevenue = promoTotals[i];
        }
    }
    // 4. Tồn kho là ảnh chụp toàn hệ thống gần nhất tại hoặc trước cuối kỳ.
    const snapshot = data.inventory.findLast(([day]) => day <= end);
    if (snapshot)
        [result.inventoryDate, result.stockout] = snapshot;
    lastBusinessQuery = { key, result };
    return result;
}

function businessData() {
    return businessRange(
        state.customersStart || D.dates.start,
        state.customersEnd || D.dates.end,
        state.cat,
        state.region,
        state.status
    );
}