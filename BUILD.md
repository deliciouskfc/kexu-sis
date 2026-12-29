# 课序 · Alice 工作台 1.7.0 本机构建

本包用于 Windows 10/11 x64。将它解压至 D 盘下新的独立文件夹，保留至少 256 MB 空间。需本机已有 Node.js 22 或更新版本、.NET Framework 4.8、Windows 元数据及 Edge WebView2 运行时。日常使用成品无需 Node.js。脚本不会安装 Alice 或改变 Alice 的配置。

## 构建 Windows 独立页版

用 Python 3.11 和 PowerShell 从仓库根目录运行以下命令。先编译工作台，再打包包含该程序的安装助手。构建只使用项目文件和 Windows 本机编译器，不运行安装程序。不要用测试宿主替代正式工作台。

~~~powershell
& .\rebuild.ps1
python -X utf8 tools/alice_plugin/package.py --desktop
~~~

`outputs/alice-page/KeXu-Alice-Page-1.4.0.exe` 包含已校验的工作台、图标、插件清单和 Windows 专用入口。安装助手先准备工作台，再将插件放进当前账户的 Alice 扫描目录。独立页版与纯卡片版共用插件 ID，两者不能同时安装。插件清单声明本机程序读取与启动能力，市场插件包不包含这些能力、启动模块或工作台。

在 [Alice 24.1 的 UI 注册器](https://github.com/thomasthzh/THZH-Alice/blob/cca3cb4c6e9e4147fa0f8ca9239c4f9b94bec56a/src/kernel/ui-registry.mjs) 中，外部插件只能提交声明式内容。独立页版从本机管理操作启动固定路径及摘要的工作台。课序自己的 WebView2 窗口以 Alice 为所有者，跟随桌面端客户区移动，也可分离。插件通过进程标准输入输出发送已验证的设置、课号和目标页，支持的页面是 `home`、`planner`、`late`。来自控制台的请求不能指定程序、文件、网址、SIS 操作或授权。工作台不监听端口，不接收管理令牌。

### 专项复验

构建安装助手后，可用下列命令验证 Windows 版及纯卡片版。将 `$alice` 设置为已下载的 THZH Alice 24.1.0 源码目录。测试插件只装在项目的临时目录。Windows 测试窗口使用专用的离线 WebView2 宿主和进程互斥锁，浏览器测试需要 Python Playwright 和 Edge。

~~~powershell
$alice = 'D:\Codex\THZH-Alice-24.1.0'
$testRoot = Join-Path (Get-Location) ('work\tmp\page-check-' + [guid]::NewGuid().ToString('N'))
$payload = Join-Path (Get-Location) 'work\tmp\workspace-payload-1.4.0.zip'
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory($payload, $testRoot)
$plugin = Join-Path $testRoot 'kexu-sis'
node tools/alice_workspace/route_test.mjs $plugin
node tools/alice_plugin/check-runtime.mjs $alice $plugin
node tools/alice_plugin/check-runtime.mjs $alice
Push-Location
try { & .\work\alice-desktop-build\build.ps1 -Qa } finally { Pop-Location }
python -X utf8 tools/alice_workspace/native_test.py
python -X utf8 tools/alice_workspace/page_test.py
~~~

如需生成[图文指南](docs/alice-workspace.md)的离线 HTML，安装 Python 包 `markdown-it-py` 和 `beautifulsoup4` 后运行 `python -X utf8 tools/alice_workspace/guide.py`。页面只嵌入仓库内的公开截图，所有链接均需手动点击。不需要联网加载字体或图片。

## 单独构建 Alice 24.1 插件

在项目根目录执行 `python -X utf8 tools/alice_plugin/package.py`。Windows 版需要 Python 3.11 及 .NET Framework 4.8 的 C# 编译器。成品位于 `outputs/alice-plugin/`，包括插件 ZIP、独立安装助手和 SHA-256 清单。加上 `--zip-only` 可只生成 ZIP。ZIP 固定文件清单、顺序、换行与时间戳。编译器写入的时间戳及模块标识会导致独立安装助手每次构建的摘要不同。

构建时使用 `work/tmp` 下的隔离文件夹验证安装与升级，不会改动本机 Alice。可额外运行 `node tools/alice_plugin/check-runtime.mjs <THZH-Alice-24.1.0-源码目录>` 测试外部插件的完整生命周期。可选第二个参数指定解压后的 `kexu-sis` 文件夹。所有运行时测试均使用独立的临时状态，禁止从测试进程联网。

## 重建工作台

在解压后的项目根目录运行 PowerShell 命令 `& .\rebuild.ps1`。脚本会在本目录内运行插件离线测试、使用内置的 esbuild 0.25.12 Windows x64 构建 Cordis 服务、装配桌面界面，最后以系统 C# 编译器生成 `outputs\KeXu-Alice.exe`。全程无需下载依赖。重复运行会重新生成本目录下的同名构建产物。

- `work/alice-market/plugins/kexu-sis/` 包含课序 1.3.0 的纯卡片入口和共享核心。工作台 1.7.0 内置该核心。Windows 独立页插件 1.4.0 在打包时额外加入 `tools/alice_workspace/desktop.mjs`。市场提交见 [PR #1](https://github.com/thomasthzh/THZH-Alice-Marketplace/pull/1)。单独测试可执行 `node --test work/alice-market/plugins/kexu-sis/plugin.test.mjs`。
- `work/alice-23/src/kernel/cordis.mjs` 为 [THZH Alice 23.1 内核](https://github.com/thomasthzh/THZH-Alice/blob/51c1f353a998715505c59013c29d7321d795aec0/src/kernel/cordis.mjs) 的本地副本。仅将内核及插件装入工作台，不启动代理服务。
- `work/src` 为原始 Windows 宿主，`work/desktop-alice` 为适配器、组件与装配脚本。修改后运行根目录的重建脚本，实际用于编译的合成源码位于 `work/alice-desktop-build/src`，请勿直接修改会在下一次构建时覆盖的合成文件。
- 附带 WebView2 SDK 1.0.3650.58 的必要组件、PDF.js 5.6.205、esbuild 0.25.12 运行构建所需的文件与相应的许可文件。Windows 编译器会写入新的时间戳及模块标识，复验时可比较 `build/page.html`、`build/sis.js`、`build/list.js`、`build/engine.js` 和各插件文件的哈希。

## 可选的浏览器回归

如本机已有带 Playwright 的 Python 3 和 Edge，可在重建后从项目根目录执行以下命令。除用于回放的示例清单外，未包含任何个人课表、学校会话或研究材料。

~~~powershell
$env:TEMP = (Resolve-Path .\work\tmp).Path
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
$env:PYTHONDONTWRITEBYTECODE = '1'
$env:PLAYWRIGHT_BROWSERS_PATH = (Join-Path (Get-Location) 'work\cache\playwright')
python work/desktop-alice/paste_test.py
python work/desktop-alice/late_test.py
python work/alice-desktop-build/tests/ui_test.py
python work/alice-desktop-build/tests/planner_browser.py
python work/alice-desktop-build/tests/cart-browser.py
python work/alice-desktop-build/tests/browser_test.py
~~~

插件自测涵盖同时间不同老师、同老师多个班、合教、辅导与实验班关联、课表导入及加车复核。浏览器用例还检查了七位教师检索、老师与班次冲突、保存后重新导入和 320 像素宽显示。Excel 模板位于 `work/src/plan.xlsx`，H–J 列分别对应讲课、辅导和实验老师。

补选的列表读取器由 `schedule-page.mjs` 同时提供给 Cordis 和 WebView2。构建后，`work/alice-desktop-build/build/list.js` 是原生宿主嵌入的独立读取器。补选专项测试回放中英文列表、嵌套页面、学期与筛选、预选差异、手动粘贴、执行前复查、部分通过、单次注册和成功后回读。界面截图写入 `work/alice-desktop-build/qa/`。

从项目根目录运行 `& .\outputs\KeXu-Alice.exe --late-add` 可直接进入补选。后面可附加一份本机预选课表或补选进度文件的完整路径。该入口不会启动普通导入的计时器。

上述回归只使用本机合成数据。个人真实选课须在工作台中核对目标学期与课程，登录和验证码由本人在学校窗口处理。
