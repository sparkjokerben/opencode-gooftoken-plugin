# opencode-gooftoken-plugin

为 [OpenCode](https://opencode.ai) 提供 GoofToken 集成：GoofToken 账号登录、额度、模型目录与默认模型，以及 `gt-search` 网页搜索。

本包只做 OpenCode 侧接入，**不包含远控**。它不打印、不记录 API Key，也不会把 Key 写进 `opencode.json`。

## 目标版本

- OpenCode **2.x** 原生插件，按 `@opencode/plugin` **2.5.1** 的 API 开发；运行时由 OpenCode 宿主提供该模块（本包不重复安装）。
- 另提供 **1.x 尽力兼容入口**（`./v1`）。它只覆盖登录、provider 与模型配置；1.x 的运行时、TUI 与搜索能力未验证。
- OpenCode 1.x 与 2.x 的插件 API 不兼容，不要混用入口。

## 安装

### 本地目录（本仓库开发）

先构建：

```bash
pnpm --filter opencode-gooftoken-plugin build
```

然后在 `~/.config/opencode/opencode.jsonc` 或项目 `opencode.jsonc` 中把**构建后的包目录**加到 `plugins`：

```jsonc
{
  "plugins": [
    {
      "package": "/absolute/path/to/packages/opencode-gooftoken-plugin",
      "options": {
        "search": true,
        "autoDefaultModel": true
      }
    }
  ]
}
```

本地路径必须指向目录；未构建时 `dist/` 不存在，插件会加载失败。加入后重启 OpenCode（或按 OpenCode 文档重载插件）。

也可以放入自动发现目录：把包目录链接/复制到 `.opencode/plugins/`（项目级）或 `~/.config/opencode/plugins/`（全局）。包内的 `package.json` 会通过 `exports` 找到 `.`、`./tui`、`./rpc` 与 `./gui-experimental`。

### npm 包

发布后可按 OpenCode 2 的包方式安装（公开仓为 `https://github.com/sparkjokerben/opencode-gooftoken-plugin`，npm 包名 `opencode-gooftoken-plugin`）：

```bash
opencode plugin add opencode-gooftoken-plugin
```

或写入配置：

```jsonc
{
  "plugins": ["opencode-gooftoken-plugin@0.1.0"]
}
```

本包没有 radicle/远控依赖，也不需要设置 `GOOFTOKEN_API_KEY` 才能启动；环境变量只是可选的凭据来源。

### 配置项

| 选项 | 默认 | 说明 |
| --- | --- | --- |
| `search` | `true` | 注册 GoofToken 搜索 provider 与工具 |
| `autoDefaultModel` | `true` | 把核心状态里的默认模型应用到 OpenCode |
| `statePath` | `~/.gooftoken/opencode/state.json` | 核心状态文件 |
| `issuerUrl` | `https://www.gooftoken.cloud` | OIDC issuer |
| `gatewayUrl` | `https://code.gooftoken.cloud` | 网关地址 |
| `clientId` | `opencode-gooftoken-plugin` | OIDC client_id |

`issuerUrl` / `gatewayUrl` 只允许 HTTPS；`http` 仅接受 loopback，便于本地开发。

## 登录

### OpenCode 2（推荐）

1. 启动 OpenCode，打开 `/connect` 或集成列表。
2. 选择 **GoofToken**，然后选择：
   - **使用 GoofToken 账号登录（设备授权）**：插件显示授权链接与验证码；浏览器确认后自动完成。
   - **粘贴 GoofToken API Key**：使用手动 Key。
   - 若设置了 `GOOFTOKEN_API_KEY`，环境变量方式也会出现在连接列表。
3. 登录成功后，插件会向 GoofToken 服务端 provision（或复用）AI API Key，并把它写入 OpenCode 的凭据存储（SQLite credential 表），同时把账号与模型选择写入 `~/.gooftoken/opencode/state.json`。

OpenCode 模型 provider 通过 integration `gooftoken` 解析凭据，`opencode.json` 里不需要、也不应该出现 Key。

也可以在启动 OpenCode 前用 CLI 登录：

```bash
node ./dist/cli.js login
# 或安装 bin 后：gooftoken-opencode login
```

CLI 会写入 `~/.gooftoken/opencode/state.json`。OpenCode 启动时若发现本机状态中有凭据、而 OpenCode 凭据库还没有连接，会把它同步为 `gooftoken` 集成的一个 Key 连接。CLI 的 `status`、`usage`、`models`、`search`、`statusline`、`mcp` 与核心一致。

退出登录：在 OpenCode 中断开 `gooftoken` 集成；插件会尽力调用核心 `logout`。也可运行 `gooftoken-opencode logout` 清理本机状态。

## 模型

OpenCode provider ID 为 `gooftoken`，模型 ID 直接使用网关返回的调用 ID，例如 `deepseek-v4.1-pro-standard`。

- provider 暴露当前账号可见的完整模型目录；网关模型目录变化后插件会重新加载（登录、切换模型、凭据事件或 `/gooftoken refresh` 时）。
- 首次登录后，插件会把核心推荐档位（按核心的分组与档位逻辑）保存为默认模型，并设置 OpenCode 默认模型；`autoDefaultModel: false` 可关闭。
- 用 OpenCode 自带的 `/models` 选择器可以切换模型。用 `/gooftoken models` 或工具 `gooftoken_select_model` 切换时，插件也会更新 GoofToken 核心状态中的默认模型。
- 模型能力（上下文窗口、输出上限、图片输入）来自核心目录映射；缺失时使用核心默认值。

### 工具

插件注册 `gooftoken` 命名空间工具，agent 可调用：

- `gooftoken_status`：登录、账号、网关与模型选择状态（不含 Key）
- `gooftoken_usage`：额度与周期用量
- `gooftoken_models`：模型目录与当前选择；`refresh` 强制刷新
- `gooftoken_select_model`：把指定模型设为默认
- `gooftoken_search`：通过 `gt-search` 搜索

## 搜索

启用后注册 OpenCode websearch provider `gooftoken`，名称为「GoofToken 搜索」。它调用核心 `service.search`，通过网关的 Anthropic Messages 接口使用 `gt-search` 模型。

- 只有当前没有其他 websearch provider 默认值时，插件才把 `gooftoken` 设为默认，避免覆盖用户已选 provider。
- 也可在 `opencode.jsonc` 中显式指定：

```jsonc
{
  "websearch": { "provider": "gooftoken" }
}
```

- 搜索权限仍由 OpenCode 的 `websearch` 权限规则控制。

## TUI

插件包含 `./tui` 入口，注册 `/gooftoken`（别名 `/gt`）命令和同名 palette 命令：

```text
/gooftoken             状态 + 额度
/gooftoken usage       强制刷新额度
/gooftoken models      选择默认模型
/gooftoken refresh     强制刷新模型目录
/gooftoken search 关键词
```

TUI 通过 RPC 调用服务端插件（`./rpc` 导出 `GoofTokenRpc` 契约），因此必须同时加载服务端插件；仅安装 TUI 部分不工作。TUI 命令不包含登录流程，登录请用 `/connect`、桌面侧栏面板或 CLI。

## 桌面端侧栏面板（实验性）

需要 OpenCode Desktop 2.x；`@opencode/plugin` 2.5.1 的 GUI API 仍标记为 `gui-experimental`。安装同一插件后，侧栏会出现 GoofToken tab，也可用命令面板或 `/gooftoken`（别名 `/gt`）打开。面板支持查看状态、设备码登录（可选继续/取消）、额度、模型切换与网页搜索；退出登录请在 OpenCode 集成中断开 GoofToken。

桌面面板入口构建为 `dist/gui-experimental.cjs`，通过 `package.json` 的 `./gui-experimental` 导出；它只 require 宿主提供的 `@opencode/plugin/gui` 与 `@opencode/plugin/rpc`。桌面面板与 TUI 共享服务端 RPC（`./rpc`）。已在 OpenCode 2.5.1 CLI 与 Desktop 的本地 mock 环境中验证面板渲染、设备登录、额度、模型切换与搜索。

## OpenCode 1.x

1.x 使用 `plugin`（单数）配置与 `~/.local/share/opencode/auth.json`，与 2.x 不同。本包提供 `./v1` 入口：

```bash
pnpm --filter opencode-gooftoken-plugin build
# 1.x 本地插件：复制自包含 bundle 到插件目录
cp packages/opencode-gooftoken-plugin/dist/v1.js ~/.config/opencode/plugins/gooftoken-v1.js
```

或在 1.x 的 `opencode.json` 中配置发布后的子路径（是否支持子路径取决于 1.x 版本）：

```json
{
  "plugin": ["opencode-gooftoken-plugin/v1"]
}
```

1.x 入口提供：

- `auth`：GoofToken 设备授权与方法/API Key 登录，凭据写入 OpenCode 1 的 auth 存储
- `config`：写入 `provider.gooftoken`（`@ai-sdk/openai-compatible`、网关 baseURL、模型目录）并在没有显式模型时设置默认模型

限制：1.x 入口不提供 `/gooftoken` TUI、工具与搜索 provider；模型目录在登录后**重启 OpenCode** 才会重新读取；需要 OpenCode `1.18.29+` 的对象式插件入口。若你的 1.x 版本无法加载，请只使用 2.x。

## 限制与安全

- 不实现远控，不提供远程命令/隧道。
- API Key 只进入 OpenCode 凭据库与核心状态文件（`~/.gooftoken/opencode/state.json`，目录 0700、文件 0600）；日志、工具输出与 RPC 响应只包含账号、额度、模型 ID 等非密钥信息。
- 插件不会写入或修改真实 `~/.config/opencode` 配置；安装/配置需用户手动完成。
- provider 暴露完整目录；核心的模型选择主要用于默认模型，不等同于 OpenCode 的 provider 白名单。
- 搜索依赖网关支持 `gt-search` 与 Anthropic Messages；额度与模型接口失败时会返回中文错误文本，不会静默回退。
- 本包按 OpenCode 2.5.x API 编写；OpenCode 升级后若插件 API 变化，需要同步升级 `@opencode/plugin` 并回归测试。

## 开发

```bash
pnpm --filter opencode-gooftoken-plugin typecheck
pnpm --filter opencode-gooftoken-plugin test
pnpm --filter opencode-gooftoken-plugin build
```

测试不依赖 OpenCode 运行时覆盖纯适配层（模型映射、默认模型选择、搜索响应、设备授权 challenge、v1 配置）；`plugin.test.ts` 用假的插件上下文校验 2.x 注册接线。构建会把共享核心打进 bundle，运行时代码只把 `@opencode/plugin*` 与 Node 内置模块作为外部依赖；类型检查使用本地最小模块声明，避免在 monorepo 中重复解析宿主的完整依赖树。
