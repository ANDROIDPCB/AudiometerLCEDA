#include "panel_logic.h"

// Both transitions must remain stable. A low at boot is not an answer.
// The ISR timestamp belongs to the start of the final stable interval.
void panel_button_poll(panel_button_t *b, panel_state_t *s, bool low,
                       int64_t edge_us, int64_t now_us)
{
    if (b->candidate != low || edge_us > b->edge_us) {
        b->candidate = low;
        b->edge_us = edge_us > b->edge_us ? edge_us : now_us;
    }
    if (now_us - b->edge_us < 20000) return;
    if (!low) {
        s->pressed = false;
        b->armed = true;
    } else if (b->armed) {
        b->armed = false;
        s->pressed = true;
        ++s->presses;
        s->press_edge_us = b->edge_us;
        s->press_confirmed_us = now_us;
    }
}

void panel_power_check(panel_state_t *s, bool usb, bool pgood)
{
    s->pgood = pgood;
    s->charger_fault |= usb != pgood;
    // BAT detection pulses on a USB-only board can look like a real cell.
    if (usb || pgood || s->charger_fault) {
        s->battery_valid = false;
        s->battery_mv = 0;
    }
}

void panel_charger_poll(panel_charger_t *c, panel_state_t *s,
                        bool usb, bool pgood, bool low, int64_t now_us)
{
    if (!usb || !pgood) {
        *c = (panel_charger_t){0};
    } else if (!c->initialized) {
        c->initialized = true;
        c->low = low;
        c->edge_us = now_us;
    } else if (low != c->low) {
        int64_t dt = now_us - c->edge_us;
        c->low = low;
        c->edge_us = now_us;
        // BQ24074 timer fault: about 2 Hz, two transitions per period.
        if (dt >= 150000 && dt <= 350000) {
            if (++c->intervals >= 4) c->blinking = true;
        } else {
            c->intervals = 0;
        }
    } else if (now_us - c->edge_us > 800000) {
        c->intervals = 0;
        c->blinking = false;
    }
    s->chg_low = low;  // A high level alone never implies full.
    s->charger_fault = c->blinking;
    panel_power_check(s, usb, pgood);
}

// Initial divider ratio 2.0. Replace with a measured ratio for production.
// The 3.0..4.30 V and spread windows are bench data-quality checks only.
void panel_battery_filter(panel_state_t *s, const int *node_mv, int64_t now_us)
{
    int sorted[BAT_SAMPLES];
    s->battery_valid = false;
    s->battery_mv = 0;
    s->battery_spread_mv = 0;
    s->battery_sample_us = now_us;
    if (!node_mv) return;
    for (int i = 0; i < BAT_SAMPLES; ++i) {
        if (node_mv[i] < 0 || node_mv[i] > 3300) return;
        int j = i;
        while (j && sorted[j-1] > node_mv[i]) {
            sorted[j] = sorted[j-1];
            --j;
        }
        sorted[j] = node_mv[i];
    }
    int mv = 2 * sorted[BAT_SAMPLES/2];
    s->battery_spread_mv = 2 * (sorted[BAT_SAMPLES-1] - sorted[0]);
    if (mv < 3000 || mv > 4300 || s->battery_spread_mv > 100) return;
    s->battery_valid = true;
    s->battery_mv = mv;
}

unsigned panel_color(const panel_state_t *s, bool linked, bool fault, int64_t now_us)
{
    bool on = now_us % 1000000 < 500000;
    if (fault || s->charger_fault) return on ? RED : 0;
    if (s->pgood) return s->chg_low ? RED : BLUE;
    if (!s->battery_valid) return RED | BLUE;
    if (s->battery_mv < 3400) return on ? RED | GREEN : 0;
    return linked ? GREEN : BLUE;
}
