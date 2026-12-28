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

void app_main(void)
{
    ESP_ERROR_CHECK(safety_init());
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));
    ESP_LOGI(TAG, "Hardware 0.6.1, PA off, PSRAM %u bytes", (unsigned)esp_psram_get_size());
    esp_err_t audio_status = start_quiet();
    ESP_ERROR_CHECK(panel_init());
    panel_set_mode(false, audio_status != ESP_OK);
    uint32_t ticks = 0;
    for (;;) {
        if (ticks++ % 20 == 0) {
            panel_state_t s = panel_read();
            ESP_LOGI(TAG, "USB=%d PG=%d CHG_L=%d fault=%d BAT=%d mV valid=%d span=%d "
                          "OLED=%d pressed=%d count=%" PRIu32,
                     safety_usb(), s.pgood, s.chg_low, s.charger_fault, s.battery_mv,
                     s.battery_valid, s.battery_spread_mv, s.oled_ok, s.pressed, s.presses);
        }
        ESP_ERROR_CHECK(esp_task_wdt_reset());
        vTaskDelay(pdMS_TO_TICKS(100));
    }
}
