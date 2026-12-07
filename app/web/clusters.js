'use strict';

// TRANG PHÂN CỤM KHÁCH HÀNG
const clusterAlgorithms = [
    ['main', 'K-Means (Đã chọn)'],
    ['K-Means', 'K-Means (Thực nghiệm)'],
    ['Hierarchical', 'Hierarchical'],
    ['GMM', 'GMM'],
    ['DBSCAN', 'DBSCAN']
];

const clusterWindows = [
    ['all', 'Tất cả khách hàng'],
    ['30', 'Trong 30 ngày'],
    ['90', '31 – 90 ngày'],
    ['365', '91 – 365 ngày'],
    ['old', 'Trên 365 ngày']
];

// 1. Chọn mô hình gốc và tập khách hàng phù hợp hai điều kiện lọc.
// Không huấn luyện lại, không tính lại Silhouette hay Davies–Bouldin.
function selectedClusterModel() {
    const main = state.clusterAlgorithm === 'main';
    const key = main
        ? 'main'
        : `${state.clusterAlgorithm}-${state.clusterAlgorithm === 'DBSCAN' ? 0 : state.clusterK}`;

    const original = main ? D.cluster : D.clusterViews?.[key];
    const filterKey = `${state.clusterWindow}:${state.clusterSegment}`;
    const filtered = filterKey === 'all:all'
        ? original
        : D.clusterFilteredViews?.[key]?.[filterKey];

    return { main, key, original, filtered };
}

// 2. Bốn bộ lọc cùng hàng trên màn hình đủ rộng.
function clusterField(title, id, control) {
    return `<label class="cluster-filter-field" for="${id}">
        <span>${esc(title)}</span>
        ${control}
    </label>`;
}

function clusterControls(main, original, available) {
    const model = state.clusterAlgorithm;
    const dbscan = model === 'DBSCAN';
    const options = main || dbscan
        ? [[main ? '3' : '0', main ? 'K = 3' : `Tự xác định (${original?.actualK ?? '—'} cụm)`]]
        : Object.keys(D.clusterViews || {})
            .filter(key => key.startsWith(`${model}-`))
            .map(key => Number(key.split('-').at(-1)))
            .sort((a, b) => a - b)
            .map(k => [k, `K = ${k}`]);

    const k = option('clusterK', options, dbscan ? '0' : state.clusterK);
    const kControl = main || dbscan ? k.replace('<select ', '<select disabled ') : k;
    const segmentOptions = [
        ['all', 'Tất cả phân cụm'],
        ...(original?.segments || []).map(s => [
            s.rawCluster ?? s.cluster,
            main
                ? ['Giá trị tích lũy thấp', 'Giá trị trung gian', 'Giá trị tích lũy cao'][s.rawCluster ?? s.cluster]
                : s.name
        ])
    ];

    return `<div class="cluster-toolbar">
        ${clusterField('Mô hình phân cụm', 'clusterAlgorithm', option('clusterAlgorithm', clusterAlgorithms, model))}
        ${clusterField('Số cụm', 'clusterK', kControl)}
        ${clusterField('Lần mua gần nhất', 'clusterWindow', option('clusterWindow', clusterWindows, state.clusterWindow))}
        ${clusterField('Phân cụm khách hàng', 'clusterSegment', option('clusterSegment', segmentOptions, state.clusterSegment))}
        <button type="button" class="primary cluster-export" data-action="export" ${available ? '' : 'disabled'}>
            ${icon('file_download')} Xuất phân cụm
        </button>
    </div>`;
}

// 3. KPI phản ánh tập khách đang xem; chỉ số ML thuộc mô hình gốc.
function clusterMetrics(c, original, main) {
    const visible = c?.actualK ?? 0;
    const n = c?.n ?? 0;
    const active = c?.active60 ?? 0;
    const scope = main ? `${fmt(original.n)} khách đủ điều kiện` : `Mẫu RFM ${fmt(original.n)} khách`;
    const db = original.db == null ? 'Không có Davies–Bouldin' : `Davies–Bouldin: ${fmt(original.db, 4)}`;
    return `<div class="grid four">
        ${metric('TỔNG KHÁCH HÀNG', fmt(n), scope, 'groups')}
        ${metric('KHÁCH HOẠT ĐỘNG', fmt(active), n ? pct(active / n) + ' có Recency ≤ 60 ngày' : 'Không có khách phù hợp', 'groups')}
        ${metric('SỐ CỤM HIỂN THỊ', `${visible}/${original.actualK} cụm`, c?.noise ? `${fmt(c.noise)} điểm nhiễu | không tính là cụm` : 'Theo mô hình đã chọn', 'group_work')}
        ${metric('SILHOUETTE SCORE', fmt(original.silhouette, 4), db + ' | mô hình gốc', 'verified')}
    </div>`;
}

// 4. Kết xuất trang; tổ hợp rỗng không được tự động thay bằng dữ liệu toàn tập.
function clusters() {
    const { main, original, filtered: c } = selectedClusterModel();

    const algo = main ? 'K-Means' : state.clusterAlgorithm;

    // Tiêu đề và bộ lọc phân cụm khách hàng
    const header = head(
        'Phân cụm khách hàng',
        '',
        clusterControls(main, original, Boolean(c?.n))
    );

    exportRows = [];

    if (!original) {
        return header + '<div class="card empty">Không có kết quả cho cấu hình đã chọn.</div>';
    }

    const metrics = clusterMetrics(c, original, main);
    if (!c?.n) {
        const message = c === null
            ? 'Không có khách hàng phù hợp với bộ lọc.'
            : 'Chưa có dữ liệu cho tổ hợp bộ lọc này.';
        return header + metrics + `<div class="card empty">${message}</div>`;
    }

    // Xuất bảng tổng hợp đúng mô hình và bộ lọc hiện tại.
    exportRows = c.segments.map(s => ({
        model: algo,
        model_k: original.actualK,
        recency_filter: clusterWindows.find(([v]) => v === state.clusterWindow)?.[1],
        cluster: s.rawCluster ?? s.cluster,
        segment: s.name,
        customers: s.n,
        recency_median: s.R,
        frequency_median: s.F,
        monetary_median: s.M,
        net: s.net
    }));

    const pca = card(
        'Phân tán cụm khách hàng (2D PCA Cluster Map)',
        main ? 'Dữ liệu RFM của khách hàng đủ điều kiện' : c.source,
        pcaChart(c)
            + `<div class="chart-footer"><span>Hai trục PCA giải thích ${pct(c.variance.reduce((a, b) => a + b, 0))} phương sai của tập fit.</span><span>${fmt(c.pca.length)} điểm hiển thị</span></div>`,
        legend(c.segments.map(s => s.name), c.segments.map(s => colors[s.cluster % colors.length]))
    );

    const rfm = card(
        'Phân bố chỉ số RFM',
        'Số khách theo các khoảng giá trị',
        histChart(c.hist[state.hist], c),
        tabs('hist', [['Recency', 'Recency (R)'], ['Frequency', 'Frequency (F)'], ['Monetary', 'Monetary (M)']], state.hist)
    );

    const composition = card(
        'Tỷ trọng từng phân khúc khách hàng',
        'Quy mô khách hàng phù hợp bộ lọc',
        donut(c.segments.map(s => ({
            name: s.name,
            n: s.n,
            color: colors[s.cluster % colors.length]
        })), fmt(c.n))
    );

    return header
        + metrics
        + pca
        + `<div class="grid two">${rfm}${composition}</div>`;
}