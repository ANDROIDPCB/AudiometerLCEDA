# Pocket M0.1 · 便携式听损检测设备外壳

适配 Hardware V0.6.1 和 603450 三线电池。首版按短排针、小批量塑料试装设计。状态为 **CAD 已验证，实物试装 NOT_RUN**。

[查看带主板的装配 STEP](PocketFit.step) · [七件外壳 STEP](Pocket.step) · [分件 STL](STL) · [装配与试配](FITTING.md) · [在 SOLIDWORKS 2025 中重建](SolidWorks.md)

![白色面盖、青绿色应答键和三只侧插耳机口的设计渲染](Images/Pocket.png)

图中屏幕界面、镜片遮光边、刻字填色和电池印字用于展示外观。固件、PCB 保持原样。分解图省略了线束、紧固件、光导和粘接材料。

## 空间分配

把 6 mm 厚的电池放进后盖内部，与较高的两个 PJ-611E 在同一侧并排布置。面盖用短排针把 OLED 板间净距从旧估算的 11 mm 减为 5 mm。电池仓与插座均未额外叠在屏幕上方。

|项目|设计值，mm|核对依据|
|---|---|---|
|主板|78.486 × 52.578 × 1.60|实取 Gerber 外框，厚度取标称值|
|壳体|83.50 × 69.50 × 28.00|包络不计突出的部件。圆角 R6.2|
|含螺纹头、键帽和拨钮|90.02 × 69.50 × 30.52|参考装配体重读包络，未含插头、线束及可选脚垫|
|电池仓|长 51.90 × 宽 35.60 × 深 8.00|名义电池 50 × 34 × 6，固定层暂按 0.80，厚向余量 1.20|
|镜片与透光口|30 × 19 × 0.75，开口 24.50 × 14.00|镜片 R2.1，显示模块厚度暂按 2.65|
|应答键|直径 13.20，行程限位 0.45|空程 0.20，余下 0.25 供开关动作，待校验|
|音频侧板|45.64 × 16.09 × 2.03|可拆绝缘件，两个 Ø10.44 通孔及一个 Ø6.24 通孔|

## 文件选用

- `PocketFit.step` 适合看内部空间，带有 `REF_` 前缀的是按关键尺寸构造的参考体，包括主板、电池、OLED、插座等。不要将参考体送印。
- `Pocket.step` 只有七件外壳，包含一片透明镜片。分件 [STEP](STEP) 和 [STL](STL) 沿用装配坐标，单位 mm。打印时每个零件各一件，透明镜片优先单独切片材。
- 本机生成的 `SolidWorks/Pocket.SLDASM` 需要同目录的七个零件。装配固定在统一原点，零件均为独立导入实体。尺寸修改入口是 [layout.json](layout.json) 及 [pocket.py](scripts/pocket.py)。生成的 SW 文件可能包含本机元数据，未纳入公开仓库。
- [几何检查](checks/geometry.json) 记录 82 组静态、24 组行程采样和 25 组插头及接线包络检查，名义模型均未测得体积交叠。接触面允许贴合。检查不覆盖材料变形、打印公差、压线、运动全轨迹及电池膨胀。
- [SOLIDWORKS 原生检查](checks/solidworks.json) 覆盖七个外壳件，重开后 0 项干涉。重开出现两次需要重建的警告 32，均完整重建成功。原生模型与 STEP 的单件体积相对差异最大约 0.016%。

## 复现

在仓库根目录、Python 3.12 独立环境中运行。只做坐标核对可单独运行第一条。建模会改写生成的 STEP 与 STL，保留手动修改的文件后再运行。

```powershell
python Mechanical/scripts/basis.py
python -m pip install -r Mechanical/requirements.txt
python Mechanical/scripts/build.py
python Mechanical/scripts/verify.py
```

默认复核在 `checks/portable.json` 留本地报告。核对来源为[钻孔及贴片表](../hardware/manufacturing/bench-draft/)、[器件清单](../reports/hardware/v061/pcb-inventory.json)和[音频孔轴](../docs/hardware/v06/JACKS.md)。检测到位置或物料变化将停止。若电路板升版，先从 EDA 刷新制造文件再调整定位基准。

本次额外使用本机 V0.6.1 的 OBJ 顶点分组检查保守包络。板体、未架高的 OLED、可动拨杆和含垫圈的插座金属组由单独尺寸模型替代。脚本只接受报告中指定摘要的 OBJ。原厂图库的整板 OBJ 未重发。重新验证和渲染须保留这些区别。

```powershell
# 有本次 OBJ 时才运行
python Mechanical/scripts/verify.py --obj build/v061/mesh.obj
# 没有 OBJ 时渲染简化参考体，已有原图可跳过
python -m pip install mitsuba==3.10.0 Pillow
python Mechanical/scripts/preview.py --simple --out build/mech/simple
```

在本版交付物上运行 `python Mechanical/scripts/pack.py` 可生成 `Kits/Pocket-M01-fit.zip`，内含六个分开落在打印平面的网格、镜片 DXF、STEP、装配说明和图示。生成本机 SW 装配后加 `--native` 可再输出独立的本机 SW 压缩包。打包脚本按本版检查报告核验体积，几何变更后需重新完成检查。

![外壳、屏幕、主板与电池分解图](Images/Exploded.png)
