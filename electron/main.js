// Matilda Draws — finestra Windows (Electron)
const { app, BrowserWindow, protocol, net, shell, session, dialog } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 720, minHeight: 560,
    title: 'Matilda Draws', backgroundColor: '#f6f1e7', autoHideMenuBar: true,
    icon: path.join(__dirname, '..', 'www', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.loadURL('app://matilda/index.html');
  // disegno non salvato: chiede prima di chiudere (Electron altrimenti blocca la chiusura in silenzio)
  win.webContents.on('will-prevent-unload', e => {
    const c = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Esci senza salvare', 'Resta'], defaultId: 1, cancelId: 1, title: 'Matilda Draws', message: 'Il disegno non è salvato.', detail: 'Vuoi uscire lo stesso?' });
    if (c === 0) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}

app.whenReady().then(() => {
  const root = path.join(__dirname, '..', 'www');
  protocol.handle('app', req => {
    const rel = decodeURIComponent(new URL(req.url).pathname).replace(/^\/+/, '');
    const file = path.normalize(path.join(root, rel || 'index.html'));
    if (!file.startsWith(root)) return new Response('no', { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // permesso webcam per la modalità ricalco
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'media' || perm === 'fullscreen'));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
