'use strict';

// Giao diện xếp hạng: một màu, thanh luôn bắt đầu từ 0.
function salesRankingCard(ranked, metricKey, rankType, format) {
    const rankingItems = ranked
        .filter(r => Number.isFinite(r[metricKey]) && r[metricKey] >= 0)
        .slice(0, rankType === 'products' ? 5 : 12);

    const maxRankValue = Math.max(
        1,
        ...rankingItems.map(r => r[metricKey])
    );

    // Các thanh tỷ lệ thuận với giá trị, không cắt trục.
    const rankingContent = rankingItems.length
        ? rankingItems.map((r, i) => `
            <div class="sales-ranking-item" tabindex="0">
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
        `).join('')
        : '<div class="empty">Không có dữ liệu phù hợp.</div>';

    const rankingTabs = tabs('rankingTab', [
        ['products', 'Top 5 sản phẩm'],
        ['categories', 'Danh mục'],
        ['segments', 'Segment']
    ], rankType);

    const metricSelect = option('salesMetric', [
        ['Revenue', 'Revenue'],
        ['Net', 'Net'],
        ['Quantity', 'Số lượng']
    ], metricKey);

    // Giữ lớp bar-hover-group để cơ chế phóng to vẫn nhận diện thẻ.
    return card(
        'Top sản phẩm & danh mục bán chạy',
        '',
        `
        <div class="sales-ranking-toolbar">
            ${rankingTabs}
            ${metricSelect}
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
}
