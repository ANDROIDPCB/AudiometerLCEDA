# 面向便携式听损检测设备的全栈硬件开发 Agent

#嘉立创EDA AI生态热身赛

AudiometerLCEDA 是一个面向便携式纯音测听设备的 Codex Agent Skill 项目。目标是让 Codex 从自然语言需求出发，用嘉立创 EDA 创建可编辑的原理图和 PCB，并通过统一的引脚、音频和数据定义衔接嵌入式固件与手机网页。

## 当前阶段

仓库收录 [v0.2 硬件设计 Skill](.agents/skills/portable-audiometer-hardware/SKILL.md)、[当前设计规格](hardware/design-spec.json)、硬件参考文档和辅助脚本。台架原型采用 ESP32‑S3 与 ES8388，左右各有独立的 TPA6203A1 桥接输出。独立 CLI 探针已验证四层铜皮重建、原生 DRC 和 Gerber 导出。项目进度见[开发日志](docs/development-log.md)和[目标验收表](docs/acceptance.md)。

## 硬件审阅

![顶面 Gerber 预览](reports/hardware/previews/top.png)

[五页原理图](hardware/exports/AudiometerLCEDA-Schematic.pdf) · [装配图](hardware/manufacturing/bench-draft/Assembly.pdf) · [底面](reports/hardware/previews/bottom.png) · [四层铜图](reports/hardware/previews/) · [制造草稿](hardware/manufacturing/bench-draft/)

板框为 70.358 × 52.578 mm，天线伸出板边。两路 6.35 mm 插座各自的 Tip 和 Sleeve 都由功放驱动，Ring 悬空。禁止共地转接。未核实耳机和机壳隔离前只使用独立假负载。

[设计验收报告](reports/acceptance.md) · [器件、库存及分档价格](hardware/component-evidence.csv) · [GPIO 引脚表](hardware/pin-map.json) · [音频接口](hardware/audio-interface.json)

原理图保留一组 Q3、L2 属性匹配警告。D1、L2、R6 在本次查询时无库存，J5 需核实供货。尚未进行实物测试。

## 首版原型

原型计划支持单节电池供电、USB‑C 充电、左右耳纯音输出和实体应答键。手机连上设备的 Wi‑Fi 热点后，通过浏览器查看左右耳结果并下载 CSV。实物阶段拟使用台架测量和模拟应答验证输出及数据链路。

本阶段推进硬件原理图、四层 PCB 和工程验证。台架原理图已建成五个模块，核对使用中原生网表的全部商城料号和 370 个引脚。[可编辑工程](hardware/eda/AudiometerLCEDA-Bench-V01/)已导入 111 个 PCB 封装，四层板已实际布线并重建铜皮，[原生 DRC 记录](reports/hardware/pcb-reopened.json)为 0 项。当前版本仅供设计复核，请勿投板或用于人体测听。固件、手机网页和样板测试安排在后续阶段。

## 运行当前版本

1. 克隆本仓库，在仓库根目录打开 Codex。
2. 安装嘉立创 EDA 专业版和[官方 CLI Skill](https://github.com/easyeda/easyeda-cli-skill)，打开客户端，在终端执行 `lceda-pro doctor`，确认本地桥接可用。
3. 在 Codex 中给出任务「使用 `$portable-audiometer-hardware`，按种子规格创建便携式纯音测听原型的硬件工程，核验器件、引脚和供电条件，生成原理图、PCB 及检查记录。」

当前版本提供可以在终端复现的脚本测试。使用 Python 3 从仓库根目录运行：

```sh
python -m unittest discover -s tests -v
```

八项测试覆盖负载估算、锁定器件约束、工程摘要、引脚与 BTL 端点、制造资料和 Gerber 检查结果。有关测试输入和完整设备案例的进度，见[目标验收表](docs/acceptance.md)。
