# 桥梁医生 · 问诊记

Arduino Leonardo 桥梁模型教学监测：实际 USB 串口 → 本地 Node.js 服务 → React 实时仪表盘。页面借鉴参考海报的亮粉色、奶油白、方形标签与工程档案排版，不含机构标志。所有读数来自设备；没有自动演示数据、云端上传或结构安全评分。

## 快速开始

1. 安装 Node.js **22.12 或更新版本**（建议 Node 24）。在本项目文件夹打开终端，运行 `npm install`。
2. 在 Arduino IDE 打开 `arduino/bridge_doctor/bridge_doctor.ino`，选择 **Arduino Leonardo** 及实际 COM 口。库管理器安装 **Adafruit ADXL345**、**Adafruit Unified Sensor**、**DHT sensor library（Adafruit）** 及提示的依赖，然后上传。
3. 关闭 Arduino IDE 的串口监视器、串口绘图器和其他占用 COM 口的工具。
4. 运行 `npm run dev` 或双击 `start.cmd`。保持启动窗口开启，浏览器访问 http://localhost:5173 。网页选择 Leonardo 的 COM 口并点“连接设备”。
5. 停止服务请在启动窗口按 Ctrl+C；断开网页连接不会关闭硬件的倾倒蜂鸣器。

原来已验证的 `leonardo_multi_sensor.ino` 未被覆盖。原固件的中文文本输出不能直接绘制，请上传这个新的 NDJSON 固件。

## 接线保持原样

| 模块 | Leonardo 接线 |
|---|---|
| KY-020 | 信号 D4，使用 INPUT_PULLUP |
| 高电平触发有源蜂鸣器 | IN D5 |
| DHT11 | DATA D6，保留 DATA 到 VCC 的 10kΩ 上拉 |
| HC-SR04 | TRIG D8 / ECHO D9 |
| ADXL345 | 专用 SDA/SCL（内部 D2/D3），3.3V 供电 |

全部共地。Leonardo 是 **5V 逻辑**；ADXL345 模块如没有 I²C 电平转换，SDA/SCL 需双向电平转换。仅使用 3.3V 供电不能证明 5V 总线安全，请核对具体模块规格。其余供电沿用已验证接线。不含 ADXL335 或马达。

KY-020 模块极性可能不同，若倾倒行为相反，将固件 `TILT_ACTIVE_LEVEL` 从 `LOW` 改成 `HIGH`。蜂鸣器固定 HIGH 为开启。倾倒消抖 80ms，由板子独立处理，不依赖电脑；超声测量最多阻塞 30ms，DHT 与 USB 写入也可能带来短暂调度延迟。

## 读数与曲线

- 距离 cm：超声传感器到目标的距离，不是自动推导的桥梁挠度。
- 温度 °C、相对湿度 %：DHT11 每 2 秒读取；启动前两秒允许缺测。
- 三轴加速度 m/s²：包含重力，每 100ms 采样；静置时一个轴接近 9.8 是正常现象。
- 横滚/俯仰 °：基于重力方向计算，仅设备基本静止时有意义。振动、线性加速度会使估算失真。
- ADXL345 使用 ±2g 获得静态倾角分辨率；如强冲击超出此范围，修改 `adxl.setRange` 为适用量程，重新上传。
- HC-SR04 每 250ms 采样；串口 115200 波特率，每 500ms 一行 JSON。历史曲线按电脑接收时间保留最近 60 秒，刷新页面即清空。
- `null` 显示为“—”，曲线断开，绝不补零。DHT 任一读数失败时温湿度同时失效；ADXL345 初始化失败不影响其他传感器。
- 超过 5 秒没有合法帧时标记过期；旧读数不能表示当前状态。倾倒未触发也不能证明桥梁安全。本工具仅供模型教学观察。

## 常见问题

**没有串口**：检查 USB 数据线、Leonardo 设备驱动；点刷新后重新选端口。USB 重新枚举可能产生不同 COM 名称。

**连接失败/Access denied**：先关闭 Arduino 串口监视器/绘图器。后端会重试意外拔出的已选端口；主动点击“断开”取消重试。若 COM 编号改变，断开、刷新并选择新端口。

**连接成功但一直等待**：确认上传配套 JSON 固件、波特率 115200；后端忽略启动文字和畸形数据，不把它们冒充读数。

**DHT11 缺测**：检查 D6、共地、模块供电及 10kΩ 上拉，启动后等待两秒。原已工作的接线不必为软件更换。

**服务未连接**：启动窗口需同时有 API 与 WEB 两项。3001 或 5173 被占用时先关闭旧实例；本项目固定这两个端口，避免自动漂移导致 Origin 校验失配。

**Windows 安装/启动失败**：查看终端错误，确认 Node 版本；依赖含原生串口绑定。不要同时开多个 `npm install`。开发与测试使用 Node 原生 TypeScript 类型擦除，避免额外运行器的系统账号查询问题。

## 开发与接口

`npm test` 测协议、串口生命周期、实际 HTTP/WebSocket 与历史数据；`npm run typecheck` 检查两端 TypeScript；`npm run build` 构建两端；`npm run test:sites` 仅检查保留的原型 Worker，不执行发布。

后端固定监听 `127.0.0.1:3001`。Vite 监听本机 5173，代理 `/api` 和 `/ws`。开发同时启动两端；生产编译后可用 `npm start -w backend` 启动串口服务，前端仍需本地 Vite 代理（普通静态托管不提供串口能力）。

接口：GET `/api/ports`、GET `/api/status`、POST `/api/connect`（`{"path":"COM7"}`）、POST `/api/disconnect`（`{}`）；WebSocket `/ws` 推送 status 和 telemetry，包含 `receivedAt`。只允许枚举到的串口，HTTP/串口输入有长度限制，写操作和 WebSocket 限制本机来源。

目录：`frontend/` 页面、`backend/` 串口服务、`shared/` 共享协议、`arduino/` 固件、`docs/` 设计和验收记录。保留的 Sites 构建支持不代表云端可访问 USB，也没有进行云端发布。

## 验证边界

软件测试使用替代串口适配器作为硬件边界，但运行实际解析器、服务、HTTP 和 WebSocket。没有替代真实硬件联调；Arduino 编译与浏览器 QA 的实际结果见 `docs/test-results.md`。未连接用户 Leonardo 时不宣称传感器或蜂鸣器已实测通过。
