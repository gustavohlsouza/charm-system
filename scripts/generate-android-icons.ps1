Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$source = [System.Drawing.Image]::FromFile((Join-Path $root 'public/brand-tile.png'))
$sizes = @{ mdpi = 48; hdpi = 72; xhdpi = 96; xxhdpi = 144; xxxhdpi = 192 }
try {
  foreach ($density in $sizes.Keys) {
    $folder = Join-Path $root "android/app/src/main/res/mipmap-$density"
    foreach ($kind in @('ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground')) {
      $size = $sizes[$density]
      if ($kind -eq 'ic_launcher_foreground') { $size = [int]($size * 2.25) }
      $bitmap = [System.Drawing.Bitmap]::new($size, $size)
      $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        if ($kind -eq 'ic_launcher') {
          $graphics.Clear([System.Drawing.Color]::White)
        } elseif ($kind -eq 'ic_launcher_round') {
          $graphics.Clear([System.Drawing.Color]::Transparent)
          $graphics.FillEllipse([System.Drawing.Brushes]::White, 0, 0, $size, $size)
        } else {
          $graphics.Clear([System.Drawing.Color]::Transparent)
        }
        $scale = if ($kind -eq 'ic_launcher_foreground') { 0.60 } else { 0.78 }
        $side = [int]($size * $scale)
        $offset = [int](($size - $side) / 2)
        $graphics.DrawImage($source, $offset, $offset, $side, $side)
        $bitmap.Save((Join-Path $folder "$kind.png"), [System.Drawing.Imaging.ImageFormat]::Png)
      } finally {
        $graphics.Dispose()
        $bitmap.Dispose()
      }
    }
  }
  $splashFiles = Get-ChildItem (Join-Path $root 'android/app/src/main/res') -Filter 'splash.png' -Recurse
  foreach ($file in $splashFiles) {
    $existing = [System.Drawing.Image]::FromFile($file.FullName)
    $width = $existing.Width
    $height = $existing.Height
    $existing.Dispose()
    $bitmap = [System.Drawing.Bitmap]::new($width, $height)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
      $graphics.Clear([System.Drawing.Color]::White)
      $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $side = [int]([Math]::Min($width, $height) * 0.25)
      $graphics.DrawImage($source, [int](($width - $side) / 2), [int](($height - $side) / 2), $side, $side)
      $bitmap.Save($file.FullName, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
      $graphics.Dispose()
      $bitmap.Dispose()
    }
  }
} finally {
  $source.Dispose()
}
