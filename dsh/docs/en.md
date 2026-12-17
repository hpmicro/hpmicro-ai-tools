# HPMicro AI Tools

All four modules start disabled. Enable the ones you need.

| Task | Module | Preparation |
| --- | --- | --- |
| Build examples and debug firmware | HPM SDK Helper | Install the HPM SDK and toolchain. Debugging requires OpenOCD. |
| Detect devices and program images | HPM Manufacturing Tool | Install HPM Manufacturing CMD and connect via serial or HID. |
| Configure pins, clocks and PLA | HPM Pin Tool | Connect Pin Tool. |
| Look up chip documentation and SDK code | HPM Knowledgebase | Connect Knowledgebase. |

## Local tools

Use Node.js 22.15 or later with npx on the DSH host's PATH. Start by asking the assistant to check your SDK environment or list connected devices. Confirm the target, address and data before flashing, erasing or programming OTP.

## Remote services

Enable the component and select its Connect button under Remote services on this page. Follow the browser prompts to authorize each service separately. Pin Tool skills can appear before authorization completes. Remote tools require authorization.
