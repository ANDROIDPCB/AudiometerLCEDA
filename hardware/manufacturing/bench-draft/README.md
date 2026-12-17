# Hardware V0.5.1 · 制造审核包

当前结论为 **BLOCKED**。此目录用于工程审查，禁止直接投板或用于人体测试。目录和工程内部标识沿用首版，以保留历史关联。硬件版次见 PCB 顶层 V0.5.1。

|文件|内容|
|---|---|
|[Gerber-and-drills-DRAFT.zip](Gerber-and-drills-DRAFT.zip)|嘉立创原生导出。四层铜、板框、双面阻焊、丝印、双面钢网、钻孔和飞针数据|
|[BOM.csv](BOM.csv)|七页原理图合计 45 组、137 件。Q3、Q5 原始厂家字段空白，须按 C15127 再核料，保留原始警告|
|[PickPlace-all.csv](PickPlace-all.csv)|顶面 106 件 SMD、7 件标为非 SMD，底面 23 件 SMD 和 DS1 插件。含插件，单位 mm|
|[Assembly.pdf](Assembly.pdf)|八页原生装配资料。第 2 页和第 7 页可定位底面 SW4。不得混用首版图纸|

两份 CSV 为原生 UTF-16 制表符分隔文本。J2 同时包含表贴脚和通孔固定脚。PTH 钻孔和 Via 子表不得重复合并。需复查插座长槽、固定与绝缘、钢网开口、过孔吸锡、连接器插拔及两面回流工艺。

[正反面及铜层](../../../reports/hardware/previews/) · [实际器件和封装](../../../reports/hardware/v051/pcb-inventory.json) · [国内现货](../../../reports/hardware/v05/stock.csv) · [独立 Gerber 筛查](../../../reports/hardware/gerber-audit.json)

[正面](../../../reports/hardware/previews/3D-front.png)及[背面](../../../reports/hardware/previews/3D-back.png)是 CLI 导出的原生 OBJ 网格渲染，颜色仅示意。导出允许编辑器补全模型，J3/J4 没有原生实体。[插座外形估算图](../../../reports/hardware/previews/3D-envelope.png)另按 [PJ-612G 机械图](https://atta.szlcsc.com/upload/public/pdf/source/20250521/A8A4C12E2D681FA798EC5FEAB78838F4.pdf)加入 15.8 × 15.8 × 23 mm 主体和 8.3 mm 头部，仅供观察。螺纹简化，未包含螺母、垫片、外壳、线缆或模型公差。

## 背面屏与麦克风

先完成双面贴装，再用 2.54 mm 间距的直排针安装 DS1，按 GND、3.0 V、SCL、SDA 的引脚编号核对，禁止镜像插装。母板的四个电气孔直径为 1.05 mm。模块由绝缘外壳支撑，建议两板间净距先留 5 mm 及以上，实配验证后定型。模块自身的四角孔不穿主板。装配件、排针是否随附及高度均待确认，板级库存不含另配结构件。库模型没有表达实际架高量。MIC1 顶部开孔朝外，避开贴纸和胶水，外壳留声孔。严禁在量产导入时自动覆盖项目中的局部封装。

### 屏幕安装辅料

板级 BOM 将 DS1 记作一个显示模块。另按 [C2718488 单排 4P 排母](https://item.szlcsc.com/2834502.html) 焊主板，[C2337 可裁排针](https://item.szlcsc.com/2712.html) 裁成连续四针焊屏幕。屏幕如已带合适直针则不重复装针。两者间距 2.54 mm，排母塑高 8.5 mm，排针塑高 2.5 mm，模块与主板的名义间距约 11 mm。排针长端 5.7 mm，短端 3 mm，方针 0.64 mm。打样前核对啮合深度、公差、外壳净高及支撑，不让排针单独承重。库存单列见[装配辅料](../../../reports/hardware/v05/accessories.csv)。

### 应答按键

SW4 贴底面，原生坐标表 X 56.896 mm、Y 27.178 mm、旋转 180°。原生坐标基于顶视坐标系，不可在贴片数据中重复镜像。外壳操作面按 [SW4 尺寸说明](../../HARDWARE_V0.5.1_CHANGELOG.md) 试装，按帽与焊尾分层避让。两只耳机插座仍为直立式 PJ-612G。
