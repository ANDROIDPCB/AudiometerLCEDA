# 官方来源索引（2026-12-15 整理）

以下为入口，实际工程须记录所用数据手册修订版、页码和设计参数，实时核对器件库存。没有预先核实所有候选芯片的完整应用电路，不能把候选表当成可生产 BOM。

- EasyEDA 官方 CLI Skill：https://github.com/easyeda/easyeda-cli-skill
- 嘉立创专业版 CLI：https://prodocs.lceda.cn/public/docs/cli-for-ai.html
- ESP32-S3 原理图指南：https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html
- ESP32-S3 PCB 布局指南：https://docs.espressif.com/projects/esp-hardware-design-guidelines/zh_CN/latest/esp32s3/pcb-layout-design.html
- ESP32-S3-WROOM-1：按模组具体料号从 Espressif 官方文档获取实际数据手册和推荐封装。
- ES8388 原厂数据手册 Rev10.0 (2021-10)，公开镜像：https://pcbartists.com/wp-content/uploads/2022/12/es8388-datasheet-english.pdf （第5–7页引脚及参考电路、第10页 2-wire、第32页 DAC 满幅及测试条件）；厂家入口 https://www.everest-semi.com/
- ES8388 C365736：https://item.szlcsc.com/339918.html （库存及装配状态必须现场复核）
- Espressif 官方 CODEC 驱动：https://github.com/espressif/esp-audio-dev/tree/main/esp_codec_dev
- TPA6203A1DGNR：https://www.ti.com/product/TPA6203A1/part-details/TPA6203A1DGNR
- TPA6203A1 数据手册 SLOS364F：https://www.ti.com/lit/ds/symlink/tpa6203a1.pdf （印刷页1、9–13；Figure 30 单端输入、BTL输出、增益和电源设计；核对 DGN 封装）
- OPA1622：https://www.ti.com/product/OPA1622 （候选；不得用典型输出电流保证5V低阻工况）
- OPA1622 EVM：https://www.ti.com/product/OPA1622EVM （参考设计，不等同本板供电）
- BQ24074：https://www.ti.com/product/BQ24074
- TPS63001 [原厂资料](https://www.ti.com/lit/ds/symlink/tps63001.pdf)
- JLCPCB 四层叠层：https://jlcpcb.com/features/4-layer-pcb
- JLCPCB 工艺能力：https://jlcpcb.com/capabilities/Capabilities
- Codex Skill 安装目录：https://developers.openai.com/api/reference/cli
- 用户其他既有功放：等待明确完整型号和原理图，从厂家核对实际资料；不能从外观猜测。


## Hardware V0.4

- [BQ24074 电气特性与充电状态](https://www.ti.com/lit/ds/symlink/bq24074.pdf)，重点核对 §9.3.5 和状态表。
- [ESP32-S3 原理图检查](https://docs.espressif.com/projects/esp-hardware-design-guidelines/en/latest/esp32s3/schematic-checklist.html)，核实 ADC1 与供电限制。
- [ES8388 Rev 10.0 规格书镜像](https://pcbartists.com/wp-content/uploads/2022/12/es8388-datasheet-english.pdf)，核对 §6.3.3–5、§6.3.24–25。
- [PJ-612G 机械图](https://atta.szlcsc.com/upload/public/pdf/source/20250521/A8A4C12E2D681FA798EC5FEAB78838F4.pdf) 与 [D5 电气参数](https://atta.szlcsc.com/upload/public/pdf/source/20260409/3B295D1557E6935625A7B31775FA87F4.pdf)。
- [TPS61023](https://www.ti.com/lit/ds/symlink/tps61023.pdf) 和 [TPS7A20](https://www.ti.com/lit/ds/symlink/tps7a20.pdf)。
- 每个料号独立记录国内商品页。现货快照和检查时间见仓库 reports/hardware/v04/stock.csv。
