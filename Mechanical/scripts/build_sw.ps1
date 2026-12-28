# Build an assembly from one single-solid STEP per file. Run using a 64-bit shell.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$InputDir,
    [Parameter(Mandatory=$true)][string]$OutputDir,
    [string]$Colors,
    [string]$TemplateDir = "$env:ProgramData\SOLIDWORKS\SOLIDWORKS 2025\templates"
)
Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"
if (-not [Environment]::Is64BitProcess) { throw "Use 64-bit PowerShell." }
if (Get-Process -Name SLDWORKS -ErrorAction SilentlyContinue) {
    throw "SOLIDWORKS is already open. An isolated session is required."
}
$source = (Resolve-Path -LiteralPath $InputDir).ProviderPath
$dest = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDir)
if ((Test-Path -LiteralPath $dest) -and
    ((-not (Test-Path -LiteralPath $dest -PathType Container)) -or
    (Get-ChildItem -Force -LiteralPath $dest | Select-Object -First 1))) {
    throw "OutputDir must be new or empty. Existing files will not be overwritten."
}
$templates = (Resolve-Path -LiteralPath $TemplateDir).ProviderPath
$sw = [Type]::GetTypeFromProgID("SldWorks.Application.33")
if (-not $sw) { throw "SOLIDWORKS 2025 COM class is missing." }
$server = (Get-Item -LiteralPath "Registry::HKEY_CLASSES_ROOT\CLSID\{$($sw.GUID)}\LocalServer32").GetValue("")
if ($server -notmatch '(?i)^"?(.+?SLDWORKS\.exe)"?') { throw "Cannot locate the SOLIDWORKS 2025 executable." }
$install = Split-Path -Parent $Matches[1]
$dll = (Resolve-Path -LiteralPath (Join-Path $install 'SolidWorks.Interop.sldworks.dll')).ProviderPath
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$work = Join-Path $root ('build\swtest\' + [guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($work)
$exe = Join-Path $work "PocketSW.exe"
& $compiler /nologo /target:exe /platform:x64 /optimize+ /r:System.Web.Extensions.dll "/link:$dll" "/out:$exe" (Join-Path $PSScriptRoot 'SolidWorks.cs')
if ($LASTEXITCODE -ne 0) { throw "Could not compile the SOLIDWORKS bridge." }
$arguments = @($source, $dest, $templates, $work)
if ($Colors) { $arguments += (Resolve-Path -LiteralPath $Colors).ProviderPath }
& $exe @arguments
if ($LASTEXITCODE -ne 0) { throw "SOLIDWORKS assembly build failed ($LASTEXITCODE). Check the console and use a fresh output path to retry." }
