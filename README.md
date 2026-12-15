# 面向便携式听损检测设备的全栈硬件开发 Agent

#嘉立创EDA AI生态热身赛

AudiometerLCEDA 是一个面向便携式纯音测听设备的 Codex Agent Skill 项目。目标是让 Codex 从自然语言需求出发，用嘉立创 EDA 创建可编辑的原理图和 PCB，并通过统一的引脚、音频和数据定义衔接嵌入式固件与手机网页。

## 当前阶段

仓库收录 [v0.2 硬件设计 Skill](.agents/skills/portable-audiometer-hardware/SKILL.md)、设计规格种子、硬件参考文档和 Python 辅助脚本。当前设计采用 ESP32‑S3 与 ES8388，计划验证四层 PCB。原生 EDA 工程、固件、手机网页、实物及演示视频按[目标验收表](docs/acceptance.md)推进。

## 首版原型

原型计划支持单节电池供电、USB‑C 充电、左右耳纯音输出和实体应答键。手机连上设备的 Wi‑Fi 热点后，通过浏览器查看左右耳结果并下载 CSV。实物阶段拟使用台架测量和模拟应答验证输出及数据链路。

## 运行当前版本

1. 克隆本仓库，在仓库根目录打开 Codex。
2. 安装嘉立创 EDA 专业版和[官方 CLI Skill](https://github.com/easyeda/easyeda-cli-skill)，打开客户端，在终端执行 `lceda-pro doctor`，确认本地桥接可用。
3. 在 Codex 中给出任务「使用 `$portable-audiometer-hardware`，按种子规格创建便携式纯音测听原型的硬件工程，核验器件、引脚和供电条件，生成原理图、PCB 及检查记录。」

当前版本提供可以在终端复现的脚本测试。使用 Python 3 从仓库根目录运行：

```sh
python -m unittest discover -s tests -v
```

测试涵盖负载电流及功率估算、保留锁定器件时的通过结果，以及替换锁定器件时的拒绝结果。有关测试输入和完整设备案例的进度，见[目标验收表](docs/acceptance.md)。
