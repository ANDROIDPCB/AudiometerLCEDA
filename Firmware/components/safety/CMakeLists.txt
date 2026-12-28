idf_component_register(SRCS "safety.c" "guard.c" INCLUDE_DIRS "include"
                       PRIV_REQUIRES board esp_driver_gpio esp_timer esp_system)
