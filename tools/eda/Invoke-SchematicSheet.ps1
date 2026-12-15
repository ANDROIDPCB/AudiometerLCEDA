param(
    [Parameter(Mandatory)] [string] $Session,
    [Parameter(Mandatory)] [string] $Manifest,
    [string] $SheetKey = '',
    [string] $Cli = 'lceda-pro'
)

$ErrorActionPreference = 'Stop'
$repository = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$manifestFile = (Resolve-Path -LiteralPath (Join-Path $repository $Manifest)).Path
$outputDirectory = Join-Path $repository 'build/schematic'
New-Item -ItemType Directory -Path $outputDirectory -Force | Out-Null
$sheetJson = & node -e 'const mod = require(process.argv[1]); const sheet = process.argv[2] ? mod[process.argv[2]] : mod; console.log(JSON.stringify(sheet));' $manifestFile $SheetKey | Out-String
if ($LASTEXITCODE -ne 0) { throw 'Unable to load schematic manifest' }
$sheet = ConvertFrom-Json $sheetJson
if (!$sheet.name) { throw 'Schematic manifest must provide a page name' }

$template = Get-Content -Raw -Encoding utf8 (Join-Path $PSScriptRoot 'draw-sheet.js')
$source = $template.Replace('const sheet = __CLI__.args?.sheet;', ('const sheet = ' + $sheetJson.Trim() + ';'))
$sourceFile = Join-Path $outputDirectory ($sheet.name + '.js')
$report = Join-Path $outputDirectory ($sheet.name + '.json')
[IO.File]::WriteAllText($sourceFile, $source, [Text.UTF8Encoding]::new($false))
$nativeResult = & $Cli invoke --session $Session --code-file $sourceFile --timeout 180000 | Out-String
[IO.File]::WriteAllText($report, $nativeResult, [Text.UTF8Encoding]::new($false))
$result = ConvertFrom-Json $nativeResult
if (!$result.ok) { throw $result.error.message }

$result.value | Select-Object projectName, sheet, uuid, partCount, @{n='pinCount';e={$_.pinChecks.Count}}
$result.value.erc | Group-Object rule | Select-Object Name, Count
