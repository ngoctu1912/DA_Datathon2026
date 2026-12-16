# Analytix — DATATHON 2026

Ứng dụng web trình bày 3 bài toán của đồ án: phân tích kinh doanh/khách hàng, phân cụm RFM và dự báo Revenue–COGS. Thiết kế dựa trên 5 bản Stitch (11–15), dùng một sidebar thống nhất và 5 chức năng theo yêu cầu. Các bảng và biểu đồ đọc dữ liệu tổng hợp thực, không lấy số mẫu trong thiết kế Stitch.

## 1. Chạy ngay (Linux, Windows, macOS)

Giải nén và mở thư mục `app` trong VS Code. Dữ liệu tổng hợp đã có sẵn, không cần tải lại Kaggle, cài thư viện ML hay mở Jupyter để xem dashboard.

```bash
python run_local.py
```

Trình duyệt mở URL được in trong Terminal (mặc định `http://127.0.0.1:8098`). Nếu cổng đang bận, `run_local.py` tự thử cổng kế tiếp (tối đa 50 cổng), không dừng tiến trình khác. Nhấn Ctrl+C để dừng ứng dụng. Nếu lệnh `python` không có, dùng `python3 run_local.py` trên Linux hoặc `py run_local.py` trên Windows. Có thể chọn cổng bắt đầu: `python run_local.py --port 8099`. Mở đúng URL và kiểm tra đường dẫn thư mục được in trong Terminal để tránh dùng server cũ. Không mở trực tiếp index.html bằng file:// vì trình duyệt có thể chặn fetch JSON.

## 2. Chạy bằng Spring Boot (Java)

Yêu cầu JDK 17+ và Maven 3.9+. Kiểm tra `java -version` và `mvn -v`, sau đó chạy trong thư mục ứng dụng:

```bash
mvn spring-boot:run
```

Hoặc đóng gói và chạy JAR:

```bash
mvn clean package
java -jar target/datascope-1.0.0.jar
```

Mở http://localhost:8080. Spring Boot phục vụ giao diện và hai API GET `/api/dashboard`, `/api/health`. Giao diện dùng đường dẫn tương đối `data/dashboard.json` để chạy được cả Spring Boot lẫn hosting tĩnh. Java không huấn luyện mô hình ML; giữ nguyên pipeline Python của đồ án. Không cần cơ sở dữ liệu riêng cho bản trình bày.

Docker (nếu đã cài Docker):

```bash
docker build -t datascope .
docker run --rm -p 8080:8080 datascope
```

## 3. Cấu trúc mã nguồn

```text
app/
├── web/
│   ├── index.html                   # Điểm vào của ứng dụng
│   ├── assets/                      # CSS, logo, favicon
│   │   ├── css/style.css
│   │   └── images/
│   ├── core/                        # Trạng thái, điều hướng, tương tác
│   │   ├── common.js
│   │   ├── app.js
│   │   └── interactions.js
│   ├── shared/charts/               # Biểu đồ và thao tác dùng chung
│   │   ├── time_series.js
│   │   ├── bar_charts.js
│   │   ├── composition.js
│   │   ├── advanced_helpers.js
│   │   └── chart_zoom.js
│   ├── overview/overview.js         # Trang Tổng quan
│   ├── bai_toan_1_kinh_doanh/
│   │   ├── business_page.js         # Điều hướng 6 nghiệp vụ, bộ lọc
│   │   ├── business_data.js         # Nạp dữ liệu theo khoảng ngày
│   │   ├── business_views.js        # Hàm nghiệp vụ dùng chung
│   │   ├── business_charts.js       # Biểu đồ nghiệp vụ
│   │   └── nghiep_vu/               # sales, people, orders, returns,
│   │                                # inventory, marketing
│   ├── bai_toan_2_phan_cum/
│   │   ├── clusters.js              # Trang phân cụm, hồ sơ RFM
│   │   ├── cluster_charts.js        # PCA, phân bố RFM
│   │   └── cluster_evaluation.js    # So sánh thuật toán, đánh giá
│   ├── bai_toan_3_du_bao/
│   │   ├── forecast.js              # Dự báo Revenue và COGS
│   │   ├── residual_chart.js        # Phân bố phần dư dự báo
│   │   └── forecast_evaluation.js   # MAE, RMSE, R², chi tiết mô hình
│   ├── model_evaluation/            # Khung trang Đánh giá mô hình
│   │   ├── models_page.js
│   │   └── model_components.js
│   └── data/                        # Dữ liệu tổng hợp đã tính sẵn
│       ├── dashboard.json
│       └── business_*.json.gz
├── backend/                         # Spring Boot và API
├── tools/                           # Python tạo dữ liệu, chạy dự báo
├── .github/workflows/pages.yml
├── pom.xml
├── Dockerfile
├── run_local.py
└── README.md
```

Mã JavaScript vẫn dùng script thường với `defer`, giữ thứ tự phụ thuộc trong `index.html`; không yêu cầu npm hoặc build frontend. Các thành phần dùng chung giữ nguyên trạng thái `D`, `state` và các hàm toàn cục. Không tải các bản sao cũ nằm trong `web/business/` và `web/charts/`: bản mới đã loại hai thư mục không được HTML sử dụng, đồng thời chia mã thực tế từ `charts.js` và `models.js` theo chức năng. Dữ liệu, thuật toán và kết quả không được tính lại.

Maven đọc Java từ `backend/`, đóng gói toàn bộ `web/` vào `static/` của JAR; GitHub Pages vẫn xuất bản `web/`. API `/api/dashboard` đọc `static/data/dashboard.json`. `tools/build_data.py`, `tools/business_ranges.py`, `tools/business_details.py` ghi mặc định vào `web/data/`.

## 4. Import lại dữ liệu khi đồ án thay đổi

Đặt hai thư mục cạnh nhau (không cần chép dữ liệu gốc vào ứng dụng):

```
workspace/
├── DA_Datathon2026/               # giải nén ZIP đồ án của nhóm
│   ├── data/raw/
│   ├── data/model/
│   └── notebook/
└── Analytix/
```

Từ thư mục ứng dụng, tạo môi trường Python (nếu cần chạy lại phân tích):

```bash
python -m venv .venv
# Linux/macOS: source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -r tools/requirements.txt
python tools/run_forecast.py ../DA_Datathon2026
python tools/build_data.py ../DA_Datathon2026
```

`run_forecast.py` thực thi các code cell của notebook `06_du_bao/02_mo_hinh.ipynb` theo thứ tự; tạo `forecast_predictions.csv` (validation/test) và `future_predictions.csv` (refit toàn lịch sử 2012–2022, 548 ngày tương lai theo sample_submission.csv). Nó ghi các đầu ra vào `data/model/du_bao/` của đồ án, không thay đổi raw CSV và không sửa notebook. Nếu hai file này đã tồn tại, có thể bỏ qua bước chạy forecast. Bài 2 dùng CSV `data/model/phan_khuc/combined_v1/ket_qua_phan_cum.csv`; huấn luyện lại Bài 2 bằng các notebook PC01–PC06 trong đồ án trước khi import nếu cần.

`build_data.py` đọc các CSV nguồn và kết quả mô hình, tạo `web/data/dashboard.json`. Tải lại trang trong trình duyệt để nạp dữ liệu mới khi chạy static server; nếu đã đóng gói JAR thì đóng gói lại để cập nhật resource. Không cần xuất nhiều bảng CSV phụ. Bản hiện tại đã tạo dữ liệu từ ZIP thật và đã refit dự báo 2023–2024; sai số test không phải điểm Kaggle.

## 5. Chức năng

- Tổng quan: KPI theo khoảng ngày tùy chọn, Revenue/COGS, quy mô cụm, biểu đồ doanh thu dự báo 90 ngày (Revenue).
- Phân tích kinh doanh: giữ nội dung mẫu phân tích kinh doanh; lọc kỳ, danh mục, khu vực, trạng thái; biểu đồ ngày/tháng/quý/năm (toàn lịch sử tối thiểu theo tháng), đơn hàng, hoàn trả, top sản phẩm, khuyến mãi, cảnh báo tồn kho. Kỳ được tính lùi từ ngày cuối dữ liệu 31/12/2022, không theo ngày hiện tại.
- Phân cụm khách hàng: K-Means TN1 k=3 từ CSV bàn giao, PCA, phân bố RFM, hồ sơ cụm, bộ lọc Recency; đối chứng K-Means/GMM/Hierarchical k=2–6 và DBSCAN trên mẫu 5.000 khách. Chọn thuật toán và số cụm để xem các kết quả đã tính. Không nhầm nhãn đối chứng với nhãn bàn giao.
- Dự báo doanh thu và giá vốn: chọn mô hình, chỉ tiêu Revenue/COGS, 30/90/180/548 ngày, test hoặc kỳ Kaggle; đường thực tế/dự báo, metric test, residual, bảng so sánh, siêu tham số, xuất submission đủ 548 ngày và đúng 3 cột. Huấn luyện thực hiện qua script Python ở mục 4.
- Mô hình ML: hai tab Phân cụm khách hàng và Dự báo doanh thu và giá vốn. Phân cụm đọc 14 cấu hình K-Means toàn tập và 36 cấu hình đối chứng từ bảng đã lưu trong PC03; không trộn hai phạm vi đánh giá. Dự báo giữ bảng so sánh validation/test và biểu đồ sai số. Làm mới mặc định về Phân cụm / K-Means toàn tập; tab Dự báo mặc định Validation.

## 6. Đưa lên mạng để gửi link

### A. GitHub Pages — khuyến nghị cho bản trình bày

Chỉ cần đưa mã nguồn ứng dụng này lên một repository riêng (branch `main`); giữ file ẩn `.github/workflows/pages.yml`. **Không đẩy `DA_Datathon2026/data/raw` hoặc CSV định danh lên repository công khai.** Kiểm tra điều khoản sử dụng bộ dữ liệu Kaggle trước khi công khai cả dữ liệu tổng hợp.

1. Tạo repository trên GitHub và push nội dung ứng dụng.
2. Mở Settings → Pages → Build and deployment → Source → GitHub Actions.
3. Mở Actions → Deploy Analytix to GitHub Pages → Run workflow (hoặc push branch main).
4. Khi deploy thành công, GitHub hiển thị link tại Settings → Pages. Link dự kiến có dạng `https://<username>.github.io/<repository>/`.

Hướng dẫn: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site

Bản Pages chạy tương tác lọc, biểu đồ và xuất CSV hoàn toàn trong trình duyệt, không cần bật máy hay server Java của người làm đồ án. Đây vẫn là web application; không huấn luyện model trực tuyến.

### B. Render — nếu cần chạy backend Spring Boot thật

1. Push ứng dụng (có Dockerfile) lên GitHub.
2. Đăng nhập Render, tạo New → Web Service và kết nối repository.
3. Chọn Docker runtime, branch main, health check path `/api/health`. Spring Boot tự đọc biến môi trường PORT.
4. Deploy, dùng URL `https://<service>.onrender.com` được cấp. Kiểm tra chính sách phí và tài nguyên của gói đã chọn.

Hướng dẫn: https://render.com/docs/docker và https://render.com/docs/web-services

## 7. Nguồn và giới hạn kiểm chứng

- Dữ liệu gốc không thay đổi: 121.930 hồ sơ khách, 646.945 đơn, 2.412 SKU, 3.833 ngày sales. Phân cụm chính 85.115 khách, 3 nhóm. Revenue trước giảm giá; không mặc nhiên là tiền thực nhận. Đơn vị tiền theo nguồn, không tự gán VNĐ. Monetary là Net delivered, không phải lợi nhuận.
- Kỳ toàn lịch sử đối soát tổng Revenue dòng hàng với sales.csv. Khu vực ghép ZIP khi có đúng một vùng; ZIP mơ hồ để Không xác định. Hoàn trả tính số đơn có bản ghi returns, không đồng nhất với trạng thái returned. Top promo chỉ theo promo_id chính và Revenue gắn mã; không khẳng định hiệu quả nhân quả. Tồn kho là snapshot toàn hệ thống cuối kỳ dữ liệu.
- Kết quả dự báo được tái chạy ở môi trường NumPy 2.3.5, pandas 2.2.3, scikit-learn 1.8.0, statsmodels 0.14.6, CatBoost 1.2.8. MAE Revenue Hybrid test khoảng 499.184 đơn vị, khác nhẹ số notebook lưu (498.090) vì chạy lại môi trường/phiên bản khác; web tính lại metric từ đầu ra thực tế. Mùa vụ + hiệu ứng thứ dẫn đầu validation; Hybrid dẫn đầu test, không dùng test để chứng minh mô hình tối ưu tổng quát. Kỳ Kaggle chưa có nhãn, chưa nộp/chấm Kaggle.
- Silhouette 0,4589 và DB 0,7433 của mô hình chính đọc từ notebook PC03; nhánh ablation đọc từ kết quả đã lưu notebook 04. Đối chứng bổ sung web tính lại trên mẫu, không phải nhãn chính. PCA fit toàn tập chính, lấy mẫu để giảm số điểm hiển thị.
- Đã kiểm thử UI bằng Chromium/Playwright với dữ liệu JSON thật được nạp vào trang kiểm thử: 5 route, 5 sidebar links, lọc kinh doanh, GMM/DBSCAN, RFM, đổi mô hình/giai đoạn dự báo, chi tiết model, xuất CSV, mobile 390px; không có lỗi JS trong các thao tác thử. Chưa kiểm thử đóng gói Spring Boot/Maven (môi trường không có Maven), chưa deploy ra internet, không có URL public thực tế. Font Inter có fallback hệ thống.


## Bảo trì thư mục tools

Các script Python chỉ cần thiết khi cập nhật dữ liệu, không cần chạy để mở web.

| File | Hàm chính | Vai trò |
|---|---|---|
| `build_data.py` | `build_business_data`, `build_cluster_data`, `build_forecast_data`, `save_dashboard` | Đọc CSV và kết quả đã có, tổng hợp JSON cho web |
| `cluster_views.py` | `make_view`, `build_recency_views`, `create_model`, `build_comparison_views`, `add_views` | Chuẩn bị phân cụm đối chứng và biểu đồ |
| `run_forecast.py` | `configure_environment`, `run_notebook`, `forecast_future` | Chạy notebook gốc và dự báo kỳ Kaggle |
| `requirements.txt` | — | Thư viện Python dùng khi cập nhật dữ liệu |

Các file đã có tiêu đề theo từng phần, chú thích tiếng Việt và hàm `main()` cho hai script chạy trực tiếp. `cluster_views.py` được import tự động bởi `build_data.py`. Các tham số, công thức và kết quả dashboard sẵn có được giữ nguyên. Lưu ý: `run_forecast.py` phụ thuộc vào code cell số 26 (chỉ số bắt đầu từ 0) và các biến của notebook dự báo hiện tại; nếu nhóm thay đổi notebook, cần kiểm tra lại. Các nhãn mô hình chính thức, chỉ số phân cụm chính thức và mốc thời gian được giữ cố định theo bản đồ án hiện tại trong `build_data.py`.


### Bộ lọc khoảng ngày trên trang Tổng quan

Chọn Từ ngày và Đến ngày, nhấn Áp dụng. Đặt lại trở về toàn kỳ.
KPI khách hàng và sản phẩm tính số lượng không trùng có giao dịch trong kỳ,
kể cả khi chọn toàn kỳ (không phải tổng hồ sơ hoặc danh mục).
Phân cụm và dự báo là kết quả mô hình tại mốc cố định, không huấn luyện lại khi lọc.
Các trang khác giữ nguyên bộ lọc riêng. `overviewDaily` trong dashboard.json
là dữ liệu tổng hợp để tính đúng KPI, không chứa ID khách hàng/SKU.

### Tổng quan — bộ lọc ngày, độ chi tiết và Làm mới

- Chọn Từ ngày / Đến ngày, nhấn Áp dụng. KPI và biểu đồ doanh thu cùng lấy dữ liệu trong khoảng đó (bao gồm hai ngày đầu/cuối).
- Trong biểu đồ Doanh thu & COGS, chọn Ngày, Tháng hoặc Năm để đổi cách tổng hợp mà không đổi khoảng ngày. Tự động: đến 93 ngày dùng ngày, đến 730 ngày dùng tháng, dài hơn dùng năm. Tháng/năm không trọn kỳ chỉ cộng những ngày nằm trong bộ lọc. Di chuột để xem giá trị từng mốc. Đặt lại đưa khoảng ngày về toàn kỳ và độ chi tiết về Tự động.
- Làm mới khôi phục bộ lọc mặc định của trang đang xem; không đổi bộ lọc các trang khác. Để đọc JSON mới sau khi chạy pipeline import, tải lại trang bằng trình duyệt.


### Bộ lọc khoảng ngày — Bài toán 1 (Phân tích kinh doanh)

- Mặc định toàn kỳ 04/07/2012–31/12/2022. Chọn Từ ngày, Đến ngày rồi nhấn Áp dụng.
- Danh mục, khu vực, trạng thái, tab xếp hạng và mức tổng hợp biểu đồ hoạt động cùng khoảng ngày đã áp dụng.
- Đặt lại chỉ khôi phục khoảng ngày; Làm mới khôi phục toàn bộ bộ lọc của trang.
- KPI, Top sản phẩm/danh mục, hoàn trả, khuyến mãi và CSV dùng cùng phạm vi lọc. Tồn kho lấy ảnh chụp toàn hệ thống gần nhất tại hoặc trước ngày cuối kỳ (không có thì báo chưa có dữ liệu).
- Khách hàng/đơn hàng được đếm không trùng. Tỷ lệ hoàn trả giữ cách tính theo ngày đặt đơn, không giới hạn ngày trả hàng.
- `web/bai_toan_1_kinh_doanh/business_data.js` tổng hợp dữ liệu theo bộ lọc; `web/bai_toan_1_kinh_doanh/business_data.json.gz` lưu tổng hợp ngày, không chứa ID khách hàng, mã đơn hoặc địa chỉ. Dữ liệu này chỉ tải khi vào trang Phân tích kinh doanh.
- `web/data/dashboard.json` và các mô hình gốc được giữ nguyên. Các nhóm `periods` cũ vẫn được lưu để đối chiếu, nhưng Bài toán 1 không còn sử dụng chúng để lọc.

Tái tạo riêng dữ liệu Bài toán 1 khi CSV nguồn thay đổi (không huấn luyện lại ML):

```bash
python3 tools/business_ranges.py /duong/dan/DA_Datathon2026
```

Nếu chạy `tools/build_data.py` để cập nhật toàn bộ dashboard, dữ liệu lọc ngày cũng được tạo lại tự động. Không đưa thư mục `data/raw`, `.env.local` hoặc thông tin đăng nhập lên hosting. Khi triển khai Vercel, giữ project đã liên kết trên máy và chạy `npx vercel --prod` trong thư mục `web`. Kiểm tra quyền công khai dữ liệu tổng hợp trước khi deploy.


## Bài toán 1 — sáu nghiệp vụ (NV01–NV06)

- Sidebar đổi tên thành **Phân tích kinh doanh**; đường dẫn `#customers` giữ nguyên để không hỏng liên kết cũ.
- Sáu tab: Bán hàng, Khách hàng, Đơn hàng, Hoàn trả, Tồn kho, Marketing. Bộ lọc ngày dùng chung; danh mục/khu vực/trạng thái áp dụng ở Bán hàng; Tồn kho có danh mục riêng. Các tab khác phân tích mọi giao dịch theo ngày nguồn. Không dùng bộ lọc đơn để cắt các bảng web/snapshot độc lập.
- Bán hàng: Revenue/COGS, Net, YoY (chỉ hai năm đủ lịch), mùa vụ, MA7/MA30, xếp hạng theo Revenue/Net/lượng ở cấp mã sản phẩm, danh mục, segment; Pareto và xu hướng top 5 tính trên đơn delivered, giữ ngày/khu vực/danh mục nhưng không đổi theo lọc trạng thái.
- Khách hàng: đếm khách và khách mua lại không trùng bằng ngày xuất hiện trước, nhóm hồ sơ và AOV, đăng ký theo signup_date; phân bố số đơn và Recency của NV02 ở phạm vi toàn kỳ riêng biệt.
- Đơn hàng: Net và Payment cộng ở cấp đơn, phương thức/thiết bị, COD/non-COD, tỷ lệ trạng thái, mốc ngày ship/delivery (không phải SLA).
- Hoàn trả: Refund/dòng trả theo return_date; tỷ lệ hoàn trả và Refund vượt Payment tính trên cohort ngày đặt, dùng toàn bộ returns đã ghi nhận tới cuối lịch sử. Hai phạm vi không được đánh đồng.
- Tồn kho: chỉ cộng stock_on_hand trong cùng snapshot; ngày không có snapshot không gán 0. Fill rate, Days of Supply, Sell-through là số nguồn/mean trên dòng quan sát. Không suy chính sách tồn kho thực tế.
- Marketing: có mã nếu ít nhất một trong hai ô mã; Discount cộng một lần mỗi dòng, lượt tham chiếu mã không dùng làm tổng tiền; web độc lập từ 2013, bounce rate giữ số nguồn, không gọi Pearson là hiệu quả nhân quả.
- Các bảng kết quả gốc và insight/đề xuất TH01.5 nằm trong mục gập mở cuối từng tab, có ô nguồn và nhãn phạm vi gốc, không thay đổi theo bộ lọc ngày. Đây là các kết quả nghiệp vụ chọn lọc, không chép toàn bộ bảng kiểm toán 68 KPI/38 đối soát.
- CSV xuất bảng được ghi rõ tên nút theo từng tab, không phải toàn bộ dữ liệu của nghiệp vụ.

### Tạo lại dữ liệu

Các file `web/data/business_*.json.gz` là JSON nén GZIP, tải riêng từng tab. Không cần giải nén để chạy app. Trình duyệt hiện đại có `DecompressionStream` sẽ tự giải nén. `web/data/dashboard.json` và các trang ML giữ nguyên. Các file nén không xuất mã đơn hoặc mã khách. Dữ liệu đã tổng hợp vẫn cần được phép công khai trước khi deploy.

```bash
python3 tools/business_ranges.py /duong/dan/DA_Datathon2026
python3 tools/business_details.py /duong/dan/DA_Datathon2026
```

Script thứ hai đọc CSV gốc và notebook NV01–NV06, TH01; không huấn luyện ML. Dùng đúng bộ notebook bàn giao 26/11/2026 vì bảng nguồn được truy vết theo ô. Không cần chạy hai script trên nếu dùng file đóng gói sẵn.

### Triển khai

Thay thế bản app cũ bằng thư mục app mới (giữ thư mục `.vercel` đã liên kết ở `web/` nếu đang cập nhật cùng dự án). Xóa các bản `business_*.json` **không nén** còn sót của bản cũ để tránh tải dư lên hosting; giữ `web/data/dashboard.json`. Chạy local `python3 run_local.py`, kiểm tra đường dẫn Terminal. Từ thư mục `web` đã liên kết dự án Vercel, chạy `npx vercel --prod`. Chưa xác nhận môi trường hosting thực tế.

### Kiểm tra bản bàn giao trước khi tái cấu trúc

Chromium: nạp HTML/CSS/JS và dữ liệu GZIP thực tế qua bộ giả lập fetch cục bộ; kiểm tra chuyển sáu tab, bộ lọc, một ngày, kỳ không có snapshot, Làm mới, sidebar di động và bốn trang còn lại. Không phát hiện pageerror. Kiểm tra trực tiếp hosting chưa thực hiện. Đối chiếu CSV: 646.945 đơn, 90.246 khách có đơn, 67.888 khách mua lại (mọi trạng thái), 39.939 dòng returns, 3.640 đơn Refund vượt Payment >0,05 ĐVT, 296 mã đạt 80% quantity delivered. Khoảng 01/08–31/10/2021: 7.487 đơn, 6.731 khách; Revenue 208,81 triệu và COGS 221,54 triệu. `web/data/dashboard.json`, logo, và mã nguồn bốn trang khác không đổi.


## Cập nhật từ phiên bản cũ

1. Dừng server cũ (Ctrl+C), sao lưu thư mục `app` hiện tại.
2. Thay toàn bộ thư mục `app` bằng bản mới; không chỉ chép đè vì đường dẫn đã thay đổi. Nếu có `.vercel` hoặc cấu hình riêng, giữ lại sau khi kiểm tra.
3. Chạy `python run_local.py` từ thư mục `app`, mở URL Terminal thông báo.
4. Khi triển khai, đóng gói lại JAR/Docker hoặc deploy lại thư mục `web`.

Không cần huấn luyện lại hoặc tạo lại JSON/GZIP để xem bản đã đóng gói. Các file `data` trong `web` là dữ liệu phục vụ giao diện, không thay thế dữ liệu raw/model của đồ án.

## Kiểm tra bản tái cấu trúc

- 27 file JavaScript qua `node --check`; tất cả file Python qua kiểm tra cú pháp AST.
- Kiểm tra toàn bộ đường dẫn tài nguyên HTML và các tệp bắt buộc của trình khởi chạy.
- 8 tệp JSON/GZIP và 3 tệp hình ảnh giữ nguyên SHA-256.
- Chưa xác nhận toàn bộ luồng tương tác trên trình duyệt: môi trường kiểm tra chặn điều hướng HTTP, kiểm thử offline hết thời gian. Chưa build Maven/Docker hoặc triển khai hosting.
