#include "bench.h"
#include "audio_signal.h"
#ifdef HOST_TEST
bool safety_begin(permission_t conditions);
bool safety_cancelled(void);
bool safety_enable_pa(bool right);
void safety_disarm(void);
esp_err_t audio_abort(void);
esp_err_t audio_play_test(bool right, bool (*cancelled)(void));
#else
#include "audio_engine.h"
#include "safety.h"
#endif

bool bench_valid(bench_plan_t plan)
{
    return plan.minimum_steps >= 4 && plan.minimum_steps <= 28 &&
           plan.extra_steps >= 0 && plan.extra_steps <= 28 - plan.minimum_steps;
}

bench_report_t bench_run(bench_plan_t plan, permission_t permission)
{
    bench_report_t report = {.result = ESP_ERR_INVALID_STATE};
    uint8_t analog, dac;
    if (!bench_valid(plan) ||
        !gain_encode(10 * (plan.minimum_steps + plan.extra_steps), &analog, &dac)) {
        report.result = ESP_ERR_INVALID_ARG;
        return report;
    }
    if (!permission.authorized || !safety_begin(permission)) return report;

    // Entry is muted, clocks running, both PAs off. Never enable OUT1 and OUT2
    // together. Settling time is a starting point to measure, not pop protection.
    if (safety_cancelled()) goto stop;
    report.result = codec_prepare(plan.trs, plan.right, analog, dac);
    if (report.result != ESP_OK) goto stop;
    if (!bench_wait_ms(400) || safety_cancelled()) goto cancel;
    if (!plan.trs && !safety_enable_pa(plan.right)) goto cancel;
    if (!bench_wait_ms(30) || safety_cancelled()) goto cancel;
    report.result = codec_unmute();
    if (report.result != ESP_OK) goto stop;
    // Allow the DAC soft ramp to settle with zero samples before the envelope.
    if (safety_cancelled() || !bench_wait_ms(150) || safety_cancelled()) goto cancel;
    report.result = audio_play_test(plan.right, safety_cancelled);
    if (report.result != ESP_OK) goto stop;
    if (safety_cancelled()) goto cancel;
    report.result = codec_mute();
    if (report.result == ESP_OK && (!bench_wait_ms(150) || safety_cancelled())) goto cancel;
    goto stop;

cancel:
    report.result = ESP_ERR_INVALID_STATE;
stop:
    safety_disarm();
    // The audio engine clears TX on cancellation and DMA errors. Make a second
    // independent attempt on every failed sequence, also for codec faults.
    if (report.result != ESP_OK) report.dma_result = audio_abort();
    report.off_result = codec_off();
    if (report.result == ESP_OK) report.result = report.off_result;
    return report;
}
