#include "safety.h"
#include "esp_err.h"
#include "esp_log.h"
#include "esp_psram.h"
#include "esp_task_wdt.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#include <inttypes.h>
#include "panel.h"

#define TAG "bench"

void app_main(void)
{
    ESP_ERROR_CHECK(safety_init());
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));
    ESP_LOGI(TAG, "Hardware 0.6.1, PA off, PSRAM %u bytes", (unsigned)esp_psram_get_size());
    ESP_ERROR_CHECK(panel_init());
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
