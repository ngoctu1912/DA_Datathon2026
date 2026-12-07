'use strict';
// PHÓNG TO BIỂU ĐỒ — dùng lại chính card đang hiển thị.
// Không sao chép dữ liệu, không tạo trùng ID và không mất sự kiện hover/tab.
const zoomChartSelector = '.chart, .bar-hover-group, .business-signed, .business-heatmap, .donut-block';
const zoomIcon = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5"/></svg>';
const shrinkIcon = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h5V3M21 8h-5V3M16 21v-5h5M8 21v-5H3"/></svg>';
let expandedChart = null;

function setChartZoomButton(button, open) {
    button.innerHTML = open ? shrinkIcon : zoomIcon;
    button.title = open ? 'Thu nhỏ' : 'Phóng to biểu đồ';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-expanded', String(open));
}

function addChartZoomButtons() {
    app.querySelectorAll('section.card').forEach(
        card => {
            const header = card.querySelector(':scope > .card-head');
            if (!header || !card.querySelector(zoomChartSelector) || header.querySelector('.chart-zoom-button'))
                return;
            // Giữ bộ lọc và chú giải cùng nhóm với nút phóng to.
            const actions = document.createElement('div');
            actions.className = 'chart-header-actions';
            while (header.children.length > 1)
                actions.append(header.children[1]);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'chart-zoom-button';
            setChartZoomButton(button, false);
            actions.append(button);
            header.append(actions);
            button.addEventListener(
                'click',
                () => {
                    if (expandedChart?.card === card)
                        closeChartZoom();
                    else
                        openChartZoom(card);
                }
            );
        }
    );
}

function openChartZoom(card) {
    if (expandedChart)
        closeChartZoom(false);
    const button = card.querySelector('.chart-zoom-button');
    if (!button)
        return;
    const title = card.querySelector('h2')?.textContent || 'Biểu đồ';
    // Placeholder giữ vị trí cuộn khi đưa card vào hộp thoại.
    const placeholder = document.createElement('div');
    placeholder.className = 'chart-zoom-placeholder';
    placeholder.style.height = `${card.getBoundingClientRect().height}px`;
    placeholder.setAttribute('aria-hidden', 'true');
    card.before(placeholder);
    const modal = document.createElement('dialog');
    modal.className = 'chart-zoom-dialog';
    modal.setAttribute('aria-label', title);
    app.append(modal);
    modal.append(card); // vẫn nằm trong #app, nên các sự kiện dùng chung vẫn chạy.
    card.classList.add('chart-expanded');
    setChartZoomButton(button, true);
    expandedChart = { card, button, modal, placeholder, title, route, tab: state.businessTab };
    document.body.classList.add('chart-zoom-open');
    modal.addEventListener('cancel', event => { event.preventDefault(); closeChartZoom(); });
    modal.addEventListener('click', event => {
        if (event.target === modal)
            closeChartZoom();
    });
    modal.addEventListener(
        'close',
        () => {
            if (expandedChart?.modal === modal)
                closeChartZoom();
        }
    );
    modal.showModal();
    button.focus({ preventScroll: true });
}

function closeChartZoom(restoreFocus = true) {
    if (!expandedChart)
        return;
    const { card, button, modal, placeholder } = expandedChart;
    expandedChart = null;
    if (modal.open)
        modal.close();
    placeholder.replaceWith(card);
    card.classList.remove('chart-expanded');
    setChartZoomButton(button, false);
    modal.remove();
    document.body.classList.remove('chart-zoom-open');
    if (restoreFocus)
        button.focus({ preventScroll: true });
}
// Khi đổi bộ lọc ngay trong biểu đồ lớn, giữ trạng thái phóng to.
// Nếu sang trang/tab khác, đóng hộp thoại để không che nội dung mới.

function beforeChartRender() {
    if (!expandedChart)
        return null;
    const { title, route: oldRoute, tab } = expandedChart;
    closeChartZoom(false);
    return { title, route: oldRoute, tab };
}

function afterChartRender(previous) {
    addChartZoomButtons();
    if (!previous || previous.route !== route || (route === 'customers' && previous.tab !== state.businessTab))
        return;
    const card = [...app.querySelectorAll('section.card')].find(
        el => el.querySelector('h2')?.textContent === previous.title && el.querySelector('.chart-zoom-button')
    );
    if (card)
        openChartZoom(card);
}
