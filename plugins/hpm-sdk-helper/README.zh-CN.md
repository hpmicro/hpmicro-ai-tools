# HPM SDK 插件

[English](README.md) | [简体中文](README.zh-CN.md)

`hpm-sdk-helper` 帮助你配置 HPMicro SDK 开发环境、查询构建选项、编译工程、通过 OpenOCD 烧录固件，以及启动 GDB 调试服务器。它包含 3 个工作流技能，通过本地 `hpmsdkctl` stdio MCP 服务调用已安装的 SDK 和工具链。

## 前置条件

- 支持对应插件格式或 stdio MCP 的 Agent 客户端。
- Node.js **22.15+**、Git，以及可通过 `PATH` 访问的 `npm`、`npx`；安装时需要访问 GitHub 与 npm 官方源。
- 本地安装的 HPM SDK、CMake、Ninja、Python 和 RISC-V GCC 工具链。可以导入已有 SDK Env 目录中的工具路径，也可以分别指定路径。
- 烧录与启动 GDB Server 还需要 OpenOCD、匹配的调试器和目标开发板。

安装插件不会自动安装 SDK 或构建工具链。SDK Env 导入会查找 Windows 风格的 `.exe` 工具；其他安装方式使用显式路径初始化，详见[配置说明](../../mcp-servers/hpmsdkctl/README.zh-CN.md#配置)。

## 开始使用

1. 按照[安装说明](../../README.zh-CN.md#安装插件)安装并启用 `hpm-sdk-helper`。
2. 使用 `hpm-config`，提供 SDK Env 目录或 SDK 与各工具的实际路径，完成初始化和环境检查。
3. 使用 `hpm-build` 查询工程支持的开发板和构建类型，确认配置后生成并编译。
4. 需要操作硬件时，使用 `hpm-flash-debug` 查询 OpenOCD 配置，核对目标、固件及地址后烧录或启动 GDB Server。

插件的 [.mcp.json](.mcp.json) 使用以下命令启动本地服务：

```text
npx --yes --registry=https://registry.npmjs.org/ @hpmicro-tools/hpmsdkctl@0.0.1 mcp
```

插件固定使用 `0.0.1`，普通插件用户不需要编译本仓库源码，也不需要额外全局安装 `hpmsdkctl`。单独使用 CLI、配置 MCP 或开发本地服务时，参考[工具文档](../../mcp-servers/hpmsdkctl/README.zh-CN.md)。

## Skill 工作流

| 技能 | 可以帮助你完成什么 |
| --- | --- |
| [hpm-config](skills/hpm-config/SKILL.md) | 初始化和检查 SDK 环境，查看或修改 SDK、构建工具及工具链路径。 |
| [hpm-build](skills/hpm-build/SKILL.md) | 查询兼容开发板和构建类型，生成 CMake/Ninja 构建目录、编译工程，以及本地化 SDK 依赖或恢复原始 CMake 入口。 |
| [hpm-flash-debug](skills/hpm-flash-debug/SKILL.md) | 查询 OpenOCD 配置，烧录并校验固件，以及启动 GDB Server。 |

在提示词中明确指定技能，选择对应工作流；兼容客户端也可根据任务描述自动匹配技能。构建、烧录和调试前，先确认环境检查通过。

## 示例提示词

```text
使用 hpm-config，检查我的 HPM SDK 配置，报告缺失的工具。
使用 hpm-config，从我的 SDK Env 目录导入配置，完成后检查环境。
使用 hpm-build，构建 hello_world，先查询可用开发板和构建类型，让我确认配置后再编译。
使用 hpm-build，查询这个外部应用目录支持的构建配置，确认后编译并报告产物路径。
使用 hpm-build，将这个构建目录对应的 SDK 依赖本地化到应用目录。
使用 hpm-flash-debug，查询 hpm6750evkmini 的 OpenOCD 配置，核对目标后烧录这个 ELF 文件并报告校验结果。
使用 hpm-flash-debug，查询我的开发板和调试器配置，启动对应的 GDB Server。
```

提问时提供实际 SDK 或 SDK Env 路径、示例名称或外部应用目录、开发板，以及需要保留的配置。烧录时还需提供固件文件和调试器信息；BIN 文件必须明确烧录地址。

## 操作边界

- 工具在本机执行。支持的开发板和构建组合来自当前本地 SDK，先查询再选择，不预设默认构建类型。
- 本地化会复制 SDK 依赖并修改应用的 CMake 入口；恢复入口不会删除已复制的 SDK 文件。清理构建目录和覆盖文件前应核对操作范围。
- OpenOCD 烧录会写入并复位目标硬件，执行前核对开发板、核类型、调试器、固件和地址。
- 启动 GDB Server 不会启动 GDB 客户端；仍需调试客户端连接，编译和烧录成功也不代表板级功能验证通过。
- 串口/HID ROM 镜像烧写、存储器读取及 OTP 操作使用 [Manufacturing 插件](../hpm-mfgtool-helper/README.zh-CN.md)。

## 常见问题

- 工具未出现：检查插件是否安装并启用，以及客户端或组织策略是否允许对应插件和本地 MCP。
- 本地 MCP 启动失败：检查 Node.js 版本、`PATH` 中的 `npx`，以及 npm 官方源访问情况。
- SDK 或工具路径缺失：使用 `hpm-config` 检查并修正配置；没有兼容的 SDK Env 时，分别提供工具路径。
- 开发板或构建类型不可用：先查询当前工程在本地 SDK 中的兼容组合，核对 SDK 版本、应用依赖和自定义开发板目录。
- 编译失败：提供所选配置、构建目录和完整错误日志，根据第一条有效错误排查。
- 烧录或 GDB Server 启动失败：检查 OpenOCD 配置、调试器连接、目标板、核类型及端口占用；BIN 固件检查地址。

完整命令、MCP 参数、配置文件位置和开发验证方法见 [hpmsdkctl 文档](../../mcp-servers/hpmsdkctl/README.zh-CN.md)。
