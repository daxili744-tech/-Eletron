import { Records } from "./records.mjs";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { app, BrowserWindow, ipcMain, session, dialog } from "electron";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { SerialManager } from "../backend/dist/backend/src/serial-manager.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const smoke = process.argv.includes("--smoke-test");
app.commandLine.appendSwitch("disable-background-networking");
if (!app.requestSingleInstanceLock()) app.quit();
else {
  const waveTest=smoke && process.argv.includes("--wave-test");
  let win, manager, records, closing = false;
  app.on("second-instance", () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", event => {
    if (closing || !manager) return;
    event.preventDefault();
    closing = true;
    records?.close();
    manager.shutdown().finally(() => app.quit());
  });
  app.whenReady().then(async () => {
    session.defaultSession.webRequest.onBeforeRequest(
      {urls:["http://*/*","https://*/*","ws://*/*","wss://*/*"]},
      (_, done) => done({cancel:true})
    );
    session.defaultSession.setPermissionRequestHandler((_wc,_perm,done) => done(false));
    records = new Records(smoke ? ":memory:" : join(app.getPath("userData"),"experiments.sqlite"));
    manager = new SerialManager();
    win = new BrowserWindow({
      width:1440, height:900, show:false, backgroundColor:"#fff8e7",
      webPreferences:{backgroundThrottling:!waveTest,preload:join(root,"desktop/preload.cjs"), sandbox:true,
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
    handle("records", async (action,id,name) => {
      if (action==="list") return records.list();
      if (action==="start" || action==="calibrate") {
        if (!manager.status.connected || manager.status.stale) throw Error("请先连接设备并等待有效数据");
        return records.start(Date.now(),action==="calibrate");
      }
      if (action==="stop") return records.stop();
      if (records.active) throw Error("请先停止记录");
      if (action==="import") {
        const choice=await dialog.showOpenDialog(win,{title:"选择含 meta.json 和 data.csv 的文件夹",properties:["openDirectory"]});
        if (choice.canceled) return;
        const dir=choice.filePaths[0];
        const files=await Promise.all(["meta.json","data.csv"].map(f=>readFile(join(dir,f),"utf8")));
        if (records.active) throw Error("请先停止记录");
        return records.load(...files);
      }
      if (!Number.isSafeInteger(id)) throw Error("请选择实验");
      if (action==="quality") return records.quality(id,name);
      if (action==="open") return records.files(id);
      if (action==="delete") return records.remove(id);
      if (action==="rename" && typeof name==="string" && name.trim() && name.length<=80) {
        records.db.prepare("UPDATE experiments SET name=? WHERE id=?").run(name.trim(),id);
        return;
      }
      if (action==="export") {
        const choice=await dialog.showOpenDialog(win,{title:"选择导出位置",properties:["openDirectory","createDirectory"]});
        if (choice.canceled) return;
        const files=records.files(id);
        const dir=await mkdtemp(join(choice.filePaths[0],"BridgeDoctor-"+id+"-"));
        await writeFile(join(dir,"data.csv"),files.dataCsv);
        await writeFile(join(dir,"meta.json"),files.metaJson);
        return dir;
      }
      throw Error("不支持的操作");
    });
    const unsubscribe = manager.subscribe(message => {
      if (records.active && !closing) {
        try {
          if (message.type==="telemetry") records.record(message.data);
          else if (!message.status.connected || message.status.stale) records.stop("中断");
        } catch (error) {
          console.error(error);
          try { records.stop("中断"); } catch { records.active=null; }
          dialog.showErrorBox("实验记录已中断",String(error));
        }
      }
      if (!web.isDestroyed()) web.send("monitor",message);
    });
    win.on("closed", () => { unsubscribe(); win = null; });
    if (waveTest) {
      const {seed}=await import("./wave-test.mjs");
      seed(records);
    }
    await win.loadFile(join(root,"frontend/dist/desktop/index.html"));
    if (!smoke) return win.show();
    if (waveTest) {
      win.showInactive();
      const {check}=await import("./wave-test.mjs");
      console.log(await web.executeJavaScript("("+check.toString()+")()"));
      return app.quit();
    }
    // Test-only, in-memory database. Never inject samples into normal sessions.
    records.start(0);
    records.record({receivedAt:100,tilted:false,distanceCm:30,acceleration:{x:0,y:0,z:9.8}});
    records.stop();
    const result = await web.executeJavaScript(`(async () => {
      const bridge = window.bridgeDoctor;
      const [row] = await bridge.records("list");
      const files = await bridge.records("open",row.id);
      if (!files.dataCsv.includes("CH1")) throw Error("历史回读失败");
      await bridge.records("rename",row.id,"自检");
      await bridge.records("delete",row.id);
      if ((await bridge.records("list")).length) throw Error("删除失败");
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
