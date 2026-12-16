'use strict';

// ============================================================
// TRANG MÔ HÌNH ML — Trực quan hóa kết quả thực nghiệm đã lưu.
// Không huấn luyện lại hoặc thay đổi chỉ số đánh giá.
// ============================================================

const mlBlue = '#465fd4';
const mlGreen = '#059669';
const mlLight = '#a9b9ed';
const mlMuted = '#64748b';

function models() {
    const taskTabs = tabs(
        'modelTask',
        [
            ['cluster', 'Phân cụm khách hàng'],
            ['forecast', 'Dự báo doanh thu và giá vốn']
        ],
        state.modelTask
    );

    // Đặt bộ lọc cạnh thanh tab, tránh thêm một hàng trống.
    const toolbar = `<div class="controls" style="margin-left:auto;justify-content:flex-end">
        ${mlModelControls()}
    </div>`;

    return head('Đánh giá mô hình', '', taskTabs + toolbar)
        + (state.modelTask === 'cluster'
            ? clusterModelResults()
            : forecastModelResults());
}

// Bộ lọc của mỗi tab sử dụng đúng trạng thái và sự kiện có sẵn.
function mlModelControls() {
    if (state.modelTask === 'cluster') {
        const isFull = state.modelClusterScope === 'full';
        const algorithm = state.modelClusterAlgorithm;
        return option('modelClusterScope', [
            ['full', 'K-Means toàn tập'],
            ['sample', 'Đối chứng trên mẫu']
        ], state.modelClusterScope)
            + (isFull ? '' : option('modelClusterAlgorithm', [
                ['all', 'Tất cả thuật toán'],
                ...['K-Means', 'Hierarchical', 'GMM', 'DBSCAN'].map(name => [name, name])
            ], algorithm));
    }

    const split = state.modelSplit;
    const target = state.modelTarget;
    const selected = state.modelFilter;
    const all = scores(split, target);
    return option('modelSplit', [
        ['validation', 'Validation'], ['test', 'Test']
    ], split)
        + option('modelTarget', [['Revenue', 'Revenue'], ['COGS', 'COGS']], target)
        + option('modelFilter', [
            ['all', 'Tất cả mô hình'],
            ...all.map(r => [r.method, mlMethodName(r.method)])
        ], selected);
}

