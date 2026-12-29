# 课序 KeXu

香港中文大学（深圳）SIS 选课助手。可从一张预选课表开始，也可以输入专业、入学年份和学期，从教务处修读计划排出一周课表。

**[下载 Alice 独立页安装助手](https://github.com/deliciouskfc/kexu-sis/releases/download/v1.7.0/KeXu-Alice-Page-1.4.0.exe)**　·　[图文教程](docs/alice-workspace.md)　·　[单独运行工作台 1.7.0](https://github.com/deliciouskfc/kexu-sis/releases/download/v1.7.0/KeXu-Alice.exe)　·　[Excel 模板](https://github.com/deliciouskfc/kexu-sis/releases/download/v1.7.0/KeXu-Plan.xlsx)　·　[全部下载与校验值](https://github.com/deliciouskfc/kexu-sis/releases/tag/v1.7.0)

## 在 Alice 里打开课序

已经安装独立页版时，在 **左侧「课序」→「打开工作台」** 即可进入。按 **Ctrl + K** 搜索「课序」，也能直接进快速排课或补选。工作台沿用原先的紫白色界面。

![Alice 中的三个入口](docs/alice-page/launch.png)

第一次安装只需下载上面的安装助手。它包含插件 1.4.0 和完整工作台 1.7.0。安装后在 THZH Alice 24.1 的「插件中心 → 已安装」点「重扫外部插件」，启用课序。学校登录、验证码和真实班次查询仍使用独立的 SIS 窗口。

![在 Alice 内容区打开的课序工作台，左上方可返回 Alice 或分离为独立窗口](docs/alice-page/workspace-home.png)

- 在 Alice 卡片选完课后点 **本学期清单 → 带入排课**。专业、入学年份、学期、课号和时间偏好会一起传入。已有排课草稿时可保留原来的选择。
- 点 **返回 Alice** 暂时收起工作台，再点「打开工作台」接着编辑。需要并排查看时点 **独立窗口**，用 **贴回 Alice** 恢复。退出、重载或升级前请保存方案。
- Windows 版用 WebView2 跟随 Alice 桌面窗口。找不到可用的 Alice 主窗口时会单独打开。无需修改 Alice 主程序。纯卡片版的安装方式见下文。

## 加退课周补选 · Late Add

**先打开「Late Add 补选」，再导入原预选表。** 核对学期后点「读取 SIS 正式课表」。工作台只勾选当前缺少的课程，保留同课其他班和候补位置。退选记录要单独勾选，已申请的课可标记为申请中。

默认只加车并验证。正式注册需在 Windows 工作台选择「验证通过后正式补选」并单次授权。执行前重读正式课表，状态变了会先更新清单。学校返回全部注册成功后，再读一次正式课表确认结果。支持[保存进度、导出结果和查看学院申请流程](docs/usage.md#加退课周补选)。

![Late Add 离线测试场景，展示同课不同班、候补、退选和申请中的处理](docs/late-partial.png)

## 开始使用

工作台适用于 Windows 10/11 x64，需 Edge WebView2 运行时和至少 256 MB 可用的 D 盘空间。已内置 AL-1S Cordis 和课序插件，可直接运行 `KeXu-Alice.exe`。首次使用可先点「试用示例」。

| 想做什么 | 操作 |
| --- | --- |
| 按专业排课 | 打开「快速排课」，填写专业、入学年和学期，读取修读计划，选择专业方向、选修课和体育项目 |
| 避开早课或周五 | 勾选「不要早八」或「周五没课」，按需增加禁排时段，再生成课表。「不要早八」会排除 10 点前开始的课 |
| 换一位老师 | 点课程旁的「选老师 / 班次」，讲课、辅导和实验可独立选择。只指定老师时会自动匹配这位老师的班次 |
| 导入预选课表 | 拖入 XLSX、CSV、TSV、TXT、JSON、ICS、截图或 PDF，也可直接粘贴。Excel 的 H、I、J 列可填老师的 SIS 完整姓名 |
| 将方案加入购物车 | 核对学期和老师，选「采用此方案」更新本机清单，再执行加车和验证。学校登录与验证码在独立的 SIS 窗口完成 |

> [!IMPORTANT]
> 普通导入默认开启「导入后自动开始」。班次明确且无警告的文件或粘贴内容会在 6 秒后开始加车并验证。只想预览时，请先关闭自动开始。补选模式没有倒计时。加车和验证均不代表注册成功。

如果当期目录里老师变更或无法确认，课序会提示核对，保留已有班次。课程要求、开放时间、先修资格和注册结果以学校系统为准。下图的教师和班次来自离线测试。

![模拟课程的老师选择与周课表](docs/teacher-plan.png)

[完整操作说明](docs/usage.md) · [老师选择界面](docs/teacher-1150.png) · [测试范围与结果](docs/verification.md)

## 仅使用 Alice 卡片插件 1.3.0

该版本只在 Alice 内显示卡片，不启动本机程序。它与独立页版共用插件 ID，二选一安装。需要直接打开完整界面时使用上方独立页版。

[安装助手](https://github.com/deliciouskfc/kexu-sis/releases/download/plugin-v1.3.0/KeXu-Alice-Plugin-1.3.0.exe) · [纯插件 ZIP](https://github.com/deliciouskfc/kexu-sis/releases/download/plugin-v1.3.0/kexu-sis-1.3.0.zip) · [图文教程](docs/alice-plugin.md) · [市场 PR #1](https://github.com/thomasthzh/THZH-Alice-Marketplace/pull/1)

1. 安装插件 1.3.0 后，在「插件中心 → 已安装」点「重扫外部插件」，启用课序。旧版 1.2.0 缺少 Alice 24.1 要求的图标。
2. 点「详情」保存专业、入学年份、学期和偏好。从左侧「课序」进入，点「读取修读计划」选方向、体育项目和替代课。
3. 复制完整的「本学期清单」，在 Windows 工作台按 Ctrl+V 进入快速排课。查真实班次、选老师、加车和补选均在工作台完成。

![Alice 24.1 中的课序首页](docs/alice-241/home-card.png)

[插件接口与示例](work/alice-market/plugins/kexu-sis/README.md) · [插件验收记录](docs/alice-plugin-tests.md)

## 开发与验证

将仓库克隆到 D 盘，按 [构建说明](BUILD.md) 准备环境。项目带有离线重建所需的固定版本依赖。构建命令会先执行插件测试，完成后生成 `outputs\KeXu-Alice.exe`。

```powershell
git clone https://github.com/deliciouskfc/kexu-sis.git D:\Codex\kexu-sis
Set-Location -LiteralPath D:\Codex\kexu-sis
& .\rebuild.ps1
```

单独运行插件测试可用 `node --test work/alice-market/plugins/kexu-sis/plugin.test.mjs`。

| 目录 | 内容 |
| --- | --- |
| [work/src](work/src) | Windows 宿主、交互界面、班次读取和导入 |
| [work/alice-market/plugins/kexu-sis](work/alice-market/plugins/kexu-sis) | 课序 Cordis 插件及其离线测试 |
| [work/desktop-alice](work/desktop-alice) | 工作台与 Cordis 的连接、构建和浏览器测试 |
| [tools/alice_workspace](tools/alice_workspace) | 独立页入口、通信与页面回归测试 |
| [work/tests](work/tests) | 合成 SIS 页面和本地回归用例 |

这是独立的个人工具。仓库只收录应用、空白模板、公开教务资料的课程索引和模拟测试数据。请将个人课表、登录会话及导出结果保留在本机。
