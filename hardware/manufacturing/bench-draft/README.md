# 台架板制造草稿

此目录用于工程审核。尚未放行制造或人体测试。

| 文件 | 用途 |
| --- | --- |
| [Gerber-and-drills-DRAFT.zip](Gerber-and-drills-DRAFT.zip) | 嘉立创专业版原生输出，含四层铜、板框、双面阻焊、丝印、顶层钢网、钻孔和飞针资料。 |
| [BOM.csv](BOM.csv) | 原理图导出的 38 组物料，合计 111 件。 |
| [PickPlace-all.csv](PickPlace-all.csv) | 原生全量坐标，单位 mm。104 件标记为 SMD，7 件标记为非 SMD。导入前确认贴装范围。 |
| [Assembly.pdf](Assembly.pdf) | 第 1 页为顶面位号，底面无元件。第 3–4 页为 BOM，第 5–6 页为两面装配图，第 7 页为钻孔图。 |

两个 CSV 均为原生 UTF-16 制表符分隔文本。J1 至 J6 和 SW1 需另审插件及混装工艺，尤其 J2 同时包含表贴信号脚和固定槽。钻孔包的 PTH 全表已含 195 个过孔，Via 文件为其子集。另有 6 个 NPTH，包含四个固定孔和两个 USB 定位孔。

## 复核

原生 DRC 和飞线记录见[工程回读](../../../reports/hardware/pcb-reopened.json)。Gerbonara 1.6.3 读取三份钻孔文件时提示 G90 指令位于头部之后，仍读到 220 个金属化孔或槽、195 个过孔和 6 个非金属化孔。请在打样厂 CAM 复核坐标、槽孔、阻焊桥、板边和层叠。

独立图形检查采用 1 mil 像素栅格，根据过孔和通孔焊盘中心合并各层连通域。安装孔在铜图中有与钻径相同的圆形图元，核对 NPTH 后单列。此方法无法确认亚像素间距、钻孔偏移、焊接质量、阻抗和实际插拔短路风险。

从仓库根目录运行以下命令可复查图形，依赖 Python 3、numpy、Pillow、gerbonara 1.6.3 和 resvg-py 0.5.0。

```sh
python tools/eda/render-gerber.py hardware/manufacturing/bench-draft/Gerber-and-drills-DRAFT.zip build/views
python tools/eda/audit-gerber.py hardware/manufacturing/bench-draft/Gerber-and-drills-DRAFT.zip reports/hardware/pads.json build/gerber-audit.json
```
