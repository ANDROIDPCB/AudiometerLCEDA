#pragma once

#include "es8388.h"
#include "guard.h"

// The board adapter freezes OLED/ADC before handing the validated supply
// snapshot to this single owner. Tests substitute an instrumented port.
typedef struct {
    bool trs;
    bool right;
    int minimum_steps;
    int extra_steps;
} bench_plan_t;

typedef struct {
    esp_err_t result;
    esp_err_t off_result;
    esp_err_t dma_result;
} bench_report_t;

bool bench_valid(bench_plan_t plan);
bench_report_t bench_run(bench_plan_t plan, permission_t permission);
bool bench_wait_ms(unsigned ms);
