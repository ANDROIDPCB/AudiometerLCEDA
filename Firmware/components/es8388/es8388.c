/* ES8388 Rev 10.0 §§5.2, 6.1, 6.3 and User Guide §10.3 (playback).
 * Do not copy the guide's four-output enable or its unity startup gain.
 * On this board J7 is permanently AC-coupled. No I2C action can guarantee
 * silence during a bus fault, bias transition or MCU failure. */
#include "es8388.h"

#include <stddef.h>

enum {
    CONTROL1 = 0x00, CONTROL2 = 0x01, CHIP_POWER = 0x02,
    ADC_POWER = 0x03, DAC_POWER = 0x04, SERIAL_ROLE = 0x08,
    DAC_FORMAT = 0x17, DAC_RATE = 0x18, DAC_CONTROL = 0x19,
    DAC_L = 0x1a, DAC_R = 0x1b, DAC_PHASE = 0x1c, DAC_ZERO = 0x1d,
    MIX_L = 0x27, MIX_R = 0x2a, LRCK_CONTROL = 0x2b, VROI = 0x2d,
    OUT1_L = 0x2e, OUT1_R = 0x2f, OUT2_L = 0x30, OUT2_R = 0x31,
    MUTE = 0x04, ZERO_LEFT = 0x80, ZERO_RIGHT = 0x40, DAC_MIN = 192,
    /* Soft ramp at 0.5 dB / 32 LRCK. Bit 3 clear for independent ears. */
    RAMP = 0x60, CONTROL_MASK = 0xec, POWER_MASK = 0xfc
};

typedef enum { UNBOUND, SLAVE_READY, QUIET, ARMED, PLAYING, FAULT } state_t;
static state_t state;
static i2c_master_bus_handle_t bound_bus;
static uint8_t control_reserved = 0x02; /* Reset image 0x22, undocumented bits. */
/* Before valid clocks, keep the two converters powered down as well. */
static uint8_t idle_power = 0xc0;
static uint8_t selected, digital_gain, analog_gain;

#ifdef HOST_TEST
/* Host harness models a physical register file, including failed transfers. */
extern esp_err_t codec_test_write(uint8_t reg, uint8_t value);
extern esp_err_t codec_test_read(uint8_t reg, uint8_t *value);
#define write_reg codec_test_write
#define read_reg codec_test_read
#else
static i2c_master_dev_handle_t device;
enum { TIMEOUT_MS = 20 };

static esp_err_t write_reg(uint8_t reg, uint8_t value)
{
    const uint8_t data[] = {reg, value};
    return i2c_master_transmit(device, data, sizeof(data), TIMEOUT_MS);
}

static esp_err_t read_reg(uint8_t reg, uint8_t *value)
{
    /* Repeated START, Rev 10.0 Table 4. Never accept a shadow as a read. */
    return i2c_master_transmit_receive(device, &reg, 1, value, 1, TIMEOUT_MS);
}
#endif

static esp_err_t verify(uint8_t reg, uint8_t mask, uint8_t expected)
{
    uint8_t actual;
    esp_err_t err = read_reg(reg, &actual);
    if (err != ESP_OK) return err;
    return ((actual ^ expected) & mask) ? ESP_ERR_INVALID_RESPONSE : ESP_OK;
}

static esp_err_t update(uint8_t reg, uint8_t mask, uint8_t value)
{
    uint8_t prior = 0;
    if (mask != 0xff) {
        esp_err_t err = read_reg(reg, &prior);
        if (err != ESP_OK) return err;
        prior &= (uint8_t)~mask;
    }
    esp_err_t err = write_reg(reg, prior | (value & mask));
    return err == ESP_OK ? verify(reg, mask, value) : err;
}

/* Never require a successful read or first write to attempt the second
 * shutdown. Preserve the first failure, even if the recovery writes work. */
static esp_err_t silence(void)
{
    esp_err_t first = write_reg(DAC_CONTROL, control_reserved | RAMP | MUTE);
    esp_err_t second = write_reg(DAC_POWER, idle_power);
    if (first != ESP_OK) return first;
    if (second != ESP_OK) return second;
    first = verify(DAC_CONTROL, CONTROL_MASK, RAMP | MUTE);
    second = verify(DAC_POWER, POWER_MASK, idle_power);
    return first != ESP_OK ? first : second;
}

static esp_err_t fault(esp_err_t cause)
{
    state = FAULT;
    if (bound_bus) (void)silence();
    return cause;
}

#define CHECK(call) do { esp_err_t result_ = (call); \
    if (result_ != ESP_OK) return fault(result_); } while (0)

esp_err_t codec_init(i2c_master_bus_handle_t bus)
{
    if (!bus || (bound_bus && bound_bus != bus)) return fault(ESP_ERR_INVALID_ARG);
    if (!bound_bus) {
#ifndef HOST_TEST
        const i2c_device_config_t config = {
            .dev_addr_length = I2C_ADDR_BIT_LEN_7,
            .device_address = 0x10, /* CE = GND, not the wire write byte 0x20. */
            .scl_speed_hz = 100000,
        };
        CHECK(i2c_master_bus_add_device(bus, &config, &device));
#endif
        bound_bus = bus;
    }
    state = FAULT;
    idle_power |= 0xc0;
    /* Reset default is master. Never issue SCPReset with the ESP driving. */
    CHECK(update(SERIAL_ROLE, 0xff, 0));
    uint8_t value;
    CHECK(read_reg(DAC_CONTROL, &value));
    control_reserved = value & (uint8_t)~CONTROL_MASK;
    CHECK(read_reg(DAC_POWER, &value));
    idle_power = (value & (uint8_t)~POWER_MASK) | 0xc0;
    CHECK(silence());
    CHECK(update(DAC_ZERO, 0xff, ZERO_LEFT | ZERO_RIGHT));
    state = SLAVE_READY;
    return ESP_OK;
}

static esp_err_t set_attenuation_floor(void)
{
    CHECK(update(DAC_L, 0xff, DAC_MIN));
    CHECK(update(DAC_R, 0xff, DAC_MIN));
    for (uint8_t reg = OUT1_L; reg <= OUT2_R; ++reg) {
        CHECK(update(reg, 0x3f, 0));
    }
    return ESP_OK;
}

esp_err_t codec_start_clocked(void)
{
    if (state != SLAVE_READY) return fault(ESP_ERR_INVALID_STATE);
    CHECK(verify(SERIAL_ROLE, 0xff, 0));
    CHECK(update(CHIP_POWER, 0xff, 0xf3)); /* Hold converter state machines. */
    CHECK(update(CONTROL1, 0xff, 0x05)); /* VREF, 50 kohm VMID. No reset. */
    CHECK(update(CONTROL2, 0x3f, 0));    /* Normal analog power and bias. */
    CHECK(update(ADC_POWER, 0xff, 0xfc)); /* External PDM mic, no analog ADC. */
    CHECK(update(DAC_FORMAT, 0xfe, 0)); /* Philips, 24 MSBs, no swap/invert. */
    CHECK(update(DAC_RATE, 0x3f, 0x02)); /* Single speed, 256fs. */
    CHECK(update(LRCK_CONTROL, 0xfc, 0x80));
    CHECK(update(DAC_PHASE, 0xf8, 0x08)); /* ClickFree on, de-emphasis off. */
    CHECK(update(VROI, 0x10, 0));
    CHECK(update(MIX_L, 0xf8, 0xb8)); /* Same-side DAC only. Analog bypass off. */
    CHECK(update(MIX_R, 0xf8, 0xb8));
    CHECK(update(DAC_ZERO, 0xff, ZERO_LEFT | ZERO_RIGHT));
    esp_err_t err = set_attenuation_floor();
    if (err != ESP_OK) return err;
    idle_power &= (uint8_t)~POWER_MASK;
    CHECK(silence());
    CHECK(update(CHIP_POWER, 0xff, 0xaa)); /* Playback only, ADC held down. */
    CHECK(verify(DAC_CONTROL, CONTROL_MASK, RAMP | MUTE));
    CHECK(verify(DAC_POWER, POWER_MASK, 0));
    state = QUIET;
    return ESP_OK;
}

esp_err_t codec_prepare(bool trs, bool right, uint8_t analog_code, uint8_t dac_code)
{
    /* Mode A uses at most two half-dB digital steps until analog code 0. */
    if (analog_code > 30 || dac_code > DAC_MIN || (analog_code && dac_code > 2)) {
        return fault(ESP_ERR_INVALID_ARG);
    }
    uint8_t index = (uint8_t)((trs ? 2 : 0) + (right ? 1 : 0));
    if (state != QUIET && !(state == ARMED && index == selected)) {
        return fault(ESP_ERR_INVALID_STATE);
    }
    CHECK(verify(DAC_CONTROL, CONTROL_MASK, RAMP | MUTE));
    CHECK(verify(DAC_POWER, POWER_MASK, state == QUIET ? 0 : (0x20 >> index)));
    CHECK(update(DAC_ZERO, 0xff, ZERO_LEFT | ZERO_RIGHT));
    esp_err_t err = set_attenuation_floor();
    if (err != ESP_OK) return err;
    CHECK(update(OUT1_L + index, 0x3f, analog_code));
    CHECK(update(right ? DAC_R : DAC_L, 0xff, dac_code));
    CHECK(update(DAC_ZERO, 0xff, right ? ZERO_LEFT : ZERO_RIGHT));
    if (state == QUIET) {
        CHECK(update(DAC_POWER, POWER_MASK, 0x20 >> index));
    }
    selected = index;
    digital_gain = dac_code;
    analog_gain = analog_code;
    state = ARMED;
    return ESP_OK;
}

esp_err_t codec_unmute(void)
{
    if (state != ARMED) return fault(ESP_ERR_INVALID_STATE);
    bool right = (selected & 1) != 0;
    /* Fail closed if the part reset or any safety-critical register drifted
     * during the caller's settling interval. */
    CHECK(verify(SERIAL_ROLE, 0xff, 0));
    CHECK(verify(CHIP_POWER, 0xff, 0xaa));
    CHECK(verify(DAC_FORMAT, 0xfe, 0));
    CHECK(verify(MIX_L, 0xf8, 0xb8));
    CHECK(verify(MIX_R, 0xf8, 0xb8));
    CHECK(verify(DAC_POWER, POWER_MASK, 0x20 >> selected));
    CHECK(verify(DAC_ZERO, 0xff, right ? ZERO_LEFT : ZERO_RIGHT));
    CHECK(verify(DAC_L, 0xff, right ? DAC_MIN : digital_gain));
    CHECK(verify(DAC_R, 0xff, right ? digital_gain : DAC_MIN));
    for (uint8_t i = 0; i < 4; ++i) {
        CHECK(verify(OUT1_L + i, 0x3f, i == selected ? analog_gain : 0));
    }
    CHECK(verify(DAC_CONTROL, CONTROL_MASK, RAMP | MUTE));
    CHECK(write_reg(DAC_CONTROL, control_reserved | RAMP));
    CHECK(verify(DAC_CONTROL, CONTROL_MASK, RAMP));
    state = PLAYING;
    return ESP_OK;
}

esp_err_t codec_mute(void)
{
    if (!bound_bus) return ESP_ERR_INVALID_STATE;
    CHECK(write_reg(DAC_CONTROL, control_reserved | RAMP | MUTE));
    CHECK(verify(DAC_CONTROL, CONTROL_MASK, RAMP | MUTE));
    if (state == PLAYING) state = ARMED;
    return state == FAULT ? ESP_ERR_INVALID_STATE : ESP_OK;
}

esp_err_t codec_off(void)
{
    if (!bound_bus) return ESP_ERR_INVALID_STATE;
    CHECK(silence());
    CHECK(update(DAC_ZERO, 0xff, ZERO_LEFT | ZERO_RIGHT));
    if (state == FAULT) return ESP_ERR_INVALID_STATE;
    if (state != SLAVE_READY) state = QUIET;
    return ESP_OK;
}
