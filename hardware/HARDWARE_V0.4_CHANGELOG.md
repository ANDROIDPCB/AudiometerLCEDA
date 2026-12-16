# Hardware V0.4 增量修改记录

2026-12-16 在 [AudiometerLCEDA-Bench-V01](eda/AudiometerLCEDA-Bench-V01/) 源工程内修改。保留原目录、工程入口、历史描述、Board1、原理图和 PCB 标识。当前版次见顶面丝印、[规格](design-spec.json)和本记录。打开工程后选择 Board1 下的 Schematic1_1 与 PCB1。独立空白 P1 为历史遗留，未作为电路页导出。

## 变更范围

|项目|原板 → Hardware V0.4|
|---|---|
|电路与板框|5 → 6 个有效图页，111 → 124 个器件，378 → 408 个焊盘，74 → 86 个具名网络。板框保持 70.358 × 52.578 mm，保留四层叠层及天线净空|
|布线|636 → 806 段，195 → 235 个过孔。原有 74 个网络中 68 个走线集合完全相同。改动 GND、SYS、BAT、3V3_D、VBUS_PROTECTED、PWR_GATE，增加 12 个信号网。8 个铜区重建后读回|
|音频与保护|保留 ESP32-S3-WROOM-1-N8R8、ES8388、双 TPA6203A1DGNR、双 6.35 mm、I²S/I²C、使能脚、Q1/Q2 的 USB 硬件关断、GPIO15 的 USB_PRESENT_N 和电池 NTC。没有增加外部 PGA|
|电池检测|06 页 Q5、R53、R54、C56。GPIO10 / ADC1_CH9 采样原始 BAT，由 SW1 同步切换高边分压支路。100 kΩ + 100 kΩ、100 nF。上电稳定、滤波、校准和无电池状态见[电源预算](power-budget.md)|
|充电检测|U1.7 PGOOD# 接 GPIO47，U1.9 CHG# 经 Q6 接 GPIO21，R55/R56 各 10 kΩ 上拉到 3V3_D。USB100 保持不变，运行峰值需电池承担|
|状态灯|D5 为普通共阳 RGB，GPIO16/17/18 低有效，经 R57/R58/R59 限流。可表示电池、Wi-Fi、充电与故障。要在主开关断开时使用 D5 红通道，需要处理 SYS 到已断电 3V3_D 的回供风险。因此 D6 与 R60 接在 SYS 和 CHG_OD 之间，独立显示首轮充电。D4、D5、D6 同在顶面|
|应答|保留 GPIO4、SW4、J5。D4 使用原有 GPIO9 和 STATUS_LED 电气网名，定义为 RESP_LED。只对有效应答亮灯，禁止给声触发。该语义写入原理图、契约和反例测试，未实现业务固件|
|系统接口|手机固定幅度 PCM 经 Wi-Fi 传输到板端缓存，48 kHz、24 bit、双 32 bit 时隙。ES8388 内部输出级优先衰减，DAC 以 0.5 dB 补足，另有纯数字对照模式。名义 5 dB 编码由回归验证，声学结果 NOT_RUN|

## 采购变更

用户要求国内库存充足。本轮自行采用单料号不少于 200 件且可支持至少 100 套的筛选线。按国内商品页、实际 BOM 用量及查询时间逐一记录，避免将不同地区的库存混用。以下是为供货改动的 9 个原有位号。

|位号|原料号|本版料号|查询库存 / 件|复核内容|
|---|---|---|---:|---|
|D1|C143135|C2925443|3891|SMAJ5.0A，核对 1 脚 K、2 脚 A，保留 VBUS 保护方向|
|F1|C2836286|C106264|3061|1206，0.5 A 保持电流的自恢复保险丝。U1 的输入限流独立保持 USB100|
|R6|C2086223|C2849083|2096|保留 732 kΩ，0805 调为 0603，核对反馈网络和局部焊盘|
|J3、J4|C309284|C48982471|680|PJ-612G，保持 6.35 mm 接口、坐标、方向和触点极性。长槽由约 3.3 × 0.8 mm 调整为约 4.7 × 0.8 mm，复核焊片、面板、绝缘和固定|
|J5|C20504437|C131337|16139|JST B2B-PH-K-S(LF)(SN)，1 脚 RESP_EXT，2 脚 GND。检查外接应答线束|
|SW2、SW3、SW4|C318884|C318889|5616|按键高度 1.5 → 1.7 mm，保留焊盘接线。外壳键帽行程待复核|

[41 个料号的国内快照](../reports/hardware/v04/stock.csv)中最低库存为 L1 的 650 件。C1746 库存 666 件，每板 4 件，限制整板为 166 套。双功放 C202146 有 2383 件，ES8388 C365736 有 31335 件，模组 C2913201 有 4825 件。L2 C5122399 的国内页面显示 2000 件，保留原器件。按各页面记录单价乘板用量合计约 ¥65.89/板，未计起订量、损耗、运费、电池、耳机、线束、制板、贴装和外壳。库存及价格只代表查询时，不代表已锁货、已核料或 SMT 料库同步可用。

## 修改与排错

1. 读取已保存的用户改动，记录 [before](../reports/hardware/v04/before.json) 和 [locks](../reports/hardware/v04/locks.json)。通过嘉立创专业版 CLI 检查文件夹工程、有效页、器件、原生规则、线、过孔、铺铜和输出。没有新建替代整板。
2. 增量修改 01、02、04、05 页并新增 06_监测与指示。03 页音频编解码保持。D1 的首次符号替换报 REPLACE_REJECTED，符号外框宽度从 14 变到 21，超过 5%。只重新插入该位号并核对脚号与坐标，随后按导出网表和 PCB 验证。原有 USB 和 BTL 输出网络保留。
3. 按原板导入差异。为电源入口及长槽调整 D1、R1、两处地过孔和局部电源走线，为 U1.7 引出 PGOOD_N 调整 U1.8 地线。新增 C56、D5、D6 在顶层，Q5、Q6、R53…R60 在底层。最终坐标以 [PCB 回读清单](../reports/hardware/v04/pcb-inventory.json) 为准。
4. 初次 Gerber 筛查发现丝印与阻焊开窗重叠，保留[修复前记录](../reports/hardware/v04/before-silk-fix.json)。调整文字和局部标记。D1 封装标记在编辑会话关闭后由 [trim-marker.py](../tools/eda/v04/trim-marker.py) 只缩短板内一条丝印线 7 mil，未改商城库、焊盘、铜线或规则。随后由 CLI 重新打开、检查并重新导出。双面重叠筛查均为 0。
5. 回读 [after](../reports/hardware/v04/after.json)，[131 项锁定](../reports/hardware/v04/locks-result.json)全部保持。重新输出双面制造资料和 3D。原生 OBJ 未给出 J3/J4 实体，额外用机械图估算外形并单独标识，不能作为装配通过证据。

## 可复查的工具流程

本机使用嘉立创 EDA 专业版 4.1.128.eafc08c8，官方 easyeda-cli Skill 与项目硬件 Skill 配合。doctor 连接和版本匹配为真，mode query 为 HALF_OFFLINE。以下是执行流程摘要。会话标识与本机用户路径不进入仓库。

- 先运行 lceda-pro doctor、mode query、命令帮助及 doc api、doc format 查询本机签名。打开原目录工程的专用会话，使用 invoke --code-file 执行 [本次脚本](../tools/eda/v04/) 及本机导出操作。
- 原理图通过 Source API 操作。切页等待 waitForDocumentReady，原理图变更等待 waitForPersistReady 和 waitForAllDocsConsistent，确认保存。通过原生 importChanges 导入 PCB，局部修改、布线、重建、保存并在新会话回读。原生检查取 sch_Drc.check 与 pcb_Drc.checkDetailed 的实际结果。模型经 get3DFile 导出 OBJ 后分段读取并渲染。
- 通过 session close --destroy 关闭本次专用会话。使用 format validate --file 复查原始源文件，保留严格模式失败项。最终结果以 [验收报告](../reports/acceptance.md) 为准。
- hardware/sheets、原版布局脚本、placed-board.json、早期 placement.json 和 pcb-routing.json 只记录首版过程。不要把一次性建板或变更脚本直接重放到 V0.4。后续改版须从当前源板重新提取基线并重做检查。
