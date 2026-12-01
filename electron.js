const { app, BrowserWindow, dialog, Menu, shell } = require('electron');
const { execFile } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

let mainWindow;
let localServer;

function createPortableShortcut() {
  if (!app.isPackaged || process.platform !== 'win32' || !process.env.PORTABLE_EXECUTABLE_DIR) return;

  const desktopPath = app.getPath('desktop');
  const shortcutPath = path.join(desktopPath, 'Gymnast Front Desk.lnk');
  const executablePath = process.execPath;
  const powershellScript = [
    '$shell = New-Object -ComObject WScript.Shell',
    `$shortcut = $shell.CreateShortcut(${JSON.stringify(shortcutPath)})`,
    `$shortcut.TargetPath = ${JSON.stringify(executablePath)}`,
    `$shortcut.WorkingDirectory = ${JSON.stringify(process.env.PORTABLE_EXECUTABLE_DIR)}`,
    "$shortcut.Description = 'Gymnast Front Desk - Gym Management Station'",
    '$shortcut.IconLocation = "' + executablePath.replace(/"/g, '\\"') + ',0"',
    '$shortcut.Save()'
  ].join('; ');

  execFile('powershell.exe', [
    '-NoProfile',
    '-NonInteractive',
    '-ExecutionPolicy', 'Bypass',
    '-Command', powershellScript
  ], (error) => {
    if (error) console.warn('Could not create the desktop shortcut:', error.message);
  });
}

function createWindow(port) {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    backgroundColor: '#101820',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.webContents.on('did-fail-load', (_event, errorCode, errorDescription) => {
    dialog.showErrorBox('Gymnast could not load', `${errorDescription} (${errorCode})`);
    app.quit();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.loadURL(`http://127.0.0.1:${port}`).catch((error) => {
    dialog.showErrorBox('Gymnast could not load', error.message);
    app.quit();
  });
  mainWindow.show();
  mainWindow.on('closed', () => { mainWindow = null; });
}

async function startDesktopApp() {
  process.env.PORT = '0';
  const dataDir = process.env.PORTABLE_EXECUTABLE_DIR
    ? path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'Gymnast Data')
    : app.getPath('userData');
  fs.mkdirSync(dataDir, { recursive: true });
  process.env.GYMNAST_DATA_DIR = dataDir;
  createPortableShortcut();

  const { server, startServer } = require('./server.js');
  localServer = server;
  const port = await startServer(0);
  createWindow(port);
}

const hasLock = app.requestSingleInstanceLock();
if (!hasLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    return startDesktopApp();
  }).catch((error) => {
    dialog.showErrorBox('Gymnast could not start', error.message);
    app.quit();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    if (localServer?.listening) localServer.close();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) startDesktopApp();
  });
}