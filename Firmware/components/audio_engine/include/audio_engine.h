#pragma once

#include "audio_signal.h"
#include "esp_err.h"

#ifdef __cplusplus
extern "C" {
#endif

// Once at boot, before multiple tasks can call into audio. Keeps I2S1 running.
esp_err_t audio_init(void);
// DMA interrupt cadence only. Verify the actual signal with an instrument.
bool audio_clock_live(void);

// Bench only. The caller must authorize the load, gain and codec route first.
// cancelled must be non-null and non-blocking. Cancellation returns
// ESP_ERR_INVALID_STATE. ESP_OK means TX drained, not proof of analog silence.
esp_err_t audio_play_test(bool right, bool (*cancelled)(void));

// Synchronous task-context emergency reset. Can interrupt audio_play_test.
// Caller must also deassert both PAs and mute the codec independently.
esp_err_t audio_abort(void);

#ifdef __cplusplus
}
#endif
