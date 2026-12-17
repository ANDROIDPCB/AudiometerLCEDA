# Hardware V0.6.1 · 制造审核包

当前结论为 **BLOCKED**。此目录用于工程审查，禁止直接投板或用于人体测试。目录和工程内部标识沿用首版，以保留历史关联。硬件版次见 PCB 顶层 V0.6.1。

|文件|内容|
|---|---|
|[Gerber-and-drills-DRAFT.zip](Gerber-and-drills-DRAFT.zip)|嘉立创原生导出。四层铜、板框、双面阻焊、丝印、双面钢网、钻孔和飞针数据|
|[BOM.csv](BOM.csv)|八页原理图合计 48 组、146 件。Q3、Q5 原始厂家字段空白，须按 C15127 再核料，保留原始警告|
|[PickPlace-all.csv](PickPlace-all.csv)|顶面 112 件 SMD、8 件标为非 SMD，底面 25 件 SMD 和 DS1 插件。含插件，单位 mm|
|[Assembly.pdf](Assembly.pdf)|八页原生装配资料。不得混用首版图纸|

两份 CSV 为原生 UTF-16 制表符分隔文本。J2 同时包含表贴脚和通孔固定脚。PTH 钻孔和 Via 子表不得重复合并。需复查插座长槽、固定与绝缘、钢网开口、过孔吸锡、连接器插拔及两面回流工艺。

[正反面及铜层](../../../reports/hardware/previews/) · [实际器件和封装](../../../reports/hardware/v061/pcb-inventory.json) · [国内现货](../../../reports/hardware/v061/stock.csv) · [独立 Gerber 筛查](../../../reports/hardware/gerber-audit.json)

[正面](../../../reports/hardware/previews/3D-front.png)及[背面](../../../reports/hardware/previews/3D-back.png)是 CLI 导出的原生 OBJ 网格渲染，颜色仅示意。[插座视角](../../../reports/hardware/previews/3D-jacks.png)显示三个侧插接口。模型用于方向和空间复核，不能代替实物装配。检查 J7 的两枚定位孔、三只插头同时插入时的净空、J3/J4 的固定件隔离及 C61/C62 与相邻插座的装配间距。C61、C62 为有极性的 220 µF 贴片钽电容，装在顶面，正极朝 ES8388。核对 1 脚与丝印加号，底面保留 SW4 与 OLED。J7 仅有固件静音。
