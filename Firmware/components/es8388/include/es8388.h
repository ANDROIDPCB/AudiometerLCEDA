#pragma once

#include <stdbool.h>
#include <stdint.h>

#ifdef HOST_TEST
typedef int esp_err_t;
typedef void *i2c_master_bus_handle_t;
enum {
    ESP_OK = 0,
    ESP_FAIL = -1,
    ESP_ERR_INVALID_ARG = 0x102,
    ESP_ERR_INVALID_STATE = 0x103,
    ESP_ERR_INVALID_RESPONSE = 0x108
};
#else
#include "driver/i2c_master.h"
#include "esp_err.h"
#endif

#ifdef __cplusplus
extern "C" {
#endif

/* V0.6.1, one synchronous I2C bus for the lifetime of the process. One
 * owner task serializes calls. GPIO8/14, PCM, timing and playback permission
 * belong to that task. Register readback does not verify analog silence. */

/* Keep BCLK and LRCK high-Z until this succeeds, including during recovery. */
esp_err_t codec_init(i2c_master_bus_handle_t bus);
/* Call once with stable 256fs MCLK, 64fs BCLK, 48 kHz LRCK and zero PCM. */
esp_err_t codec_start_clocked(void);
/* Single ear, mode A. Caller validates calibrated limits. Keep zero PCM and
 * PA requests low until bias and gain have settled. Switch routes via off. */
esp_err_t codec_prepare(bool trs, bool right, uint8_t analog_code, uint8_t dac_code);
esp_err_t codec_unmute(void);
/* Preserve the selected driver for a same-ear gain change. */
esp_err_t codec_mute(void);
/* Independently attempt mute and driver shutdown even after a bus failure.
 * On an I/O error, stop PCM, hold PAs low and reinitialize before playback. */
esp_err_t codec_off(void);

#ifdef __cplusplus
}
#endif
