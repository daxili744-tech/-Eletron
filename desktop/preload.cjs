const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("bridgeDoctor", {
  records: (action,id,name) => ipcRenderer.invoke("records",action,id,name),
  list: () => ipcRenderer.invoke("ports"),
  status: () => ipcRenderer.invoke("status"),
  connect: path => ipcRenderer.invoke("connect", path),
  disconnect: () => ipcRenderer.invoke("disconnect"),
  subscribe: callback => {
    const listener = (_, message) => callback(message);
    ipcRenderer.on("monitor", listener);
    return () => ipcRenderer.removeListener("monitor", listener);
  }
});
