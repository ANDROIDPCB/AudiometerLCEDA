#include "safety.h"
#include "esp_err.h"
#include "esp_log.h"
#include "esp_psram.h"
#include "esp_task_wdt.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#define TAG "bench"

void app_main(void)
{
    ESP_ERROR_CHECK(safety_init());
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));
    ESP_LOGI(TAG, "Hardware 0.6.1, PA off, PSRAM %u bytes", (unsigned)esp_psram_get_size());
    for (;;) {
        ESP_ERROR_CHECK(esp_task_wdt_reset());
        vTaskDelay(pdMS_TO_TICKS(100));
    }
}
