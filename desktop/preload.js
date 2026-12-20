const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('fortrushDesktop', true);
