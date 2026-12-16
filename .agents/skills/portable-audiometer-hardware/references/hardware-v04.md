# Hardware V0.4 锁定项与回归方法

## 以源板为准

沿用 hardware/eda/AudiometerLCEDA-Bench-V01 目录及工程标识。先对比工作区与远端历史，实际读回六页原理图和对应 PCB。不得在已有 V0.4 上重放一次性变更脚本。变更识别按位号、引脚、真实网名及器件库 ID 完成。先固定 board、stackup、rules、pours、关键器件、布线和网络，再导入差异。跨页删除或新增 NC 时同步复核焊盘和 ERC。

|对象|锁定与检查|
|---|---|
|音频|U4 ESP32-S3-WROOM-1-N8R8，U5 ES8388，U6/U7 TPA6203A1DGNR。GPIO13/5/6/7 为 MCLK/BCLK/LRCK/DOUT，11/12 为 SDA/SCL。GPIO8/14 请求左右功放使能，GPIO15 读 USB_PRESENT_N。Q1/Q2 直接受 VBUS_PROTECTED 控制，独立将 SD_L/R 拉低|
|耳机|J3/J4 6.35 mm PJ-612G。3 脚 Tip 接本耳 VO−，4 脚 Sleeve 接本耳 VO+，5、6、7 不接。各输出经对应 0 Ω 串联。核验四网独立以及插头、外壳、螺纹套和测量设备无共地。任一端共地则禁止接用|
|应答|GPIO4 接 SW4 和经 R51 的 J5 干接点。D4 仍在 STATUS_LED，经 R52 由 GPIO9 高有效驱动，唯一逻辑名 RESP_LED。只允许有效按键后点亮。禁止在播放、给声开始、联网、充电或故障时点亮。时序由后续固件验证|
|电压|Q5 源极取 BAT，门极接 PWR_GATE，漏极经 R53 到 GPIO10/ADC1_CH9。R53/R54 为 100 kΩ，C56 为 100 nF。核验输入范围、误差、静态电流、开关断电、漏电、欠压、ADC 上电次序和无电池探测脉冲。等待至少 60 ms 再校准采样，不推算未经标定的百分比|
|充电|U1 BQ24074 的 4/5/6 接地，保留 USB100、J1.3 NTC。PGOOD# 经 R55 上拉接 GPIO47，CHG# 经 Q6 隔离到 GPIO21，R56 上拉。两上拉均为 10 kΩ 到 3V3_D。低有效，检查安全定时、热调节、补电与无电池语义。不得按 ISET 直接估算实际可用充电电流|
|状态|D5 共阳接 3V3_D，GPIO16/17/18 低有效，红绿蓝各用 1 kΩ、330 Ω、330 Ω。D6 由 SYS 经 R60 3 kΩ 到 CHG_OD，关机也能显示首次充电。检查 VBUS 与开关状态四种组合，测关机漏光、GPIO 钳位、温度极限下的逻辑电平。不得从 SYS 直接给 GPIO 上拉|

## 接口与验证

手机通过 Wi-Fi 上传固定幅度 PCM。板端校验缓存并用 48 kHz、24 bit 有效、每声道 32 bit 的 I²S 输出。ES8388 I²C 地址为 0x10。仅使用内部增益，禁止加入外部 PGA。参照 hardware/ES8388_GAIN_CONTROL.md 核对 0x19 的独立音量、静音及渐变位，0x1A/1B 左右 DAC 音量和 0x2E/2F 输出增益。每 5 dB 为 10 个半分贝单位。验证输出优先及纯数字两种编码的精确性，并拒绝越界。台架测得的有效范围单独记录。

更新 hardware/hardware_pinmap.json、兼容文件 pin-map.json、gpio.csv、audio-interface.json 及 HARDWARE_FIRMWARE_INTERFACE.md。交叉检查实际 U4 pad 与 GPIO，不能按焊盘序号推断 GPIO。验证所有已连网表引脚与板端焊盘，再逐位号比对器件、封装、BOM 和贴装面。检查独立 BTL、两面丝印阻焊开窗、内层回流、底面钢网、天线禁铜和未布通。报告所有原生告警。模型缺失时，分开标识原生模型与估计包络。

## 国内现货

V0.4 对库存充足采用每料号至少 200 件且足够 100 套整板的筛选值。以实际 BOM 数量 n 计算可覆盖套数 floor(stock/n)。逐一核对立创商城国内商品页料号、型号、validStockNumber、页面价格、时间与链接。刷新已映射商品可运行 python tools/eda/v04/stock.py，新增料号需先核实链接和库数据。缺货、页面无法核实、型号不一致均不得宣称通过。复查替代件的额定值、脚序、极性、尺寸、安装与绝缘，锁定器件不足时须请用户决策。制造前刷新，勿把快照当作库存承诺。
