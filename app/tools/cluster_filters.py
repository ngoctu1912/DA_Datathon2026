"""Tổng hợp bộ lọc RFM, giữ nhãn và chỉ số đánh giá của mô hình gốc."""
import numpy as np
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler
from threadpoolctl import threadpool_limits
from cluster_views import RFM_FEATURES, create_model, make_view


def filtered_views(frame, points, labels, reference):
    """Tạo các tổ hợp Recency và cụm, giữ màu và tên cụm gốc."""
    recency = frame.Recency.to_numpy()
    windows = {
        'all': np.ones(len(frame), dtype=bool),
        '30': recency <= 30,
        '90': (recency > 30) & (recency <= 90),
        '365': (recency > 90) & (recency <= 365),
        'old': recency > 365,
    }
    mapping = {int(s.get('rawCluster', s['cluster'])): s['cluster']
               for s in reference['segments']}
    names = {int(s.get('rawCluster', s['cluster'])): s['name']
             for s in reference['segments']}
    result = {}
    for window, mask in windows.items():
        for group in ['all', *mapping]:
            if window == 'all' and group == 'all':
                continue  # Dùng nguyên kết quả toàn tập đã lưu.
            keep = mask if group == 'all' else mask & (labels == group)
            key = f'{window}:{group}'
            if not keep.any():
                result[key] = None
                continue
            subset = frame.loc[keep].reset_index(drop=True)
            view = make_view(
                subset, points[keep], np.asarray(reference['variance']),
                labels[keep], reference['source'],
                reference['silhouette'], reference['db'],
            )
            local = {s['cluster']: mapping[s['rawCluster']] for s in view['segments']}
            for s in view['segments']:
                s['cluster'] = mapping[s['rawCluster']]
                s['name'] = names[s['rawCluster']]
            for p in view['pca']:
                p[2] = local[p[2]]
            # Chỉ lấy mẫu khi vẽ PCA; KPI tính trên toàn bộ khách phù hợp.
            view['pca'] = view['pca'][:600]
            result[key] = view
    return result


def build_filtered_views(data, rfm):
    """Tái lập cấu hình đối chứng đã có, kiểm tra khớp kết quả lưu trước khi lọc."""
    rfm = rfm.reset_index(drop=True)
    output = {}
    with threadpool_limits(limits=1):
        points = PCA(n_components=2).fit_transform(
            StandardScaler().fit_transform(rfm[RFM_FEATURES])
        )
        indices = np.sort(np.random.default_rng(42).choice(len(rfm), min(3500, len(rfm)), replace=False))
        saved = np.asarray(data['cluster']['pca'])
        assert np.allclose(points[indices], saved[:, :2], atol=0.00011)
        assert np.array_equal(rfm.cluster.to_numpy()[indices], saved[:, 2])
        output['main'] = filtered_views(rfm, points, rfm.cluster.to_numpy(), data['cluster'])

        indices = np.random.default_rng(42).choice(len(rfm), min(5000, len(rfm)), replace=False)
        sample = rfm.iloc[indices].drop(columns=['segment', 'cluster']).reset_index(drop=True)
        features = StandardScaler().fit_transform(sample[RFM_FEATURES])
        points = PCA(n_components=2).fit_transform(features)
        for key, ref in data['clusterViews'].items():
            if key.startswith('main-'):
                continue
            algorithm, k = key.rsplit('-', 1)
            model, _ = create_model(algorithm, int(k), features)
            labels = model.fit_predict(features)
            saved = np.asarray(ref['pca'])
            indices = np.random.default_rng(42).choice(len(sample), min(len(sample), 1800), replace=False)
            assert np.allclose(points[indices], saved[:, :2], atol=0.00011), key
            mapping = {s['rawCluster']: s['cluster'] for s in ref['segments']}
            assert np.array_equal(np.array([mapping[l] for l in labels[indices]]), saved[:, 2]), key
            for s in ref['segments']:
                members = sample.loc[labels == s['rawCluster']]
                assert len(members) == s['n'], key
                assert np.isclose(members.Monetary.sum(), s['net'], rtol=1e-10), key
                for field, short in [('Recency','R'),('Frequency','F'),('Monetary','M')]:
                    assert np.isclose(members[field].median(), s[short]), key
            output[key] = filtered_views(sample, points, labels, ref)
            print('Đã tạo:', key, flush=True)
    return output


if __name__ == '__main__':
    import argparse
    import json
    import pandas as pd
    from pathlib import Path

    parser = argparse.ArgumentParser(description='Bổ sung bộ lọc phân cụm cho dashboard.')
    parser.add_argument('rfm_csv', type=Path)
    parser.add_argument('dashboard_json', type=Path)
    args = parser.parse_args()
    raw = args.dashboard_json.read_text(encoding='utf-8')
    data = json.loads(raw)
    result = build_filtered_views(data, pd.read_csv(args.rfm_csv))
    data['clusterFilteredViews'] = result
    args.dashboard_json.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
