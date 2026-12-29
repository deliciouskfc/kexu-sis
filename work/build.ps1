param([switch]$Qa,[switch]$PublicCheck,[switch]$Publish)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new()
if ([IO.Path]::GetPathRoot($PSScriptRoot) -ne 'D:\') { throw 'Build this package on D:.' }
if ((Get-PSDrive -Name D).Free -lt 256MB) { throw 'At least 256 MB free on D: is required.' }
$buildFolder=Join-Path $PSScriptRoot 'build'
$outputFolder=Join-Path (Split-Path $PSScriptRoot -Parent) 'outputs'
$env:TEMP=Join-Path $PSScriptRoot 'tmp'
$env:TMP=$env:TEMP
$env:TMPDIR=$env:TEMP
$env:XDG_CACHE_HOME=Join-Path $PSScriptRoot 'cache'
New-Item -Path $buildFolder,$env:TEMP,$outputFolder -ItemType Directory -Force | Out-Null
$utf=[System.Text.UTF8Encoding]::new($false)
function Read-KeXuAsset([string]$file){return [IO.File]::ReadAllText((Join-Path $PSScriptRoot $file),$utf)}
$css=(Read-KeXuAsset 'src\ui\ui.css')+[Environment]::NewLine+(Read-KeXuAsset 'src\ui\planner.css')
$css+=[Environment]::NewLine+(Read-KeXuAsset 'src\ui\late.css')
$planner=Read-KeXuAsset 'src\ui\planner.html'
$late=Read-KeXuAsset 'src\ui\late.html'
$planning=(('curriculum','schedule','planning','planner-ui','late') | ForEach-Object { Read-KeXuAsset "src\ui\$_.js" }) -join [Environment]::NewLine
$plan=Read-KeXuAsset 'src\ui\plan.js'
$runner=Read-KeXuAsset 'src\ui\runner.js'
$app=Read-KeXuAsset 'src\ui\app.js'
$site=Read-KeXuAsset 'tests\site.js'
$adapter=Read-KeXuAsset 'src\ui\sis-page.js'
$reader=($adapter -split "if\(typeof module")[0].Trim()
$lf=[Environment]::NewLine
$demo="function makeDemo(document){const location={origin:'https://sis.cuhk.edu.cn',pathname:'/psc/csprd/EMPLOYEE/HRMS/c/SA_LEARNER_SERVICES_2.SSR_SSENRL_CART.GBL'};"+$lf+$reader+$lf+$site+$lf+"const demo=fakeSchool(document);return async(op,data)=>{if(op==='open'||op==='navigate'){demo.terms();return true;} if(op==='scan'||op==='act')return sisPage({op,...data});return true;};}"+$lf
$html=(Read-KeXuAsset 'src\ui\index.html').Replace('<!--PLANNER-->',$planner).Replace('<!--LATE-->',$late).Replace('/*STYLE*/',$css).Replace('/*CODE*/',($plan+$lf+$runner+$lf+$demo+$lf+$planning+$lf+$app))
[IO.File]::WriteAllText("$buildFolder\page.html",$html,$utf)
[IO.File]::WriteAllText("$buildFolder\sis.js",$reader,$utf)
[IO.File]::WriteAllText("$buildFolder\list.js",(Read-KeXuAsset 'src\ui\list-page.js'),$utf)
if (!(Test-Path -LiteralPath 'src\app.ico')){& "$PSScriptRoot\icon.ps1"}
$fxDir='C:\Windows\Microsoft.NET\Framework64\v4.0.30319'
$compiler="$fxDir\csc.exe"
$refs = @('Windows.Foundation','Windows.Media','Windows.Graphics','Windows.Storage','Windows.Globalization','Windows.Data','Windows.System','Windows.Security') | ForEach-Object { '/r:C:\Windows\System32\WinMetadata\'+$_+'.winmd' }
$refs+=@('/r:System.Runtime.WindowsRuntime.dll','/r:System.Runtime.dll','/r:System.Runtime.InteropServices.WindowsRuntime.dll','/r:System.Threading.Tasks.dll','/r:System.Threading.dll','/r:System.Collections.dll','/r:System.IO.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll','/r:System.Xml.Linq.dll','/r:System.Web.Extensions.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll')
$refs+=@('/r:deps\Microsoft.Web.WebView2.WinForms.dll','/r:deps\Microsoft.Web.WebView2.Core.dll')
$refs+=@('/resource:build\page.html,page.html','/resource:build\sis.js,sis.js','/resource:build\list.js,list.js','/resource:deps\LICENSE.txt,license','/resource:deps\NOTICE.txt,notice')
foreach($lib in 'Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll'){$refs+="/resource:deps\$lib,$lib"}
$refs+='/resource:src\plan.xlsx,plan.xlsx'
$refs+=@('/resource:deps\pdf.min.mjs,pdf.min.mjs','/resource:deps\pdf.worker.min.mjs,pdf.worker.min.mjs','/resource:deps\pdfjs-LICENSE.txt,pdfjs.license')
$sources=@('src\Start.cs','src\MainForm.cs','src\AlicePage.cs','src\School.cs','src\Import.cs','src\Registry.cs')
$name='KeXu.exe'
if($Qa -or $PublicCheck){
 New-Item -ItemType Directory -Force -Path 'qa'|Out-Null
 $sources+='tests\Acceptance.cs'
 $refs+='/define:ACCEPTANCE'
 if($PublicCheck){$refs+='/define:PUBLICCHECK';$name='PublicCheck.exe'}else{$name='OfflineTest.exe'}
}
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /utf8output /win32icon:src\app.ico /win32manifest:src\app.manifest /out:build\$name @refs @sources
if($LASTEXITCODE -ne 0){throw 'Build failed.'}
if($Publish -and !$Qa -and !$PublicCheck){
 Copy-Item -LiteralPath "$buildFolder\$name" -Destination "$outputFolder\KeXu-SIS.exe" -Force
}
Get-Item -LiteralPath "$buildFolder\$name" | Format-List FullName,Length
