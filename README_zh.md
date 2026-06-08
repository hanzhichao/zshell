# ZShell

一款现代化、跨平台的 SSH 客户端，基于 [Tauri 2](https://tauri.app/)、[Next.js 15](https://nextjs.org/) 和 [shadcn/ui](https://ui.shadcn.com/) 构建，灵感来源于 [Termius](https://termius.com/)。

![ZShell 界面截图](snapshot.png)

---

## 功能特性

- **多种认证方式** — 支持密码、私钥、私钥+密码短语三种 SSH 认证方式
- **流畅终端体验** — 基于 xterm.js，支持完整色彩、滚动回看与窗口自适应缩放
- **SFTP 文件管理器** — 浏览目录、上传/下载文件、新建文件夹、删除文件
- **主机分组** — 用自定义颜色的分组来整理管理您的服务器
- **表格 & 卡片双视图** — 在紧凑型表格视图与直观卡片视图之间自由切换
- **多主题支持** — 浅色、深色与跟随系统三种模式（默认浅色）
- **加密存储** — 密码与私钥在写入 SQLite 前经 AES-256-GCM 加密，安全可靠
- **原生桌面应用** — 借助 Tauri，在 macOS、Windows 和 Linux 上作为原生 App 运行

---

## 技术栈

| 层次 | 技术 |
|---|---|
| 桌面壳层 | Tauri 2 |
| 前端框架 | Next.js 15（App Router，静态导出） |
| UI 组件 | shadcn/ui + Tailwind CSS v4 + lucide-react |
| 终端渲染 | xterm.js v5 |
| 状态管理 | Zustand |
| 数据库 | SQLite（tauri-plugin-sql） |
| SSH / SFTP | ssh2（Rust） |
| 加密算法 | AES-256-GCM（aes-gcm，Rust） |

---

## 快速开始

### 前置依赖

- [Node.js](https://nodejs.org/) ≥ 20
- [pnpm](https://pnpm.io/)
- [Rust 工具链](https://rustup.rs/)（stable 版本）
- Tauri 系统依赖（[安装指南](https://tauri.app/start/prerequisites/)）

### 开发模式

```bash
# 安装依赖
pnpm install

# 启动开发模式（Next.js + Tauri 热重载）
pnpm tauri dev
```

### 生产构建

```bash
# macOS / Linux
pnpm tauri build

# macOS x86_64
pnpm tauri build --target x86_64-apple-darwin

# Windows（交叉编译）
pnpm tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc

# Android APK
pnpm tauri android init
pnpm tauri android build --apk

# iOS
pnpm tauri ios init
pnpm tauri ios build
```

构建产物输出至 `src-tauri/target/release/bundle/`。

---

## 目录结构

```
zshell/
├── src/                        # Next.js 前端
│   ├── app/                    # App Router 页面与布局
│   ├── components/
│   │   ├── layout/             # AppShell、侧边栏、标签栏、主题切换
│   │   ├── hosts/              # 主机列表、卡片、编辑弹窗、分组弹窗
│   │   ├── terminal/           # 终端面板（xterm.js）
│   │   ├── sftp/               # 文件管理器（上传 / 下载）
│   │   ├── providers/          # ThemeProvider
│   │   └── ui/                 # shadcn 组件库
│   ├── lib/
│   │   ├── db.ts               # SQLite CRUD 工具函数
│   │   ├── store.ts            # Zustand 全局状态
│   │   └── types.ts            # TypeScript 类型定义
│   └── styles/globals.css
└── src-tauri/                  # Rust 后端
    ├── src/
    │   ├── lib.rs              # Tauri 命令（SSH、SFTP、加密）
    │   └── crypto.rs           # AES-256-GCM 加密模块
    └── capabilities/           # Tauri 权限配置
```

---

## 安全说明

- 凭据**绝不以明文存储**。密码和私钥在写入数据库前，使用 AES-256-GCM 算法加密，加密密钥保存于操作系统的应用数据目录中。
- 加密密钥在首次启动时随机生成并本地存储，**永远不会离开您的设备**。
- 所有网络连接由 Rust 端的 `ssh2` crate 直接建立，凭据不经过 WebView 层传输。

---

## 开源协议

MIT
