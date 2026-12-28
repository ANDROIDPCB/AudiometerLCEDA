#pragma once

#include <stdbool.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

// Mode A only. Input includes the approved baseline plus requested attenuation,
// in half-dB units. Encoding a value does not authorize playback.
bool gain_encode(int half_db, uint8_t *analog_code, uint8_t *dac_code);

enum {
    AUDIO_RATE = 48000,
    AUDIO_BLOCK_FRAMES = 96,
    AUDIO_BLOCK_WORDS = 2 * AUDIO_BLOCK_FRAMES,
    AUDIO_TONE_BLOCKS = AUDIO_RATE / AUDIO_BLOCK_FRAMES,
    AUDIO_FADE_BLOCKS = 5,
    AUDIO_DMA_COUNT = 4
};

// 10 ms attack, one periodic body block, 10 ms release. Generated once.
typedef struct {
    int32_t mono[2 * AUDIO_FADE_BLOCKS + 1][AUDIO_BLOCK_FRAMES];
} audio_wave_t;

typedef struct {
    unsigned completed;
    bool right;
    int32_t *order[AUDIO_DMA_COUNT];
} audio_stream_t;

typedef enum { AUDIO_MORE, AUDIO_DRAINED, AUDIO_BAD_DMA } audio_progress_t;

void audio_prepare_wave(audio_wave_t *wave);

// Called only for an already zeroed DMA buffer at TX EOF. Start from a
// zero-initialized stream. Stop at DRAINED or BAD_DMA, never wrap to frame 0.
audio_progress_t audio_fill_eof(audio_stream_t *stream, const audio_wave_t *wave, int32_t *dma);

#ifdef __cplusplus
}
#endif
