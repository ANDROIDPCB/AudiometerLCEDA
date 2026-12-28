#include "panel_io.h"
#include "board_pins.h"
#include "driver/i2c_master.h"
#include <stdio.h>
#include <string.h>

// SSD1315 page mode. Page writes restart with an explicit address if a
// playback request interrupted a previous frame. No queued I2C transfers.
static i2c_master_bus_handle_t bus;
static i2c_master_dev_handle_t oled;
static bool disabled, configured, visible;
static uint8_t saved[8][128];
static bool valid[8];

static void disable_display(void)
{
    disabled = true;  // No unbounded retries, and no changes to I2C0.
    panel_oled_status(false);
}

static bool connect_display(void)
{
    if (!bus) {
        const i2c_master_bus_config_t config = {
            .i2c_port = I2C_NUM_1,
            .sda_io_num = PIN_OLED_SDA, .scl_io_num = PIN_OLED_SCL,
            .clk_source = I2C_CLK_SRC_DEFAULT, .glitch_ignore_cnt = 7,
            .flags.enable_internal_pullup = false
        };
        if (!panel_io_begin()) return false;
        esp_err_t e = i2c_new_master_bus(&config, &bus);
        panel_io_end();
        if (e != ESP_OK) {
            disable_display();
            return false;
        }
    }
    for (unsigned addr = 0x3c; addr <= 0x3d; ++addr) {
        if (!panel_io_begin()) return false;
        esp_err_t e = i2c_master_probe(bus, addr, 20);
        panel_io_end();
        if (e != ESP_OK) continue;
        const i2c_device_config_t device = {
            .dev_addr_length = I2C_ADDR_BIT_LEN_7,
            .device_address = addr, .scl_speed_hz = 100000
        };
        if (i2c_master_bus_add_device(bus, &device, &oled) == ESP_OK) return true;
        break;
    }
    disable_display();
    return false;
}

static bool send_bytes(const uint8_t *data, size_t n)
{
    if (!panel_io_begin()) return false;
    esp_err_t e = i2c_master_transmit(oled, data, n, 20);
    panel_io_end();
    if (e != ESP_OK) disable_display();
    return e == ESP_OK;
}

// Small hand-drawn uppercase alphabet, six rows per glyph, four pixels per row.
static const uint32_t glyphs[] = {
    0x699996, 0x262227, 0x69124f, 0xe1611e, 0x359f11,
    0xf8e11e, 0x68e996, 0xf11244, 0x696996, 0x699716,
    0x699f99, 0xe9e99e, 0x788887, 0xe9999e, 0xf8e88f,
    0xf8e888, 0x788b97, 0x99f999, 0x722227, 0x111196,
    0x9acaa9, 0x88888f, 0x9ff999, 0x9ddbb9, 0x699996,
    0xe99e88, 0x6999b7, 0xe99ea9, 0x78611e, 0xf22222,
    0x999996, 0x999966, 0x999ff9, 0x996699, 0x996222, 0xf1248f
};

static void draw(uint8_t *line, const char *text)
{
    for (int x = 6; *text && x <= 119; ++text, x += 6) {
        char c = *text;
        unsigned index;
        if (c >= '0' && c <= '9') index = c - '0';
        else if (c >= 'A' && c <= 'Z') index = 10 + c - 'A';
        else continue;
        for (int y = 0; y < 6; ++y)
            for (int col = 0; col < 4; ++col)
                if (glyphs[index] & (0x800000u >> (4*y + col)))
                    line[x+col] |= 1u << (y+1);
    }
}

static bool write_page(int page, const uint8_t *line)
{
    if (valid[page] && memcmp(saved[page], line, 128) == 0) return true;
    valid[page] = false;
    uint8_t address[] = { 0x00, (uint8_t)(0xb0 + page), 0x00, 0x10 };
    if (!send_bytes(address, sizeof(address))) return false;
    // Each data transaction occupies the bus for about 1.6 ms at 100 kHz.
    uint8_t packet[17] = {0x40};
    for (int x = 0; x < 128; x += 16) {
        memcpy(packet+1, line+x, 16);
        if (!send_bytes(packet, sizeof(packet))) return false;
    }
    memcpy(saved[page], line, 128);
    valid[page] = true;
    return true;
}

void panel_oled_refresh(const panel_state_t *s, bool linked, bool fault)
{
    if (disabled || (!oled && !connect_display())) return;
    if (!configured) {
        static const uint8_t init[] = {
            0x00, 0xae, 0xd5, 0x80, 0xa8, 0x3f, 0xd3, 0x00, 0x40,
            0x8d, 0x14, 0x20, 0x02, 0xa1, 0xc8, 0xda, 0x12,
            0x81, 0x7f, 0xd9, 0xf1, 0xdb, 0x20, 0xa4, 0xa6
        };
        if (!send_bytes(init, sizeof(init))) return;
        configured = true;
    }
    char battery[24] = "BAT UNKNOWN";
    if (s->battery_valid) snprintf(battery, sizeof(battery), "BAT %d MV", s->battery_mv);
    const char *lines[8] = {
        "AUDIO BENCH", "", battery, s->pgood ? "POWER GOOD" : "PGOOD HIGH",
        s->chg_low ? "CHG LOW" : "CHG HIGH", linked ? "WIFI LINK" : "NO LINK", "",
        fault || s->charger_fault ? "FAULT" : ""
    };
    for (int page = 0; page < 8; ++page) {
        uint8_t line[128] = {0};
        draw(line, lines[page]);
        // Asymmetric corner ticks for the mounting/orientation check.
        if (page == 0) { line[0] = 15; line[1] = 1; line[127] = 3; }
        if (page == 7) { line[0] = 128; line[127] = 224; }
        if (!write_page(page, line)) return;
    }
    if (!visible) {
        static const uint8_t on[] = {0x00, 0xaf};
        if (!send_bytes(on, sizeof(on))) return;
        visible = true;
    }
    panel_oled_status(true);
}
