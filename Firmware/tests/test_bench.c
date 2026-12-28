// Sequence-level test: production controller, gain math and supply checks.
// Only the electrical operations, elapsed waits and audio DMA are simulated.
#include "bench.h"
#include "audio_signal.h"
#include <assert.h>
#include <limits.h>
#include <stdio.h>

enum { PREPARE = 1, BIAS, ENABLE, STARTUP, UNMUTE, RAMP, PLAY, MUTE, SETTLE, OFF };
static int fail_stage, waits, attempts, pa_starts, plays, resets, off_writes;
static bool lease, pa, unmuted;
static bench_plan_t plan;
static permission_t permit;

bool safety_begin(permission_t p)
{
    assert(!lease && !pa && !unmuted);
    return lease = permit_start(p, 800000);
}
bool safety_cancelled(void) { return !lease; }
void safety_disarm(void) { lease = pa = false; }
bool safety_enable_pa(bool right)
{
    assert(lease && !plan.trs && plan.right == right && waits == 1);
    ++pa_starts;
    return pa = fail_stage != ENABLE;
}
bool bench_wait_ms(unsigned ms)
{
    const unsigned expected[] = {400,30,150,150};
    const int stages[] = {BIAS,STARTUP,RAMP,SETTLE};
    assert(lease && waits < 4 && ms == expected[waits]);
    if (fail_stage == stages[waits++]) safety_disarm();
    return lease;
}
esp_err_t codec_prepare(bool trs, bool right, uint8_t analog, uint8_t digital)
{
    assert(!pa && lease && trs == plan.trs && right == plan.right);
    assert(3 * (30 - analog) + digital == (plan.minimum_steps + plan.extra_steps) * 10);
    assert(analog == 0 || digital <= 2);
    ++attempts;
    return fail_stage == PREPARE ? ESP_FAIL : ESP_OK;
}
esp_err_t codec_unmute(void)
{
    assert(lease && waits == 2 && pa != plan.trs);
    if (fail_stage == UNMUTE) return ESP_FAIL;
    unmuted = true;
    return ESP_OK;
}
esp_err_t audio_play_test(bool right, bool (*cancelled)(void))
{
    assert(!cancelled() && waits == 3 && right == plan.right && unmuted && pa != plan.trs);
    ++plays;
    if (fail_stage == PLAY) safety_disarm();
    return cancelled() ? ESP_FAIL : ESP_OK;
}
esp_err_t codec_mute(void)
{
    assert(plays == 1 && unmuted);
    unmuted = false;
    return fail_stage == MUTE ? ESP_FAIL : ESP_OK;
}
esp_err_t codec_off(void)
{
    assert(!pa && !lease);
    ++off_writes;
    unmuted = false;
    return fail_stage == OFF ? ESP_FAIL : ESP_OK;
}
esp_err_t audio_abort(void)
{
    assert(!lease && !pa);
    ++resets;
    return ESP_OK;
}

int main(void)
{
    plan = (bench_plan_t){false, false, 9, 0};
    assert(bench_run(plan, permit).result != ESP_OK);
    permit = (permission_t){true, true, true, 3750, 100000};
    plan.extra_steps = INT_MAX;
    assert(bench_run(plan, permit).result == ESP_ERR_INVALID_ARG);
    plan.extra_steps = -1;
    assert(bench_run(plan, permit).result == ESP_ERR_INVALID_ARG);
    plan.minimum_steps = 3;
    plan.extra_steps = 0;
    assert(bench_run(plan, permit).result == ESP_ERR_INVALID_ARG);
    assert(!attempts && !pa_starts && !plays);

    for (int route = 0; route < 4; ++route) {
        plan = (bench_plan_t){route >= 2, route % 2 != 0, 4, 0};
        for (int i = 0; i <= 24; ++i) {
            plan.extra_steps = i;
            for (fail_stage = 0; fail_stage <= OFF; ++fail_stage) {
                if (plan.trs && fail_stage == ENABLE) continue;
                attempts = pa_starts = plays = off_writes = resets = waits = 0;
                bench_report_t r = bench_run(plan, permit);
                assert((r.result == ESP_OK) == !fail_stage);
                assert(!lease && !pa && !unmuted && off_writes == 1 && attempts == 1);
                assert(resets == (fail_stage != 0 && fail_stage != OFF));
                assert(plays == (fail_stage == 0 || fail_stage >= PLAY));
                if (plan.trs) assert(!pa_starts);
            }
        }
    }
    puts("PASS: one-shot sequencing across four paths, 25 gains, power and stop faults");
}
