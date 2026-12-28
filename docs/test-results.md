# 验证记录 / 更新至 2026-09-16

## 软件

- Node v24.18.0，npm 11.16.0，Windows；TypeScript 5.9，React 19，Vite 8.3.0。
- `npm test`：12/12 通过。覆盖完整/缺测/畸形/无穷/超长帧、分块与损坏记录恢复、5 秒过期、USB 重连必须收到新帧、主动断开停止重试、并发连接防护、实际临时本机 HTTP/WebSocket 的推送/来源/请求长度检查、超大 WebSocket 消息不能让服务进程退出、刷新串口列表后的选择校正，以及 60 秒历史/图表缺测断点。
- `npm run typecheck`：后端与前端通过。
- `npm run build`：两端通过；保留的 Sites 打包文件 `dist/client/index.html`、`dist/server/index.js`、`dist/.openai/hosting.json` 均生成。单个客户端 JS 块约 781 kB，Vite 有非阻塞的分块大小提醒。
- `npm run test:sites`：4/4 通过，只是 Worker/打包验证，没有发布。
- 串口测试仅替代无法实接的串口适配器；服务、解析、计时状态、HTTP 和 WebSocket 都运行实际生产代码。正常产品没有模拟值。

## 固件

2026-09-15 先通过官方 AVR 编译器手动编译链接。2026-09-16 环境权限恢复后，主代理通过 Arduino CLI 正式执行 `compile --fqbn arduino:avr:leonardo`，退出码 0：程序 14,404 / 28,672 字节（50%），全局 RAM 498 / 2,560 字节（19%）。这是配套草图的正式 CLI 编译验证，仍未上传，也不是传感器或蜂鸣器实测。

## 尚未验证

未对用户 Leonardo 上传或完成传感器/USB 拔插/蜂鸣器实机联调。浏览器截图与交互视觉 QA 由主代理处理；本实现记录不宣称已完成浏览器验证。页面初始读数保持缺测，状态为离线/等待。

## 环境调整

原 tsx 运行器在沙箱调用系统账户查询时失败，改用 Node 原生 TypeScript 类型擦除；构建仍由 tsc 输出 JavaScript。原 Vite 6 的 esbuild 在 Windows 沙箱路径解析时失败，升级到 Vite 8.3.0 与 React 插件 6.1.1 后构建成功。没有修改第三方依赖源码，也没有改变本地 React/Vite/Node/serialport 技术方案。

## 桌面交付检查

完整项目已复制到 `桌面上的 bridge-doctor 文件夹`，安装依赖后在桌面目录重新运行 typecheck、12 项测试、两端 build 与 4 项保留 Worker 测试，全部通过。桌面目录的 `npm run dev` 同时启动 API/WEB；通过 5173 代理访问实际 `/api/ports` 和 `/api/status` 成功。当前枚举到 COM1 和蓝牙 COM3/COM4，没有发现 Leonardo，未打开任何真实串口。

2026-09-16 通过 Codex 内置浏览器完成桌面与手机视口比较、连接/数值曲线/倾倒/缺测/过期/断开检查，查询到的浏览器错误/警告日志为空。仅以工作区测试夹具替代 USB 边界；测试结束后夹具已停止，恢复真实串口服务并刷新页面清空测试读数。最新视觉结果见项目根目录 `design-qa.md`。200% 字号及完整无障碍仍未确认。本地预览进程保持运行；重新启动前应先停止旧启动窗口，避免端口占用。
