#pragma once
#include <stdbool.h>
#include <stdint.h>

// All-zero state refuses playback until a fresh idle release is observed.
typedef struct {
    enum { WAIT_RELEASE, READY, HOLDING, CONFIRM_RELEASE, SPENT } phase;
    int64_t since_us, hold_us;
} arm_gate_t;

typedef struct {
    bool authorized;
    bool supply_ok;
    bool calibrated;
    int mv;
    int64_t sampled_us;
} permission_t;

bool permit_start(permission_t p, int64_t now);
bool arm_poll(arm_gate_t *gate, bool permitted, bool boot_low, int64_t now);
