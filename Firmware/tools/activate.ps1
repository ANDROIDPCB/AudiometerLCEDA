# Dot source from a PowerShell terminal opened in Firmware.
param([string]$Root = 'D:\Espressif\audiometer-5.5.7')
$env:IDF_PATH = Join-Path $Root 'esp-idf-v5.5.7'
$env:IDF_TOOLS_PATH = Join-Path $Root 'tools'
$env:IDF_PYTHON_ENV_PATH = Join-Path $Root 'venv'
$env:IDF_TARGET = 'esp32s3'
$env:PYTHONUTF8 = '1'
$pythonExe = Join-Path $env:IDF_PYTHON_ENV_PATH 'Scripts\python.exe'
if (!(Test-Path -LiteralPath $pythonExe)) { throw "Check ESP-IDF installation under $Root" }
$settings = & $pythonExe "$env:IDF_PATH\tools\idf_tools.py" export --format key-value
if ($LASTEXITCODE) { throw 'ESP-IDF environment setup failed' }
foreach ($entry in $settings) {
    $name, $value = $entry -split '=', 2
    if ($name -eq 'PATH') { $env:PATH = "$env:IDF_PYTHON_ENV_PATH\Scripts;" + $value.Replace('%PATH%', $env:PATH) }
    elseif ($name -in 'OPENOCD_SCRIPTS','ESP_ROM_ELF_DIR','ESP_IDF_VERSION') {
        [Environment]::SetEnvironmentVariable($name, $value, 'Process')
    }
}
function Invoke-AudiometerIdf {
    & "$env:IDF_PYTHON_ENV_PATH\Scripts\python.exe" "$env:IDF_PATH\tools\idf.py" @args
}
