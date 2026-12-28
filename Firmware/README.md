# Audiometer 固件 V0.1.0

配套 Hardware V0.6.1 和 ESP32-S3-WROOM-1-N8R8。当前完成 P0–P4 的软件实现。实板验证为 **NOT_RUN**。默认固件只做诊断，应用不包含测试音播放和解除静音的调用入口。不要接人体或佩戴耳机测试。

## 在本机使用 VS Code

1. 用「文件 → 打开文件夹」直接打开仓库中的 `Firmware`。保留相邻的 `hardware` 目录，构建会核对实际导出网表。
2. 按 **Ctrl+Shift+B** 执行「编译 ESP32-S3 固件」。任务调用 [project.py](tools/project.py) 和乐鑫原生 idf.py。默认输出为 `D:\Espressif\audiometer-5.5.7\build`。中文源码路径保留，构建目录用英文，避免 Windows Xtensa objdump 读库失败。
3. 通过「终端 → 运行任务 → 运行主机单元测试」做离线复核，无需插板。也可通过「终端 → 运行任务 → 设置台架参数」进入 menuconfig。**首次上电保持 AUD_BENCH_PULSE 关闭。**
4. 收到实板、完成[上电前检查](docs/BRING_UP.md)之后，再使用「编译并烧录至指定串口」并填写实际 COM 号。烧录由 ESP-IDF 处理 bootloader、分区表和应用的组合。单独的 audiometer.bin 仅是应用镜像。需要日志时执行「打开串口监视器」。本次没有连接或写入任何设备。

本机任务使用 `D:\Espressif\audiometer-5.5.7` 下的独立 venv、工具和 ESP-IDF 5.5.7，主机 C 测试使用 Zig 0.13.0。任务不依赖全局 PATH 中存在 idf.py。通过 [VS Code 任务](.vscode/tasks.json) 编译即可。若使用扩展自己的按钮，先确认扩展已选择正确工具链和英文构建目录。不要在不同仓库之间共用构建目录。

## 在其他电脑构建

使用[乐鑫官方安装说明](https://docs.espressif.com/projects/vscode-esp-idf-extension/en/latest/installation.html)安装 ESP-IDF 5.5.7 并激活相应终端。仓库内的 VS Code 任务路径按本机设置，其他机器可以改为自己的工具路径或直接在 Firmware 中运行官方 CLI。首次构建使用空的英文目录，示例适用于 Windows。

```powershell
python tools/generate_pinmap.py --check
idf.py -B D:/build/audiometer-s3 build
python tools/test_host.py --cc zig
```

C 编译测试也接受 `--cc gcc` 或 `--cc clang`。跨平台编译时可以把构建目录改到本机路径。项目固定目标 esp32s3，默认 8 MB Flash、Octal PSRAM、USB Serial/JTAG 控制台，未引入额外组件包。生成的 sdkconfig 不入库。已有 sdkconfig 时，修改 sdkconfig.defaults 不会自动覆盖相应设置。

## 当前功能

|阶段|实现|对应代码|
|---|---|---|
|P0|核对 U4 的 26 个 GPIO 和关键音频、USB 网络，生成固定引脚头文件|[引脚核对](tools/generate_pinmap.py)|
|P1|低电平启动、USB 与 BOOT 中断、任务看门狗、3 秒台架许可及单次触发|[保护](components/safety/)|
|P2|OLED、按键、应答灯、RGB、ADC 校准滤波和 CHG/PGOOD 判定|[面板](components/panel/)|
|P3|ES8388 从机、关键寄存器读回、I²S1 DMA 零流及节拍检查|[CODEC](components/es8388/) · [音频](components/audio_engine/)|
|P4|模式 A、单耳路由、1 kHz 单次测试、渐变和失败退出|[测试控制](main/bench.c) · [菜单](main/Kconfig.projbuild)|

只有 [模式 A](../hardware/ES8388_GAIN_CONTROL.md)。先用 1.5 dB 输出级衰减，再以 0.5 dB DAC 步进补足。频率、耳别、输出接口、负载和批准的最低衰减必须一并核对。当前台架只覆盖 32 Ω 假负载，衰减量是寄存器名义值，不能换算为 dB HL。

[软件验证记录](docs/VERIFICATION.md) · [首板联调清单](docs/BRING_UP.md) · [后续接口约定](../hardware/HARDWARE_FIRMWARE_INTERFACE.md)

按当前阶段边界暂不启动 Wi-Fi、手机端、上传缓存、应答上报或麦克风采集。GPIO2 保持低，GPIO48 保持高阻。D4 仅由有效按键驱动。
