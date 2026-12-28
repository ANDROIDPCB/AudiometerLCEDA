#include "audio_engine.h"
#include "board_pins.h"

#include "driver/i2s_std.h"
#include "esp_attr.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/semphr.h"

// The ISR fills *only* the descriptor just consumed. No i2s_channel_write,
// second TX producer, looping source, or pending command queue.
static i2s_chan_handle_t tx;
static SemaphoreHandle_t gate;
static SemaphoreHandle_t progress;
static StaticSemaphore_t gate_storage;
static DRAM_ATTR StaticSemaphore_t progress_storage;
static bool running;
static bool claimed;
static bool interrupted;
static DRAM_ATTR portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static DRAM_ATTR audio_wave_t wave;
static DRAM_ATTR int64_t recent_eof;
static DRAM_ATTR unsigned consecutive;

bool audio_clock_live(void)
{
    portENTER_CRITICAL(&mux);
    const bool ok = consecutive >= 4 && esp_timer_get_time() - recent_eof < 6000;
    portEXIT_CRITICAL(&mux);
    return ok;
}
static DRAM_ATTR struct {
    audio_stream_t stream;
    bool active;
    esp_err_t result;
    int64_t last_eof;
    int64_t last_poll;
} job;

static bool IRAM_ATTR sent(i2s_chan_handle_t handle, i2s_event_data_t *event, void *context)
{
    (void)handle;
    (void)context;
    BaseType_t wake = pdFALSE;
    portENTER_CRITICAL_ISR(&mux);
    const int64_t now = esp_timer_get_time();
    const int64_t period = now - recent_eof;
    recent_eof = now;
    if (period >= 1000 && period <= 3500 && event->dma_buf &&
        event->size == AUDIO_BLOCK_WORDS * sizeof(int32_t)) {
        if (consecutive < 4) ++consecutive;
    } else {
        consecutive = 0;
    }
    const bool notify = job.active;
    if (job.active) {

        if (!event->dma_buf || event->size != AUDIO_BLOCK_WORDS * sizeof(int32_t)) {
            job.active = false;
            job.result = ESP_ERR_INVALID_SIZE;
        } else if ((job.last_eof && now - job.last_eof > 3500) || now - job.last_poll > 20000) {
            // Nominal EOF every 2 ms. Stop replenishing if either the DMA
            // cadence or the task checking cancellation stalls.
            job.active = false;
            job.result = ESP_ERR_TIMEOUT;
        } else {
            const audio_progress_t state = audio_fill_eof(&job.stream, &wave, event->dma_buf);
            job.active = state == AUDIO_MORE;
            job.result = state == AUDIO_BAD_DMA ? ESP_FAIL : ESP_OK;
        }
        job.last_eof = now;
    }
    portEXIT_CRITICAL_ISR(&mux);
    if (notify) {
        xSemaphoreGiveFromISR(progress, &wake);
    }
    return wake == pdTRUE;
}

// Only from READY. Disabling resets the driver's queue, but the DMA memory
// itself may still contain old tone samples. Overwrite every byte before enable.
static esp_err_t start_silence(void)
{
    static const int32_t zero[AUDIO_BLOCK_WORDS] = {0};
    for (unsigned i = 0; i < AUDIO_DMA_COUNT; ++i) {
        size_t loaded = 0;
        esp_err_t err = i2s_channel_preload_data(tx, zero, sizeof zero, &loaded);
        if (err != ESP_OK) {
            return err;
        }
        if (loaded != sizeof zero) {
            return ESP_ERR_INVALID_SIZE;
        }
    }
    esp_err_t err = i2s_channel_enable(tx);
    running = err == ESP_OK;
    return err;
}

// gate serializes channel lifecycle changes. The playback task never holds it
// while waiting for DMA or while invoking the external cancellation predicate.
static esp_err_t reset_tx(void)
{
    portENTER_CRITICAL(&mux);
    job.active = false;
    portEXIT_CRITICAL(&mux);
    running = false;
    esp_err_t err = i2s_channel_disable(tx);
    return err == ESP_OK ? start_silence() : err;
}

esp_err_t audio_init(void)
{
    if (tx) {
        return ESP_ERR_INVALID_STATE;
    }
    if (!gate) {
        gate = xSemaphoreCreateMutexStatic(&gate_storage);
        progress = xSemaphoreCreateBinaryStatic(&progress_storage);
    }
    if (!gate || !progress) {
        return ESP_ERR_NO_MEM;
    }
    audio_prepare_wave(&wave);
    i2s_chan_config_t cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_1, I2S_ROLE_MASTER);
    cfg.dma_desc_num = AUDIO_DMA_COUNT;
    cfg.dma_frame_num = AUDIO_BLOCK_FRAMES;
    cfg.auto_clear_before_cb = true;
    cfg.auto_clear_after_cb = false;
    esp_err_t err = i2s_new_channel(&cfg, &tx, NULL);
    if (err != ESP_OK) {
        return err;
    }
    i2s_std_config_t std = {
        .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(AUDIO_RATE),
        .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_STEREO),
        .gpio_cfg = {
            .mclk = PIN_I2S_MCLK_MCU,
            .bclk = PIN_I2S_BCLK_MCU,
            .ws = PIN_I2S_LRCK_MCU,
            .dout = PIN_I2S_DOUT_MCU,
            .din = I2S_GPIO_UNUSED,
        },
    };
    std.clk_cfg.mclk_multiple = I2S_MCLK_MULTIPLE_256;
    std.slot_cfg.slot_bit_width = I2S_SLOT_BIT_WIDTH_32BIT;
    const i2s_event_callbacks_t callbacks = {.on_sent = sent};
    err = i2s_channel_init_std_mode(tx, &std);
    if (err == ESP_OK) {
        err = i2s_channel_register_event_callback(tx, &callbacks, NULL);
    }
    if (err == ESP_OK) {
        err = start_silence();
    }
    if (err != ESP_OK && i2s_del_channel(tx) == ESP_OK) {
        tx = NULL;
    }
    return err;
}

esp_err_t audio_abort(void)
{
    if (!gate) {
        return ESP_ERR_INVALID_STATE;
    }
    xSemaphoreTake(gate, portMAX_DELAY);
    interrupted = true;
    esp_err_t err = running ? reset_tx() : ESP_ERR_INVALID_STATE;
    xSemaphoreGive(progress);
    xSemaphoreGive(gate);
    return err;
}

esp_err_t audio_play_test(bool right, bool (*cancelled)(void))
{
    if (!cancelled) {
        return ESP_ERR_INVALID_ARG;
    }
    if (!gate || xSemaphoreTake(gate, 0) != pdTRUE) {
        return ESP_ERR_INVALID_STATE;
    }
    if (!running || claimed) {
        xSemaphoreGive(gate);
        return ESP_ERR_INVALID_STATE;
    }
    claimed = true;
    interrupted = false;
    xSemaphoreGive(gate);

    // Claim before calling out. A concurrent abort must win even if it lands
    // between the first cancellation check and arming the ISR.
    const bool stop = cancelled();
    xSemaphoreTake(gate, portMAX_DELAY);
    if (stop || interrupted || !running) {
        claimed = false;
        xSemaphoreGive(gate);
        return ESP_ERR_INVALID_STATE;
    }
    xSemaphoreTake(progress, 0);
    const int64_t deadline = esp_timer_get_time() + 1100000;
    portENTER_CRITICAL(&mux);
    job.stream = (audio_stream_t){.right = right};
    job.last_eof = 0;
    job.last_poll = esp_timer_get_time();
    job.result = ESP_OK;
    job.active = true;
    portEXIT_CRITICAL(&mux);
    xSemaphoreGive(gate);

    esp_err_t err = ESP_OK;
    for (;;) {
        if (cancelled()) {
            err = ESP_ERR_INVALID_STATE;
            break;
        }
        if (xSemaphoreTake(progress, pdMS_TO_TICKS(20) + 1) != pdTRUE ||
                esp_timer_get_time() > deadline) {
            err = ESP_ERR_TIMEOUT;
            break;
        }
        portENTER_CRITICAL(&mux);
        job.last_poll = esp_timer_get_time();
        const bool active = job.active;
        err = job.result;
        portEXIT_CRITICAL(&mux);
        if (!active) {
            break;
        }
    }
    xSemaphoreTake(gate, portMAX_DELAY);
    if (interrupted) {
        err = ESP_ERR_INVALID_STATE;
    } else if (err != ESP_OK) {
        const esp_err_t reset = reset_tx();
        if (reset != ESP_OK) {
            err = reset;
        }
    }
    claimed = false;
    xSemaphoreGive(gate);
    return err;
}
