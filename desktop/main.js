const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

const GAME_URL = 'https://xfaltix.github.io/fortrush/';
const ORIGIN = new URL(GAME_URL).origin;

const OFFLINE = 'data:text/html;charset=utf-8,' + encodeURIComponent(
  '<body style="margin:0;height:100vh;display:grid;place-items:center;background:#0a1a3a;color:#fff;font-family:sans-serif;text-align:center">' +
  '<div><h1>No connection</h1><p>FORTRUSH could not be loaded. Retrying...</p></div></body>'
);

if (!app.requestSingleInstanceLock()) app.quit();

let win;

function load() { win.loadURL(GAME_URL); }

function create() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#0a1a3a',
    autoHideMenuBar: true,
    title: 'FORTRUSH',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type === 'keyDown' && i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('data:')) return;
    if (new URL(url).origin !== ORIGIN) { e.preventDefault(); shell.openExternal(url); }
  });
  win.webContents.on('did-fail-load', (e, code, desc, url, main) => {
    if (!main || code === -3) return;
    win.loadURL(OFFLINE);
    setTimeout(load, 5000);
  });
  load();
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
