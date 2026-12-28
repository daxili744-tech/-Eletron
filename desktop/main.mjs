import { app, BrowserWindow, ipcMain, session, dialog } from "electron";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SerialManager } from "../backend/dist/backend/src/serial-manager.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const smoke = process.argv.includes("--smoke-test");
app.commandLine.appendSwitch("disable-background-networking");
if (!app.requestSingleInstanceLock()) app.quit();
else {
  let win, manager, closing = false;
  app.on("second-instance", () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", event => {
    if (closing || !manager) return;
    event.preventDefault();
    closing = true;
    manager.shutdown().finally(() => app.quit());
  });
  app.whenReady().then(async () => {
    session.defaultSession.webRequest.onBeforeRequest(
      {urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},
      (_, done) => done({cancel:true})
    );
    session.defaultSession.setPermissionRequestHandler((_wc,_perm,done) => done(false));
    manager = new SerialManager();
    win = new BrowserWindow({
      width:1440, height:900, show:false, backgroundColor:"#fff8e7",
      webPreferences:{preload:join(root,"desktop/preload.cjs"), sandbox:true,
        contextIsolation:true, nodeIntegration:false}
    });
    win.removeMenu();
    const web = win.webContents;
    web.setWindowOpenHandler(() => ({action:"deny"}));
    web.on("will-navigate", event => event.preventDefault());
    const handle = (name, fn) => ipcMain.handle(name, (event,...args) => {
      if (event.sender !== web || event.senderFrame !== web.mainFrame)
        throw new Error("无效窗口");
      return fn(...args);
    });
    handle("ports", () => manager.list());
    handle("status", () => manager.status);
    handle("connect", async path => {
      if (typeof path !== "string" || !path) throw new Error("请选择串口");
      await manager.connect(path);
      return manager.status;
    });
    handle("disconnect", async () => {
      await manager.disconnect();
      return manager.status;
    });
    const unsubscribe = manager.subscribe(message => {
      if (!web.isDestroyed()) web.send("monitor",message);
    });
    win.on("closed", () => { unsubscribe(); win = null; });
    await win.loadFile(join(root,"frontend/dist/desktop/index.html"));
    if (!smoke) return win.show();
    const result = await web.executeJavaScript(`(async () => {
      const bridge = window.bridgeDoctor;
      const ports = await bridge.list();
      const status = await bridge.status();
      const wait = () => new Promise(resolve => setTimeout(resolve,150));
      await wait();
      const buttons = document.querySelectorAll(".mode-switch button");
      buttons[1].click();
      await wait();
      const review = !!document.querySelector(".review");
      buttons[0].click();
      await wait();
      return {ports:ports.length, offline:!status.connected, review,
        capture:!!document.querySelector("#port"), isolated:typeof require === "undefined"};
    })()`);
    console.log(JSON.stringify(result));
    if (!result.review || !result.capture || !result.isolated || !result.offline)
      throw new Error("桌面自检未通过");
    app.quit();
  }).catch(error => {
    if (smoke) console.error(error);
    else dialog.showErrorBox("桥梁医生启动失败", String(error));
    app.exit(1);
  });
}
