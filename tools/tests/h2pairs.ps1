# Hands runs 2 and 3: put each before and after close-up side by side (before left, after right) under a caption strip.
#   powershell -File tools/tests/h2pairs.ps1 [-Dir C:\dev\steel-tide-covers\mega-phase2] [-Run h3 -Before "hands run 2" -After "hands run 3"]
# Reads <Run>-before-<what>.jpg and <Run>-after-<what>.jpg (made by tools/tests/hands2.js all('before') / all('after')) and writes
# <Run>-pair-<what>.jpg beside them (Run h2 by default).
param([string]$Dir = 'C:\dev\steel-tide-covers\mega-phase2', [string]$Run = 'h2', [string]$Before = 'Beta 0.19.5', [string]$After = 'hands run 2')
Add-Type -AssemblyName System.Drawing
$enc = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
$ep = New-Object System.Drawing.Imaging.EncoderParameters(1); $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]88)
foreach ($b in Get-ChildItem -Path $Dir -Filter "$Run-before-*.jpg") {
  $what = $b.BaseName.Substring($Run.Length + 8); $a = Join-Path $Dir ("$Run-after-$what.jpg"); if (-not (Test-Path $a)) { continue }
  $ib = [System.Drawing.Image]::FromFile($b.FullName); $ia = [System.Drawing.Image]::FromFile($a); $cap = 34; $gap = 10
  $bmp = New-Object System.Drawing.Bitmap(($ib.Width + $ia.Width + $gap), ([Math]::Max($ib.Height, $ia.Height) + $cap))
  $g = [System.Drawing.Graphics]::FromImage($bmp); $g.Clear([System.Drawing.Color]::FromArgb(21, 24, 28)); $g.TextRenderingHint = 'AntiAlias'
  $f = New-Object System.Drawing.Font('Segoe UI', 13, [System.Drawing.FontStyle]::Bold)
  $g.DrawString("BEFORE ($Before)   $what", $f, [System.Drawing.Brushes]::White, 8, 6); $g.DrawString("AFTER ($After)", $f, [System.Drawing.Brushes]::White, ($ib.Width + $gap + 8), 6)
  $g.DrawImage($ib, 0, $cap, $ib.Width, $ib.Height); $g.DrawImage($ia, ($ib.Width + $gap), $cap, $ia.Width, $ia.Height)
  $out = Join-Path $Dir ("$Run-pair-$what.jpg"); $bmp.Save($out, $enc, $ep)
  $g.Dispose(); $bmp.Dispose(); $ib.Dispose(); $ia.Dispose(); Write-Output $out
}
