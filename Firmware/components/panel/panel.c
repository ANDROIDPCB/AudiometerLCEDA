#include "panel_io.h"
#include "panel_logic.h"
#include "board_pins.h"
#include "driver/gpio.h"
#include "esp_adc/adc_oneshot.h"
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#include "esp_check.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "freertos/semphr.h"

#define TAG "panel"
#define PIN_BIT(n) (UINT64_C(1) << (n))
_Static_assert(PIN_BAT_ADC == 10, "Check ADC1 channel mapping for the new board");

static portMUX_TYPE guard = portMUX_INITIALIZER_UNLOCKED;
static SemaphoreHandle_t gate;
static panel_state_t state;
static int64_t last_edge, power_change;
static bool busy, fault, linked;
static adc_oneshot_unit_handle_t adc;
static adc_cali_handle_t cal;

static bool usb_now(void) { return !gpio_get_level(PIN_USB_PRESENT_N); }
static bool pgood_now(void) { return !gpio_get_level(PIN_PGOOD_N); }

panel_state_t panel_read(void)
{
    portENTER_CRITICAL(&guard);
    panel_state_t copy = state;
    portEXIT_CRITICAL(&guard);
    if (gate) panel_power_check(&copy, usb_now(), pgood_now());
    return copy;
}

void panel_set_link(bool connected)
{
    portENTER_CRITICAL(&guard);
    linked = connected;
    portEXIT_CRITICAL(&guard);
}

void panel_set_mode(bool next_busy, bool next_fault)
{
    portENTER_CRITICAL(&guard);
    bool drain = next_busy && !busy;
    busy = next_busy;
    fault = next_fault;
    portEXIT_CRITICAL(&guard);
    // Single playback owner. Only the transition INTO quiet mode waits.
    if (gate && drain) {
        xSemaphoreTake(gate, portMAX_DELAY);
        xSemaphoreGive(gate);
    }
}

bool panel_io_begin(void)
{
    xSemaphoreTake(gate, portMAX_DELAY);
    portENTER_CRITICAL(&guard);
    bool ok = !busy;
    portEXIT_CRITICAL(&guard);
    if (!ok) xSemaphoreGive(gate);
    return ok;
}

void panel_io_end(void) { xSemaphoreGive(gate); }

void panel_oled_status(bool ok)
{
    portENTER_CRITICAL(&guard);
    state.oled_ok = ok;
    portEXIT_CRITICAL(&guard);
}

static void button_edge(void *arg)
{
    (void)arg;
    portENTER_CRITICAL_ISR(&guard);
    last_edge = esp_timer_get_time();
    portEXIT_CRITICAL_ISR(&guard);
}

static void input_task(void *arg)
{
    (void)arg;
    panel_button_t button = { .edge_us = esp_timer_get_time() };
    panel_charger_t charger = {0};
    bool old_usb = false, old_pg = false, led = false;
    unsigned old_color = 0;
    for (;;) {
        bool usb = usb_now(), pg = pgood_now(), low = !gpio_get_level(PIN_CHG_N);
        portENTER_CRITICAL(&guard);
        int64_t now = esp_timer_get_time();
        if (usb != old_usb || pg != old_pg) power_change = now;
        old_usb = usb;
        old_pg = pg;
        panel_button_poll(&button, &state, !gpio_get_level(PIN_RESP_N), last_edge, now);
        panel_charger_poll(&charger, &state, usb, pg, low, now);
        bool answer = state.pressed;
        bool hold = busy, connected = linked, alarm = fault;
        panel_state_t snapshot = state;
        portEXIT_CRITICAL(&guard);
        if (answer != led) {
            gpio_set_level(PIN_STATUS_LED, answer);
            led = answer;
        }
        unsigned color = panel_color(&snapshot, connected, alarm, now);
        if (!hold && color != old_color) {
            gpio_set_level(PIN_RGB_R_N, !(color & RED));
            gpio_set_level(PIN_RGB_G_N, !(color & GREEN));
            gpio_set_level(PIN_RGB_B_N, !(color & BLUE));
            old_color = color;
        }
        vTaskDelay(pdMS_TO_TICKS(5) + 1);
    }
}

static esp_err_t adc_setup(void)
{
    adc_unit_t unit;
    adc_channel_t channel;
    ESP_RETURN_ON_ERROR(adc_oneshot_io_to_channel(PIN_BAT_ADC, &unit, &channel), TAG, "ADC map");
    if (unit != ADC_UNIT_1 || channel != ADC_CHANNEL_9) return ESP_ERR_INVALID_ARG;
    const adc_oneshot_unit_init_cfg_t config = { .unit_id = ADC_UNIT_1 };
    ESP_RETURN_ON_ERROR(adc_oneshot_new_unit(&config, &adc), TAG, "ADC1");
    const adc_oneshot_chan_cfg_t ch = { .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_12 };
    ESP_RETURN_ON_ERROR(adc_oneshot_config_channel(adc, channel, &ch), TAG, "ADC1_CH9");
    const adc_cali_curve_fitting_config_t curve = {
        .unit_id = unit, .chan = channel, .atten = ch.atten, .bitwidth = ch.bitwidth
    };
    return adc_cali_create_scheme_curve_fitting(&curve, &cal);
}

static void sample_battery(void)
{
    if (!cal || usb_now() || pgood_now() || !panel_io_begin()) return;
    int64_t start = esp_timer_get_time();
    portENTER_CRITICAL(&guard);
    bool stable = start - power_change >= 60000;
    portEXIT_CRITICAL(&guard);
    if (stable) {
        int raw, samples[BAT_SAMPLES];
        bool ok = adc_oneshot_read(adc, ADC_CHANNEL_9, &raw) == ESP_OK; // discard
        for (int i = 0; ok && i < BAT_SAMPLES; ++i) {
            ok = adc_oneshot_read(adc, ADC_CHANNEL_9, &raw) == ESP_OK &&
                 adc_cali_raw_to_voltage(cal, raw, &samples[i]) == ESP_OK;
        }
        panel_state_t result = {0};
        panel_battery_filter(&result, ok ? samples : NULL, esp_timer_get_time());
        portENTER_CRITICAL(&guard);
        if (power_change <= start && !usb_now() && !pgood_now()) {
            state.battery_valid = result.battery_valid;
            state.battery_mv = result.battery_mv;
            state.battery_spread_mv = result.battery_spread_mv;
            state.battery_sample_us = result.battery_sample_us;
        }
        portEXIT_CRITICAL(&guard);
    }
    panel_io_end();
}

static void display_task(void *arg)
{
    (void)arg;
    vTaskDelay(pdMS_TO_TICKS(80) + 1);
    for (;;) {
        sample_battery();
        portENTER_CRITICAL(&guard);
        bool connected = linked, alarm = fault, paused = busy;
        portEXIT_CRITICAL(&guard);
        if (!paused) {
            panel_state_t snapshot = panel_read();
            panel_oled_refresh(&snapshot, connected, alarm);
        }
        vTaskDelay(pdMS_TO_TICKS(500) + 1);
    }
}

esp_err_t panel_init(void)
{
    if (gate) return ESP_ERR_INVALID_STATE;
    const gpio_config_t sense = {
        .pin_bit_mask = PIN_BIT(PIN_RESP_N) | PIN_BIT(PIN_CHG_N) | PIN_BIT(PIN_PGOOD_N),
        .mode = GPIO_MODE_INPUT, .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE, .intr_type = GPIO_INTR_DISABLE
    };
    ESP_RETURN_ON_ERROR(gpio_config(&sense), TAG, "inputs");
    const gpio_config_t quiet = {
        .pin_bit_mask = PIN_BIT(PIN_OLED_SDA) | PIN_BIT(PIN_OLED_SCL) | PIN_BIT(PIN_BAT_ADC),
        .mode = GPIO_MODE_DISABLE, .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE
    };
    ESP_RETURN_ON_ERROR(gpio_config(&quiet), TAG, "high impedance");
    ESP_RETURN_ON_ERROR(gpio_set_level(PIN_STATUS_LED, 0), TAG, "D4");
    ESP_RETURN_ON_ERROR(gpio_set_level(PIN_RGB_R_N, 1), TAG, "red");
    ESP_RETURN_ON_ERROR(gpio_set_level(PIN_RGB_G_N, 1), TAG, "green");
    ESP_RETURN_ON_ERROR(gpio_set_level(PIN_RGB_B_N, 1), TAG, "blue");
    const gpio_config_t leds = {
        .pin_bit_mask = PIN_BIT(PIN_STATUS_LED) | PIN_BIT(PIN_RGB_R_N) |
                        PIN_BIT(PIN_RGB_G_N) | PIN_BIT(PIN_RGB_B_N),
        .mode = GPIO_MODE_OUTPUT
    };
    ESP_RETURN_ON_ERROR(gpio_config(&leds), TAG, "LEDs");
    ESP_RETURN_ON_ERROR(gpio_set_intr_type(PIN_RESP_N, GPIO_INTR_ANYEDGE), TAG, "edges");
    ESP_RETURN_ON_ERROR(gpio_isr_handler_add(PIN_RESP_N, button_edge, NULL), TAG, "button ISR");
    if (adc_setup() != ESP_OK) {
        cal = NULL;
        ESP_LOGW(TAG, "Calibrated battery reading unavailable");
    }
    power_change = esp_timer_get_time();
    gate = xSemaphoreCreateMutex();
    if (!gate) return ESP_ERR_NO_MEM;
    if (xTaskCreate(input_task, "panel_input", 3072, NULL, 4, NULL) != pdPASS ||
        xTaskCreate(display_task, "panel_refresh", 4096, NULL, 1, NULL) != pdPASS)
        return ESP_ERR_NO_MEM;
    return ESP_OK;
}
