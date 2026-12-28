#include "audio_signal.h"
#include <math.h>
#ifdef ESP_PLATFORM
#include "esp_attr.h"
#else
#define IRAM_ATTR
#endif

bool gain_encode(int half_db, uint8_t *analog_code, uint8_t *dac_code)
{
    if (!analog_code || !dac_code || analog_code == dac_code || half_db < 0 || half_db > 282) {
        return false;
    }
    const int steps = half_db < 90 ? half_db / 3 : 30;
    *analog_code = (uint8_t)(30 - steps);
    *dac_code = (uint8_t)(half_db - 3 * steps);
    return true;
}

void audio_prepare_wave(audio_wave_t *wave)
{
    const double pi = 3.14159265358979323846;
    const unsigned period = AUDIO_RATE / 1000;
    const unsigned fade = AUDIO_BLOCK_FRAMES * AUDIO_FADE_BLOCKS;
    const unsigned total = 2 * fade + AUDIO_BLOCK_FRAMES;
    _Static_assert(AUDIO_BLOCK_FRAMES % (AUDIO_RATE / 1000) == 0, "whole sine periods");
    _Static_assert(AUDIO_FADE_BLOCKS * AUDIO_BLOCK_FRAMES == AUDIO_RATE / 100, "10 ms");
    _Static_assert(AUDIO_TONE_BLOCKS * AUDIO_BLOCK_FRAMES == AUDIO_RATE, "1 second");
    for (unsigned i = 0; i < total; ++i) {
        const unsigned edge = i < fade ? i : total - 1 - i;
        const double env = edge < fade ? 0.5 - 0.5 * cos(pi * edge / (fade - 1)) : 1.0;
        const double sine = sin(2.0 * pi * (i % period) / period);
        // -40 dBFS peak. Multiply by 256 to avoid shifting signed negatives.
        const int32_t sample = (int32_t)lround(8388607.0 * 0.01 * env * sine);
        wave->mono[i / AUDIO_BLOCK_FRAMES][i % AUDIO_BLOCK_FRAMES] = sample * 256;
    }
}

audio_progress_t IRAM_ATTR audio_fill_eof(audio_stream_t *stream, const audio_wave_t *wave, int32_t *dma)
{
    const unsigned n = stream->completed;
    if (n > AUDIO_TONE_BLOCKS + AUDIO_DMA_COUNT) {
        return AUDIO_DRAINED;
    }
    const unsigned index = n % AUDIO_DMA_COUNT;
    if (n < AUDIO_DMA_COUNT) {
        for (unsigned i = 0; i < n; ++i) {
            if (dma == stream->order[i]) {
                return AUDIO_BAD_DMA;
            }
        }
        stream->order[index] = dma;
    } else if (dma != stream->order[index]) {
        return AUDIO_BAD_DMA;
    }

    if (n < AUDIO_TONE_BLOCKS) {
        unsigned block = AUDIO_FADE_BLOCKS;
        if (n < AUDIO_FADE_BLOCKS) {
            block = n;
        } else if (n >= AUDIO_TONE_BLOCKS - AUDIO_FADE_BLOCKS) {
            block = 2 * AUDIO_FADE_BLOCKS + 1 - (AUDIO_TONE_BLOCKS - n);
        }
        const unsigned channel = stream->right ? 1u : 0u;
        for (unsigned i = 0; i < AUDIO_BLOCK_FRAMES; ++i) {
            dma[2 * i + channel] = wave->mono[block][i];
        }
    }
    // Confirm the last payload descriptor has returned, then one all-zero
    // descriptor to cover the peripheral FIFO. No further payload is queued.
    stream->completed = n + 1;
    return n == AUDIO_TONE_BLOCKS + AUDIO_DMA_COUNT ? AUDIO_DRAINED : AUDIO_MORE;
}
