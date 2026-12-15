# 双路耳机输出

左右各用一颗 TPA6203A1DGNR。每路以 ES8388 的一个单端 DAC 输出为信号源，在 IN− 侧交流耦合，在 IN+ 侧接等阻抗交流参考。每支路串联 470 nF 与 20 kΩ，对应 VO− → IN+、VO+ → IN− 的反馈电阻均为 10 kΩ。电源为 5 V，BYPASS 对地接 1 µF，每路 VDD 旁放置 10 µF 与 100 nF。功放 GND 和 PowerPAD 接板地。依据为 [TI TPA6203A1 数据手册](https://www.ti.com/lit/ds/symlink/tpa6203a1.pdf)。

| 插座接点 | PJ-612 引脚 | 左耳 | 右耳 |
| --- | --- | --- | --- |
| Tip | 3 | HP_L_N，经 0 Ω 接左路 VO− | HP_R_N，经 0 Ω 接右路 VO− |
| Sleeve | 4 | HP_L_P，经 0 Ω 接左路 VO+ | HP_R_P，经 0 Ω 接右路 VO+ |
| Ring | 7 | NC | NC |
| Tip 和 Ring 的开关触点 | 5、6 | NC | NC |

同一个接点在两个声道内的电气连接独立。PJ-612 按原厂图纸预留 15.8 mm × 15.8 mm 的主体截面、23 mm 轴向主体长度及 8.3 mm 螺纹金属头。两个金属头及固定件需在安装后保持隔离，面板和线缆也需纳入通断检查。[PJ-612 工程图](https://atta.szlcsc.com/upload/public/pdf/source/20181226/C309284_CFE4A998DD5E4617AEE115D61FD388E4.pdf)

每路 MCU 使能通过 1 kΩ 驱动 SHUTDOWN，10 kΩ 下拉使其在复位及 GPIO 未驱动时保持关闭。USB VBUS 有效时由各自的 N 沟道 MOSFET 强制拉低 SHUTDOWN，MOSFET 栅极使用保护后 VBUS。插拔瞬态和 VBUS 有效范围在台架验证。[2N7002 数据手册](https://datasheet.lcsc.com/datasheet/pdf/a141b8bd86b14475955ac8c4d3eea0a8.pdf?productCode=C8545)

## 标称计算

差分增益幅度为 10 kΩ ÷ 20 kΩ = 0.5。输入交流耦合的一阶计算截止频率为 16.9 Hz，在 125 Hz 处的附加衰减约为 0.08 dB。实际偏置、陶瓷电容有效电容以及 CODEC 输出阻抗会引入变化。0.5 V RMS 是台架计算点，功放输入端需要约 1 V RMS，须验证 ES8388 的输出和增益配置。

| 隔离假负载 | 0.5 V RMS 电流 | 峰值电流 | 负载功率 |
| --- | --- | --- | --- |
| 10 Ω | 50.0 mA | 70.7 mA | 25.0 mW |
| 32 Ω | 15.6 mA | 22.1 mA | 7.81 mW |
| 60 Ω | 8.33 mA | 11.8 mA | 4.17 mW |

10 Ω 时，按理想 B 类桥接正弦估计单声道 5 V 平均电流约 45 mA，包含负载的输入功率约 225 mW。与 25 mW 负载输出的差约 200 mW，另需计入静态电流、器差和板级散热。5 V 支路暂以 220 mA 预算设计，包含双功放、CODEC 模拟支路和余量。最大幅值和限幅测试均须使用独立负载。[TI TPA6203A1 数据手册](https://www.ti.com/lit/ds/symlink/tpa6203a1.pdf)

| 台架检查 | 状态 |
| --- | --- |
| 耳机型号、阻抗及灵敏度确认 | NOT_RUN |
| 插座安装、双 Sleeve、线缆和外壳隔离 | NOT_RUN |
| 上电、复位、USB 插拔和无网络命令期间的输出 | NOT_RUN |
| 低阻负载幅值、失真、直流偏置、噪声及温升 | NOT_RUN |
| 匹配耳机的声学标定及输出上限确认 | NOT_RUN |

假负载分别跨各路 Tip 和 Sleeve。测量使用隔离差分输入或满足共模范围的差分探头，探头接地夹保留在板地。
