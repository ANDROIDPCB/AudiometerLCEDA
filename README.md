# 面向便携式听损检测设备的全栈硬件开发 Agent

#嘉立创EDA AI生态热身赛

AudiometerLCEDA 让 Codex 借助[项目硬件 Skill](.agents/skills/portable-audiometer-hardware/SKILL.md)和[嘉立创官方 CLI Skill](https://github.com/easyeda/easyeda-cli-skill)修改可编辑工程，并从实际原理图、PCB 和制造输出核对设计约束。主机是手机，便携终端负责 Wi-Fi 缓存、音频输出、应答和设备保护。

## Hardware V0.6

三只耳机插座沿同一板边侧插。两只 6.35 mm 插座分别由 OUT1 和左右独立 BTL 功放驱动。中间一只 3.5 mm TRS 由 ES8388 的 LOUT2、ROUT2 隔直后驱动，配有硬件静音和静电保护。两组输出共用 DAC，固件须互斥选择并独立校准。保留电池供电、USB-C 充电和下载、Wi-Fi、OLED、PDM 麦克风、应答按键与状态灯。

**仅供台架设计审核，暂缓投板。** 保存并重开后，原生 DRC 0 违规，0 飞线。ERC 保留 1 组物料属性警告，严格文件格式检查保留 7 项配置字段缺失。实物装配、声学标定与安全验证尚未开展。未开发完整业务固件及手机网页。详见[验收报告](reports/acceptance.md)。

![Hardware V0.6 三个音频接口](reports/hardware/previews/3D-jacks.png)

![背面 SW4、OLED、麦克风与两颗隔直电容](reports/hardware/previews/3D-back.png)

上图来自原生 OBJ，阻焊颜色为渲染示意。外壳设计需按[开孔位置和装配要求](hardware/HARDWARE_V0.6_CHANGELOG.md)复核屏幕架高、按键压柱和插头尺寸。两只 6.35 mm 的 Sleeve 均带有源信号，严禁互连或接地。3.5 mm 单独共地，详见 [OUT2 设计](docs/hardware/v06/OUT2.md)。

|审阅内容|入口|
|---|---|
|源工程|[完整文件夹](hardware/eda/AudiometerLCEDA-Bench-V01/) · [八页原理图 PDF](hardware/exports/AudiometerLCEDA-Schematic.pdf) · [实际网表](hardware/exports/AudiometerLCEDA-Schematic.enet)|
|板图|[顶面](reports/hardware/previews/top.png) · [底面](reports/hardware/previews/bottom.png) · [3D 正面](reports/hardware/previews/3D-front.png) · [3D 背面](reports/hardware/previews/3D-back.png) · [四层铜图](reports/hardware/previews/)|
|修改证据|[增量记录](hardware/HARDWARE_V0.6_CHANGELOG.md) · [349 项锁定比对](reports/hardware/v06/locks-result.json) · [原生 ERC](reports/hardware/v06/erc.json) · [原生 DRC](reports/hardware/v06/DRC.json) · [严格格式](reports/hardware/v06/format-strict.json)|
|用料与制板|[器件选型](hardware/component-evidence.csv) · [国内库存](reports/hardware/v06/stock.csv) · [原生 BOM、Gerber、钻孔、坐标与装配图](hardware/manufacturing/bench-draft/)|
|硬件与接口|[设计规格](hardware/design-spec.json) · [电源](hardware/power-budget.md) · [双耳输出](hardware/audio-output.md) · [GPIO](hardware/hardware_pinmap.json) · [ES8388 增益](hardware/ES8388_GAIN_CONTROL.md) · [固件接口](hardware/HARDWARE_FIRMWARE_INTERFACE.md)|
|开发过程|[开发日志](docs/development-log.md) · [目标验收表](docs/acceptance.md) · [增量脚本](tools/eda/v06/) · [源文件与交付物摘要](reports/hardware/v06/SHA256SUMS)|

板框 78.486 × 52.578 mm，四层、151 个器件、485 个焊盘、1,065 段走线、297 个过孔。按 2026-12-17 国内页面记录，49 个板级料号中库存最低的有 416 件，按板用量可配齐 135 套。采购前需重新核料和查询。

## 查看与复核

1. 克隆完整仓库，在嘉立创 EDA 专业版中打开 hardware/eda/AudiometerLCEDA-Bench-V01 下的 .eprj3 入口。保留旁边的 sch 和 pcb 子目录。原工程名保留历史标识，当前版次见 PCB 顶面 V0.6。
2. 用 Codex 打开仓库根目录。安装支持 CLI 的专业版及官方 Skill，通过 `lceda-pro doctor` 检查客户端。
3. 可给 Codex 下达只读任务。

> 使用 $portable-audiometer-hardware 和 easyeda-cli 检查现有工程。请从 U4 的实际引脚追踪OUT2 和 USB 静音、麦克风、屏幕、电池检测、充电状态和应答指示，再核对锁定网络与库存。不要保存工程或下单。

在根目录用 Python 3.10 或以上版本执行离线检查。

```sh
python .agents/skills/portable-audiometer-hardware/scripts/verify_v06.py .
python -m unittest discover -s tests -v
```

24 项测试覆盖真实导出与反例，包括 BTL 错接、应答灯误触、USB100 改动、库存不足、增益编码、板端几何和交付物摘要。离线测试不重新执行原生检查或刷新库存。

## 后续计划

先复核物料属性、机械配合与电池约束。获准打样后用限流电源和两路隔离假负载验证。后续再开发固定幅度 PCM 上传与缓存、ES8388 控制、精确时序、手机端展示和导出。未经标定不得用于人体测听。
