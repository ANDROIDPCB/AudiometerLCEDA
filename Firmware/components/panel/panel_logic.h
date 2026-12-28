#pragma once
#include "include/panel_types.h"

enum { BAT_SAMPLES = 9 };
typedef struct {
    int64_t edge_us;
    bool candidate, armed;
} panel_button_t;
typedef struct {
    int64_t edge_us;
    unsigned intervals;
    bool initialized, low, blinking;
} panel_charger_t;

void panel_button_poll(panel_button_t *b, panel_state_t *s, bool low,
                       int64_t edge_us, int64_t now_us);
void panel_charger_poll(panel_charger_t *c, panel_state_t *s,
                        bool usb, bool pgood, bool low, int64_t now_us);
void panel_battery_filter(panel_state_t *s, const int *node_mv, int64_t now_us);
void panel_power_check(panel_state_t *s, bool usb, bool pgood);
enum { RED = 1, GREEN = 2, BLUE = 4 };
unsigned panel_color(const panel_state_t *s, bool linked, bool fault, int64_t now_us);
