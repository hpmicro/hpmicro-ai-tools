# HPM SDK Plugin

[English](README.md) | [简体中文](README.zh-CN.md)

`hpm-sdk-helper` helps you configure an HPMicro SDK environment, discover build options, build projects, flash firmware through OpenOCD, and start a GDB server. It includes 3 workflow skills and calls your installed SDK and toolchain through the local `hpmsdkctl` stdio MCP service.

## Requirements

- An Agent client with compatible plugin or stdio MCP support.
- Node.js **22.15+**, Git, and `npm`/`npx` in `PATH`; installation needs access to GitHub and the official npm registry.
- A locally installed HPM SDK, CMake, Ninja, Python, and RISC-V GCC toolchain. Import tool paths from an existing SDK Env directory, or specify each path separately.
- Flashing and GDB server operations also require OpenOCD, a compatible debug probe, and the target board.

Installing the plugin does not install the SDK or build toolchain. SDK Env import looks for Windows-style `.exe` tools; use explicit paths for other installations. See the [configuration reference](../../mcp-servers/hpmsdkctl/README.md#configuration).

## Get started

1. Follow the [installation guide](../../README.md#install-plugins) to install and enable `hpm-sdk-helper`.
2. Use `hpm-config` with your SDK Env directory, or the actual SDK and tool paths, to initialize and check the environment.
3. Use `hpm-build` to discover compatible boards and build types, confirm a configuration, then generate and build the project.
4. For hardware operations, use `hpm-flash-debug` to discover OpenOCD configurations. Verify the target, firmware, and address before flashing or starting a GDB server.

The plugin's [.mcp.json](.mcp.json) starts the local service with:

```text
npx --yes --registry=https://registry.npmjs.org/ @hpmicro-tools/hpmsdkctl@0.0.1 mcp
```

The plugin pins version `0.0.1`. Plugin users do not need to build this repository or install `hpmsdkctl` globally. For standalone CLI use, MCP configuration, or local service development, see the [tool documentation](../../mcp-servers/hpmsdkctl/README.md).

## Workflow skills

| Skill | What it helps you do |
| --- | --- |
| [hpm-config](skills/hpm-config/SKILL.md) | Initialize and check the SDK environment, and inspect or update SDK, build tool, and toolchain paths. |
| [hpm-build](skills/hpm-build/SKILL.md) | Discover compatible boards and build types, generate CMake/Ninja build directories, build projects, and localize SDK dependencies or restore the original CMake entry file. |
| [hpm-flash-debug](skills/hpm-flash-debug/SKILL.md) | Discover OpenOCD configurations, flash and verify firmware, and start a GDB server. |

Name the skill explicitly to select a workflow. Compatible clients can also match skills automatically from a task description. Check the environment before building, flashing, or starting a debug session.

## Example prompts

```text
Use hpm-config to check my HPM SDK configuration and report missing tools.
Use hpm-config to import configuration from my SDK Env directory, then check the environment.
Use hpm-build to build hello_world. Query compatible boards and build types first, and let me confirm the configuration before building.
Use hpm-build to query build configurations for this external application directory, then build the confirmed configuration and report artifact paths.
Use hpm-build to localize SDK dependencies for this build directory into the application directory.
Use hpm-flash-debug to query OpenOCD configurations for hpm6750evkmini, verify the target, then flash this ELF file and report verification results.
Use hpm-flash-debug to query configurations for my board and debug probe, then start the corresponding GDB server.
```

Include the actual SDK or SDK Env path, sample name or external application directory, board, and any settings to preserve. For flashing, provide the firmware file and debug probe details; BIN files require an explicit flash address.

## Operation boundaries

- Tools execute on your computer. Available boards and build combinations come from your local SDK; query them before choosing rather than assuming a default build type.
- Localization copies SDK dependencies and changes the application's CMake entry file. Restoring the entry file does not delete copied SDK files. Check the affected paths before cleaning a build directory or overwriting files.
- OpenOCD flashing writes and resets target hardware. Verify the board, core type, debug probe, firmware, and address before execution.
- Starting a GDB server does not start a GDB client; connect a debug client separately. Successful building and flashing do not establish that board functionality has been validated.
- For serial/HID ROM image programming, memory reads, or OTP operations, use the [Manufacturing plugin](../hpm-mfgtool-helper/README.md).

## Common issues

- Tools do not appear: check plugin installation and activation, and whether the client or organization policy permits the plugin and local MCP service.
- Local MCP fails to start: check the Node.js version, `npx` in `PATH`, and access to the official npm registry.
- SDK or tool paths are missing: use `hpm-config` to check and correct the configuration. Provide explicit tool paths if no compatible SDK Env is available.
- A board or build type is unavailable: query compatible combinations for the project in your local SDK, then check the SDK version, application dependencies, and custom board directory.
- Building fails: provide the selected configuration, build directory, and complete error log, then investigate the first relevant error.
- Flashing or GDB server startup fails: check OpenOCD configurations, debug probe connections, the target board, core type, and port conflicts. Check the address for BIN firmware.

For full commands, MCP parameters, configuration file locations, and development checks, see the [hpmsdkctl documentation](../../mcp-servers/hpmsdkctl/README.md).
