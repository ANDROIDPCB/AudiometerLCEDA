// Standalone C11 reference test. No ESP-IDF headers or hardware required.
#include "audio_signal.h"
#include <limits.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(test) do { if (!(test)) { \
    fprintf(stderr, "line %d: %s\n", __LINE__, #test); exit(EXIT_FAILURE); \
} } while (0)

static void test_gain(void)
{
    uint8_t out, dac;
    for (int h = 0; h <= 282; ++h) {
        CHECK(gain_encode(h, &out, &dac));
        CHECK(out <= 30 && dac <= 192);
        CHECK(3 * (30 - out) + dac == h);
        CHECK(out == 0 || dac < 3);
        if (h == 10) {
            CHECK(out == 27 && dac == 1);
        }
    }
    out = 77;
    dac = 88;
    CHECK(!gain_encode(-1, &out, &dac));
    CHECK(!gain_encode(INT_MIN, &out, &dac));
    CHECK(!gain_encode(283, &out, &dac));
    CHECK(!gain_encode(INT_MAX, &out, &dac));
    CHECK(!gain_encode(0, NULL, &dac));
    CHECK(!gain_encode(0, &out, NULL));
    CHECK(!gain_encode(0, &out, &out));
    CHECK(out == 77 && dac == 88);
}

static void test_tone(bool right)
{
    audio_wave_t wave;
    audio_prepare_wave(&wave);
    audio_stream_t stream = {.right = right};
    int32_t ring[AUDIO_DMA_COUNT][AUDIO_BLOCK_WORDS] = {{0}};
    const double pi = acos(-1.0);
    unsigned frames = 0;
    int peak = 0;
    for (unsigned eof = 0; eof <= AUDIO_TONE_BLOCKS + AUDIO_DMA_COUNT; ++eof) {
        int32_t *buffer = ring[eof % AUDIO_DMA_COUNT];
        const bool payload = eof >= AUDIO_DMA_COUNT && eof < AUDIO_TONE_BLOCKS + AUDIO_DMA_COUNT;
        // Examine the actual transmission order before the simulated driver clear.
        for (unsigned i = 0; i < AUDIO_BLOCK_FRAMES; ++i) {
            const int32_t word = buffer[2 * i + (right ? 1u : 0u)];
            CHECK(buffer[2 * i + (right ? 0u : 1u)] == 0);
            CHECK((word & 255) == 0);
            if (!payload) {
                CHECK(word == 0);
                continue;
            }
            const unsigned edge = frames < 24000 ? frames : 47999 - frames;
            const double fade = edge >= 480 ? 1.0 : pow(sin(0.5 * pi * edge / 479.0), 2.0);
            const double reference = sin(2.0 * pi * frames / 48.0) * fade * 83886.07;
            CHECK(fabs(word / 256.0 - reference) <= 0.50001);
            const int magnitude = abs(word / 256);
            if (magnitude > peak) {
                peak = magnitude;
            }
            ++frames;
        }
        memset(buffer, 0, sizeof ring[0]);
        const audio_progress_t result = audio_fill_eof(&stream, &wave, buffer);
        CHECK(result == (eof == AUDIO_TONE_BLOCKS + AUDIO_DMA_COUNT ? AUDIO_DRAINED : AUDIO_MORE));
    }
    CHECK(frames == 48000 && peak == 83886);
    for (unsigned i = 0; i < AUDIO_DMA_COUNT; ++i) {
        CHECK(audio_fill_eof(&stream, &wave, ring[i]) == AUDIO_DRAINED);
        for (unsigned k = 0; k < AUDIO_BLOCK_WORDS; ++k) {
            CHECK(ring[i][k] == 0);
        }
    }
}

static void test_bad_descriptor_order(void)
{
    audio_wave_t wave;
    audio_prepare_wave(&wave);
    audio_stream_t stream = {0};
    int32_t ring[AUDIO_DMA_COUNT][AUDIO_BLOCK_WORDS] = {{0}};
    CHECK(audio_fill_eof(&stream, &wave, ring[0]) == AUDIO_MORE);
    memset(ring[0], 0, sizeof ring[0]);
    CHECK(audio_fill_eof(&stream, &wave, ring[0]) == AUDIO_BAD_DMA);
    for (unsigned i = 1; i < AUDIO_DMA_COUNT; ++i) {
        CHECK(audio_fill_eof(&stream, &wave, ring[i]) == AUDIO_MORE);
    }
    memset(ring[1], 0, sizeof ring[1]);
    CHECK(audio_fill_eof(&stream, &wave, ring[1]) == AUDIO_BAD_DMA);
    for (unsigned k = 0; k < AUDIO_BLOCK_WORDS; ++k) {
        CHECK(ring[1][k] == 0);
    }
}

int main(void)
{
    test_gain();
    test_tone(false);
    test_tone(true);
    test_bad_descriptor_order();
    puts("PASS: mode A, 48k stereo DMA, both single-ear tones, drain and descriptor errors");
    return 0;
}
