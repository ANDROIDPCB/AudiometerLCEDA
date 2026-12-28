#include "safety.h"
#include "board_pins.h"
#include "driver/gpio.h"
#include "esp_check.h"
#include "esp_timer.h"
#include "esp_task_wdt.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#define BIT_PIN(n) (UINT64_C(1) << (n))
#define TAG "safety"

static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static bool active, used;
static int64_t deadline;

bool safety_usb(void) { return !gpio_get_level(PIN_USB_PRESENT_N); }

static bool unsafe(void)
{
    return safety_usb() || !gpio_get_level(PIN_PGOOD_N) || !gpio_get_level(PIN_BOOT_N);
}

static void revoke_locked(void)
{
    active = false;
    gpio_set_level(PIN_PA_L_EN, 0);
    gpio_set_level(PIN_PA_R_EN, 0);
}

static void stop_isr(void *arg)
{
    (void)arg;
    // Latch even a short USB insertion or BOOT falling edge during the test.
    portENTER_CRITICAL_ISR(&mux);
    revoke_locked();
    portEXIT_CRITICAL_ISR(&mux);
}

void safety_disarm(void)
{
    portENTER_CRITICAL(&mux);
    revoke_locked();
    portEXIT_CRITICAL(&mux);
}

bool safety_begin(permission_t conditions)
{
    portENTER_CRITICAL(&mux);
    int64_t now = esp_timer_get_time();
    bool allow = !used && permit_start(conditions, now) && !unsafe();
    revoke_locked();
    if (allow) {
        used = true;
        active = true;
        deadline = now + 3000000;
    }
    portEXIT_CRITICAL(&mux);
    return allow;
}

static bool check_locked(void)
{
    if (active && (unsafe() || esp_timer_get_time() >= deadline)) revoke_locked();
    return active;
}

bool safety_cancelled(void)
{
    portENTER_CRITICAL(&mux);
    bool cancelled = !check_locked();
    portEXIT_CRITICAL(&mux);
    return cancelled;
}

bool safety_enable_pa(bool right)
{
    portENTER_CRITICAL(&mux);
    if (check_locked()) {
        if (gpio_set_level(right ? PIN_PA_L_EN : PIN_PA_R_EN, 0) != ESP_OK ||
            gpio_set_level(right ? PIN_PA_R_EN : PIN_PA_L_EN, 1) != ESP_OK) {
            revoke_locked();
        }
    }
    bool enabled = check_locked();
    portEXIT_CRITICAL(&mux);
    return enabled;
}

static void monitor_task(void *arg)
{
    (void)arg;
    ESP_ERROR_CHECK(esp_task_wdt_add(NULL));
    for (;;) {
        (void)safety_cancelled();
        ESP_ERROR_CHECK(esp_task_wdt_reset());
        vTaskDelay(pdMS_TO_TICKS(2) + 1);
    }
}

esp_err_t safety_init(void)
{
    // Preload low before enabling the pin drivers. External SD pulldowns cover reset.
    safety_disarm();
    const gpio_config_t low = {
        .pin_bit_mask = BIT_PIN(PIN_PA_L_EN) | BIT_PIN(PIN_PA_R_EN) | BIT_PIN(PIN_PDM_CLK_SRC),
        .mode = GPIO_MODE_OUTPUT
    };
    ESP_RETURN_ON_ERROR(gpio_set_level(PIN_PDM_CLK_SRC, 0), TAG, "PDM stopped");
    ESP_RETURN_ON_ERROR(gpio_config(&low), TAG, "PA outputs");
    safety_disarm();
    const gpio_config_t quiet = {
        .pin_bit_mask = BIT_PIN(PIN_I2S_BCLK_MCU) | BIT_PIN(PIN_I2S_LRCK_MCU) |
                        BIT_PIN(PIN_I2S_MCLK_MCU) | BIT_PIN(PIN_I2S_DOUT_MCU) |
                        BIT_PIN(PIN_PDM_DATA) | BIT_PIN(48),
        .mode = GPIO_MODE_DISABLE
    };
    ESP_RETURN_ON_ERROR(gpio_config(&quiet), TAG, "clock pins");
    const gpio_config_t inputs = {
        .pin_bit_mask = BIT_PIN(PIN_USB_PRESENT_N) | BIT_PIN(PIN_PGOOD_N) | BIT_PIN(PIN_BOOT_N),
        .mode = GPIO_MODE_INPUT
    };
    ESP_RETURN_ON_ERROR(gpio_config(&inputs), TAG, "interlock inputs");
    ESP_RETURN_ON_ERROR(gpio_install_isr_service(0), TAG, "GPIO IRQ");
    const int stops[] = { PIN_USB_PRESENT_N, PIN_BOOT_N };
    for (unsigned i = 0; i < sizeof stops / sizeof stops[0]; ++i) {
        ESP_RETURN_ON_ERROR(gpio_set_intr_type(stops[i], GPIO_INTR_NEGEDGE), TAG, "edge");
        ESP_RETURN_ON_ERROR(gpio_isr_handler_add(stops[i], stop_isr, NULL), TAG, "stop ISR");
    }
    return xTaskCreatePinnedToCore(monitor_task, "safety", 3072, NULL, 18, NULL, 1)
        == pdPASS ? ESP_OK : ESP_ERR_NO_MEM;
}
