# cursor-agent-plugin-cc 设计与使用文档

## 1. 项目概述

`cursor-agent-plugin-cc` 是一个 **Claude Code 插件**，它将 [Cursor Agent CLI](https://cursor.com/docs/cli/overview) 的能力桥接到 Claude Code 工作流中。用户无需离开 Claude Code 即可通过斜杠命令（slash commands）调用 Cursor Agent 执行代码审查、委派编码任务、管理后台作业等操作。

### 1.1 核心价值

- **跨 Agent 协作**：在 Claude Code 中直接调用 Cursor Agent，实现两个 AI Agent 的互补协作
- **多种审查模式**：支持标准代码审查和对抗性（adversarial）审查，后者以怀疑视角主动寻找代码缺陷
- **后台执行**：长时间运行的任务可在后台执行，用户可随时查询进度或取消
- **状态追踪**：完整的作业生命周期管理，包括创建、排队、运行、完成、失败、取消

### 1.2 前置条件

| 依赖 | 最低版本 | 说明 |
|------|---------|------|
| Node.js | 18.18+ | 运行时环境 |
| Cursor Agent CLI (`agent`) | 最新 | 底层执行引擎 |
| Git | 任意 | 代码审查依赖 git diff |
| Claude Code | 最新 | 宿主环境 |

---

## 2. 架构设计

### 2.1 整体架构

```
┌─────────────────────────────────────────────────────────────┐
│                        Claude Code                          │
│                                                             │
│  ┌───────────────┐  ┌───────────────┐  ┌────────────────┐  │
│  │ /cursor-agent │  │ /cursor-agent │  │ /cursor-agent  │  │
│  │   :review     │  │    :task      │  │   :status      │  │
│  └──────┬────────┘  └──────┬────────┘  └───────┬────────┘  │
│         │                  │                    │           │
│         ▼                  ▼                    ▼           │
│  ┌─────────────────────────────────────────────────────┐   │
│  │           cursor-companion.mjs (调度层)              │   │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐            │   │
│  │  │ review   │ │  task    │ │ status/  │            │   │
│  │  │ handler  │ │ handler  │ │ result/  │            │   │
│  │  │          │ │          │ │ cancel   │            │   │
│  │  └────┬─────┘ └────┬─────┘ └────┬─────┘            │   │
│  └───────┼─────────────┼────────────┼──────────────────┘   │
│          │             │            │                       │
│  ┌───────▼─────────────▼────────────▼──────────────────┐   │
│  │                   lib/ (核心库层)                     │   │
│  │  ┌────────────┐ ┌──────────┐ ┌────────────────┐     │   │
│  │  │cursor-     │ │  git.mjs │ │ tracked-       │     │   │
│  │  │client.mjs  │ │          │ │ jobs.mjs       │     │   │
│  │  ├────────────┤ ├──────────┤ ├────────────────┤     │   │
│  │  │state.mjs   │ │render.mjs│ │ job-control.mjs│     │   │
│  │  ├────────────┤ ├──────────┤ ├────────────────┤     │   │
│  │  │process.mjs │ │args.mjs  │ │ workspace.mjs  │     │   │
│  │  ├────────────┤ ├──────────┤ ├────────────────┤     │   │
│  │  │prompts.mjs │ │ fs.mjs   │ │                │     │   │
│  │  └────────────┘ └──────────┘ └────────────────┘     │   │
│  └─────────────────────────┬───────────────────────────┘   │
│                            │                                │
└────────────────────────────┼────────────────────────────────┘
                             │
                             ▼
                  ┌─────────────────────┐
                  │  Cursor Agent CLI   │
                  │  (agent -p "...")    │
                  └─────────────────────┘
```

### 2.2 关键设计决策

1. **非交互式模式 (`agent -p`)**：所有对 Cursor Agent 的调用都使用 print 模式（`-p` 标志），将 prompt 作为参数传入，Cursor Agent 执行完毕后将结果输出到 stdout。这种模式天然适合程序化集成。

2. **进程分离的后台执行**：后台任务通过 `spawn(..., { detached: true })` 创建独立的 Node.js worker 进程。Worker 进程与父进程完全解耦，即使 Claude Code 会话关闭也能继续运行。

3. **基于文件的状态管理**：所有作业状态存储在 JSON 文件中（而非数据库），以工作区路径的 SHA-256 哈希为键进行隔离。这保证了零依赖、跨进程共享和人类可读。

4. **会话作用域**：每个 Claude Code 会话有唯一 ID（`CURSOR_COMPANION_SESSION_ID`），作业与会话绑定。会话结束时的 `SessionEnd` 钩子会自动清理该会话的作业状态和遗留进程。

5. **实验性 ACP 客户端**：`CursorAcpClient` 类实现了 JSON-RPC 协议与 `agent acp` 子进程通信，为未来更丰富的交互预留了接口。

---

## 3. 目录结构

```
cursor-agent-plugin-cc/
├── .claude-plugin/
│   └── marketplace.json          # 插件市场元数据
├── plugins/
│   └── cursor-agent/             # 插件主体
│       ├── .claude-plugin/
│       │   └── plugin.json       # 插件描述文件
│       ├── agents/
│       │   └── cursor-rescue.md  # 子代理定义（proactive task forwarding）
│       ├── commands/             # 斜杠命令定义
│       │   ├── adversarial-review.md
│       │   ├── cancel.md
│       │   ├── result.md
│       │   ├── review.md
│       │   ├── setup.md
│       │   ├── status.md
│       │   └── task.md
│       ├── hooks/
│       │   └── hooks.json        # 生命周期钩子配置
│       ├── prompts/
│       │   └── adversarial-review.md  # 对抗性审查 prompt 模板
│       ├── scripts/
│       │   ├── cursor-companion.mjs   # 主入口（CLI 调度器）
│       │   ├── session-lifecycle-hook.mjs  # 会话生命周期钩子
│       │   └── lib/              # 核心库
│       │       ├── args.mjs      # 参数解析
│       │       ├── cursor-client.mjs  # Cursor Agent CLI/ACP 客户端
│       │       ├── fs.mjs        # 文件系统工具
│       │       ├── git.mjs       # Git 操作
│       │       ├── job-control.mjs    # 作业查询与解析
│       │       ├── process.mjs   # 进程管理
│       │       ├── prompts.mjs   # Prompt 模板加载
│       │       ├── render.mjs    # 输出渲染（Markdown）
│       │       ├── state.mjs     # 状态持久化
│       │       ├── tracked-jobs.mjs   # 作业执行追踪
│       │       └── workspace.mjs # 工作区根目录解析
│       └── skills/
│           └── cursor-cli-runtime/
│               └── SKILL.md      # 内部 skill 定义
├── tests/                        # 测试文件
│   ├── args.test.mjs
│   ├── commands.test.mjs
│   ├── process.test.mjs
│   ├── render.test.mjs
│   └── state.test.mjs
├── package.json
├── README.md
└── .gitignore
```

---

## 4. 核心模块详解

### 4.1 cursor-companion.mjs — 主调度器

这是插件的 CLI 入口点，负责解析子命令并将请求路由到对应的处理函数。

**子命令路由表：**

| 子命令 | 处理函数 | 说明 |
|--------|---------|------|
| `setup` | `handleSetup()` | 检测环境就绪状态 |
| `review` | `handleReview()` | 标准代码审查 |
| `adversarial-review` | `handleReview()` | 对抗性代码审查 |
| `task` | `handleTask()` | 委派编码任务 |
| `task-worker` | `handleTaskWorker()` | 后台 worker 进程入口 |
| `status` | `handleStatus()` | 查询作业状态 |
| `result` | `handleResult()` | 获取作业结果 |
| `cancel` | `handleCancel()` | 取消活跃作业 |

**执行模式：**

所有可执行命令（review、task）都支持三种执行模式：

- **前台（默认）**：同步执行，等待 Cursor Agent 完成后返回结果
- **后台 (`--background`)**：启动独立 worker 进程，立即返回 job ID
- **等待 (`--wait`)**：前台执行（语义同前台，用于显式声明意图）

### 4.2 lib/cursor-client.mjs — Cursor Agent 客户端

提供两种与 Cursor Agent 通信的方式：

#### 非交互式模式 (runNonInteractive)

```
调用方 → spawn("agent", ["-p", prompt, ...flags]) → 收集 stdout/stderr → 返回结果
```

支持的选项：
- `prompt`：发送给 Cursor Agent 的指令文本
- `model`：指定模型（如 `gpt-5.2`）
- `mode`：运行模式（`ask` 为只读）
- `outputFormat`：输出格式
- `worktree`：是否使用 git worktree

#### ACP 客户端 (CursorAcpClient)

实验性的 JSON-RPC 客户端，通过 `agent acp` 子进程的 stdio 通信：

```
CursorAcpClient → spawn("agent", ["acp"]) → JSON-RPC over stdin/stdout
```

支持 `request()`（请求-响应）和 `notify()`（单向通知），遵循 JSON-RPC 2.0 协议。

### 4.3 lib/state.mjs — 状态管理

状态以 JSON 文件形式存储在每个工作区独立的目录中。

**状态目录解析规则：**

```
$CLAUDE_PLUGIN_DATA/state/{workspace-slug}-{sha256-hash-16chars}/
├── state.json          # 全局状态（作业列表、配置）
└── jobs/
    ├── {job-id}.json   # 作业详情快照
    └── {job-id}.log    # 作业执行日志
```

如果 `CLAUDE_PLUGIN_DATA` 未设置，回退到 `$TMPDIR/cursor-agent-companion/`。

**状态文件结构 (state.json)：**

```json
{
  "version": 1,
  "config": {},
  "jobs": [
    {
      "id": "task-m3k9x2-a1b2c3",
      "kind": "task",
      "kindLabel": "task",
      "title": "Cursor Agent Task",
      "status": "completed",
      "phase": "done",
      "summary": "investigate why the tests started failing",
      "sessionId": "sess-abc123",
      "createdAt": "2026-04-13T10:00:00.000Z",
      "updatedAt": "2026-04-13T10:05:00.000Z",
      "completedAt": "2026-04-13T10:05:00.000Z",
      "pid": null,
      "logFile": "/path/to/task-m3k9x2-a1b2c3.log"
    }
  ]
}
```

**作业 ID 生成规则：**

```
{prefix}-{timestamp_base36}-{random_6chars}
```

例如：`task-m3k9x2-a1b2c3`、`review-m3ka01-x9y8z7`

**自动清理：** 状态文件最多保留 50 个作业记录（`MAX_JOBS`），超出时按更新时间淘汰最旧的记录，同时删除对应的 `.json` 和 `.log` 文件。

### 4.4 lib/git.mjs — Git 集成

代码审查的上下文收集完全依赖 Git：

**审查目标解析 (`resolveReviewTarget`)：**

```
用户输入                     → 解析结果
--base main                 → branch 模式，对比 main
--scope working-tree        → working-tree 模式
--scope branch              → branch 模式，自动检测默认分支
无参数 + 工作区有变更        → working-tree 模式
无参数 + 工作区干净          → branch 模式，自动检测默认分支
```

**默认分支检测顺序：**
1. `refs/remotes/origin/HEAD` 符号引用
2. 本地分支：`main` → `master` → `trunk`
3. 远程分支：`origin/main` → `origin/master` → `origin/trunk`

**审查上下文收集 (`collectReviewContext`)：**

- **working-tree 模式**：收集 `git status`、staged diff、unstaged diff、untracked 文件内容
- **branch 模式**：计算 merge-base，收集 commit log、diff stat、完整 branch diff

未跟踪文件有保护机制：跳过目录、二进制文件、超过 24KB 的文件。

### 4.5 lib/tracked-jobs.mjs — 作业追踪

提供作业生命周期管理的核心函数：

**`runTrackedJob(job, runner, options)`** — 受追踪的作业执行器：

```
创建 → 记录 running 状态 + PID → 执行 runner()
   ├── 成功 → 记录 completed 状态 + 结果
   └── 失败 → 记录 failed 状态 + 错误信息
```

每个阶段都同时更新：
- `state.json` 中的作业摘要（通过 `upsertJob`）
- `{job-id}.json` 中的作业完整快照（通过 `writeJobFile`）
- `{job-id}.log` 中的执行日志（通过 `appendLogLine/appendLogBlock`）

**进度报告 (`createProgressReporter`)：**

支持三个输出通道：
- `stderr`：实时输出到终端（前台模式下可见）
- `logFile`：写入 `.log` 文件
- `onEvent`：触发状态更新回调

### 4.6 lib/job-control.mjs — 作业查询

提供作业的高级查询能力：

- `buildStatusSnapshot()`：构建当前工作区的作业概览（活跃作业 + 最近完成的作业 + 历史作业）
- `buildSingleJobSnapshot()`：查询单个作业的详细状态
- `resolveResultJob()`：查找最近完成的作业或按 ID 精确匹配
- `resolveCancelableJob()`：查找可取消的活跃作业
- `enrichJob()`：为作业记录附加运行时信息（耗时、进度预览等）

作业匹配支持前缀模糊匹配：输入 `task-m3k` 即可匹配完整 ID `task-m3k9x2-a1b2c3`。

### 4.7 lib/render.mjs — 输出渲染

将结构化数据渲染为人类可读的 Markdown 输出。所有命令都支持 `--json` 标志直接输出原始 JSON。

### 4.8 session-lifecycle-hook.mjs — 会话生命周期

通过 Claude Code 的 hook 机制在会话开始/结束时执行：

- **SessionStart**：将会话 ID 写入环境变量文件（`CLAUDE_ENV_FILE`），使后续命令能感知当前会话
- **SessionEnd**：清理该会话的所有作业状态，终止仍在运行的后台 worker 进程

### 4.9 agents/cursor-rescue.md — 子代理

定义了一个名为 `cursor-rescue` 的 Claude Code 子代理，其职责是：

- **主动触发**：当 Claude Code 主线程陷入困境、需要第二种实现方案或需要深入根因调查时，自动将任务转交给 Cursor Agent
- **薄转发层**：仅做一次 `task` 调用，原样返回输出，不做任何额外的仓库检查、文件读取或结果汇总

### 4.10 prompts/adversarial-review.md — 对抗性审查 Prompt

一个精心设计的 prompt 模板，指导 Cursor Agent 以对抗性视角执行代码审查：

- 默认持怀疑态度，假设代码在微妙、高成本或用户可见的方式下可能失败
- 关注攻击面：认证/权限、数据丢失、回滚安全、竞态条件、空状态行为、版本偏移等
- 通过 `{{TARGET_LABEL}}`、`{{USER_FOCUS}}`、`{{REVIEW_INPUT}}` 模板变量进行参数化

---

## 5. 数据流

### 5.1 代码审查流程

```
用户执行 /cursor-agent:review --base main
         │
         ▼
commands/review.md (Claude Code 命令定义)
         │
         ▼
cursor-companion.mjs review --base main
         │
         ├─ 1. ensureCursorAgentAvailable()   检查 agent CLI
         ├─ 2. ensureGitRepository()           检查 git 仓库
         ├─ 3. resolveReviewTarget()           解析审查目标 → branch 模式
         ├─ 4. collectReviewContext()           收集 merge-base、diff、log
         ├─ 5. buildReviewPrompt()             组装完整 prompt
         ├─ 6. createCompanionJob()            创建作业记录
         ├─ 7. runNonInteractive()             调用 agent -p --mode=ask
         ├─ 8. renderReviewResult()            渲染 Markdown 输出
         └─ 9. 更新作业状态为 completed/failed
         │
         ▼
用户看到审查结果
```

### 5.2 后台任务流程

```
用户执行 /cursor-agent:task --background investigate the flaky test
         │
         ▼
commands/task.md → cursor-rescue 子代理
         │
         ▼
cursor-companion.mjs task --background "investigate the flaky test"
         │
         ├─ 1. ensureCursorAgentAvailable()
         ├─ 2. buildTaskJob()                  创建作业记录
         ├─ 3. enqueueBackgroundTask()
         │       ├─ createTrackedProgress()    创建日志文件
         │       ├─ spawnDetachedTaskWorker()   启动独立 worker 进程
         │       │       └─ spawn(node cursor-companion.mjs task-worker --job-id ...)
         │       │                 { detached: true, stdio: "ignore" }
         │       └─ writeJobFile() + upsertJob()  记录 queued 状态
         └─ 4. 输出 "started in background as {job-id}"
         │
         ▼
[Worker 进程独立运行]
         │
         ├─ handleTaskWorker()
         ├─ 读取 stored job 的 request payload
         ├─ runTrackedJob()
         │       ├─ 记录 running 状态 + PID
         │       ├─ executeTaskRun()
         │       │       └─ runNonInteractive(cwd, { prompt, ... })
         │       └─ 记录 completed/failed 状态 + 结果
         └─ 退出
```

### 5.3 会话生命周期

```
Claude Code 会话开始
         │
         ▼
hooks.json → SessionStart
         │
         ▼
session-lifecycle-hook.mjs SessionStart
         ├─ 将 session_id 写入 CLAUDE_ENV_FILE
         └─ 将 CLAUDE_PLUGIN_DATA 写入 CLAUDE_ENV_FILE
         │
    ... 用户工作 ...
         │
         ▼
Claude Code 会话结束
         │
         ▼
hooks.json → SessionEnd
         │
         ▼
session-lifecycle-hook.mjs SessionEnd
         ├─ 加载 state.json
         ├─ 找到属于该 sessionId 的作业
         ├─ 对仍在运行的作业执行 terminateProcessTree()
         └─ 从 state.json 中移除该会话的所有作业
```

---

## 6. 命令参考

### 6.1 `/cursor-agent:setup`

检查环境就绪状态。

```bash
/cursor-agent:setup
```

检查项：
- Node.js 是否可用（`node --version`）
- Cursor Agent CLI 是否安装（`agent --version`）
- Cursor Agent 是否已认证（`agent status`）

如果 CLI 未安装，会提示用户安装：
```bash
curl https://cursor.com/install -fsSL | bash
```

### 6.2 `/cursor-agent:review`

执行只读代码审查。

```bash
/cursor-agent:review                          # 自动选择审查范围
/cursor-agent:review --base main              # 对比 main 分支
/cursor-agent:review --scope working-tree     # 仅审查工作区变更
/cursor-agent:review --scope branch           # 自动检测默认分支并对比
/cursor-agent:review --background             # 后台执行
/cursor-agent:review --wait                   # 前台执行（显式声明）
/cursor-agent:review -m gpt-5.2              # 指定模型
```

**参数说明：**

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `--base <ref>` | string | 无 | 指定对比的基准分支/引用 |
| `--scope` | `auto\|working-tree\|branch` | `auto` | 审查范围选择策略 |
| `--background` | boolean | false | 后台执行 |
| `--wait` | boolean | false | 前台等待执行 |
| `--model` / `-m` | string | 无 | 指定 Cursor Agent 使用的模型 |
| `--json` | boolean | false | 输出原始 JSON |

### 6.3 `/cursor-agent:adversarial-review`

执行对抗性代码审查，以怀疑视角主动寻找代码缺陷。

```bash
/cursor-agent:adversarial-review
/cursor-agent:adversarial-review --base main challenge whether this was the right caching design
/cursor-agent:adversarial-review --background look for race conditions
```

除了 `review` 的所有参数外，还支持尾随的自由文本作为聚焦方向（focus text）。

### 6.4 `/cursor-agent:task`

将编码任务委派给 Cursor Agent。

```bash
/cursor-agent:task investigate why the tests started failing
/cursor-agent:task --write fix the failing test with the smallest safe patch
/cursor-agent:task --model gpt-5.2 --background investigate the regression
/cursor-agent:task --cloud refactor the auth module
/cursor-agent:task --prompt-file task-description.txt
```

**参数说明：**

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `--write` | boolean | false | 允许 Cursor Agent 修改文件（不传则以只读 `ask` 模式运行） |
| `--background` | boolean | false | 后台执行 |
| `--cloud` | boolean | false | 使用 Cursor Cloud Agent |
| `--model` / `-m` | string | 无 | 指定模型 |
| `--prompt-file` | string | 无 | 从文件读取 prompt |
| `--json` | boolean | false | 输出原始 JSON |

prompt 来源优先级：`--prompt-file` > 位置参数 > stdin 管道输入

### 6.5 `/cursor-agent:status`

查询作业状态。

```bash
/cursor-agent:status                          # 显示当前会话的所有作业
/cursor-agent:status task-m3k9x2              # 查询特定作业（支持前缀匹配）
/cursor-agent:status --all                    # 显示所有作业（不限会话）
/cursor-agent:status task-m3k9x2 --wait       # 轮询等待作业完成
/cursor-agent:status task-m3k9x2 --wait --timeout-ms 60000  # 自定义超时
```

**参数说明：**

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `[job-id]` | string | 无 | 作业 ID 或前缀 |
| `--all` | boolean | false | 显示所有会话的作业 |
| `--wait` | boolean | false | 轮询等待指定作业完成 |
| `--timeout-ms` | number | 240000 (4min) | `--wait` 的超时时间 |
| `--poll-interval-ms` | number | 2000 | `--wait` 的轮询间隔 |
| `--json` | boolean | false | 输出原始 JSON |

### 6.6 `/cursor-agent:result`

获取已完成作业的最终输出。

```bash
/cursor-agent:result                          # 获取最近完成的作业结果
/cursor-agent:result task-m3k9x2              # 获取特定作业的结果
```

### 6.7 `/cursor-agent:cancel`

取消活跃的后台作业。

```bash
/cursor-agent:cancel                          # 取消当前会话唯一活跃的作业
/cursor-agent:cancel task-m3k9x2              # 取消特定作业
```

取消操作会：
1. 发送 `SIGTERM` 到 worker 进程（Unix）或使用 `taskkill`（Windows）
2. 在日志文件中追加 "Cancelled by user."
3. 更新状态为 `cancelled`

---

## 7. 作业状态机

```
                    ┌──────────┐
                    │  创建     │
                    │ (queued)  │
                    └────┬─────┘
                         │
                         ▼
                    ┌──────────┐
              ┌─────│ running  │─────┐
              │     └──────────┘     │
              │                      │
              ▼                      ▼
        ┌───────────┐         ┌──────────┐
        │ completed │         │  failed  │
        └───────────┘         └──────────┘
                                   │
                                   │ (也可从 running 直接被取消)
                                   ▼
                              ┌──────────┐
                              │cancelled │
                              └──────────┘
```

**状态说明：**

| 状态 | 说明 |
|------|------|
| `queued` | 后台作业已入队，worker 进程即将启动 |
| `running` | Cursor Agent 正在执行中 |
| `completed` | 执行成功（退出码 0） |
| `failed` | 执行失败（退出码非 0 或抛出异常） |
| `cancelled` | 用户手动取消 |

---

## 8. 安装与快速开始

### 8.1 安装

```bash
# 1. 在 Claude Code 中安装插件
/plugin install --path /path/to/cursor-agent-plugin-cc/plugins/cursor-agent

# 2. 重载插件
/reload-plugins

# 3. 检查环境
/cursor-agent:setup
```

### 8.2 安装 Cursor Agent CLI（如果未安装）

```bash
curl https://cursor.com/install -fsSL | bash
```

### 8.3 认证（如果未登录）

```bash
!agent login
```

### 8.4 典型工作流

**提交前审查：**
```bash
# 审查当前工作区变更
/cursor-agent:review

# 审查整个分支（对比 main）
/cursor-agent:review --base main

# 对抗性审查，聚焦并发安全
/cursor-agent:adversarial-review --base main look for race conditions
```

**委派调试任务：**
```bash
# 只读调查
/cursor-agent:task investigate why the tests started failing

# 允许 Cursor Agent 动手修复
/cursor-agent:task --write fix the failing test with the smallest safe patch
```

**后台执行 + 结果获取：**
```bash
# 启动后台任务
/cursor-agent:task --background refactor the auth module

# 查看进度
/cursor-agent:status

# 获取结果
/cursor-agent:result
```

**使用 Cloud Agent：**
```bash
/cursor-agent:task --cloud analyze the codebase architecture
```

---

## 9. 扩展点

### 9.1 添加新的 Prompt 模板

在 `plugins/cursor-agent/prompts/` 下创建 `.md` 文件，使用 `{{VARIABLE}}` 语法定义模板变量：

```markdown
<role>
You are performing a {{REVIEW_TYPE}} review.
</role>
<context>
{{REVIEW_INPUT}}
</context>
```

通过 `loadPromptTemplate(rootDir, name)` 加载，`interpolateTemplate(template, vars)` 插值。

### 9.2 添加新的斜杠命令

在 `plugins/cursor-agent/commands/` 下创建 `.md` 文件，遵循 Claude Code 命令格式：

```yaml
---
description: 命令描述
argument-hint: '参数提示'
allowed-tools: Bash(node:*)
---

命令实现指令...
```

### 9.3 ACP 协议集成

当 Cursor Agent 的 ACP 协议稳定后，可以通过 `CursorAcpClient` 实现更丰富的交互：

```javascript
const client = await CursorAcpClient.connect(cwd);
const result = await client.request("tasks/run", { prompt: "..." });
client.setNotificationHandler((msg) => { /* 处理进度通知 */ });
await client.close();
```

---

## 10. 测试

```bash
# 运行全部测试
npm test

# 运行单个测试文件
node --test tests/args.test.mjs
```

测试覆盖：
- `args.test.mjs`：参数解析、引号处理、shell 转义
- `state.test.mjs`：状态读写、作业 CRUD、自动清理
- `process.test.mjs`：进程管理、命令执行、进程树终止
- `render.test.mjs`：Markdown 渲染输出
- `commands.test.mjs`：命令集成测试

---

## 11. 故障排查

| 症状 | 可能原因 | 解决方案 |
|------|---------|---------|
| `Cursor Agent CLI is not installed` | `agent` 命令不在 PATH 中 | 运行 `curl https://cursor.com/install -fsSL \| bash` |
| `Not logged in` | Cursor Agent 未认证 | 运行 `!agent login` |
| `This command must run inside a Git repository` | 当前目录不是 git 仓库 | 切换到 git 仓库目录 |
| `Unable to detect the repository default branch` | 无法自动检测 main/master 分支 | 使用 `--base <ref>` 显式指定 |
| 后台作业一直处于 `running` | Worker 进程可能已死但状态未更新 | 使用 `/cursor-agent:cancel` 取消 |
| 状态文件丢失 | `CLAUDE_PLUGIN_DATA` 未设置或临时目录被清理 | 重新运行 `/cursor-agent:setup` |

---

## 12. 安全考虑

- **只读默认**：代码审查命令始终使用 `--mode=ask`，Cursor Agent 无法修改文件
- **写入需显式声明**：`/cursor-agent:task` 默认只读，需要 `--write` 才能修改文件
- **会话隔离**：每个 Claude Code 会话的作业互相隔离，会话结束时自动清理
- **进程清理**：`SessionEnd` 钩子确保遗留的 worker 进程被终止
- **文件大小限制**：未跟踪文件在审查上下文中有 24KB 的大小限制，避免意外传输大文件
