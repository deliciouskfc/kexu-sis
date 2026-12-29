# 课序插件 1.3.0 · Alice 24.1.0 适配验收

验证日期为 2026 年 12 月 29 日。插件在隔离目录中安装和启停。没有写入日常 Alice 配置或通过真实 SIS 账户选课。

## 依据

- [Alice 24.1.0 外部加载器](https://github.com/thomasthzh/THZH-Alice/blob/cca3cb4c6e9e4147fa0f8ca9239c4f9b94bec56a/src/kernel/plugin-loader.mjs)和[图标规范](https://github.com/thomasthzh/THZH-Alice/blob/cca3cb4c6e9e4147fa0f8ca9239c4f9b94bec56a/src/kernel/plugin-icon.mjs)要求清单包含 `id`、`version`、`entry`、`icon`，并验证文件。对照组 1.2.0 扫描被拒绝，返回 `missing-plugin-icon`。新版声明 `apiVersion: 1`、独立页面和五项设置，附本地图标。
- [官方插件 UI](https://github.com/thomasthzh/THZH-Alice/blob/cca3cb4c6e9e4147fa0f8ca9239c4f9b94bec56a/src/ui/plugin-ui.mjs)使用声明式表单、独立标签和受限卡片。配置经宿主合并，课序兼容旧版嵌套时间条件。每张卡片最多四个动作，不注入 HTML、CSS 或脚本。
- [市场清单规范](https://github.com/thomasthzh/THZH-Alice-Marketplace/blob/3ee346ddd7bc89e950b96fd82c368d5553e43768/schemas/plugin-manifest.schema.json)与[官方 SDK](https://github.com/thomasthzh/THZH-Alice-Marketplace/blob/3ee346ddd7bc89e950b96fd82c368d5553e43768/sdk/index.d.ts)。使用上游构建器更新索引和图标摘要，保留原信任名单、校验代码和发布签名。官方上架需维护者审核并重新签发。

## 实测范围

| 路径 | 结果 |
| --- | --- |
| 插件单测 | Node.js 22.24.0 通过 42 项离线测试。覆盖旧偏好、无效学期、请求过期、切换时保留选择和卸载回收 |
| 市场检查 | 本地索引同步、严格校验和 verify-all 共 7 项门禁通过。官方发布流程独立于本地检查 |
| 三版内核 | 在 23.1.0、24.0.0 和 24.1.0 官方加载器上验证重扫、启停、重载和服务回收。新版额外核对图标、导航、重启后配置和无效值回滚。32 条接口均位于插件自己的管理员路径 |
| 桌面控制台 | 在 Edge 载入 Windows 版 Alice 24.1.0 随附的界面文件，接入官方内核、HTTP 管理路由、事件流和隔离测试状态。测试重扫、启用、详情、保存、左侧导航、命令搜索、断网提示和重试。未接入日常代理与个人会话 |
| 页面布局 | 实测浅、深主题和 1220、390、320 像素窗口。按钮分组、老师切换、体育班别编号、清单复制通过。离线 HTML 教程另测 1300、740、390 和 320 像素宽度 |
| 官网 | 在线查询教务处发布的 45 条专业目录记录。金融工程 2026 级第二学期返回量化金融、金融科技两个方向和 23 个体育项目。截图的交互测试使用同源公开手册的本机回放，内容可能随学校发布变化 |
| 工作台 | 从新版卡片选取实际文本，触发已发布 1.6.0 工作台页面的粘贴事件。6 门课、体育班别和两项偏好完整，缺行拒绝。未改写系统剪贴板。另以 1.3.0 插件重新构建工作台并通过粘贴、补选、界面、排课、97 个插件购物车用例和 110 个工作台浏览器用例 |
| 安装与交付 | 比对纯插件 ZIP 的 22 个文件、市场索引和安装助手内嵌 ZIP。临时目录内验证中文路径、首次安装、重复安装、旧版备份、拒绝其他插件、拒绝降级及市场管理冲突 |

购物车、补选、注册和候补测试均使用本地模拟 SIS 页面或数据，未测试真实抢课成功率。公开资料只用于修读建议。个人登录、学期资格、余量与最终结果以学校为准。

## 复验入口

- 在本仓库执行 `node --test work/alice-market/plugins/kexu-sis/plugin.test.mjs`，再执行 `node tools/alice_plugin/check-runtime.mjs <Alice-24.1.0-源码目录>`。后者使用项目临时目录，不读取日常插件。
- 在 Marketplace 的 [PR #1](https://github.com/thomasthzh/THZH-Alice-Marketplace/pull/1) 分支根目录执行 `node scripts/build-registry.mjs --check`、`node scripts/validate-registry.mjs --strict` 和 `node scripts/verify-all.mjs`。
- 构建和离线界面测试见[构建说明](../BUILD.md)。[安装和使用](alice-plugin.md)。
