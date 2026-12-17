# Hardware V0.5 · 背面麦克风与 OLED

2026-12-17。在 Git 基线 `28ba5b1` 的原工程上修改，继续使用原入口和四层板框。板框 70.358 × 52.578 mm。新增 13 件，分布于背面。屏幕安装后整机厚度增加，尺寸待外壳验证。

![背面原生模型预览](../reports/hardware/previews/3D-back.png)

## 两个新接口

|器件|连接|立创国内可售快照|
|---|---|---|
|MIC1 敏芯微 MSM261DHT006，4 × 3 mm 顶进音 PDM|GPIO2 经 22 Ω 输出时钟，GPIO1 读数据。L/R 接地|[C51928215](https://item.szlcsc.com/54640770.html) 4,061 件|
|DS1 汉昇 HS96L03W2C03，0.96 英寸 128 × 64 OLED|独立 I²C1，GPIO38 数据，GPIO39 时钟。按模块针序接 1 GND、2 OLED_3V0、3 SCL、4 SDA|[C5248080](https://item.szlcsc.com/5960631.html) 5,479 件|
|U9 TPS7A2030PDBVR|3V3_D 降至 3.0 V，输入及使能同源。C59 为 1 µF，C60 为 4.7 µF|[C963429](https://item.szlcsc.com/1046968.html) 6,138 件|

按[显示模块资料第 6、8、9 页](https://atta.szlcsc.com/upload/public/pdf/source/20260402/90B7FD46399D3A4667F2D02135E37758.pdf)确定针序及供电。设计按 SSD1315，资料中的 SSD1306 示例待样件核对。VCC 表列 2.8 至 3.3 V，按 [TI TPS7A20](https://www.ti.com/lit/ds/symlink/tps7a20.pdf)选择 3.0 V。禁止接 5 V，禁止用针序互换的模块。7 位地址先试 0x3C，再核实 SA0 和 0x3D。DS1 中心坐标按排针原点计为 (30.175, 7.620) mm，MIC1 为 (48.895, 48.260) mm。底视图与顶视坐标镜像，装配以方焊盘及引脚编号为准。

按[麦克风资料第 8 页](https://atta.szlcsc.com/upload/public/pdf/source/20250928/A56074E4C2F675B0B1D1369AB991B178.pdf)在时钟上升沿锁存。R62 为 100 kΩ 下拉。C57、C58 各 100 nF，跨 R63 的 100 Ω 供电滤波，D7 接本地电源和地。理想 RC 极点约 15.9 kHz。3 mA 预留下 R63 典型阻值压降 0.30 V。必须实测供电、数字高电平裕量和启动波形。麦克风默认停钟，禁止自动录音。播放用 I²S1，采集用 I²S0，见 [ESP32-S3 I²S 外设能力](https://docs.espressif.com/projects/esp-idf/en/stable/esp32s3/api-reference/peripherals/i2s.html)和[接口规范](HARDWARE_FIRMWARE_INTERFACE.md)。

## 设计变更与复查

- 初次试放时，库封装把 OLED 自身四角安装孔带入主板，孔位与原走线相交。改由外壳绝缘支撑，并在工程内的 DS1 封装保留四个电气孔。未在主板上打四角孔。模块外形约 27.3 × 27.8 mm，必须架高并核查背面电容、排针及外壳。MIC1 的进音孔朝向背壳，需开声孔。双面贴装后再装屏。
- 原生 CLI 负责电气变更、放置、布线、重铺、重开和导出。会话关闭后按本机格式定义限定修改项目内封装。缩短 DS1 局部丝印，扩展 MIC1 丝印边界，保留 1 脚丝印标志并清除重合的无网络铜点。重新从库同步前复核这些差异。板级规则、铜区与原 124 件的焊盘几何保持不变。
- C15850 查询时只有 100 件，12 处改用同厂同规格的 [C318691](https://item.szlcsc.com/299820.html)，三星 CL21A106KAYNNNG，0805、10 µF、25 V、X5R、±10%。查得 58,220 件。放行前复核偏压降容。未改动 BTL、ES8388、NTC、功放使能、USB100 及其硬件静音。
- 新增 124 段走线及 23 个过孔。重新走 OLED 时钟支路后，最小 CODEC 参考线投影间距 1.798 mm。OLED_SCL 在 L4，与 L1 的 ACOUT_L_N 有局部投影交叉，隔有 L2 地层和 L3。投影距离不能代替串扰实测。待比较静屏、刷屏、PDM 及无线并发时两路输出底噪。详见[几何筛查](../reports/hardware/v05/geometry-audit.json)。
- [最新验收报告](../reports/acceptance.md)记录已执行与未执行项目。没有开发完整业务固件或手机网页。
