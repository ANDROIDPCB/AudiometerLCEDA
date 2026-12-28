cmake_minimum_required(VERSION 3.16)
set(IDF_TARGET esp32s3)
set(PROJECT_VER "0.1.0")
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
set(COMPONENTS main)
project(audiometer)

idf_build_get_property(py PYTHON)
add_custom_target(check_board ALL
    COMMAND "${py}" "${CMAKE_CURRENT_LIST_DIR}/tools/generate_pinmap.py" --check
    COMMENT "Checking V0.6.1 pins against the EDA export"
    VERBATIM)
