# Windows OCR (Windows.Media.Ocr, built into Windows 10/11) - same contract as ocr.swift.
#   powershell -NoProfile -ExecutionPolicy Bypass -File ocr_win.ps1 list.txt out.json
#   powershell -NoProfile -ExecutionPolicy Bypass -File ocr_win.ps1 -SelfTest
# list.txt = one image path per line. out.json = [{"img":path,"w":W,"h":H,"items":[{"s":text,"c":1.0,"box":[x,y,w,h]}]}]
# box in PIXELS, origin top-left, one item per OCR line. Languages: $env:OCR_LANGS ("ar-SA,en-US") or every
# recognizer installed. Each language engine runs on every image; a line read by two engines appears twice
# (harmless: match_beats takes the best-scoring item). Windows OCR gives no confidence -> c = 1.0.
param([string]$List, [string]$Out, [switch]$SelfTest)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, [Type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }

function Get-Engines {
    $tags = if ($env:OCR_LANGS) { $env:OCR_LANGS -split ',' } else { [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object { $_.LanguageTag } }
    foreach ($tag in $tags) {
        $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($tag.Trim()))
        if ($e) { $e } else { Write-Warning "no OCR recognizer for $tag (install the language's OCR capability)" }
    }
}

function Read-Image($path, $engines) {
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
    $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
    $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bmp = Await ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $items = New-Object System.Collections.ArrayList
    foreach ($e in $engines) {
        $res = Await ($e.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
        foreach ($line in $res.Lines) {
            $r = $line.Words | ForEach-Object { $_.BoundingRect }
            $x0 = ($r | Measure-Object X -Minimum).Minimum; $y0 = ($r | Measure-Object Y -Minimum).Minimum
            $x1 = ($r | ForEach-Object { $_.X + $_.Width } | Measure-Object -Maximum).Maximum
            $y1 = ($r | ForEach-Object { $_.Y + $_.Height } | Measure-Object -Maximum).Maximum
            # Windows returns words left-to-right on screen; a right-to-left line is read from its right end
            $text = $line.Text; $words = @(foreach ($w in $line.Words) { $w })  # @() alone keeps the WinRT vector whole
            if (@($words | Where-Object { $_.Text -match '[\u0590-\u08FF]' }).Count * 2 -gt $words.Count) {
                $text = ($words | Sort-Object { $_.BoundingRect.X } -Descending | ForEach-Object { $_.Text }) -join ' '
            }
            [void]$items.Add([ordered]@{ s = $text; c = 1.0; box = @([math]::Round($x0, 1), [math]::Round($y0, 1), [math]::Round($x1 - $x0, 1), [math]::Round($y1 - $y0, 1)) })
        }
    }
    $stream.Dispose()
    [ordered]@{ img = $path; w = $dec.PixelWidth; h = $dec.PixelHeight; items = @($items) }
}

function Invoke-Ocr($listPath, $outPath) {
    $engines = @(Get-Engines)
    if (-not $engines) { throw 'no OCR language available' }
    $out = @(Get-Content -LiteralPath $listPath -Encoding UTF8 | Where-Object { $_.Trim() } | ForEach-Object { Read-Image ([IO.Path]::GetFullPath($_.Trim())) $engines })
    [IO.File]::WriteAllText($outPath, (ConvertTo-Json -InputObject $out -Depth 6), (New-Object Text.UTF8Encoding $false))
    "ocr: $($out.Count) images"
}

if ($SelfTest) {
    Add-Type -AssemblyName System.Drawing
    $dir = Join-Path ([IO.Path]::GetTempPath()) ('ocr_selftest_' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $dir | Out-Null
    $img = Join-Path $dir 'a.png'
    $b = New-Object Drawing.Bitmap 900, 300; $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::White)
    $g.TextRenderingHint = 'AntiAliasGridFit'
    $g.DrawString('Save Settings', (New-Object Drawing.Font 'Segoe UI', 40), [Drawing.Brushes]::Black, 40, 60)
    $g.Dispose(); $b.Save($img, [Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
    Set-Content -LiteralPath (Join-Path $dir 'l.txt') -Value $img -Encoding UTF8
    Invoke-Ocr (Join-Path $dir 'l.txt') (Join-Path $dir 'o.json') | Out-Null
    $r = Get-Content (Join-Path $dir 'o.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $hit = @($r[0].items | Where-Object { $_.s -match 'Settings' })
    Remove-Item -Recurse -Force $dir
    if ($r[0].w -ne 900 -or -not $hit -or $hit[0].box[0] -lt 20 -or $hit[0].box[0] -gt 120) { throw "selftest FAILED: $($r[0].items | ConvertTo-Json -Compress)" }
    "ocr_win selftest ok: '$($hit[0].s)' at $($hit[0].box -join ',')"
    exit 0
}
if (-not $List -or -not $Out) { throw 'usage: ocr_win.ps1 list.txt out.json | -SelfTest' }
Invoke-Ocr $List $Out
