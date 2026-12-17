# Hardware V0.6.1 · 让出 OLED 和应答键一面的空间

2026-12-17，基于 [c8934fa](https://github.com/ANDROIDPCB/AudiometerLCEDA/tree/c8934fa) 的原工程，用嘉立创 EDA 专业版 4.1.128 增量修改。同一个工程入口、八页原理图和四层 PCB，板框保持 78.486 × 52.578 mm。

## 隔直与静音

[原理图提交 d405760](https://github.com/ANDROIDPCB/AudiometerLCEDA/commit/d405760) 修改第 02 和 08 页。C61、C62 的新旧库符号尺寸不同，原生替换被拒绝后只重新放置这两个位号，按引脚编号和实际网表确认极性。移除 U10、Q7、R70、R71、C63 及 HP2_REQ、HP2_EN、SW2_L、SW2_R。U4.25 为 NC，GPIO48 不再请求给声。

|通道|隔直与泄放|到 J7 的路径|
|---|---|---|
|左|U5.15 → C61 正端，负端 AC2_L 经 R66 1 kΩ 泄放|AC2_L → R68 10 Ω → J7.4，保留 D8|
|右|U5.14 → C62 正端，负端 AC2_R 经 R67 1 kΩ 泄放|AC2_R → R69 10 Ω → J7.2，保留 D9|

**USB 强制关断仅覆盖 J3/J4 的双 BTL 功放。** J7.3 接板地，严禁和 BTL 端子相连。固件须独占一路输出，监测 USB，停播并静音、关闭 OUT2。主控卡死、I²C 失败或复位时，J7 可能持续输出或出现瞬态。固件未实现，故障停声未实测。

## 贴装与装壳

[PCB 提交 9ead2cf](https://github.com/ANDROIDPCB/AudiometerLCEDA/commit/9ead2cf) 把两颗隔直电容从底面移到顶面。按 [KYOCERA AVX TLJ 规格书](https://datasheets.kyocera-avx.com/TLJ.pdf)选用 TLJB227M006R0500，220 µF ±20%，6.3 V，B 壳 3.5 × 2.8 mm，标称高 1.9 mm，最高 2.1 mm。立创 [C30242](https://item.szlcsc.com/30999.html) 查询时可售 132,985 件，页面价 ¥1.20/件。采购前须复查。

![原生 OBJ 局部渲染，左侧是正端，右侧为 J7](../reports/hardware/previews/3D-OUT2.png)

以顶面视图左下角为原点。贴片坐标表中 C61、C62 中心分别为 (55.778, 28.753) 和 (55.778, 24.079) mm，1 脚均在左侧，正极条对准加号。两颗电容和相邻的 J3、J4 在 OBJ 模型的 Y 向包络间隙各约 0.81 mm。须另计器件尺寸公差、贴装偏移与插件倾斜。屏幕面保留 SW4 和 DS1，释放按键旁的电容空间。模型不能确认键帽手感、排针架高或焊尾净空。

[三个插座的开孔坐标](HARDWARE_V0.6_CHANGELOG.md#机械与布线)沿用上版，旧版底面电容及 Q7 的避让要求作废。装壳时检查 J7 缩进、三只插头护套、螺母、BTL 绝缘及压柱行程。

## 布线与检查

- 142 件保留原位，移动 C61、C62、R66、R67，移除 5 件。保留 955 段原走线、272 个原过孔，局部增加 27 段、10 个过孔。原有 BTL 走线和 J7 端 TRS_L/R 不动。
- 两路 DAC2 使用 8 mil，隔直后的 AC2 使用顶层 10 mil。底层 DAC2_L/R 与顶层 DAC_L 各有局部投影交叉，中间有内层平面。须以假负载测量串扰和未选接口残留。见[几何筛查](../reports/hardware/v061/geometry-audit.json)。
- 首次 Gerber 筛查发现 C55 位号压住 C62 开窗。调整 C55、C61、C62、R66、R67 位号并加印两个正极符号后，重铺铜、保存重开、重新导出，最终双面开窗重叠像素均为 0。
- 见[验收报告](../reports/acceptance.md)和 [OUT2 计算与测试条件](../docs/hardware/v06/OUT2.md)。首板放行仍为 BLOCKED，反压、漏电、低频响应、故障瞬态和实物装配均为 NOT_RUN。
