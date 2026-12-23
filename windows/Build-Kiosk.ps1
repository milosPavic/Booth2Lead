# Compile for one approved visitor origin. Nothing is installed by this script.
param([string]$ShowUrl='', [switch]$Local)
$ErrorActionPreference = 'Stop'
if ($Local) {
    if ($ShowUrl) {throw 'Choose either -Local or a hosted URL.'}
    $ShowUrl='http://127.0.0.1:8765/app/'
} elseif (!$ShowUrl) {
    $settings = Join-Path $PSScriptRoot '..\code\devp\kiosk-host.txt'
    $lines = @(Get-Content -LiteralPath $settings | ForEach-Object { $_.Trim() } | Where-Object { $_ -and !$_.StartsWith('#') })
    if ($lines.Count -ne 1) {throw 'Set the shared HTTPS address in code/devp/kiosk-host.txt before building for an exhibition. Use -Local only for testing on this PC.'}
    $ShowUrl=$lines[0]
}
$uri = [uri]$ShowUrl
if (!$uri.IsAbsoluteUri -or $uri.UserInfo -or $uri.AbsolutePath -cne '/app/' -or
    $uri.Query -or $uri.Fragment -or (!$Local -and ($uri.Scheme -ne 'https' -or $uri.IsLoopback -or $uri.Host -match '\.invalid$|\.example$|\.example\.(org|com|net)$')) -or
    $ShowUrl -cne $uri.AbsoluteUri -or $ShowUrl -cnotmatch '^https?://[A-Za-z0-9.-]+(:[0-9]{1,5})?/app/$') {
    throw 'Use https://your-visitor-host/app/ or a local loopback test server. No parameters allowed.'
}
$build = Join-Path $PSScriptRoot 'build'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$inno = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Inno Setup 6\ISCC.exe'
New-Item -ItemType Directory -Path $build -Force | Out-Null
# Wrap the existing 192px PNG as the application icon.
$png = [IO.File]::ReadAllBytes((Join-Path $PSScriptRoot '..\code\assets\icon-192.png'))
$icon = Join-Path $build 'kiosk.ico'
$writer = New-Object IO.BinaryWriter([IO.File]::Create($icon))
try {
    $writer.Write([byte[]](0,0,1,0,1,0,192,192,0,0,1,0,32,0))
    $writer.Write([int]$png.Length)
    $writer.Write([int]22)
    $writer.Write($png)
} finally { $writer.Dispose() }
$target = Join-Path $build 'visitor.txt'
[IO.File]::WriteAllText($target,$uri.AbsoluteUri)
$exe = Join-Path $build 'Booth2Lead-Kiosk.exe'
& $compiler /nologo /optimize+ /target:winexe /platform:anycpu /reference:System.Windows.Forms.dll /reference:System.Drawing.dll "/win32icon:$icon" "/out:$exe" "/resource:$target,VisitorUrl" "$PSScriptRoot\Kiosk.cs" "$PSScriptRoot\DisplayLayout.cs"
if ($LASTEXITCODE) {throw 'Windows launcher compilation failed.'}
$name = if ($Local) {'Booth2Lead-Kiosk-Local-Setup'} else {'Booth2Lead-Kiosk-Setup'}
& $inno /Q "/F$name" "$PSScriptRoot\Installer.iss"
if ($LASTEXITCODE) {throw 'Setup compilation failed.'}
Write-Output "Kiosk target $ShowUrl"
Write-Output (Join-Path $build "$name.exe")
