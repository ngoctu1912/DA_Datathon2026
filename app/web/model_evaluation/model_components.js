'use strict';
// ============================================================
// 1. THÀNH PHẦN HIỂN THỊ DÙNG RIÊNG CHO TRANG ML
// ============================================================

// Dùng lại hệ thống hover và phóng to biểu đồ của Analytix.
function mlPlot(title, width, height, content) {
    return `<div class="chart hover-host">
        <svg viewBox="0 0 ${width} ${height}"
            role="group" aria-label="${esc(title)}">
            ${content}
        </svg>
        <div class="chart-hover-value" hidden></div>
    </div>`;
}

function mlPoint(readout, content) {
    return `<g class="hover-point column-point" tabindex="0"
        role="img" aria-label="${esc(readout)}"
        data-readout="${esc(readout)}">
        ${content}
    </g>`;
}

// Định dạng cố định cho các chỉ số đánh giá.
function mlDecimal(value, digits = 4) {
    return Number.isFinite(value)
        ? value.toLocaleString('vi-VN', {
            minimumFractionDigits: digits,
            maximumFractionDigits: digits
        })
        : '—';
}

// Tạo trục có gốc 0; không bỏ mất điểm âm khi R² hoặc Silhouette âm.
function mlScale(values, fixed = null) {
    const finite = values.filter(Number.isFinite);
    const min = Math.min(0, ...finite);
    const max = Math.max(0, ...finite);

    if (fixed) {
        return { low: fixed[0], high: fixed[1], ticks: fixed[2] };
    }

    const raw = (max - min || 1) / 4;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = ([1, 2, 2.5, 5, 10].find(v => v * power >= raw) || 10) * power;
    const low = Math.floor(min / step) * step;
    const high = Math.ceil(max / step) * step || step;
    const ticks = Array.from(
        { length: Math.round((high - low) / step) + 1 },
        (_, i) => Number((low + i * step).toPrecision(12))
    );

    return { low, high, ticks };
}

function mlEmpty() {
    return '<div class="empty">Không có dữ liệu phù hợp.</div>';
}

// Bảng vẫn xuất CSV được ngay cả khi đang thu gọn.
function mlResultTable(subtitle, content) {
    return `<section class="card">
        <div class="card-head">
            <div>
                <h2>Kết quả thực nghiệm</h2>
                <p class="subtitle">${esc(subtitle)}</p>
            </div>
            <button type="button" class="outline" data-action="export">
                ${icon('file_download')} Xuất CSV
            </button>
        </div>
        <details style="margin-top:14px">
            <summary style="cursor:pointer;color:var(--primary);font-weight:500;padding:8px 0">
                Xem bảng chi tiết
            </summary>
            ${content}
        </details>
    </section>`;
}

