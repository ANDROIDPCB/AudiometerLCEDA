# Hardware V0.6 · 三个侧插音频接口

2026-12-17 在 [V0.5.1 源工程](https://github.com/ANDROIDPCB/AudiometerLCEDA/tree/405b4c6)上用嘉立创 EDA 专业版 4.1.128 增量修改。原有页序和本地编辑器元数据随原工程保留。工程、主板和原有七页均沿用原标识。未开新工程，未下单。

## 电路改动

- [e303f6e](https://github.com/ANDROIDPCB/AudiometerLCEDA/commit/e303f6e) 更新第 02、03、04 页并新增第 08 页。因五脚和六脚符号不能原位替换，只重放 J3、J4，沿用位号与功放输出线。旧 137 件中只有 U4、U5、J3、J4 的端点变化，新增 14 件。
- OUT1 保留双 TPA6203A1。PJ-611E 插到底时按 6 脚 Tip 接负端、2 脚 Sleeve 接正端，其余脚悬空。详见[插座与端子](../docs/hardware/v06/JACKS.md)。
- J7 使用一对独立的 OUT2 模拟引脚。左右各通过一只 330 µF 隔直电容、1 kΩ 泄放、双路模拟开关、10 Ω 串阻和双向 ESD 保护。没有新增耳放或可编程增益级。两组接口共用 DAC，固件只允许选择一组，严禁将任意 BTL 端与共地耳机口相连。
- GPIO48 经 3 kΩ 请求开启 U10，100 kΩ 下拉。VBUS_PROTECTED 通过 Q7 强制拉低 HP2_EN。拔掉 USB 会解除硬件钳制，固件必须清除播放请求。负载相关误差、开机预充、时序和供电估算见 [OUT2 设计](../docs/hardware/v06/OUT2.md)。

## 机械与布线

[68898d3](https://github.com/ANDROIDPCB/AudiometerLCEDA/commit/68898d3) 提交 PCB、接口规范、核验数据与制造审核包。右板边向外移 8.128 mm，板框 78.486 × 52.578 mm，不含天线及连接器外伸。卧式插座肩内深约 24.4 mm。原短边两端有安装孔、地缝合与模组天线，保留短边和全部四孔，没有挪动功放或牺牲净空。保留其余 135 件位置。C61、C62 在底面，SW4 与屏幕同面。

![孔口朝向](../reports/hardware/previews/3D-jacks.png)

以板左下角为原点，面向顶层，X 正向为板右侧，Z 从顶面向外。位置按焊盘、图纸与原生 OBJ 核对，供外壳初步规划，须待装配复测。

|位号|用途|孔轴 Y / mm|孔轴 Z / mm|口端超出右板边约 mm|
|---|---|---:|---:|---:|
|J3|左耳 BTL|37.462|6.5|8.9|
|J7|立体声共地|26.416|2.5|2.9|
|J4|右耳 BTL|12.570|6.5|8.9|

J7 较低且比螺纹头缩进约 6 mm，外壳应在此处让位。最近两轴在 Y 方向仅距 11.046 mm，核对螺母扳手、宽插头和应力护套空间。底面两只电容按最高 6.2 mm 再加装配余量，靠近按键处用带限位的压柱，避免键帽压住电容。检查屏幕下方 Q7、R70、R71 净空。

原 932 段线中只移除通向旧插座的 12 段，保留 920 段和全部 259 个旧过孔。第一轮布线有两项差分对错误，修正两组负端路径和正端转角后，顶面 BTL 四线保持 20 mil，左、右组长度差均约 0.011 mm。七条变更网络之外的规则与几何锁定对照见[比对结果](../reports/hardware/v06/locks-result.json)。编辑器关闭后，仅在工程本地封装收短 OLED 和电容的丝印边线，消除与焊盘开窗的重合，未改铜层、引脚和孔位。未改变 DRC 规则。

## 复核入口

[原理图 PDF](exports/AudiometerLCEDA-Schematic.pdf) · [实际焊盘](../reports/hardware/pads.json) · [原生检查与剩余风险](../reports/acceptance.md) · [硬件 Skill](../.agents/skills/portable-audiometer-hardware/SKILL.md)

tools/eda/v06 下的改版脚本与起始版本绑定，不在已完成的工程上重放。快速复核用 README 的离线命令。
