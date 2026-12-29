$ErrorActionPreference='Stop'
$project=$PSScriptRoot
if ([System.IO.Path]::GetPathRoot($project) -ne 'D:\') {throw 'Extract this project to D: first.'}
if((Get-PSDrive -Name D).Free -lt 256MB){throw 'Keep 256 MB free on D:.'}
$env:TEMP=Join-Path $project 'work\tmp'
$env:TMP=$env:TEMP
$env:TMPDIR=$env:TEMP
$env:XDG_CACHE_HOME=Join-Path $project 'work\cache'
$env:NPM_CONFIG_CACHE=Join-Path $project 'work\cache\npm'
$env:DOTNET_CLI_HOME=Join-Path $project 'work\cache\dotnet'
$env:NUGET_PACKAGES=Join-Path $project 'work\cache\nuget'
$env:DOTNET_NOLOGO='1'
$env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
$env:ESBUILD_BINARY_PATH=Join-Path $project 'work\format\node_modules\@esbuild\win32-x64\esbuild.exe'
New-Item -ItemType Directory -Path $env:TEMP,$env:XDG_CACHE_HOME,(Join-Path $project 'outputs') -Force | Out-Null
Push-Location -LiteralPath $project
try {
  & node --test work/alice-market/plugins/kexu-sis/plugin.test.mjs
  if ($LASTEXITCODE -ne 0) {throw 'Plugin tests failed.'}
  & node work/desktop-alice/assemble.mjs
  if ($LASTEXITCODE -ne 0) {throw 'AL-1S bundle failed.'}
  & node work/desktop-alice/browser-cases.mjs
  if ($LASTEXITCODE -ne 0) {throw 'Test bundle failed.'}
  & (Join-Path $project 'work\alice-desktop-build\build.ps1')
  if ($LASTEXITCODE -ne 0) {throw 'Desktop build failed.'}
  $exe=Join-Path $project 'outputs\KeXu-Alice.exe'
  Copy-Item -LiteralPath (Join-Path $project 'work\alice-desktop-build\build\KeXu.exe') -Destination $exe -Force
  Get-FileHash -LiteralPath $exe -Algorithm SHA256
}finally{Pop-Location}
