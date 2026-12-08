# 指南目录

[English](index.md) · [场景与快速开始](README.zh-CN.md)

Adapt ERP 是 DeepSeek Harness 里的 ERP 桌面工作区。中文界面是 ERP 助手，英文界面是 Adapt ERP，包名是 `@guosheng_047/dsh-erp`。每个站点的结果留在运行 dsh 的这台机器上。先读[场景](README.zh-CN.md#erp-还没有找得到的工作区时)，再读[安装](README.zh-CN.md#安装)和[第一次会话](README.zh-CN.md#快速开始)。[索引](README.zh-CN.md#索引如何工作)是控制器持有的深度 3 漫游，存在本地 SQLite 里，读取时是摘要加一页证据。ERP 写入留在获批的浏览器动作上。标准路径是原生 dsh。不依赖 Deskwork。插件自带浏览器是显式选项。

| 你要做的事 | 指南 |
| --- | --- |
| 看这个插件承接哪些 ERP 工作 | [场景](README.zh-CN.md#erp-还没有找得到的工作区时) |
| 安装并完成第一次会话 | [快速开始](README.zh-CN.md#快速开始) |
| 在 DSH Web 打开 ERP 助手 | [工作区](README.zh-CN.md#工作区) |
| 把 ERP 收成书签 | [配置](system-configuration.md) |
| 观察、批准写入、分享包 | [原生操作](native-and-sharing.md) |
| 读取索引或修订本地知识 | [知识](knowledge.md) |
| 备份或恢复 SQLite | [存储](storage.md) |
| 使用插件自带浏览器 | [受控浏览器](adaptive-learning.md) |
| 开发与测试 | [开发](development.md) |
| 发布安装包 | [发布](npm-publishing.md) |

上表描述的是当前产品。[ADR 0003](adr/0003-controller-bfs-index.md) 记录深度 3 索引的决定。[ADR 0004](adr/0004-bookmark-workspace-share-pack.md) 记录书签站点、工作区文件夹和分享包。其余决策留在 `docs/adr`，更早的规划留在 Git 历史里。
