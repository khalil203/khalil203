/* K.LINKO JARVIS — desktop app. Opens the JARVIS web app in its own window, with full computer access built in. */
const { app, BrowserWindow, Tray, Menu, globalShortcut, session, systemPreferences, nativeImage, shell } = require('electron');
const path = require('path');
const bridge = require('./bridge');
const URL = 'https://khalil203.github.io/khalil203/jarvis/';
let win, tray, B;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => show());

function show() { if (!win) return create(); win.show(); win.focus(); }

function create() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 600, backgroundColor: '#020812', title: 'JARVIS',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.loadURL(URL);
  // Link the page to the built-in bridge automatically (no token copying)
  win.webContents.on('did-finish-load', () => win.webContents.executeJavaScript(`(() => {
    const K = 'klinko.jarvis.v1'; let s = {}; try { s = JSON.parse(localStorage.getItem(K)) || {}; } catch {}
    s.settings = { ...(s.settings || {}), bridge: ${JSON.stringify(B.url)}, token: ${JSON.stringify(B.token)} };
    localStorage.setItem(K, JSON.stringify(s));
    if (window.J) { J.S.settings.bridge = ${JSON.stringify(B.url)}; J.S.settings.token = ${JSON.stringify(B.token)}; J.save(); }
    document.documentElement.classList.add('desktop-app');
  })()`).catch(() => {}));
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.on('close', e => { if (!app.isQuitting) { e.preventDefault(); win.hide(); } });   // keeps running in the menu bar / tray
}

app.whenReady().then(async () => {
  B = bridge.start();
  const ok = new Set(['media', 'microphone', 'camera', 'notifications', 'clipboard-read', 'clipboard-sanitized-write', 'fileSystem', 'speaker-selection']);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(ok.has(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ok.has(perm));
  if (process.platform === 'darwin') { await systemPreferences.askForMediaAccess('microphone').catch(() => {}); await systemPreferences.askForMediaAccess('camera').catch(() => {}); }

  if (!require('fs').existsSync(path.join(app.getPath('userData'), 'first-run-done'))) {          // first launch: start with the computer, hidden in the menu bar
    app.setLoginItemSettings({ openAtLogin: true, openAsHidden: true });
    require('fs').writeFileSync(path.join(app.getPath('userData'), 'first-run-done'), '1');
  }
  create();
  const icon = nativeImage.createFromPath(path.join(__dirname, 'build', 'icon.png')).resize({ width: 18, height: 18 });
  tray = new Tray(icon); tray.setToolTip('JARVIS');
  const menu = () => Menu.buildFromTemplate([
    { label: 'Open JARVIS', accelerator: 'CommandOrControl+Shift+J', click: show },
    { label: 'Start at login', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin, click: i => app.setLoginItemSettings({ openAtLogin: i.checked, openAsHidden: true }) },
    { label: 'Reload', click: () => win?.reload() },
    { type: 'separator' },
    { label: 'Quit JARVIS', click: () => { app.isQuitting = true; app.quit(); } },
  ]);
  tray.setContextMenu(menu()); tray.on('click', show);
  globalShortcut.register('CommandOrControl+Shift+J', () => (win?.isVisible() && win.isFocused() ? win.hide() : show()));
  if (process.platform === 'darwin') app.dock?.setIcon(path.join(__dirname, 'build', 'icon.png'));
});
app.on('activate', show);
app.on('before-quit', () => { app.isQuitting = true; });
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => {});
