[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$desktopPath = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktopPath 'Gymnast.lnk'
$targetBat = Join-Path $PSScriptRoot 'Gymnast.bat'

if (-not (Test-Path -LiteralPath $targetBat -PathType Leaf)) {
	throw "Gymnast.bat was not found in '$PSScriptRoot'."
}

$wshShell = New-Object -ComObject WScript.Shell
try {
	$shortcut = $wshShell.CreateShortcut($shortcutPath)
	$shortcut.TargetPath = $targetBat
	$shortcut.WorkingDirectory = $PSScriptRoot
	$shortcut.Description = 'Gymnast - Gym Management Desktop Station'
	$shortcut.WindowStyle = 7
	$shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,44"
	$shortcut.Save()
}
finally {
	[void][Runtime.InteropServices.Marshal]::ReleaseComObject($wshShell)
}

Write-Host "[OK] Desktop shortcut created successfully at: $shortcutPath"
