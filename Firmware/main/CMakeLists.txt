idf_component_register(SRCS "app_main.c" INCLUDE_DIRS "."
                       REQUIRES board safety panel audio_engine es8388 esp_psram esp_driver_gpio esp_driver_i2s esp_timer)
