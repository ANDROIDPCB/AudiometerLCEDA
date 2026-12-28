#include "guard.h"

// Bench admission only. This is not a cell gauge or a BMS.
bool permit_start(permission_t p, int64_t now)
{
    return p.authorized && p.supply_ok && p.calibrated && p.mv >= 3500 && p.mv <= 4250 &&
           p.sampled_us > 0 && now >= p.sampled_us && now - p.sampled_us <= 1000000;
}

bool arm_poll(arm_gate_t *gate, bool permitted, bool boot_low, int64_t now)
{
    if (gate->phase == SPENT) return false;
    if (!permitted || now < gate->since_us) {
        *gate = (arm_gate_t){0};
        return false;
    }
    switch (gate->phase) {
    case WAIT_RELEASE:
        if (boot_low) gate->since_us = 0;
        else if (!gate->since_us) gate->since_us = now;
        else if (now - gate->since_us >= 250000) gate->phase = READY;
        break;
    case READY:
        if (boot_low) {
            gate->phase = HOLDING;
            gate->hold_us = now;
        }
        break;
    case HOLDING:
        if (now - gate->hold_us > 5000000) *gate = (arm_gate_t){0};
        else if (!boot_low) {
            if (now - gate->hold_us < 2000000) *gate = (arm_gate_t){0};
            else {
                gate->phase = CONFIRM_RELEASE;
                gate->since_us = now;
            }
        }
        break;
    case CONFIRM_RELEASE:
        if (boot_low) *gate = (arm_gate_t){0};
        else if (now - gate->since_us >= 50000) {
            gate->phase = SPENT;
            return true;
        }
        break;
    case SPENT: break;
    }
    return false;
}
