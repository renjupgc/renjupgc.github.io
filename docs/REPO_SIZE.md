# 仓库体积治理

目标是让 `git clone` 和 Pages 部署都别被大文件拖住。仓库没有构建产物，体积几乎全在原始素材和第三方运行时上。

## 预算

- 合计 **240 MB**；单文件 **60 MB**。超出即 `tools/check_size.py` 红灯。
- 当前约 240 MB（API 口径），其中文件合计约 221 MB。

## 大头与处理原则

| 文件 / 目录 | 体积 | 用途 | 原则 |
| --- | --- | --- | --- |
| `renju/` | 约 102 MB | KataGomo 页面用的 ONNX 模型与 onnxruntime wasm | 运行时依赖，保留；不要把新模型塞进来 |
| `data/duiju.db` | 58 MB | 对局库，`api/duiju/` 由它导出 | 业务数据，保留 |
| `data/all_games.csv` | 45 MB | 训练/迁移用的中间产物，可由 `renju.db` 导出 | **已移出仓库**，加进 `.gitignore` |
| `labs/allie_renju.onnx` | 7.5 MB | 未上线实验页 `labs/allie.html` | 暂留；实验下线时一起删 |
| `assets/audio/` | 20 MB | 音乐盒 | 待处理（版权与体积），见 ROADMAP P0 |
| `assets/img/` | 17 MB | 配图，全 JPG/PNG | 待转 WebP，见 ROADMAP P0 |

## 怎么加新数据

1. 先问一句：浏览器运行时要读它吗？不要 → 不入库。
2. 能从已有 DB 生成的 → 只提交生成脚本，产物加进 `.gitignore`。
3. 必须随站发布的大文件（模型、wasm）→ 先量体积，超 60 MB 就改成按需下载或放 Release。
4. 提交前跑 `python tools/check_size.py`；CI 也会跑同一条。

## 重建已移出的 CSV

```bash
python tools/export_games_csv.py --rif "路径/renjunet_v10_20261113.rif" --out data/all_games.csv
```

`tools/train_*.py`、`tools/predict_api.py`、`tools/migrate_csv_to_db.py` 读它之前先生成一次即可。
