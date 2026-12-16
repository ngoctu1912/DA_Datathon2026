'use strict';
// TRANG PHÂN TÍCH KINH DOANH — bộ lọc ngày dùng chung cho 6 nghiệp vụ.

function customerDateFilter(start, end) {
    return `<form id="customers-date-form" class="overview-date-filter">
        <label for="customers-start">Từ ngày<input class="select" type="date" id="customers-start" min="${esc(D.dates.start)}" max="${esc(D.dates.end)}" value="${esc(start)}" required></label>
        <label for="customers-end">Đến ngày<input class="select" type="date" id="customers-end" min="${esc(D.dates.start)}" max="${esc(D.dates.end)}" value="${esc(end)}" required></label>
        <button class="primary" type="submit">Áp dụng</button>
        <button class="soft" type="button" data-action="customersReset">Đặt lại</button>
    </form>`;
}

function business() {
    const start = state.customersStart || D.dates.start, end = state.customersEnd || D.dates.end;
    const tab = state.businessTab;
    let filters = '';
    // Không áp bộ lọc giao dịch cho các nguồn độc lập; chỉ hiển thị bộ lọc có ý nghĩa.
    if (tab === 'sales')
        filters = option('cat', [['all', 'Danh mục: Tất cả'], ...D.categories], state.cat)
            + option('region', [['all', 'Khu vực: Tất cả'], ...D.regions], state.region)
            + option(
                'status',
                [['all', 'Trạng thái: Tất cả'], ...D.statuses.map(s => [s, label(s)])],
                state.status
            );
    if (tab === 'inventory')
        filters = option('inventoryCategory', [['all', 'Danh mục: Tất cả'], ...D.categories], state.inventoryCategory);
    const csvLabel = {
        sales: 'Xuất xu hướng CSV',
        people: 'Xuất thành phố CSV',
        orders: 'Xuất xu hướng CSV',
        returns: 'Xuất xu hướng CSV',
        inventory: 'Xuất snapshot CSV',
        marketing: 'Xuất so sánh CSV'
    }[tab];
    // Các bộ lọc phụ nằm trong một menu để không chiếm thêm hàng.
    const activeFilters = tab === 'sales'
        ? [state.cat, state.region, state.status].filter(value => value !== 'all').length
        : tab === 'inventory' && state.inventoryCategory !== 'all' ? 1 : 0;
    const filterMenu = filters ? `
        <details class="business-filter-menu">
            <summary class="${activeFilters ? 'has-filters' : ''}">
                <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10m-7 6h4"/></svg>
                Bộ lọc${activeFilters ? ` (${activeFilters})` : ''}
            </summary>
            <div class="business-filter-panel customers-dimension-filters">${filters}</div>
        </details>` : '';
    // Hàng 1: tiêu đề, khoảng ngày, Làm mới. Hàng 2: nghiệp vụ và thao tác.
    const header = `
        <div class="customers-page-head">
            <div class="business-heading">
                <div class="business-title">
                    <button type="button" class="mobile" id="nav-toggle"
                        aria-label="Mở menu" aria-controls="sidebar" aria-expanded="false">☰</button>
                    <div class="page-title-text">
                        <h1>Phân tích kinh doanh</h1>
                    </div>
                </div>
                ${customerDateFilter(start, end)}
                <button type="button" id="refresh" class="soft business-refresh" data-action="refresh">
                    ${icon('refresh')} Làm mới
                </button>
            </div>
            <div class="business-toolbar">
                <div class="business-nav">${tabs('businessTab', businessTabs, tab)}</div>
                <div class="business-actions">
                    ${filterMenu}
                    <button type="button" class="outline business-export" data-action="export"
                        title="${esc(csvLabel)}" aria-label="${esc(csvLabel)}">${icon('file_download')} Xuất CSV</button>
                </div>
            </div>
        </div>`;
    const detail = businessDetails[tab];
    if (!detail && !detailLoading.has(tab) && !detailErrors[tab])
        loadBusinessDetail(tab);
    if (tab === 'sales' && !rangeData && !rangeLoading && !rangeError)
        loadBusinessRanges();
    const error = detailErrors[tab] || (tab === 'sales' ? rangeError : null);
    if (error) {
        bExport([]);
        return header + `<div class="card error">Không đọc được dữ liệu: ${esc(error)}. Nhấn Làm mới để thử lại.</div>`;
    }
    if (!detail || (tab === 'sales' && !rangeData)) {
        bExport([]);
        return header + '<div class="card">Đang tải dữ liệu phân tích…</div>';
    }
    const view = {
        sales: salesView,
        people: peopleView,
        orders: ordersView,
        returns: returnsView,
        inventory: inventoryView,
        marketing: marketingView
    }[tab];
    return header + view(detail, start, end);
}
