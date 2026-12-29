# 课序 · Alice 工作台 1.6.0 本机构建

本包用于 Windows 10/11 x64。将它解压至 D 盘下新的独立文件夹，保留至少 256 MB 空间。需本机已有 Node.js 22 或更新版本、.NET Framework 4.8、Windows 元数据及 Edge WebView2 运行时。日常使用成品无需 Node.js。脚本不会安装 Alice 或改变 Alice 的配置。

## 单独构建 Alice 24.1 插件

在项目根目录执行 `python -X utf8 tools/alice_plugin/package.py`。Windows 版需要 Python 3.11 及 .NET Framework 4.8 的 C# 编译器。成品位于 `outputs/alice-plugin/`，包括插件 ZIP、独立安装助手和 SHA-256 清单。加上 `--zip-only` 可只生成 ZIP。ZIP 固定文件清单、顺序、换行与时间戳。编译器写入的时间戳及模块标识会导致独立安装助手每次构建的摘要不同。

构建时使用 `work/tmp` 下的隔离文件夹验证安装与升级，不会改动本机 Alice。可额外运行 `node tools/alice_plugin/check-runtime.mjs <THZH-Alice-24.1.0-源码目录>` 测试外部插件的完整生命周期。可选第二个参数指定解压后的 `kexu-sis` 文件夹。所有运行时测试均使用独立的临时状态，禁止从测试进程联网。

## 重建工作台

在解压后的项目根目录运行 PowerShell 命令 `& .\rebuild.ps1`。脚本会在本目录内运行插件离线测试、使用内置的 esbuild 0.25.12 Windows x64 构建 Cordis 服务、装配桌面界面，最后以系统 C# 编译器生成 `outputs\KeXu-Alice.exe`。全程无需下载依赖。重复运行会重新生成本目录下的同名构建产物。

- `work/alice-market/plugins/kexu-sis/` 包含完整的课序 1.3.0 插件（已发布工作台 1.6.0 内置 1.2.0）。市场提交见 [PR #1](https://github.com/thomasthzh/THZH-Alice-Marketplace/pull/1)。独立插件可执行 `node --test work/alice-market/plugins/kexu-sis/plugin.test.mjs`。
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
