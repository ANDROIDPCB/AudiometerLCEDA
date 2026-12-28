---
name: portable-audiometer-hardware
description: 用嘉立创 EDA 专业版设计、增量修改或审查 ESP32-S3 无线听损检测台架的原理图、四层 PCB、物料、制造输出和固件接口。适用于 ES8388 OUT1/OUT2、独立双 BTL、3.5 mm 立体声、PDM 麦克风与 I²C OLED 硬件任务。完整测听业务和临床评估不在本 Skill 范围内。
---

# 便携式听损检测设备硬件设计 · Hardware V0.6.1

先识别任务类型。已有工程的改版、复核均从用户指定的 Git 工作分支和原工程开始。只在用户明确要求全新设计时新建工程。不要用建板脚本重建增量改版的工程。

## 开始前

1. 先读 [V0.6.1 OUT2 直连与静音边界](references/hardware-v061.md)。再读 [V0.6 板边插座和历史 OUT2](references/hardware-v06.md)、[V0.5 与 V0.5.1 增量约束](references/hardware-v05.md)、[V0.4 基线约束](references/hardware-v04.md)、[硬件规划](references/hardware-plan.md)、[PCB 规则](references/pcb-rules.md)、[工作流及验收](references/workflow-validation.md)、[资料来源](references/sources.md)。检查 [规格种子](assets/design-spec.seed.json)、脚本及仓库 hardware 下的当前规格、接口和输出。种子只用于初始化，不覆盖用户数据。
2. 配合已安装的官方 easyeda-cli Skill，探测本机 lceda-pro 版本、连接、doc 与实际 API。初次使用或版本变化时，在独立临时工程验证器件、网络、布局布线、铺铜重建、原生检查、导出及保存重开。保留来源和实际结果。
3. 核对 Git 状态、历史、上游、用户未提交的修改及编辑器会话。只读检查时禁止保存。增量操作先读原理图、实际网表、BOM、板框、规则、坐标、铜层和目标约束。提取真实 before 快照和 JSON Pointer 锁定清单，记录改动范围后再动手。用户在编辑时不得并行改写磁盘文件。

当前增益策略只允许 [模式 A](../../../hardware/ES8388_GAIN_CONTROL.md)，先模拟输出级衰减、再用 DAC 补足。以当前策略覆盖历史版增益比较要求。引脚变更后运行 `python Firmware/tools/generate_pinmap.py --check` 并核对旧版与新版差异。固件编译和测试参见[固件工程](../../../Firmware/README.md)。

## 执行

1. 逐器件对照原厂资料、国内现货、价格、币种、型号、符号、封装与实际引脚，计算电源、热、ADC、灯流和充电预算。用 scripts/audio_budget.py 核算原 BTL 假负载，另按 V0.6.1 核算 OUT2 的负载、串阻、220 µF 钽电容偏置、低频响应、漏电、纹波、反压和稳压器热预算。缺数据时仅保留台架假设。
2. 用 CLI 在相应文档建立或修改器件、导线、标签、NC 和中文说明。重读全工程网表，核对电源、时钟、左右耳、J3/J4 的浮地 BTL 及 USB 硬件关断、J7 的共地 TRS 及固件静音要求、GPIO48 未连接、NTC 和所有变更端点。两组输出互斥由固件管理，J7 无独立硬件关断。执行原生 ERC，记录所有告警并解决电气错误后再导入 PCB 变更。
3. 增量导入前确认源板标识与基线匹配。保持锁定坐标、规则及走线，局部布局、实际布线、重建各层铜，检查连接器机械图、回流路径、射频禁区、插口朝向、绝缘、镀槽、定位孔、阻焊与两面钢网。禁止通过放宽规则、隐藏错误或删网换取通过。
4. 等待文档一致及保存落盘，关闭本次创建的会话，重新打开同一源工程，复读实际对象并执行原生检查。用 scripts/compare_locked.py 比较锁定项，差异或缺项须定位修复。禁止回滚他人修改。无法解决时保留证据并明确阻塞。
5. 同版输出可编辑工程、所有原理图 PDF、网表、双面与 3D 预览、BOM、贴片坐标、Gerber 和钻孔、原始 ERC/DRC、接口、变更及验收记录。独立核对制造数据。执行下述回归并区分离线检测、原生检测和实测。每个可验证阶段检查 Git 状态和差异，按用户授权逐项暂存、检查机密及授权、提交、推送并核对远端哈希。禁止强推或补造历史。

## 验证与安全边界

从仓库根目录对同一版次的源工程和导出物运行以下命令。先从重开的实际 PCB 生成 after.json。生成发布证据时，将第一条命令的原始 JSON 以 UTF-8 保存至 reports/hardware/v061/locks-result.json，再运行综合检查。只读复核时直接对照已有报告。旧版快照计数和一次性改版脚本只用于追溯。

```text
python .agents/skills/portable-audiometer-hardware/scripts/compare_locked.py reports/hardware/v061/before.json reports/hardware/v061/after.json reports/hardware/v061/locks.json
python .agents/skills/portable-audiometer-hardware/scripts/verify_v061.py .
python -m unittest discover -s tests -v
```

核对 reports/hardware/v061 的原生报告、源文件摘要、库存时间与告警。离线通过不刷新库存、不构成制造放行。未执行的检查记为 NOT_RUN。未获授权不得改动锁定器件、提高限流、下单或接人体。台架仅接假负载，J3/J4 分别浮地，J7 两声道共地。不得把电压或寄存器编码称为实际听力级。
