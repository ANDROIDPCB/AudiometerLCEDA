# Hardware V0.4 · 制造审核包

当前结论为 **BLOCKED**。此目录用于工程审查，禁止直接投板或用于人体测试。目录和工程内部标识沿用首版，以保留历史关联。硬件版次见 PCB 顶层 V0.4。

|文件|内容|
|---|---|
|[Gerber-and-drills-DRAFT.zip](Gerber-and-drills-DRAFT.zip)|嘉立创原生导出。四层铜、板框、双面阻焊、丝印、双面钢网、钻孔和飞针数据|
|[BOM.csv](BOM.csv)|六页原理图合计 41 组、124 件。Q3、Q5 原始厂家字段空白，须按 C15127 再核料，保留原始警告|
|[PickPlace-all.csv](PickPlace-all.csv)|顶面 107 件 SMD、7 件标为非 SMD，底面 10 件 SMD。含插件，单位 mm|
|[Assembly.pdf](Assembly.pdf)|八页原生装配资料。不得混用首版图纸|

两份 CSV 为原生 UTF-16 制表符分隔文本。J2 同时包含表贴脚和通孔固定脚。PTH 钻孔和 Via 子表不得重复合并。需复查插座长槽、固定与绝缘、钢网开口、过孔吸锡、连接器插拔及两面回流工艺。

[正反面及铜层](../../../reports/hardware/previews/) · [实际器件和封装](../../../reports/hardware/v04/pcb-inventory.json) · [国内现货](../../../reports/hardware/v04/stock.csv) · [独立 Gerber 筛查](../../../reports/hardware/gerber-audit.json)

[正面](../../../reports/hardware/previews/3D-front.png)及[背面](../../../reports/hardware/previews/3D-back.png)是 CLI 导出的原生 OBJ 网格渲染，基板显示为绿色。导出允许编辑器补全模型，J3/J4 没有原生实体。[插座外形估算图](../../../reports/hardware/previews/3D-envelope.png)另按 [PJ-612G 机械图](https://atta.szlcsc.com/upload/public/pdf/source/20250521/A8A4C12E2D681FA798EC5FEAB78838F4.pdf)加入 15.8 × 15.8 × 23 mm 主体和 8.3 mm 头部，仅供观察。螺纹简化，未包含螺母、垫片、外壳、线缆或模型公差。
