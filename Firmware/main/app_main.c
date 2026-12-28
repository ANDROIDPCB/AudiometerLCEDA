#include "board_pins.h"
#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_psram.h"

void app_main(void)
{
    ESP_ERROR_CHECK(gpio_set_level(PIN_PA_L_EN, 0));
    ESP_ERROR_CHECK(gpio_set_level(PIN_PA_R_EN, 0));
    ESP_ERROR_CHECK(gpio_set_direction(PIN_PA_L_EN, GPIO_MODE_OUTPUT));
    ESP_ERROR_CHECK(gpio_set_direction(PIN_PA_R_EN, GPIO_MODE_OUTPUT));
    ESP_LOGI("boot", "V0.6.1 PA disabled, PSRAM %u bytes", (unsigned)esp_psram_get_size());
}
