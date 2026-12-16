"""Tạo dữ liệu tổng hợp cho bộ lọc khoảng ngày của Bài toán 1."""
import argparse
import gzip
from bisect import bisect_left
import json
from pathlib import Path
import pandas as pd

DEFAULT_OUTPUT = Path(__file__).resolve().parents[1] / 'web/data/business_data.json.gz'


def read_source(raw):
    """Giữ quy ước nối bảng và chỉ tiêu của build_data.py."""
    orders = pd.read_csv(raw / 'orders.csv', parse_dates=['order_date'])
    items = pd.read_csv(raw / 'order_items.csv', low_memory=False)
    products = pd.read_csv(raw / 'products.csv')
    returns = pd.read_csv(raw / 'returns.csv')
    geo = pd.read_csv(raw / 'geography.csv')
    promos = pd.read_csv(raw / 'promotions.csv')
    inventory = pd.read_csv(raw / 'inventory.csv', parse_dates=['snapshot_date'])
    sales = pd.read_csv(raw / 'sales.csv', parse_dates=['Date'])
    start, end = sales.Date.min(), sales.Date.max()
    region_by_zip = geo.groupby('zip').region.agg(
        lambda values: values.iloc[0] if values.nunique() == 1 else 'Không xác định'
    )
    orders['region'] = orders.zip.map(region_by_zip).fillna('Không xác định')
    orders = orders[orders.order_date.between(start, end)].copy()
    orders['day'] = (orders.order_date - start).dt.days
    lines = items.merge(
        products[['product_id', 'product_name', 'category', 'cogs']],
        on='product_id', validate='many_to_one'
    ).merge(
        orders[['order_id', 'customer_id', 'day', 'region', 'order_status']],
        on='order_id', validate='many_to_one'
    )
    lines['Revenue'] = lines.quantity * lines.unit_price
    lines['COGS'] = lines.quantity * lines.cogs
    return lines, returns, promos, inventory, start, end


def build_order_counts(lines, returns, categories, regions, statuses, reasons):
    """Đếm khách duy nhất bằng ngày xuất hiện trước; không xuất ID khách/đơn.

    Trong từng tổ hợp lọc, mỗi khách chỉ được tính một lần/ngày.
    Ngày xuất hiện trước nhỏ hơn đầu kỳ tương ứng lần đầu xuất hiện trong kỳ.
    """
    counts = {}
    returned_ids = set(returns.order_id)
    for category in ['all', *categories]:
        category_lines = lines if category == 'all' else lines[lines.category.eq(category)]
        orders = category_lines[['order_id', 'customer_id', 'day', 'region', 'order_status']].drop_duplicates('order_id')
        orders = orders.assign(returned=orders.order_id.isin(returned_ids).astype('int8'))
        for region in ['all', *regions]:
            regional = orders if region == 'all' else orders[orders.region.eq(region)]
            for status in ['all', *statuses]:
                selected = regional if status == 'all' else regional[regional.order_status.eq(status)]
                if selected.empty:
                    continue
                daily = selected.groupby('day').agg(orders=('order_id', 'size'), returned=('returned', 'sum'))
                status_counts = selected.groupby(['day', 'order_status']).size().unstack(fill_value=0).reindex(index=daily.index, columns=statuses, fill_value=0)
                # Hoàn trả theo ngày đơn gốc, không giới hạn ngày trả hàng.
                return_rows = returns[returns.order_id.isin(selected.order_id)].merge(
                    selected[['order_id', 'day']], on='order_id', validate='many_to_one'
                )
                reason_counts = return_rows.groupby(['day', 'return_reason']).size().unstack(fill_value=0).reindex(index=daily.index, columns=reasons, fill_value=0)
                appearances = selected[['customer_id', 'day']].drop_duplicates().sort_values(['customer_id', 'day'])
                appearances['previous'] = appearances.groupby('customer_id').day.shift(fill_value=-1).astype(int)
                previous_days = appearances.groupby('day').previous.agg(list).to_dict()
                metrics = pd.concat([daily, status_counts, reason_counts], axis=1).astype(int)
                rows = []
                for day, values in zip(metrics.index, metrics.to_numpy()):
                    previous = sorted(map(int, previous_days[day]))
                    # Nén các mốc -1 lặp lại thành số khách mới trong lịch sử.
                    new_count = bisect_left(previous, 0)
                    rows.append([int(day), *map(int, values), new_count, previous[new_count:]])
                counts['|'.join([category, region, status])] = rows
        print('Đã tổng hợp đơn và khách:', category, flush=True)
    return counts


def build_range_data(raw_dir):
    lines, returns, promos, inventory, start, end = read_source(raw_dir)
    categories = sorted(lines.category.unique().tolist())
    regions = sorted(lines.region.unique().tolist())
    statuses = sorted(lines.order_status.unique().tolist())
    reasons = sorted(returns.return_reason.dropna().unique().tolist())
    counts = build_order_counts(lines, returns, categories, regions, statuses, reasons)

    # Xếp hạng theo product_name + category, giống dashboard cũ.
    product_keys = sorted(set(zip(lines.product_name, lines.category)))
    product_index = {key: index for index, key in enumerate(product_keys)}
    lines['product'] = [product_index[key] for key in zip(lines.product_name, lines.category)]
    for column, names, source in [('region_code', regions, 'region'), ('status_code', statuses, 'order_status'), ('category_code', categories, 'category')]:
        lines[column] = lines[source].map({name: i for i, name in enumerate(names)})
    groups = ['day', 'region_code', 'status_code', 'product']
    product_daily = lines.groupby(groups, sort=True)[['Revenue', 'COGS', 'discount_amount']].sum().reset_index()
    product_rows = [
        [int(day), int(region), int(status), int(product), round(revenue, 6), round(cogs, 6), round(discount, 6)]
        for day, region, status, product, revenue, cogs, discount in product_daily.itertuples(index=False, name=None)
    ]
    # Chỉ dùng promo_id như pipeline gốc.
    promo_ids = sorted(lines.promo_id.dropna().unique().tolist())
    promo_names = promos.set_index('promo_id').promo_name.to_dict()
    promoted = lines[lines.promo_id.notna()].copy()
    promoted['promo'] = promoted.promo_id.map({name: i for i, name in enumerate(promo_ids)})
    promo_daily = promoted.groupby(['day', 'category_code', 'region_code', 'status_code', 'promo'], sort=True).Revenue.sum().reset_index()
    promo_rows = [
        [int(day), int(category), int(region), int(status), int(promo), round(revenue, 6)]
        for day, category, region, status, promo, revenue in promo_daily.itertuples(index=False, name=None)
    ]
    stock = inventory.groupby('snapshot_date').stockout_flag.sum().sort_index()
    return {
        'schemaVersion': 2, 'start': str(start.date()), 'end': str(end.date()),
        'categories': categories, 'regions': regions, 'statuses': statuses, 'reasons': reasons,
        'productKeys': [[name, categories.index(category)] for name, category in product_keys],
        'promoNames': [str(promo_names.get(promo, promo)) for promo in promo_ids],
        'inventory': [[str(day.date()), int(value)] for day, value in stock.items()],
        'columns': {
            'orderCounts': ['day', 'orders', 'returnedOrders', *statuses, *reasons, 'firstAppearanceCount', 'previousCustomerDays'],
            'productDaily': ['day', 'regionCode', 'statusCode', 'productIndex', 'Revenue', 'COGS', 'discount'],
            'promoDaily': ['day', 'categoryCode', 'regionCode', 'statusCode', 'promoIndex', 'Revenue'],
        },
        'orderCounts': counts, 'productDaily': product_rows, 'promoDaily': promo_rows,
    }


def save_range_data(data, output):
    """Một dòng/bản ghi, tránh JSON phình lớn do thụt lề từng số."""
    output.parent.mkdir(parents=True, exist_ok=True)
    def dump(value):
        return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(',', ':'))
    opener = gzip.open if output.suffix == '.gz' else open
    with opener(output, 'wt', encoding='utf-8') as file:
        file.write('{\n')
        for index, (key, value) in enumerate(data.items()):
            if index:
                file.write(',\n')
            file.write(f'  {dump(key)}: ')
            if key == 'orderCounts':
                file.write('{\n')
                for i, (filter_key, rows) in enumerate(value.items()):
                    if i:
                        file.write(',\n')
                    file.write(f'    {dump(filter_key)}: [\n')
                    file.write(',\n'.join(dump(row) for row in rows))
                    file.write('\n    ]')
                file.write('\n  }')
            elif isinstance(value, list) and len(value) > 20:
                file.write('[\n')
                file.write(',\n'.join(dump(row) for row in value))
                file.write('\n  ]')
            else:
                file.write(dump(value))
        file.write('\n}\n')
    print('Đã xuất', output, output.stat().st_size, 'byte', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('project', type=Path, help='Thư mục đồ án chứa data/raw')
    parser.add_argument('--out', type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()
    save_range_data(build_range_data(args.project / 'data/raw'), args.out)


if __name__ == '__main__':
    main()
