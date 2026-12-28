import { createService } from "./server.ts";
const service = createService();
service.server.listen(3001, "127.0.0.1", () =>
  console.log("Bridge Doctor API: http://127.0.0.1:3001"),
);
service.server.on("error", (error) => {
  console.error("串口服务启动失败：", error.message);
  void service.manager.shutdown();
  process.exitCode = 1;
});
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    void service.close().then(() => process.exit(0));
  });
