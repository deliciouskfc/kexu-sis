# 课序 KeXu

香港中文大学（深圳）SIS 选课助手。可从一张预选课表开始，也可以输入专业、入学年份和学期，从教务处修读计划排出一周课表。

**[下载 Windows 工作台 1.6.0](https://github.com/deliciouskfc/kexu-sis/releases/download/v1.6.0/KeXu-Alice.exe)**　·　[Excel 预选模板](https://github.com/deliciouskfc/kexu-sis/releases/download/v1.6.0/KeXu-Plan.xlsx)　·　[Alice 插件 1.2.0](https://github.com/deliciouskfc/kexu-sis/releases/download/v1.6.0/kexu-sis-1.2.0.zip)　·　[全部下载与校验值](https://github.com/deliciouskfc/kexu-sis/releases/tag/v1.6.0)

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

如果当期目录里老师变更或无法确认，课序会提示核对，保留已有班次。课程要求、开放时间、先修资格和注册结果以学校系统为准。截图使用虚构课程和姓名。

![模拟课程的老师选择与周课表](docs/teacher-plan.png)

[完整操作说明](docs/usage.md) · [老师选择界面](docs/teacher-1150.png) · [测试范围与结果](docs/verification.md)

## 在 THZH Alice 中使用

解压插件包，将完整的 `kexu-sis` 文件夹放进 Alice 的外部插件目录。在武装舱点「重扫外部插件」并启用「课序」。支持 Alice 23.1.0 及以上、Node.js 22 及以上。

武装舱可读取修读计划并试排示例。将「本学期清单」复制到工作台，可带入课号和时间偏好。真实 SIS 查询和加车需要工作台或可信宿主提供的独立学校窗口。插件没有正式注册和退课操作。

[插件接口与示例](work/alice-market/plugins/kexu-sis/README.md) · [武装舱预览](docs/armory-teacher.png) · [Marketplace PR #1](https://github.com/thomasthzh/THZH-Alice-Marketplace/pull/1)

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
| [work/tests](work/tests) | 合成 SIS 页面和本地回归用例 |

这是独立的个人工具。仓库只收录应用、空白模板、公开教务资料的课程索引和模拟测试数据。请将个人课表、登录会话及导出结果保留在本机。
