const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 820,
    height: 860,
    minWidth: 820,
    minHeight: 860,
    resizable: false,
    title: '贪吃蛇大冒险',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // 测试模式：SNAKE_BOT=1 时启用自动机器人和开发者工具
  const isTestMode = process.env.SNAKE_BOT === '1';
  if (isTestMode) {
    mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'), {
      query: { bot: '1' }
    });
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));
  }

  // 移除默认菜单栏
  Menu.setApplicationMenu(null);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
