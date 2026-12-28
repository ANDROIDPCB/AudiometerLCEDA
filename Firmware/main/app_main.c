#include "safety.h"
#include "esp_err.h"
#include "esp_log.h"
#include "esp_psram.h"
#include "esp_task_wdt.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include <inttypes.h>
#include "panel.h"
#include "board_pins.h"
#include "es8388.h"
#include "audio_engine.h"
#include "bench.h"
#include "driver/gpio.h"
#include "esp_timer.h"
#include "sdkconfig.h"

#define TAG "bench"

static esp_err_t start_quiet(void)
{
    i2c_master_bus_handle_t bus;
    const i2c_master_bus_config_t cfg = {
        .i2c_port = I2C_NUM_0, .sda_io_num = PIN_I2C_SDA, .scl_io_num = PIN_I2C_SCL,
        .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7,
        .flags.enable_internal_pullup = false
    };
    esp_err_t result = i2c_new_master_bus(&cfg, &bus);
    // ES8388 may power up as master. Do not attach BCLK/WS outputs before readback.
    if (result == ESP_OK) result = codec_init(bus);
    if (result == ESP_OK) result = audio_init();
    if (result == ESP_OK) {
        vTaskDelay(pdMS_TO_TICKS(25));
        if (!audio_clock_live()) result = ESP_ERR_TIMEOUT;
    }
    if (result == ESP_OK) result = codec_start_clocked();
    if (result != ESP_OK) {
        safety_disarm();
        (void)codec_off();
        ESP_LOGE(TAG, "Startup failed (%s), J7 state UNKNOWN", esp_err_to_name(result));
    } else {
        ESP_LOGI(TAG, "ES8388 readback OK. I2S1 zero PCM. Output drivers OFF.");
    }
    return result;
}

#if defined(CONFIG_AUD_BENCH_PULSE) && defined(CONFIG_AUD_FIXTURE_CONFIRMED)
#define RUN_FIXTURE
static const bench_plan_t plan = {
#if defined(CONFIG_AUD_ROUTE_TRS_LEFT) || defined(CONFIG_AUD_ROUTE_TRS_RIGHT)
    .trs = true,
#endif
#if defined(CONFIG_AUD_ROUTE_TRS_RIGHT) || defined(CONFIG_AUD_ROUTE_BTL_RIGHT)
    .right = true,
#endif
    .minimum_steps = CONFIG_AUD_MIN_STEPS,
    .extra_steps = CONFIG_AUD_EXTRA_STEPS,
};

static permission_t conditions(void)
{
    panel_state_t s = panel_read();
    return (permission_t){
        .authorized = bench_valid(plan) && audio_clock_live(),
        .supply_ok = !safety_usb() && !s.pgood && !s.charger_fault && !s.pressed,
        .calibrated = s.battery_valid,
        .mv = s.battery_mv,
        .sampled_us = s.battery_sample_us
    };
}

bool bench_wait_ms(unsigned ms)
{
    int64_t until = esp_timer_get_time() + (int64_t)ms * 1000;
    while (esp_timer_get_time() < until) {
        if (safety_cancelled() || !audio_clock_live()) return false;
        vTaskDelay(pdMS_TO_TICKS(2));
    }
    return !safety_cancelled();
}

static void poll_fixture(bool *fault)
{
    static arm_gate_t gate;
    if (*fault || gate.phase == SPENT) return;
    permission_t p = conditions();
    int64_t now = esp_timer_get_time();
    if (!arm_poll(&gate, permit_start(p, now), !gpio_get_level(PIN_BOOT_N), now)) return;

    panel_set_mode(true, false);
    bench_report_t report = bench_run(plan, conditions());
    *fault = report.result != ESP_OK;
    panel_set_mode(false, *fault);
    ESP_LOGI(TAG, "One shot spent. sequence=%s off=%s dma=%s",
             esp_err_to_name(report.result), esp_err_to_name(report.off_result),
             esp_err_to_name(report.dma_result));
    if (*fault) ESP_LOGE(TAG, "No retry. Do not assume J7 is silent.");
}
#endif

void app_main(void)
{
    ESP_ERROR_CHECK(safety_init());
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));
    ESP_LOGI(TAG, "Hardware 0.6.1, PA off, PSRAM %u bytes", (unsigned)esp_psram_get_size());
    esp_err_t audio_status = start_quiet();
    ESP_ERROR_CHECK(panel_init());
    bool fault = audio_status != ESP_OK || esp_psram_get_size() != 8u * 1024 * 1024;
#ifdef RUN_FIXTURE
    fault |= !bench_valid(plan);
    ESP_LOGW(TAG, "Bench fixture: %s %s, 32 ohm, attenuation %d dB, no headphones",
             plan.trs ? "OUT2" : "OUT1", plan.right ? "R" : "L",
             5 * (plan.minimum_steps + plan.extra_steps));
#else
    ESP_LOGI(TAG, "Diagnostic build. Test pulse disabled.");
#endif
    panel_set_mode(false, fault);
    uint32_t ticks = 0;
    for (;;) {
        if (!fault && !audio_clock_live()) {
            safety_disarm();
            (void)codec_off();
            fault = true;
            panel_set_mode(false, true);
            ESP_LOGE(TAG, "DMA clock lost, outputs locked, J7 state UNKNOWN");
        }
#ifdef RUN_FIXTURE
        poll_fixture(&fault);
#endif
        if (ticks++ % 200 == 0) {
            panel_state_t s = panel_read();
            ESP_LOGI(TAG, "USB=%d PG=%d CHG_L=%d fault=%d BAT=%d mV valid=%d span=%d "
                          "OLED=%d pressed=%d count=%" PRIu32,
                     safety_usb(), s.pgood, s.chg_low, s.charger_fault, s.battery_mv,
                     s.battery_valid, s.battery_spread_mv, s.oled_ok, s.pressed, s.presses);
        }
        ESP_ERROR_CHECK(esp_task_wdt_reset());
        vTaskDelay(pdMS_TO_TICKS(10));
    }
}
