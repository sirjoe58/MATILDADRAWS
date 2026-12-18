// Imposta icona e informazioni dell'eseguibile Windows senza wine (usa resedit)
const fs = require('fs'), path = require('path');
exports.default = async function (ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = await import('resedit');
  const PE = await import('pe-library');
  const { NtExecutable, NtExecutableResource, Resource, Data } = { ...ResEdit, ...PE, ...(ResEdit.default || {}), ...(PE.default || {}) };
  const exe = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.exe');
  const ne = NtExecutable.from(fs.readFileSync(exe));
  const res = NtExecutableResource.from(ne);
  const ico = Data.IconFile.from(fs.readFileSync(path.join(__dirname, '..', 'res', 'icon.ico')));
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map(i => i.data));
  const vi = Resource.VersionInfo.fromEntries(res.entries)[0];
  const v = ctx.packager.appInfo.version.split('.').map(Number);
  vi.setFileVersion(v[0], v[1], v[2], 0, 1033); vi.setProductVersion(v[0], v[1], v[2], 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, { FileDescription: 'Matilda Draws', ProductName: 'Matilda Draws', CompanyName: 'Sergio Mantovani', OriginalFilename: 'Matilda Draws.exe', LegalCopyright: '© 2026 Sergio Mantovani' });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(ne);
  fs.writeFileSync(exe, Buffer.from(ne.generate()));
  console.log('  • icona e versione impostate su', path.basename(exe));
};
