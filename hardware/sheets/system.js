const GND = 'GND';
const DIG = '3V3_D';
const ANA = '3V3_A';
const USB = 'VBUS_PROTECTED';

function part(ref, lcsc, x, y, pins, options) {
  return { ref, lcsc, x, y, pins, ...options };
}

function passive(ref, lcsc, x, y, first, second = GND) {
  return part(ref, lcsc, x, y, { 1: first, 2: second });
}

function key(ref, x, y, signal) {
  return part(ref, 'C318884', x, y, { 1: signal, 2: signal, 3: GND, 4: GND });
}

const mcu = {
  name: '02_主控与USB',
  parts: [
    part('U4', 'C2913201', 360, 575, {
      1: GND, 2: DIG, 3: 'EN', 4: 'RESP_N', 5: 'I2S_BCLK_MCU', 6: 'I2S_LRCK_MCU',
      7: 'I2S_DOUT_MCU', 8: 'USB_PRESENT_N', 9: null, 10: null, 11: null, 12: 'PA_L_EN',
      13: 'USB_DN_MCU', 14: 'USB_DP_MCU', 15: null, 16: null, 17: 'STATUS_LED', 18: null,
      19: 'I2C_SDA', 20: 'I2C_SCL', 21: 'I2S_MCLK_MCU', 22: 'PA_R_EN', 23: null, 24: null,
      25: null, 26: null, 27: 'BOOT_N', 28: null, 29: null, 30: null, 31: null, 32: null,
      33: null, 34: null, 35: null, 36: 'UART0_RX', 37: 'UART0_TX', 38: null, 39: null, 40: GND, 41: GND,
    }, { device: 'ESP32-S3-WROOM-1-N8R8' }),
    part('J2', 'C165948', 990, 620, {
      A1B12: GND, A4B9: 'VBUS_RAW', B8: null, A5: 'USB_CC1', B7: 'USB_DN_CONN', A6: 'USB_DP_CONN',
      A7: 'USB_DN_CONN', B6: 'USB_DP_CONN', A8: null, B5: 'USB_CC2', B4A9: 'VBUS_RAW', B1A12: GND,
      4: GND, 3: GND, 2: GND, 1: GND,
    }),
    part('D2', 'C7519', 690, 620, {
      1: 'USB_DP_CONN', 2: GND, 3: 'USB_DN_CONN', 4: 'USB_DN_CONN', 5: 'VBUS_RAW', 6: 'USB_DP_CONN',
    }),
    part('Q4', 'C8545', 860, 325, { 1: USB, 2: GND, 3: 'USB_PRESENT_N' }),
    part('J6', 'C131339', 425, 350, { 1: GND, 2: 'UART0_TX', 3: 'UART0_RX' }),
    passive('R14', 'C23345', 650, 515, 'USB_DP_MCU', 'USB_DP_CONN'),
    passive('R15', 'C23345', 650, 475, 'USB_DN_MCU', 'USB_DN_CONN'),
    passive('R16', 'C23186', 850, 515, 'USB_CC1'),
    passive('R17', 'C23186', 850, 475, 'USB_CC2'),
    passive('R18', 'C98220', 185, 395, DIG, 'EN'),
    passive('R19', 'C98220', 185, 345, DIG, 'BOOT_N'),
    passive('R20', 'C98220', 775, 395, DIG, 'USB_PRESENT_N'),
    passive('C20', 'C15850', 185, 750, DIG),
    passive('C21', 'C29936', 185, 705, DIG),
    passive('C22', 'C29936', 185, 300, 'EN'),
    passive('C23', 'C1591', 875, 705, 'VBUS_RAW'),
  ],
  notes: [
    ['ESP32-S3 模组与启动控制', 105, 790],
    ['USB-C 全速下载及输入保护', 640, 780],
    ['UART0 恢复口仅含 GND、TX、RX', 310, 300],
  ],
};

const codec = {
  name: '03_音频编解码',
  parts: [
    part('U5', 'C365736', 565, 600, {
      1: 'I2S_MCLK', 2: DIG, 3: DIG, 4: GND, 5: 'I2S_BCLK', 6: 'I2S_DOUT', 7: 'I2S_LRCK',
      8: null, 9: null, 10: 'CODEC_VREF', 11: 'DAC_R', 12: 'DAC_L', 13: GND, 14: null, 15: null,
      16: ANA, 17: ANA, 18: GND, 19: 'CODEC_ADCVREF', 20: 'CODEC_VMID', 21: null, 22: null,
      23: null, 24: null, 25: null, 26: GND, 27: 'I2C_SDA', 28: 'I2C_SCL', 29: GND,
    }, { device: 'ES8388' }),
    passive('R21', 'C23345', 200, 660, 'I2S_MCLK_MCU', 'I2S_MCLK'),
    passive('R22', 'C23345', 200, 615, 'I2S_BCLK_MCU', 'I2S_BCLK'),
    passive('R23', 'C23345', 200, 570, 'I2S_DOUT_MCU', 'I2S_DOUT'),
    passive('R24', 'C23345', 200, 525, 'I2S_LRCK_MCU', 'I2S_LRCK'),
    passive('R25', 'C23186', 880, 725, DIG, 'I2C_SDA'),
    passive('R26', 'C23186', 880, 675, DIG, 'I2C_SCL'),
    passive('C24', 'C1591', 220, 770, DIG),
    passive('C25', 'C1591', 390, 770, DIG),
    passive('C26', 'C1591', 645, 770, ANA),
    passive('C27', 'C1591', 880, 770, ANA),
    passive('C28', 'C15850', 1040, 770, ANA),
    passive('C29', 'C15850', 770, 440, 'CODEC_VREF'),
    passive('C50', 'C15850', 770, 390, 'CODEC_ADCVREF'),
    passive('C51', 'C15850', 770, 340, 'CODEC_VMID'),
    passive('C52', 'C1591', 995, 440, 'CODEC_VREF'),
    passive('C53', 'C1591', 995, 390, 'CODEC_ADCVREF'),
    passive('C54', 'C1591', 995, 340, 'CODEC_VMID'),
  ],
  notes: [
    ['ES8388 回放链路', 505, 810],
    ['I2S 时钟由 ESP32-S3 提供，48 kHz / 24 bit，32 bit 时隙', 120, 460],
    ['CE 接地，I2C 地址 0x10', 800, 615],
    ['AVDD 和 HPVDD 就近各设去耦', 630, 735],
  ],
};

const power = {
  name: '01_电池与供电',
  parts: [
    part('U1', 'C54313', 420, 655, {
      1: 'BAT_NTC', 2: 'BAT', 3: 'BAT', 4: GND, 5: GND, 6: GND, 7: null, 8: GND, 9: null,
      10: 'SYS', 11: 'SYS', 12: 'CHG_ILIM', 13: USB, 14: null, 15: null, 16: 'CHG_ISET', 17: GND,
    }, { device: 'BQ24074RGTR' }),
    part('J1', 'C131339', 195, 585, { 1: 'BAT', 2: GND, 3: 'BAT_NTC' }),
    passive('F1', 'C2836286', 200, 750, 'VBUS_RAW', USB),
    passive('D1', 'C143135', 195, 700, USB),
    passive('R1', 'C126358', 200, 535, 'CHG_ISET'),
    passive('R2', 'C126358', 200, 485, 'CHG_ILIM'),
    passive('R3', 'C14675', 195, 650, USB),
    passive('C1', 'C29936', 190, 440, USB),
    passive('C2', 'C1746', 190, 395, 'BAT'),
    passive('C3', 'C1746', 520, 760, 'SYS'),
    part('Q3', 'C15127', 710, 660, { 1: 'PWR_GATE', 2: 'SYS', 3: 'SYS_SW' }),
    part('SW1', 'C22355741', 930, 660, { 1: GND, 2: 'PWR_GATE', 3: null }),
    passive('R4', 'C14675', 885, 755, 'SYS', 'PWR_GATE'),
    passive('C4', 'C15850', 925, 565, 'SYS_SW'),
    part('U2', 'C28060', 400, 300, {
      1: DIG, 2: 'DIG_L2', 3: GND, 4: 'DIG_L1', 5: 'SYS_SW', 6: 'SYS_SW', 7: GND, 8: 'DIG_VINA',
      9: GND, 10: DIG, 11: GND,
    }, { device: 'TPS63001DRCR' }),
    passive('L1', 'C415355', 415, 400, 'DIG_L1', 'DIG_L2'),
    passive('R5', 'C22859', 195, 330, 'SYS_SW', 'DIG_VINA'),
    passive('C5', 'C15850', 185, 245, 'SYS_SW'),
    passive('C6', 'C1591', 185, 285, 'DIG_VINA'),
    passive('C7', 'C15850', 560, 390, DIG),
    passive('C8', 'C15850', 560, 430, DIG),
    part('U3', 'C919459', 790, 350, {
      1: 'BOOST_FB', 2: 'SYS_SW', 3: 'SYS_SW', 4: GND, 5: 'BOOST_SW', 6: 'AUD_5V',
    }, { device: 'TPS61023DRLR' }),
    passive('L2', 'C5122399', 810, 490, 'SYS_SW', 'BOOST_SW'),
    passive('R6', 'C2086223', 960, 440, 'AUD_5V', 'BOOST_FB'),
    passive('R7', 'C14675', 960, 395, 'BOOST_FB'),
    passive('C9', 'C15850', 670, 455, 'SYS_SW'),
    passive('C10', 'C12891', 985, 515, 'AUD_5V'),
    passive('C11', 'C12891', 985, 555, 'AUD_5V'),
    part('U8', 'C2862740', 325, 105, { 1: 'AUD_5V', 2: GND, 3: 'AUD_5V', 4: null, 5: ANA }),
    passive('C12', 'C1746', 170, 150, 'AUD_5V'),
    passive('C13', 'C1746', 535, 230, ANA),
  ],
  notes: [
    ['单节电池充电和电源路径，USB100 模式', 125, 795],
    ['机械总开关，关机时可充电', 685, 795],
    ['数字 3.3 V 升降压', 130, 380],
    ['音频 5 V 升压', 685, 535],
    ['CODEC 低噪声模拟 3.3 V', 125, 190],
  ],
};

const controls = {
  name: '05_应答与状态',
  parts: [
    key('SW2', 245, 530, 'BOOT_N'),
    key('SW3', 245, 430, 'EN'),
    key('SW4', 565, 650, 'RESP_N'),
    part('J5', 'C20504437', 920, 530, { 1: 'RESP_EXT', 2: GND }),
    passive('R50', 'C98220', 560, 740, DIG, 'RESP_N'),
    passive('R51', 'C22548', 715, 535, 'RESP_N', 'RESP_EXT'),
    passive('C55', 'C1591', 555, 470, 'RESP_N'),
    passive('D3', 'C96512', 835, 460, 'RESP_EXT'),
    passive('R52', 'C22548', 725, 700, 'STATUS_LED', 'LED_A'),
    part('D4', 'C2297', 915, 700, { 1: 'LED_A', 2: GND }),
  ],
  notes: [
    ['启动和复位按键', 155, 590],
    ['本机与外接干接点应答', 490, 790],
    ['J5 由外接常开干接点短接，1 脚信号、2 脚地', 720, 410],
    ['工作状态指示', 745, 745],
  ],
};

module.exports = { power, mcu, codec, controls };
