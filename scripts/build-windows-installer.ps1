$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$taskRuntime = Join-Path $taskRoot '.local-runtime/libretv-remake'
$taskStage = Join-Path $taskRoot '.local-runtime/windows-installer'
$taskOutput = Join-Path $taskRoot 'dist'
& node (Join-Path $taskRoot 'remake/build-desktop.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Desktop build failed.' }
New-Item -ItemType Directory -Force -Path $taskStage,$taskOutput | Out-Null

# Only application files enter the payload; logs and user profiles stay on this machine.
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZipPath = Join-Path $taskStage 'payload.zip'
$taskStream = [IO.File]::Open($taskZipPath,[IO.FileMode]::Create)
$taskZip = New-Object IO.Compression.ZipArchive($taskStream,[IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($taskFile in Get-ChildItem -LiteralPath $taskRuntime -File -Recurse) {
        $taskRelative = $taskFile.FullName.Substring($taskRuntime.Length + 1).Replace('\','/')
        if ($taskFile.Extension -eq '.log' -or $taskRelative -match '(^|/)(\.env|User Data|Cache)(/|$)') { continue }
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($taskZip,$taskFile.FullName,$taskRelative,[IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally { $taskZip.Dispose(); $taskStream.Dispose() }

$taskInstallScript = @'
$ErrorActionPreference = 'Stop'
try {
    $installPath = Join-Path $env:LOCALAPPDATA 'Programs/LibreTV'
    $running = Get-Process -Name 'LibreTV Remake' -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($installPath + '\',[StringComparison]::OrdinalIgnoreCase) }
    if ($running) { throw 'Close LibreTV and run this installer again.' }
    New-Item -ItemType Directory -Force -Path $installPath | Out-Null
    Expand-Archive -LiteralPath (Join-Path $PSScriptRoot 'payload.zip') -DestinationPath $installPath -Force
    $exe = Join-Path $installPath 'LibreTV Remake.exe'
    if (!(Test-Path -LiteralPath $exe)) { throw 'Application executable is missing.' }
    $shell = New-Object -ComObject WScript.Shell
    foreach ($folder in @([Environment]::GetFolderPath('Desktop'),[Environment]::GetFolderPath('Programs'))) {
        $shortcut = $shell.CreateShortcut((Join-Path $folder 'LibreTV.lnk'))
        $shortcut.TargetPath = $exe
        $shortcut.WorkingDirectory = $installPath
        $shortcut.Description = 'LibreTV'
        $shortcut.Save()
    }
    Write-Host 'LibreTV installed. Use the LibreTV shortcut on your desktop.'
    exit 0
} catch {
    Write-Host ('Installation failed: ' + $_.Exception.Message) -ForegroundColor Red
    Read-Host 'Press Enter to close'
    exit 1
}
'@
[IO.File]::WriteAllText((Join-Path $taskStage 'install.ps1'),$taskInstallScript,[Text.UTF8Encoding]::new($true))
[IO.File]::WriteAllText((Join-Path $taskStage 'install.cmd'),"@echo off`r`npowershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File `"%~dp0install.ps1`"`r`nexit /b %errorlevel%`r`n",[Text.Encoding]::ASCII)
$taskFinalInstaller = Join-Path $taskOutput 'LibreTV-Setup-Windows-x64.exe'
$taskInstaller = Join-Path $taskOutput 'LibreTV-Setup-Windows-x64.build.exe'
if (Test-Path -LiteralPath $taskInstaller) { Remove-Item -LiteralPath $taskInstaller -Force }
$taskSed = @"
[Version]
Class=IEXPRESS
SEDVersion=3
[Options]
PackagePurpose=InstallApp
ShowInstallProgramWindow=1
HideExtractAnimation=0
UseLongFileName=1
InsideCompressed=0
CAB_FixedSize=0
CAB_ResvCodeSigning=0
RebootMode=N
InstallPrompt=%InstallPrompt%
DisplayLicense=%DisplayLicense%
FinishMessage=%FinishMessage%
TargetName=%TargetName%
FriendlyName=%FriendlyName%
AppLaunched=%AppLaunched%
PostInstallCmd=%PostInstallCmd%
AdminQuietInstCmd=%AdminQuietInstCmd%
UserQuietInstCmd=%UserQuietInstCmd%
SourceFiles=SourceFiles
[Strings]
InstallPrompt=
DisplayLicense=
FinishMessage=LibreTV installed. Open LibreTV from your desktop.
TargetName=$taskInstaller
FriendlyName=LibreTV Setup
AppLaunched=install.cmd
PostInstallCmd=<None>
AdminQuietInstCmd=
UserQuietInstCmd=
FILE0="payload.zip"
FILE1="install.ps1"
FILE2="install.cmd"
[SourceFiles]
SourceFiles0=$taskStage\
[SourceFiles0]
%FILE0%=
%FILE1%=
%FILE2%=
"@
$taskSedPath = Join-Path $taskStage 'installer.sed'
[IO.File]::WriteAllText($taskSedPath,$taskSed,[Text.Encoding]::ASCII)
$taskProcess = Start-Process -FilePath "$env:WINDIR/System32/iexpress.exe" -ArgumentList @('/N','/Q',$taskSedPath) -WindowStyle Hidden -Wait -PassThru
if ($taskProcess.ExitCode -ne 0) { throw "IExpress failed: $($taskProcess.ExitCode)" }
if (!(Test-Path -LiteralPath $taskInstaller) -or (Get-Item -LiteralPath $taskInstaller).Length -lt 1MB) { throw 'Installer creation failed.' }
Move-Item -LiteralPath $taskInstaller -Destination $taskFinalInstaller -Force
$taskHash = (Get-FileHash -LiteralPath $taskFinalInstaller -Algorithm SHA256).Hash
[IO.File]::WriteAllText((Join-Path $taskOutput 'LibreTV-Setup-Windows-x64.sha256'),"$taskHash  LibreTV-Setup-Windows-x64.exe`n")
if ((Resolve-Path -LiteralPath $taskStage).Path.StartsWith((Resolve-Path -LiteralPath $taskRoot).Path + [IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) {
    Remove-Item -LiteralPath $taskStage -Recurse -Force
}
Write-Output $taskFinalInstaller
Write-Output "SHA256: $taskHash"
