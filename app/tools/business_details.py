"""Bài 1: tạo dữ liệu phân tích theo nghiệp vụ từ CSV và kết quả notebook.
Không xuất mã khách/đơn, không xuất bảng giao dịch gốc. Mỗi mốc là ngày nguồn.
Chạy: python tools/business_details.py /duong/dan/DA_Datathon2026-main
"""
import argparse
import gzip
import json
from pathlib import Path
from html.parser import HTMLParser
import pandas as pd
import numpy as np


class OutputTable(HTMLParser):
    """Giữ chuỗi hiển thị tiếng Việt của notebook, không suy diễn dấu phân cách."""
    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell = [], None, None
        self.in_head, self.header_count = False, 0

    def handle_starttag(self, tag, attrs):
        if tag == 'thead': self.in_head = True
        elif tag == 'tr': self.row = []
        elif tag in ('td', 'th') and self.row is not None:
            self.cell = ''
            self.span = int(dict(attrs).get('colspan', '1'))

    def handle_data(self, data):
        if self.cell is not None: self.cell += data

    def handle_endtag(self, tag):
        if tag in ('td', 'th') and self.cell is not None:
            self.row.extend([self.cell.strip()] + [''] * (self.span - 1))
            self.cell = None
        elif tag == 'thead': self.in_head = False
        elif tag == 'tr' and self.row is not None:
            if self.in_head: self.header_count += 1
            self.rows.append(self.row)
            self.row = None


# Chỉ giữ bảng nghiệp vụ cấp tổng hợp (không lấy bảng mã khách/đơn).
# Mỗi dòng: tên bảng, cell (0-based), output, cột chọn (nếu có).
SNAPSHOTS = {
    'sales': ('NV01', [
        ('Tăng trưởng theo năm và độ phủ lịch', 8, 0, None),
        ('Mùa vụ giữa hai giai đoạn', 79, 6, None),
        ('Ngày có chênh Revenue − COGS âm', 56, 0, None),
        ('Mức tập trung 80% lượng delivered', 105, 1, None),
        ('Xu hướng Top 5 mã delivered theo năm', 107, 1, None),
        ('Phát hiện nghiệp vụ bán hàng', 91, 0, None),
    ]),
    'people': ('NV02', [
        ('Phân bố số đơn/khách', 10, 2, None),
        ('Recency cuối kỳ', 27, 2, None),
        ('Khách mua lặp lại', 31, 0, None),
        ('Khoảng cách giữa các đơn', 34, 0, None),
        ('Mức tập trung giá trị khách hàng', 51, 0, None),
        ('Tần suất và giá trị giao dịch', 54, 0, None),
        ('Phát hiện nghiệp vụ khách hàng', 85, 0, None),
    ]),
    'orders': ('NV03', [
        ('Thời gian xử lý và vận chuyển', 30, 1, None),
        ('So sánh COD và non-COD', 76, 0, None),
        ('Đối chiếu Payment và Net theo trạng thái', 74, 0, None),
        ('Phát hiện nghiệp vụ đơn hàng', 88, 0, None),
    ]),
    'returns': ('NV04', [
        ('Refund so với Payment', 29, 0, None),
        ('Độ nhạy theo thời điểm cuối kỳ', 81, 5, None),
        ('Hoàn trả theo phương thức thanh toán', 85, 1, None),
        ('Phát hiện nghiệp vụ hoàn trả', 106, 1, None),
    ]),
    'inventory': ('NV05', [
        ('Đối chiếu Units_sold và quantity', 98, 0, None),
        ('Tín hiệu bổ sung hàng', 110, 0, None),
        ('Đối chiếu lượng trả và inventory', 104, 0, None),
        ('Phát hiện nghiệp vụ tồn kho', 122, 1, None),
    ]),
    'marketing': ('NV06', [
        ('So sánh lượng mỗi đơn có/không mã', 133, 1, None),
        ('Tương quan traffic và giao dịch', 99, 1, None),
        ('Phân bố Discount', 49, 1, None),
        ('Đối chiếu hai vị trí mã và stackable', 45, 1, None),
        ('Phát hiện nghiệp vụ marketing', 119, 1, None),
    ]),
}


def source_tables(root):
    folder = root / 'notebook/04_phan_tich_kinh_doanh'
    result = {}
    for tab, (prefix, specs) in SNAPSHOTS.items():
        path = next(folder.glob(prefix + '*.ipynb'))
        cells = json.loads(path.read_text())['cells']
        result[tab] = []
        for title, i, j, _ in specs:
            outputs = cells[i].get('outputs', [])
            # Một số cell mở đầu bằng Markdown; chọn bảng HTML đầu tiên nếu cần.
            html = ''.join(outputs[j].get('data', {}).get('text/html', [])) if j < len(outputs) else ''
            if '<table' not in html:
                html = next((''.join(o.get('data', {}).get('text/html', [])) for o in outputs
                             if '<table' in ''.join(o.get('data', {}).get('text/html', []))), '')
            if not html: continue
            parser = OutputTable()
            parser.feed(html)
            rows = parser.rows
            if not rows: continue
            if parser.header_count > 1:
                hs = rows[:parser.header_count]
                width = max(map(len, hs))
                headers = [' / '.join(dict.fromkeys(h[k] for h in hs if k < len(h) and h[k])) for k in range(width)]
                rows = [headers] + rows[parser.header_count:]
            # Các bảng phát hiện có thể rất rộng: chỉ lấy nội dung, bằng chứng, giới hạn.
            if title.startswith('Phát hiện'):
                header = next((r for r in rows if 'Mã' in r), rows[0])
                keep = [k for k, h in enumerate(header) if h in ('Mã','Phát hiện','Tên phát hiện','Nội dung','Bằng chứng','Bằng chứng định lượng','Giới hạn','Giới hạn diễn giải','Phát hiện chính','Số liệu / bằng chứng','Giới hạn kết luận')]
                if keep:
                    rows = [[r[k] if k < len(r) else '' for k in keep] for r in rows[rows.index(header):]]
            # Các bảng có cột chỉ số pandas trống ở đầu: bỏ cột đó.
            if rows[0] and rows[0][0] == '' and all(r and len(r) == len(rows[0]) for r in rows):
                rows = [r[1:] for r in rows]
            result[tab].append({'title': title, 'source': f'{prefix} · ô {i+1}', 'rows': rows[:35]})
    # Kết luận TH01.5.1 được tách theo đúng sáu nghiệp vụ.
    th = json.loads(next(folder.glob('TH01*.ipynb')).read_text())['cells']
    text = ''.join(th[139]['source']).split('### I01')[0]
    import re
    blocks = re.split(r'\*\*NV0[1-6] — kết luận hiện hành[^\n]*\*\*', text)[1:]
    for tab, block in zip(SNAPSHOTS, blocks):
        result[tab].append({'title':'Kết luận liên nghiệp vụ', 'source':'TH01.5.1 · ô 140', 'text':block.strip()})
    # TH01.5: 7 insight và 7 đề xuất được trích phần bằng chứng / hành động / KPI.
    insight_text = ''.join(th[139]['source'])
    action_text = ''.join(th[143]['source'])
    insights = re.split(r'(?m)^### (I0[1-7] — [^\n]+)\n', insight_text)
    actions = re.split(r'(?m)^### (KN0[1-7] — [^\n]+)\n', action_text)
    insight_tabs = {'I01':'sales','I02':'sales','I03':'people','I04':'orders','I05':'returns','I06':'inventory','I07':'marketing'}
    action_tabs = {'KN01':'returns','KN02':'inventory','KN03':'sales','KN04':'people','KN05':'returns','KN06':'marketing','KN07':'orders'}
    for parts, mapping, source, fields in [(insights,insight_tabs,'TH01.5.1 · ô 140',['Bằng chứng','Ý nghĩa kinh doanh','Giới hạn/giả thuyết']), (actions,action_tabs,'TH01.5.3 · ô 144',['Hành động','KPI theo dõi','Điều kiện/cách đánh giá'])]:
        for title, block in zip(parts[1::2],parts[2::2]):
            key=title.split(' ')[0]
            if key not in mapping: continue
            sections=[]
            for name in fields:
                m=re.search(r'\*\*'+re.escape(name)+r':\*\* (.*?)(?=\n\n|$)',block,re.S)
                if m: sections.append(name+': '+m.group(1).strip())
            if sections: result[mapping[key]].append({'title':title,'source':source,'text':'\n\n'.join(sections)})
    # Liên kết giữa nghiệp vụ: giữ đúng giới hạn so sánh của TH01.5.2.
    link_tabs = {'LK01':['sales'],'LK02':['sales','people'],'LK03':['orders','returns'],'LK04':['sales','inventory'],'LK05':['people','marketing']}
    for line in ''.join(th[141]['source']).splitlines():
        if not line.startswith('| LK'): continue
        cells = [x.strip() for x in line.strip('|').split('|')]
        for tab in link_tabs.get(cells[0],[]):
            result[tab].append({'title':cells[0]+' — Đối chiếu liên nghiệp vụ','source':'TH01.5.2 · ô 142','rows':[['Liên kết/đối chiếu','Cấp, thời gian, trạng thái','Giới hạn'],cells[2:5]]})
    return result


def records(frame):
    # JSON không chứa NaN hoặc vô cực; không làm tròn số tiền trong trung gian.
    return json.loads(frame.to_json(orient='records', force_ascii=False, double_precision=12))


def grouped(frame, keys, **aggs):
    return frame.groupby(keys, dropna=False, sort=True).agg(**aggs).reset_index()


def repeat_daily(orders, origin):
    activity=orders[['customer_id','order_date']].copy()
    activity['day']=(pd.to_datetime(activity.order_date)-origin).dt.days
    activity=activity.sort_values(['customer_id','day'])
    g=activity.groupby('customer_id').day
    activity['prev']=g.shift(1).fillna(-1).astype(int)
    activity['prev2']=g.shift(2).fillna(-1).astype(int)
    return [[int(day),sorted(part.prev.tolist()),sorted(part.prev2.tolist())] for day,part in activity.groupby('day')]


def order_gap_bins(orders):
    # Khoảng cách giữa các đơn liên tiếp của cùng khách, tính trên toàn kỳ.
    ordered = orders.sort_values(['customer_id', 'order_date', 'order_id']).copy()
    ordered['order_date'] = pd.to_datetime(ordered['order_date'])
    gap = ordered.groupby('customer_id').order_date.diff().dt.days.dropna()
    labels = ['0–7 ngày', '8–30 ngày', '31–90 ngày', '91–180 ngày', '>180 ngày']
    counts = pd.cut(gap, [-1, 7, 30, 90, 180, np.inf], labels=labels).value_counts(sort=False)
    return [{'name': str(k), 'n': int(v)} for k, v in counts.items()]


def discount_daily(items, orders):
    line=items[['order_id','discount_amount']].merge(orders[['order_id','order_date']],on='order_id',validate='many_to_one')
    labels=['0','(0; 1.000]','(1.000; 5.000]','(5.000; 10.000]','> 10.000']
    line['bucket']=pd.cut(line.discount_amount,[-np.inf,0,1000,5000,10000,np.inf],labels=labels).astype(str)
    return records(grouped(line,['order_date','bucket'],lines=('order_id','size'),Discount=('discount_amount','sum')))


def build(root, out):
    raw = root / 'data/raw'
    def read(name): return pd.read_csv(raw / f'{name}.csv', low_memory=False)
    orders, items, products, customers = map(read, ['orders','order_items','products','customers'])
    geo, payments, shipments, returns = map(read, ['geography','payments','shipments','returns'])
    inventory, promos, web = map(read, ['inventory','promotions','web_traffic'])
    origin = pd.Timestamp('2012-07-04')
    end = '2022-12-31'
    # Địa lý chỉ dùng zip ánh xạ duy nhất; giữ nhóm không xác định.
    region_map = geo.groupby('zip').region.agg(lambda s: s.iloc[0] if s.nunique() == 1 else 'Không xác định')
    orders['region'] = orders.zip.map(region_map).fillna('Không xác định')
    customers['region'] = customers.zip.map(region_map).fillna('Không xác định')
    items = items.merge(products[['product_id','product_name','category','segment','cogs']], on='product_id', validate='many_to_one')
    items['Revenue'] = items.quantity * items.unit_price
    items['COGS'] = items.quantity * items.cogs
    items['Net'] = items.Revenue - items.discount_amount
    items['coded'] = items.promo_id.notna() | items.promo_id_2.notna()
    ledger = grouped(items, ['order_id'], Revenue=('Revenue','sum'), COGS=('COGS','sum'), Net=('Net','sum'), Discount=('discount_amount','sum'), Quantity=('quantity','sum'), coded=('coded','max'))
    o = orders.merge(ledger, on='order_id', validate='one_to_one')
    o = o.merge(payments.groupby('order_id').payment_value.sum().rename('Payment'), on='order_id', how='left', validate='one_to_one')
    o = o.merge(shipments[['order_id','ship_date','delivery_date']], on='order_id', how='left', validate='one_to_one')
    o['ship_days'] = (pd.to_datetime(o.ship_date) - pd.to_datetime(o.order_date)).dt.days
    o['delivery_days'] = (pd.to_datetime(o.delivery_date) - pd.to_datetime(o.ship_date)).dt.days
    o['has_ship'] = o.ship_date.notna().astype(int)
    o['has_delivery'] = o.delivery_date.notna().astype(int)
    o['payment_match'] = ((o.Payment - o.Net).abs() <= .05).astype(int)
    o['has_payment'] = o.Payment.notna().astype(int)
    o['cancelled'] = o.order_status.eq('cancelled').astype(int)
    o['returned'] = o.order_status.eq('returned').astype(int)
    o['cod'] = np.where(o.payment_method.eq('cod'),'COD','Non-COD')
    refund = returns.groupby('order_id').refund_amount.sum()
    o['Refund'] = o.order_id.map(refund).fillna(0)
    o['has_return'] = o.order_id.isin(refund.index).astype(int)
    o['exceed'] = ((o.Refund - o.Payment) > .05).astype(int) * o.has_return
    o['excess'] = (o.Refund - o.Payment).where(o.exceed.eq(1),0)
    # Bán hàng: giữ mã sản phẩm riêng, tránh gộp tên trùng.
    line = items.merge(orders[['order_id','order_date','region','order_status']], on='order_id', validate='many_to_one')
    line['day'] = (pd.to_datetime(line.order_date) - origin).dt.days
    product_keys = products[['product_id','product_name','category','segment']].sort_values('product_id').reset_index(drop=True)
    idx = {v:i for i,v in enumerate(product_keys.product_id)}
    regions = sorted(orders.region.unique()); statuses = sorted(orders.order_status.unique())
    line['p'] = line.product_id.map(idx); line['r'] = line.region.map({v:i for i,v in enumerate(regions)}); line['s'] = line.order_status.map({v:i for i,v in enumerate(statuses)})
    sale = grouped(line, ['day','r','s','p'], Revenue=('Revenue','sum'), Net=('Net','sum'), Quantity=('quantity','sum'))
    # Các mảng số gọn, không có ID khách hoặc đơn.
    sale_rows = [[int(d),int(r),int(s),int(p),round(float(g),2),round(float(n),2),int(q)] for d,r,s,p,g,n,q in sale.itertuples(index=False,name=None)]
    # NV02: đếm khách duy nhất trong bất kỳ khoảng ngày theo ngày trước đó.
    profile = o.merge(customers[['customer_id','age_group','gender','acquisition_channel','region','city']], on='customer_id', suffixes=('','_customer'), validate='many_to_one')
    profiles = {}
    for field in ['age_group','gender','acquisition_channel','region_customer','city']:
        p = profile[['order_date','customer_id',field,'Net']].copy()
        p['day'] = (pd.to_datetime(p.order_date)-origin).dt.days
        g = grouped(p, ['day',field], orders=('customer_id','size'), Net=('Net','sum'))
        unique = p[['customer_id','day',field]].drop_duplicates().sort_values(['customer_id','day'])
        unique['prev'] = unique.groupby('customer_id').day.shift().fillna(-1).astype(int)
        hist = unique.groupby(['day',field]).prev.agg(lambda a: sorted(a.tolist())).to_dict()
        profiles[field] = [[int(d),str(k),int(n),round(float(v),2),hist[(d,k)]] for d,k,n,v in g.itertuples(index=False,name=None)]
    # NV03: mọi số tiền đã tổng hợp ở cấp đơn trước khi JOIN.
    order_daily = grouped(o,['order_date'], orders=('order_id','size'), Net=('Net','sum'), Payment=('Payment','sum'), has_payment=('has_payment','sum'), matched=('payment_match','sum'), shipped=('has_ship','sum'), delivered_date=('has_delivery','sum'), ship_sum=('ship_days','sum'), ship_n=('ship_days','count'), delivery_sum=('delivery_days','sum'), delivery_n=('delivery_days','count'), returned_orders=('has_return','sum'), Refund=('Refund','sum'), exceed=('exceed','sum'), excess=('excess','sum'))
    order_dims = {field: records(grouped(o,['order_date',field], orders=('order_id','size'), Net=('Net','sum'), cancelled=('cancelled','sum'), returned=('returned','sum'), has_return=('has_return','sum'), Refund=('Refund','sum'), shipped=('has_ship','sum'), ship_sum=('ship_days','sum'), ship_n=('ship_days','count'), delivery_sum=('delivery_days','sum'), delivery_n=('delivery_days','count'))) for field in ['order_status','payment_method','device_type','cod']}
    # NV04: trục ngày trả độc lập với trục ngày đặt của tỷ lệ hoàn trả.
    ret = returns.merge(products[['product_id','product_name','category']],on='product_id',validate='many_to_one').merge(orders[['order_id','order_date','payment_method']],on='order_id',validate='many_to_one')
    ret['delay'] = (pd.to_datetime(ret.return_date)-pd.to_datetime(ret.order_date)).dt.days
    ret['day'] = (pd.to_datetime(ret.return_date)-origin).dt.days
    u = ret[['order_id','day']].drop_duplicates().sort_values(['order_id','day']); u['prev']=u.groupby('order_id').day.shift().fillna(-1).astype(int)
    ret_days = grouped(ret,['return_date'], lines=('return_id','size'), quantity=('return_quantity','sum'), Refund=('refund_amount','sum'), delay=('delay','sum'))
    ret_days['previous'] = ret_days.return_date.map({str((origin+pd.Timedelta(days=int(d))).date()):sorted(a.tolist()) for d,a in u.groupby('day').prev})
    ret_dims = {field:records(grouped(ret,['return_date',field], lines=('return_id','size'), quantity=('return_quantity','sum'), Refund=('refund_amount','sum'))) for field in ['return_reason','category','payment_method','product_id','delay']}
    # NV05: dữ liệu snapshot theo mã sản phẩm, không cộng tồn qua tháng.
    inv_cols=['snapshot_date','product_id','stock_on_hand','units_received','units_sold','stockout_days','days_of_supply','fill_rate','stockout_flag','overstock_flag','reorder_flag','sell_through_rate','category','segment']
    inv = records(inventory[inv_cols])
    # NV06: đơn có mã nếu ít nhất một dòng chứa một trong hai vị trí mã.
    marketing_daily = records(grouped(o,['order_date','coded'], orders=('order_id','size'), Revenue=('Revenue','sum'), Net=('Net','sum'), Discount=('Discount','sum'), Quantity=('Quantity','sum')))
    # Mỗi lượt mã–dòng riêng; không cộng tiền qua chương trình để tính tổng.
    refs = pd.concat([line[['order_date','promo_id']].rename(columns={'promo_id':'promo'}),line[['order_date','promo_id_2']].rename(columns={'promo_id_2':'promo'})]).dropna()
    ref_counts=refs.groupby(['order_date','promo']).size().rename('references').reset_index()
    signups=customers.groupby(['signup_date','acquisition_channel']).size().rename('customers').reset_index()
    # Tổng hợp bổ sung các bảng từ notebook, cố định phạm vi.
    out.mkdir(parents=True,exist_ok=True)
    data={
       'sales':{'products':records(product_keys),'regions':regions,'statuses':statuses,'rows':sale_rows},
       'people':{'profiles':profiles,'signups':records(signups),'catalog':len(customers),'repeatDaily':repeat_daily(orders,origin),'gapBins':order_gap_bins(orders)},
       'orders':{'daily':records(order_daily),'dims':order_dims},
       'returns':{'daily':records(ret_days),'dims':ret_dims,'cohort':records(order_daily[['order_date','orders','returned_orders','Refund','exceed','excess']]),'payment_cohort':order_dims['payment_method'],'products':records(product_keys[['product_id','product_name']])},
       'inventory':{'rows':inv,'products':records(product_keys[['product_id','product_name']])},
       'marketing':{'discountBins':discount_daily(items,orders),'daily':marketing_daily,'refs':records(ref_counts),'promos':records(promos[['promo_id','promo_name','promo_type']]),'web':records(web),'signups':records(signups)},
    }
    snapshots=source_tables(root)
    for tab, payload in data.items():
        payload['schemaVersion']=1
        payload['snapshots']=snapshots[tab]
        path=out/f'business_{tab}.json.gz'
        # Một dòng mỗi bản ghi lớn để dễ kiểm tra mà vẫn nhỏ gọn.
        with gzip.open(path,'wt',encoding='utf-8',compresslevel=6) as f:
            json.dump(payload,f,ensure_ascii=False,allow_nan=False,separators=(',',':'))
        print(path.name, path.stat().st_size, 'bytes')
    print('Kiểm tra nguồn:',len(o),'đơn;',len(returns),'dòng hoàn trả;',len(inventory),'snapshot SKU;')
    print('Revenue',o.Revenue.sum(),'Net',o.Net.sum(),'Refund',returns.refund_amount.sum(),'exceed',o.exceed.sum())


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('project',type=Path)
    p.add_argument('--out',type=Path,default=Path(__file__).resolve().parents[1]/'web/data')
    a=p.parse_args(); build(a.project,a.out)
