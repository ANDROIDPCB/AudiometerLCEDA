#include "../components/panel/panel_logic.h"
#include <assert.h>
#include <stdio.h>

static void test_response(void)
{
    panel_state_t s = {0};
    panel_button_t b = {0};
    // Held low at power-on must first be released.
    panel_button_poll(&b, &s, true, 1, 1000);
    panel_button_poll(&b, &s, true, 1, 30000);
    assert(s.presses == 0 && !s.pressed);
    panel_button_poll(&b, &s, false, 31000, 55000);
    panel_button_poll(&b, &s, true, 60000, 62000);
    panel_button_poll(&b, &s, false, 63000, 64000);
    panel_button_poll(&b, &s, true, 65123, 85000);
    assert(!s.pressed && !s.presses);
    panel_button_poll(&b, &s, true, 65123, 86000);
    assert(s.pressed && s.presses == 1 && s.press_edge_us == 65123);
    assert(s.press_confirmed_us == 86000);
    panel_button_poll(&b, &s, true, 65123, 610000);
    panel_button_poll(&b, &s, false, 620000, 625000);
    panel_button_poll(&b, &s, true, 629000, 660000);
    assert(s.presses == 1 && s.pressed);
    panel_button_poll(&b, &s, false, 670000, 701000);
    assert(!s.pressed);
    panel_button_poll(&b, &s, true, 710000, 711000);
    // A bounce completely between polls restarts debounce using ISR time.
    panel_button_poll(&b, &s, true, 715000, 732000);
    assert(s.presses == 1);
    panel_button_poll(&b, &s, true, 715000, 735000);
    assert(s.presses == 2 && s.press_edge_us == 715000);
}

static void test_charger(void)
{
    panel_state_t s = {.battery_valid=true, .battery_mv=3800};
    panel_charger_t c = {0};
    panel_charger_poll(&c, &s, true, false, false, 100);
    assert(s.charger_fault && !s.battery_valid && s.battery_mv == 0);
    panel_charger_poll(&c, &s, false, true, false, 200);
    assert(s.charger_fault);
    panel_charger_poll(&c, &s, true, true, false, 1000);
    assert(!s.charger_fault && !s.chg_low && !s.battery_valid);
    assert(panel_color(&s, false, false, 0) == BLUE);
    for (int i = 1; i <= 4; ++i) {
        panel_charger_poll(&c, &s, true, true, (i & 1) != 0, 1000 + i*250000);
        assert(s.charger_fault == (i == 4));
    }
    assert(panel_color(&s, true, false, 0) == RED);
    assert(panel_color(&s, true, false, 600000) == 0);
    panel_charger_poll(&c, &s, true, true, false, 1900000);
    assert(!s.charger_fault);
    panel_charger_poll(&c, &s, true, true, true, 2000000);
    assert(panel_color(&s, true, false, 0) == RED);
    panel_charger_poll(&c, &s, false, false, false, 2100000);
    assert(!s.pgood && !s.battery_valid);
}

static void test_battery(void)
{
    panel_state_t s = {0};
    int values[BAT_SAMPLES] = {1900,1890,1901,1899,1902,1897,1903,1904,1896};
    panel_battery_filter(&s, values, 90000);
    assert(s.battery_valid && s.battery_mv == 3800 && s.battery_spread_mv == 28);
    assert(s.battery_sample_us == 90000 && panel_color(&s,true,false,0) == GREEN);
    panel_power_check(&s, true, true);
    assert(!s.battery_valid && s.battery_mv == 0);
    panel_power_check(&s, false, false);
    assert(!s.battery_valid);
    values[0] = 1750;
    panel_battery_filter(&s, values, 120000);
    assert(!s.battery_valid && s.battery_spread_mv > 100);
    for (int i=0; i<BAT_SAMPLES; ++i) values[i]=1400;
    panel_battery_filter(&s, values, 150000);
    assert(!s.battery_valid);
    for (int i=0; i<BAT_SAMPLES; ++i) values[i]=2200;
    panel_battery_filter(&s, values, 175000);
    assert(!s.battery_valid);
    for (int i=0; i<BAT_SAMPLES; ++i) values[i]=1650;
    panel_battery_filter(&s, values, 200000);
    assert(s.battery_valid && panel_color(&s,false,false,0) == (RED | GREEN));
    panel_battery_filter(&s, NULL, 210000);
    assert(!s.battery_valid && !s.battery_mv);
}

int main(void)
{
    test_response();
    test_charger();
    test_battery();
    puts("panel logic: PASS");
    return 0;
}
