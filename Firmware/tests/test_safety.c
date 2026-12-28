#include "guard.h"
#include <assert.h>
#include <stdio.h>

static void ready(arm_gate_t *g)
{
    assert(!arm_poll(g, true, true, 10));  // key stuck at boot
    assert(!arm_poll(g, true, true, 3000000));
    assert(!arm_poll(g, true, false, 3001000));
    assert(!arm_poll(g, true, false, 3260000));
    assert(!arm_poll(g, true, true, 3270000));
}
int main(void)
{
    permission_t p = {true, true, true, 3800, 1000000};
    assert(permit_start(p, 2000000));
    assert(!permit_start(p, 2000001));
    assert(!permit_start(p, 999999));
    p.calibrated = false;
    assert(!permit_start(p, 1500000));
    p.calibrated = true;
    p.authorized = false;
    assert(!permit_start(p, 1500000));
    p.authorized = true;
    p.supply_ok = false;
    assert(!permit_start(p, 1500000));
    p.supply_ok = true;
    for (int mv = 0; mv <= 5000; mv++) {
        p.mv = mv;
        assert(permit_start(p, 1500000) == (mv >= 3500 && mv <= 4250));
    }
    arm_gate_t g = {0};
    ready(&g);
    assert(!arm_poll(&g, false, true, 5270000));
    assert(!arm_poll(&g, true, false, 5290000));
    assert(!arm_poll(&g, true, false, 5400000));
    for (int duration = 1; duration <= 6000; duration++) {
        g = (arm_gate_t){0};
        ready(&g);
        int64_t end = 3270000 + duration * 1000;
        assert(!arm_poll(&g, true, false, end));
        assert(!arm_poll(&g, true, false, end+49999));
        bool allowed = duration >= 2000 && duration <= 5000;
        assert(arm_poll(&g, true, false, end+50000) == allowed);
        if (allowed) {
            assert(!arm_poll(&g, false, false, end+60000));
            assert(!arm_poll(&g, true, true, end+1000000));
            assert(!arm_poll(&g, true, false, end+4000000));
            assert(!arm_poll(&g, true, false, end+4100000));
        }
    }
    puts("PASS: supply, freshness, stuck key, hold window, interlock and one-shot");
}
