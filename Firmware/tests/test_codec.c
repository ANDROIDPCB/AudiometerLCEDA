/* Run in Firmware:
 * cc -std=c11 -DHOST_TEST -Icomponents/es8388/include components/es8388/es8388.c tests/test_codec.c -o test_codec
 * Tests the real state machine, not analog performance or the ESP I2C HAL. */
#include "es8388.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define EXPECT(test) do { if (!(test)) { \
    fprintf(stderr, "%s:%d: %s\n", __FILE__, __LINE__, #test); exit(1); \
} } while (0)

static uint8_t regs[53];
static unsigned transfers, fail_at, mute_attempts, disable_attempts, unmutes;
static bool bus_stuck, drop_enable, allow_unmute;
static int fake_bus;

static bool transfer_fails(void)
{
    ++transfers;
    return bus_stuck || transfers == fail_at;
}

esp_err_t codec_test_read(uint8_t reg, uint8_t *value)
{
    EXPECT(reg < sizeof(regs));
    if (transfer_fails()) return ESP_FAIL;
    *value = regs[reg];
    return ESP_OK;
}

esp_err_t codec_test_write(uint8_t reg, uint8_t value)
{
    EXPECT(reg < sizeof(regs));
    if (transfers == 0) EXPECT(reg == 0x08 && value == 0);
    if (reg == 0x19) {
        if (value & 4) ++mute_attempts;
        else {
            EXPECT(allow_unmute);
            EXPECT((regs[4] & 0x3c) != 0);
            ++unmutes;
        }
    }
    if (reg == 0x04) {
        unsigned drivers = value & 0x3c;
        EXPECT((drivers & (drivers - 1u)) == 0); /* Never two drivers. */
        if (drivers == 0) ++disable_attempts;
        else {
            EXPECT(regs[0x19] & 4);
            EXPECT(regs[0x08] == 0);
            EXPECT(regs[2] == 0xaa);
        }
    }
    if (transfer_fails()) return ESP_FAIL;
    if (reg == 4 && (value & 0x3c) && drop_enable) return ESP_OK;
    regs[reg] = value;
    return ESP_OK;
}

static void reset_model(void)
{
    memset(regs, 0, sizeof(regs));
    regs[8] = 0x80; /* Master after reset. */
    regs[4] = 0xc0;
    regs[1] = 0x5c;
    regs[0x19] = 0x22;
    transfers = fail_at = mute_attempts = disable_attempts = unmutes = 0;
    bus_stuck = drop_enable = allow_unmute = false;
}

static void expect_quiet(void)
{
    EXPECT(regs[0x19] & 4);
    EXPECT((regs[4] & 0x3c) == 0);
}

static void boot(void)
{
    reset_model();
    /* Nonzero reserved bits exercise masked register updates. */
    regs[4] |= 3;
    regs[0x19] |= 0x10;
    regs[0x2f] = 0x80;
    EXPECT(codec_init(&fake_bus) == ESP_OK);
    EXPECT(regs[8] == 0 && regs[4] == 0xc3);
    expect_quiet();
    EXPECT(codec_start_clocked() == ESP_OK);
    expect_quiet();
    EXPECT(regs[4] == 3 && regs[1] == 0x40 && regs[3] == 0xfc);
    EXPECT(regs[0x17] == 0 && regs[0x18] == 2);
    EXPECT(regs[0x19] == 0x76 && regs[0x1d] == 0xc0);
    EXPECT(regs[0x27] == 0xb8 && regs[0x2a] == 0xb8);
    EXPECT(regs[0x1a] == 192 && regs[0x1b] == 192);
    EXPECT(regs[0x2f] == 0x80 && unmutes == 0);
}

static esp_err_t explicit_unmute(void)
{
    allow_unmute = true;
    esp_err_t err = codec_unmute();
    allow_unmute = false;
    return err;
}

static void test_routes(void)
{
    boot();
    const uint8_t expected[] = {0x20, 0x10, 0x08, 0x04};
    for (unsigned i = 0; i < 4; ++i) {
        bool trs = i >= 2, right = (i & 1) != 0;
        EXPECT(codec_prepare(trs, right, 27, 1) == ESP_OK);
        EXPECT(regs[4] == (expected[i] | 3));
        EXPECT((regs[0x19] & 0xec) == 0x64);
        EXPECT(regs[0x1d] == (right ? 0x80 : 0x40));
        EXPECT(regs[0x1a] == (right ? 192 : 1));
        EXPECT(regs[0x1b] == (right ? 1 : 192));
        for (unsigned j = 0; j < 4; ++j) {
            EXPECT((regs[0x2e + j] & 0x3f) == (i == j ? 27 : 0));
        }
        EXPECT(explicit_unmute() == ESP_OK && (regs[0x19] & 4) == 0);
        EXPECT(codec_mute() == ESP_OK && (regs[0x19] & 4));
        unsigned previous = disable_attempts;
        EXPECT(codec_prepare(trs, right, 0, 192) == ESP_OK);
        EXPECT(disable_attempts == previous); /* Preserve driver bias. */
        EXPECT(codec_off() == ESP_OK);
        expect_quiet();
    }
    EXPECT(unmutes == 4);
}

static void test_rejections(void)
{
    boot();
    EXPECT(codec_unmute() != ESP_OK);
    expect_quiet();
    static const uint8_t bad[][2] = {{31,0}, {0,193}, {30,3}, {15,10}, {255,255}};
    for (size_t i = 0; i < sizeof(bad) / sizeof(bad[0]); ++i) {
        boot();
        EXPECT(codec_prepare(false, false, bad[i][0], bad[i][1]) == ESP_ERR_INVALID_ARG);
        EXPECT(codec_unmute() != ESP_OK);
        expect_quiet();
    }
    boot();
    EXPECT(codec_prepare(true, true, 12, 2) == ESP_OK);
    EXPECT(codec_prepare(false, true, 12, 2) != ESP_OK);
    expect_quiet();
    boot();
    drop_enable = true; /* Device ACKs but doesn't commit. */
    EXPECT(codec_prepare(true, false, 27, 1) == ESP_ERR_INVALID_RESPONSE);
    EXPECT(codec_unmute() != ESP_OK);
    expect_quiet();
    boot();
    EXPECT(codec_prepare(false, true, 27, 1) == ESP_OK);
    regs[0x1a] = 0; /* Inactive ear was externally changed to unity. */
    EXPECT(codec_unmute() == ESP_ERR_INVALID_RESPONSE);
    EXPECT(unmutes == 0);
    expect_quiet();
}

static esp_err_t cycle(void)
{
    esp_err_t err = codec_init(&fake_bus);
    if (err == ESP_OK) err = codec_start_clocked();
    if (err == ESP_OK) err = codec_prepare(true, true, 20, 0);
    if (err == ESP_OK) err = explicit_unmute();
    if (err == ESP_OK) err = codec_mute();
    if (err == ESP_OK) err = codec_off();
    return err;
}

static void test_transport_errors(void)
{
    reset_model();
    EXPECT(cycle() == ESP_OK);
    unsigned total = transfers;
    for (unsigned n = 1; n <= total; ++n) {
        reset_model();
        fail_at = n;
        EXPECT(cycle() == ESP_FAIL);
        EXPECT(mute_attempts && disable_attempts);
        expect_quiet(); /* Single transient error, both recovery writes work. */
        EXPECT(codec_unmute() != ESP_OK);
    }
    boot();
    EXPECT(codec_prepare(true, true, 20, 0) == ESP_OK);
    EXPECT(explicit_unmute() == ESP_OK);
    bus_stuck = true;
    mute_attempts = disable_attempts = 0;
    EXPECT(codec_off() != ESP_OK && mute_attempts && disable_attempts);
    EXPECT((regs[4] & 0x04) && !(regs[0x19] & 4)); /* No hardware guarantee! */
    bus_stuck = false;
    EXPECT(codec_off() != ESP_OK); /* Fault remains latched even after retry. */
    expect_quiet();
    EXPECT(codec_unmute() != ESP_OK);
    boot();
    printf("codec: %u injected transfer failures, stuck bus and 4 routes passed\n", total);
}

int main(void)
{
    EXPECT(codec_off() == ESP_ERR_INVALID_STATE);
    EXPECT(codec_init(NULL) == ESP_ERR_INVALID_ARG);
    test_routes();
    test_rejections();
    test_transport_errors();
    return 0;
}
