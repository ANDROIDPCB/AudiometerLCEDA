# 面向便携式听损检测设备的全栈硬件开发 Agent

#嘉立创EDA AI生态热身赛

AudiometerLCEDA 让 Codex 借助[项目硬件 Skill](.agents/skills/portable-audiometer-hardware/SKILL.md)和[嘉立创官方 CLI Skill](https://github.com/easyeda/easyeda-cli-skill)修改可编辑工程，并从实际原理图、PCB 和制造输出核对设计约束。主机是手机，便携终端负责 Wi-Fi 缓存、音频输出、应答和设备保护。

## Hardware V0.5.1

本轮把 SW4 应答键移到 0.96 英寸 OLED 与顶进音麦克风所在的底面。屏幕和按键位于同一操作面，保留 GPIO4 与外接应答器。显示、录音和手机端的业务固件尚未开发。沿用电池电压、充电状态和 RGB 指示。实体按键有效应答后才允许点亮 D4。机械关机时，独立红灯 D6 仍可由充电器驱动。保留 ES8388、两路 TPA6203A1DGNR、双 6.35 mm 浮地输出以及 USB 硬件静音。

**当前仅供台架设计审核，暂缓投板。** 原生 DRC 0 违规、0 飞线。ERC 有一组涉及 Q3、Q5、L2 的物料属性告警。严格文件格式检查仍有 7 处配置字段缺失。机械配合、绝缘、电池与音频性能未实测。固件和手机网页尚未实现。详情见[验收报告](reports/acceptance.md)。

![Hardware V0.5.1 立体预览，两个耳机插座使用估算外形](reports/hardware/previews/3D-envelope.png)

![背面 SW4、OLED 与麦克风](reports/hardware/previews/3D-back.png)

背面原生模型未表达排针的实际架高量。正面 J3、J4 为机械图估算外形。下表另列直接使用原生 OBJ 的正反面渲染。

|审阅内容|入口|
|---|---|
|源工程|[完整文件夹](hardware/eda/AudiometerLCEDA-Bench-V01/) · [七页原理图 PDF](hardware/exports/AudiometerLCEDA-Schematic.pdf) · [实际网表](hardware/exports/AudiometerLCEDA-Schematic.enet)|
|板图|[顶面](reports/hardware/previews/top.png) · [底面](reports/hardware/previews/bottom.png) · [3D 正面](reports/hardware/previews/3D-front.png) · [3D 背面](reports/hardware/previews/3D-back.png) · [四层铜图](reports/hardware/previews/)|
|修改证据|[增量记录](hardware/HARDWARE_V0.5.1_CHANGELOG.md) · [365 项锁定比对](reports/hardware/v051/locks-result.json) · [原生 ERC](reports/hardware/v051/ERC.json) · [原生 DRC](reports/hardware/v051/DRC.json) · [严格格式](reports/hardware/v051/format-strict.json)|
|用料与制板|[器件选型](hardware/component-evidence.csv) · [国内库存](reports/hardware/v05/stock.csv) · [原生 BOM、Gerber、钻孔、坐标与装配图](hardware/manufacturing/bench-draft/)|
|硬件与接口|[设计规格](hardware/design-spec.json) · [电源](hardware/power-budget.md) · [双耳输出](hardware/audio-output.md) · [GPIO](hardware/hardware_pinmap.json) · [ES8388 增益](hardware/ES8388_GAIN_CONTROL.md) · [固件接口](hardware/HARDWARE_FIRMWARE_INTERFACE.md)|
|开发过程|[开发日志](docs/development-log.md) · [目标验收表](docs/acceptance.md) · [增量脚本](tools/eda/v051/) · [源文件与交付物摘要](reports/hardware/v051/SHA256SUMS)|

板框 70.358 × 52.578 mm，四层、137 个器件、445 个焊盘、932 段走线、259 个过孔。按 2026-12-17 国内页面记录，45 个板级料号中库存最低的有 620 件，按板用量可配齐 135 套。采购前需重新核料和查询。

## 查看与复核

1. 克隆完整仓库，在嘉立创 EDA 专业版中打开 hardware/eda/AudiometerLCEDA-Bench-V01 下的 .eprj3 入口。保留旁边的 sch 和 pcb 子目录。原工程名保留历史标识，当前版次见 PCB 顶面 V0.5.1。
2. 用 Codex 打开仓库根目录。安装支持 CLI 的专业版及官方 Skill，通过 `lceda-pro doctor` 检查客户端。
3. 可给 Codex 下达只读任务。

> 使用 $portable-audiometer-hardware 和 easyeda-cli 检查现有工程。请从 U4 的实际引脚追踪麦克风、屏幕、电池检测、充电状态和应答指示，再核对锁定网络与库存。不要保存工程或下单。

在根目录用 Python 3.10 或以上版本执行离线检查。

```sh
python .agents/skills/portable-audiometer-hardware/scripts/verify_v05.py .
python -m unittest discover -s tests -v
```

19 项测试覆盖真实导出与反例，包括 BTL 错接、应答灯误触、USB100 改动、库存不足、增益编码、板端几何和交付物摘要。离线测试不重新执行原生检查或刷新库存。

## 后续计划

先复核物料属性、机械配合与电池约束。获准打样后用限流电源和两路隔离假负载验证。后续再开发固定幅度 PCM 上传与缓存、ES8388 控制、精确时序、手机端展示和导出。未经标定不得用于人体测听。
