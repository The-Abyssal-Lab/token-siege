# Token Siege installer for Windows (PowerShell 5.1 or 7).
#
#   powershell -ExecutionPolicy Bypass -File scripts\install.ps1            # install
#   powershell -ExecutionPolicy Bypass -File scripts\install.ps1 -Uninstall # remove
#
# Adds this folder to CLAUDE_CODE_PLUGIN_DIRS in the "env" block of your Claude
# Code settings (%CLAUDE_CONFIG_DIR%\settings.json, else ~\.claude\settings.json),
# keeping any folders already listed. The old file is kept as settings.json.bak.
# Nothing else in the settings changes. Start a new Claude Code session afterwards.

param([switch]$Uninstall)
$ErrorActionPreference = 'Stop'

$plugin = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$dir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME '.claude' }
$file = Join-Path $dir 'settings.json'

if (-not (Test-Path (Join-Path $plugin '.claude-plugin\plugin.json'))) { throw "Not a Token Siege folder: $plugin" }
New-Item -ItemType Directory -Force $dir | Out-Null

$settings = [pscustomobject]@{}
if (Test-Path $file) {
  $text = Get-Content -Raw -Encoding UTF8 $file
  if ($text.Trim()) { $settings = $text | ConvertFrom-Json }
  Copy-Item $file "$file.bak" -Force
}
if (-not $settings.PSObject.Properties['env']) { $settings | Add-Member -NotePropertyName env -NotePropertyValue ([pscustomobject]@{}) }

$have = @()
if ($settings.env.PSObject.Properties['CLAUDE_CODE_PLUGIN_DIRS']) {
  $have = @($settings.env.CLAUDE_CODE_PLUGIN_DIRS -split ';' | Where-Object { $_ -ne '' })
}
$others = @($have | Where-Object { $_.TrimEnd('\', '/') -ne $plugin.TrimEnd('\', '/') })
$dirs = if ($Uninstall) { $others } else { @($others) + $plugin }

if ($dirs.Count -gt 0) {
  $settings.env | Add-Member -NotePropertyName CLAUDE_CODE_PLUGIN_DIRS -NotePropertyValue ($dirs -join ';') -Force
} elseif ($settings.env.PSObject.Properties['CLAUDE_CODE_PLUGIN_DIRS']) {
  $settings.env.PSObject.Properties.Remove('CLAUDE_CODE_PLUGIN_DIRS')
}

$json = $settings | ConvertTo-Json -Depth 32
[System.IO.File]::WriteAllText($file, $json, (New-Object System.Text.UTF8Encoding $false))

if ($Uninstall) { Write-Output "Token Siege removed from $file." }
else { Write-Output "Token Siege installed: $plugin is in CLAUDE_CODE_PLUGIN_DIRS in $file." }
Write-Output 'Start a new Claude Code session to load the change.'
