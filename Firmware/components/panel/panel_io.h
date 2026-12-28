#pragma once
#include "panel.h"

bool panel_io_begin(void);
void panel_io_end(void);
void panel_oled_refresh(const panel_state_t *state, bool linked, bool fault);
void panel_oled_status(bool ok);
