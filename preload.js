const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('appAPI', {
  version: '1.0.0',
  platform: process.platform
});
