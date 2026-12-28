set(app_sources "app_main.c")
if(CONFIG_AUD_BENCH_PULSE AND CONFIG_AUD_FIXTURE_CONFIRMED)
    list(APPEND app_sources "bench.c")
endif()
idf_component_register(SRCS ${app_sources} INCLUDE_DIRS "."
                       REQUIRES board safety panel audio_engine es8388 esp_psram esp_driver_gpio esp_driver_i2s esp_timer)
