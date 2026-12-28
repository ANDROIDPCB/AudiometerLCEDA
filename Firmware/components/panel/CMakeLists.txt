idf_component_register(
    SRCS "panel.c" "panel_logic.c" "panel_oled.c"
    INCLUDE_DIRS "include"
    REQUIRES board
    PRIV_REQUIRES esp_driver_gpio esp_driver_i2c esp_adc esp_timer freertos)
