# Génère les écrans de démarrage Android : icône du jeu centrée sur fond #020617.
# Usage : powershell -File scripts/android-splash.ps1
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$icon = [System.Drawing.Image]::FromFile((Join-Path $root 'public\icons\icon-512.png'))
$res = Join-Path $root 'android\app\src\main\res'
Get-ChildItem -Path $res -Recurse -Filter 'splash.png' | ForEach-Object {
  $orig = [System.Drawing.Image]::FromFile($_.FullName)
  $w = $orig.Width; $h = $orig.Height
  $orig.Dispose()
  $bmp = New-Object System.Drawing.Bitmap $w, $h
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.Clear([System.Drawing.Color]::FromArgb(255, 2, 6, 23))
  $size = [int]([Math]::Min($w, $h) * 0.32)
  $g.DrawImage($icon, [int](($w - $size) / 2), [int](($h - $size) / 2), $size, $size)
  $g.Dispose()
  $bmp.Save($_.FullName, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output "$($_.Directory.Name) ${w}x${h}"
}
$icon.Dispose()
