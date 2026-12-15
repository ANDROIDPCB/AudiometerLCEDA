# 便携式听损检测设备硬件设计 Skill

V0.2：用户指定 ES8388，更新时钟、I²C、供电、增益、PCB 与验收规范。

本目录为项目第一阶段的工程执行规范及辅助脚本，不包含已生成的 EDA 工程、真实器件库查询或实测数据。

将整个 `portable-audiometer-hardware` 文件夹放入 Codex 项目根目录的 `.agents/skills/` 下（或直接在 Codex 中指定 SKILL.md 并保留目录结构）。另行安装嘉立创官方 easyeda-cli Skill 及支持 CLI 的 EDA 专业版，确保本地桥接可用。

首条任务：

> 使用 portable-audiometer-hardware Skill 与本机官方 easyeda-cli Skill，从零设计便携式听损检测设备。先完成 CLI 能力探测和关键器件及两只6.35 mm耳机接线核验，锁定 ES8388（C365736），优先评估 2×TPA6203A1DGNR 浮地 BTL，不能将输出负端接地；然后新建原理图、四层 PCB，真实布线、铺铜和回读检查，输出制造文件与报告。不要使用旧整板，不要未经确认下单。遇到关键未知项先标明，不伪造参数。按真实进展保留 Git 提交。

`python scripts/audio_budget.py` 可运行负载数学估算。`python scripts/compare_locked.py before.json after.json locks.json` 比较规范化工程快照中的指定锁定路径；实际 EDA 快照提取须由 Codex 按本机 API 实现。

#嘉立创EDA AI生态热身赛
