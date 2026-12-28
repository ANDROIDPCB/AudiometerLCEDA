# Firmware V0.1.0 · 软件验证记录

2026-12-28，Hardware V0.6.1，ESP32-S3，ESP-IDF v5.5.7，Xtensa GCC 14.4.0，Python 3.12，Zig 0.13.0。以下结果来自本机交叉编译、ELF 检查与主机模拟。未执行实际下载、运行或仪器测量。

|检查|结果|证据或边界|
|---|---|---|
|P0 工程与映射|PASS|26 个 GPIO 与仓库导出网表匹配，核对 GPIO48 空置和关键音频、USB 端点，拒绝三种错误映射|
|P1 保护|PASS|[供电和按键测试](../tests/test_safety.c)覆盖 0–5000 mV、过期采样、上电按住、1–6000 ms 按压、单次锁定|
|P2 面板|PASS|[逻辑测试](../tests/test_panel.c)覆盖抖动、重新武装、充电指示与故障、采样滤波及指示灯。未验证显示器实物|
|P3 CODEC|PASS|[寄存器模型](../tests/test_codec.c)覆盖四条输出路径、121 个逐次传输失败点、错误读回、总线卡死和关断重试。真实 I²C 应答待测|
|P3/P4 音频|PASS|[逐帧测试](../tests/test_audio.c)验证 283 个半分贝编码、越界、左右各 48,000 帧波形、低字节为零、未选耳清零、描述符异常和尾部排空|
|P4 顺序|PASS|[控制流程](../tests/test_bench.c)用真实增益与顺序代码配合模拟外设，覆盖四条路径、25 个 5 dB 档位及各阶段中断和关断失败|
|VS Code 任务|PASS|直接读取 tasks.json 并运行其编译与测试命令。没有启动 VS Code 图形界面或连接串口|
|P0–P4 实机验收|NOT_RUN|按[首板清单](BRING_UP.md)逐项留存结果|
|P5 及以后|未开始|未实现网络、手机端、音频上传、应答上报和 PDM 采集|

## 两种构建配置

- 默认禁用测试音。应用 272,576 字节，3 MiB 应用分区。以 Xtensa nm 检查 ELF，未链接 bench_run、audio_play_test、codec_prepare、codec_unmute。DMA 回调和填充函数位于 IRAM。应用镜像 SHA-256 为 `6D9B12017DB46B45D3430B7FAC4596FF7DEA3AABB3842405A2D20FB9971F1A50`。
- 在独立目录使用临时配置对 J7 右路和 45 + 5 dB 做编译覆盖，应用 276,256 字节，以上四个符号均存在。未写入默认配置，未下载，不代表有真实夹具或已经通过放声审批。
- SHA-256 用于识别本次本机产物。构建时间、绝对路径、Git 元数据等差异可能改变后续二进制摘要。
- Windows 上的 Xtensa objdump 不能打开含中文路径的静态库。将构建输出移到纯英文路径后通过，原仓库位置不变。

## 设计依据

[ESP-IDF I²S 驱动](https://docs.espressif.com/projects/esp-idf/en/v5.5.7/esp32s3/api-reference/peripherals/i2s.html)用于配置 I²S1 TX。每个 DMA 描述符含 96 帧，4 个描述符，先清零再回调。任务轮询停顿超过 20 ms 或活动播放期间两次回调间隔超过 3.5 ms 时停止补充数据。连续 4 次 DMA 节拍只说明数字链路有进展。若 CPU 和中断同时失效，软件无法保证 DMA 不重播旧内容。

按 [ES8388 规格书](https://pcbartists.com/wp-content/uploads/2022/12/es8388-datasheet-english.pdf)和[应用指南](https://pcbartists.com/wp-content/uploads/2022/12/ES8388-user-guide-application-note.pdf)配置主从及路由。单次许可 3 秒。初始等待为输出驱动准备 400 ms、功放稳定 30 ms、解除静音与正常静音各 150 ms。需测量实际偏置、瞬态、上升时间及热插拔后再决定是否调整。没有任何等待时间能替代 J7 硬件隔离。
