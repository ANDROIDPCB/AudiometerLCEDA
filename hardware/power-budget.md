# 电源设计与预算

电池定义为受保护的单节 4.2 V 锂电池。三线电池接口的顺序为 BAT、GND、NTC。充电器 BQ24074 在 EN1、EN2 均为低时采用 USB100 模式。ISET 暂取 3.0 kΩ，充电器的硬件快充设定约 0.30 A，实际再受 100 mA 输入限制和系统分流约束。ITERM 采用内部终止比例，TMR 采用内部定时值，电池 NTC 按 TI 参考曲线匹配。充电、补电和下载分别验证。下载需要已连接且能供给运行峰值的电池。[BQ24074 数据手册](https://www.ti.com/lit/ds/symlink/bq24074.pdf)

SYS 经机械开关控制的高边 P 沟道 MOSFET 后供给两条转换支路。数字电源使用固定 3.3 V 的 TPS63001DRCR，音频电源使用 TPS61023DRLR 升到 5 V，再经 TPS7A2033PDBVR 得到 CODEC 模拟 3.3 V。数字与音频电源的转换器布局分别闭合高频电流环路，L2 保持连续 GND。[TPS63001 数据手册](https://www.ti.com/lit/ds/symlink/tps63001.pdf) [TPS61023 数据手册](https://www.ti.com/lit/ds/symlink/tps61023.pdf) [TPS7A20 数据手册](https://www.ti.com/lit/ds/symlink/tps7a20.pdf)

| 电源 | 初始最大负载预算 | 输出功率 | 前一级输入估算 |
| --- | --- | --- | --- |
| 3V3_D | 650 mA，覆盖模组发射峰值、CODEC 数字和状态电路 | 2.145 W | 2.62 W，按 82% 转换效率 |
| AUD_5V | 220 mA，覆盖双功放、LDO 输入和余量 | 1.10 W | 1.38 W，按 80% 转换效率 |
| 3V3_A | 60 mA，已计入 5 V 预算 | 0.198 W | LDO 功耗估计 0.102 W |
| SYS_SW | 两条主支路同时按预算运行 | 约 3.99 W | 2.9 V 时约 1.38 A |

电池和连接器候选按 ≥1.6 A 连续电流与 2 A 瞬态筛选。2.9 V 是本阶段的计算点。电池厂商的充放电温区、保护阈值、NTC 曲线、插头极性和线材额定值待实物选型后核对。充电器在 5 V 输入、3.0 V 电池、100 mA 全用于充电时的压差损耗约 0.20 W。电源芯片、MOSFET 和接口的温升与插拔压降均为 NOT_RUN。

I²S 工作条件为 48 kHz 采样、24 bit 有效数据和 32 bit × 2 时隙。ESP32-S3 为时钟主设备，BCLK 3.072 MHz、MCLK 12.288 MHz。CODEC 的 I²C 7 位地址为 0x10。GPIO 分配见 [gpio.csv](gpio.csv)。[ESP32-S3-WROOM-1 模组手册](https://documentation.espressif.com/esp32-s3-wroom-1_wroom-1u_datasheet_en.pdf) [ES8388 数据手册](https://pcbartists.com/wp-content/uploads/2022/12/es8388-datasheet-english.pdf)
