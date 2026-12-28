#pragma once
#include "esp_err.h"
#include "panel_types.h"

// Call once with USB_PRESENT_N configured and the GPIO ISR service installed.
esp_err_t panel_init(void);
panel_state_t panel_read(void);

// One mode owner. Before playback (or heavy RF), enter busy and drain the
// current short OLED/ADC transaction. Never call busy=true from the stop ISR.
// busy=false and fault updates do not wait for peripheral I/O.
void panel_set_mode(bool busy, bool fault);
void panel_set_link(bool connected);
