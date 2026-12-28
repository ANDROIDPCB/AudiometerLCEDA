#pragma once
#include "esp_err.h"
#include "guard.h"

esp_err_t safety_init(void);
bool safety_usb(void);
// A permit covers a single short bench pulse. Only the control task may request it.
bool safety_begin(permission_t conditions);
bool safety_cancelled(void);
bool safety_enable_pa(bool right);
void safety_disarm(void);
