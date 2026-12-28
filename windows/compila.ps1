$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
dotnet publish Presenze.csproj -c Release -o app
if ($LASTEXITCODE) { exit 1 }
Remove-Item app\*.xml, app\Microsoft.Web.WebView2.Wpf.dll -ErrorAction SilentlyContinue
Invoke-WebRequest 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile MicrosoftEdgeWebview2Setup.exe
$f = Get-AuthenticodeSignature MicrosoftEdgeWebview2Setup.exe
if ($f.Status -ne 'Valid' -or $f.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') { throw 'WebView2: firma non valida' }
$iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (-not (Test-Path $iscc)) { choco install innosetup -y --no-progress }
& $iscc installa.iss
if ($LASTEXITCODE) { exit 1 }
Get-ChildItem -Recurse app, uscita | Select-Object FullName, Length | Format-Table -AutoSize
