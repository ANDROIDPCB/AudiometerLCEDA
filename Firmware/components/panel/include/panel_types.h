#pragma once
#include <stdbool.h>
#include <stdint.h>

typedef struct {
    bool battery_valid;
    int battery_mv;          // Zero means unavailable, never a state of charge.
    int battery_spread_mv;   // Peak to peak of calibrated, divider-corrected samples.
    int64_t battery_sample_us;
    bool pgood;
    bool chg_low;
    bool charger_fault;      // USB/PGOOD disagreement or CHG fault cadence.
    bool pressed;
    uint32_t presses;
    int64_t press_edge_us;
    int64_t press_confirmed_us;
    bool oled_ok;            // Controller ACK and successful frame, not optical proof.
} panel_state_t;
