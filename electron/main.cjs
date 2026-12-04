const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const { DatabaseService } = require('./services/database.cjs');
const { createPasswordRecovery } = require('./services/password-recovery.cjs');
const { createAuthService } = require('./services/auth-service.cjs');
const { createLicenseService } = require('./services/license-service.cjs');
const { createUpdateService } = require('./services/update-service.cjs');
const { migrateLegacyTrialData } = require('./services/migrate-license-data.cjs');
const { createFinanceService } = require('./services/finance-service.cjs');
const { createRegistryService } = require('./services/registry-service.cjs');
const { createCrmService } = require('./services/crm-service.cjs');
const { createCrmIntelligenceService } = require('./services/crm-intelligence-service.cjs');
const { createCashflowService } = require('./services/cashflow-service.cjs');
const { createAnalyticsService } = require('./services/analytics-service.cjs');
const { createRecurrenceService } = require('./services/recurrence-service.cjs');
const { createAlertService } = require('./services/alert-service.cjs');
const { createReportService } = require('./services/report-service.cjs');
const { createBackupService } = require('./services/backup-service.cjs');
const { createLanService } = require('./services/lan-service.cjs');
const { createDocumentService } = require('./services/document-service.cjs');
const { createStatementImportService } = require('./services/statement-import-service.cjs');
const { createWorkspaceService } = require('./services/workspace-service.cjs');
const { createPlanningService } = require('./services/planning-service.cjs');
const { createAttachmentOcrService } = require('./services/attachment-ocr-service.cjs');
const { seedQaFixture } = require('./services/qa-fixture-service.cjs');
const { localDay } = require('./services/date-utils.cjs');
const { registerIpcHandlers } = require('./ipc-handlers.cjs');
const { registerPlanningIpcHandlers } = require('./planning-ipc.cjs');

const qaMode = process.env.ARTISYS_QA === '1' && !app.isPackaged;
if (qaMode) {
  const qaUserData = path.join(os.tmpdir(), 'artisys-financeiro-qa');
  if (process.env.ARTISYS_QA_RESET === '1') fs.rmSync(qaUserData, { recursive: true, force: true });
  app.setPath('userData', qaUserData);
}

let database;
let lanService;
let workspaceService;
let recurrenceTimer = null;

function createWindow() {
  const window = new BrowserWindow({
    width: qaMode ? 1440 : 1280,
    height: qaMode ? 900 : 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  window.once('ready-to-show', () => window.show());
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) window.loadURL(devUrl);
  else window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}

app.whenReady().then(async () => {
  if (!qaMode && app.isPackaged) migrateLegacyTrialData({ app, fs, path });
  database = new DatabaseService({
    dataDir: app.getPath('userData'),
    migrationsDir: path.join(__dirname, '..', 'database', 'migrations'),
  });
  database.open();
  const db = database.connection();
  const auth = createAuthService({ db });
  // Apenas o Electron de desenvolvimento com fixture isolada pode dispensar a ativação.
  const license = qaMode
    ? { status:() => ({active:true,mode:'licensed',reason:'qa-fixture',type:'PERPETUAL'}), requireActive:() => true, activateFromCatalog:async () => {throw new Error('QA only');} }
    : createLicenseService({
        dataDir:app.getPath('userData'),
        publicKey:fs.readFileSync(path.join(__dirname,'services','license-public.pem'),'utf8'),
        legacyPublicKeys:[fs.readFileSync(path.join(__dirname,'services','license-legacy-public.pem'),'utf8')]
      });
  if (qaMode) seedQaFixture({ db, auth, ledgerRows:Number(process.env.ARTISYS_QA_LEDGER_ROWS || 0) });
  const finance = createFinanceService({ db });
  const registry = createRegistryService({ db });
  const crm = createCrmService({ db, finance, registry });
  const crmIntelligence = createCrmIntelligenceService({ db, crm });
  const cashflow = createCashflowService({ db });
  const analytics = createAnalyticsService({ db, finance, cashflow });
  const recurrence = createRecurrenceService({ db, finance });
  const alerts = createAlertService({ db, finance, cashflow });
  const reports = createReportService({ db, finance, analytics });
  const planning = createPlanningService({ db, cashflow, finance, recurrence });
  const backup = createBackupService({ database, backupsDir: path.join(app.getPath('userData'), 'backups') });
  const documents = createDocumentService({ BrowserWindow, dialog });
  const statements = createStatementImportService({ db, finance });
  const workspaceRoot = path.join(app.getPath('userData'), 'workspace');
  workspaceService = createWorkspaceService({
    rootDir: workspaceRoot,
    storageFile: path.join(app.getPath('userData'), 'workspace-meta.sqlite'),
    shell,
  });
  const attachmentOcr = createAttachmentOcrService({ db, workspaceRoot });
  lanService = createLanService({ db, finance, cashflow, analytics, alerts, authorize:() => license.requireActive() });

  try { backup.runAutomaticBackup(); } catch (error) { console.error('Automatic backup failed:', error); }
  if (license.status().active) {
    try { await lanService.startConfigured(); } catch (error) { console.error('LAN server failed to start:', error); }
  }

  ipcMain.handle('license:status',() => license.status());
  ipcMain.handle('license:activate',async (_event,code) => {
    const state=await license.activateFromCatalog(code);
    try { recurrence.generateDue({asOf:localDay()}); } catch(error) { console.error('Recurring generation on activation failed:',error); }
    try { await lanService.startConfigured(); } catch(error) { console.error('LAN server failed to start:',error); }
    return state;
  });
  const licensedIpc={handle(channel,handler){
    ipcMain.handle(channel,(...args)=>{license.requireActive();return handler(...args);});
  }};
  const recovery=createPasswordRecovery({license,auth});
  licensedIpc.handle('auth:recovery:request',(_event,email)=>recovery.request(email));
  licensedIpc.handle('auth:recovery:confirm',(_event,input)=>recovery.confirm(input));
  registerIpcHandlers({ ipcMain:licensedIpc, app, dialog, database, auth, finance, registry, crm, crmIntelligence, cashflow, analytics, recurrence, alerts, reports, backup, lan: lanService, documents, statements, workspace: workspaceService });
  registerPlanningIpcHandlers({ ipcMain:licensedIpc, auth, planning, attachmentOcr });
  const updates=createUpdateService({
    ipcMain,app,BrowserWindow,
    updater:!qaMode&&app.isPackaged&&process.platform==='win32'?require('electron-updater').autoUpdater:null
  });

  const refreshRecurring = () => {
    try {
      if (!license.status().active) return;
      const generated = recurrence.generateDue({ asOf: localDay() });
      if (generated.length) BrowserWindow.getAllWindows().forEach((win) => win.webContents.send('finance:data-changed', { generated: generated.length }));
    } catch (error) { console.error('Recurring account generation failed:', error); }
  };
  refreshRecurring();
  recurrenceTimer = setInterval(refreshRecurring, 5 * 60 * 1000);
  createWindow();
  updates.start();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (recurrenceTimer) clearInterval(recurrenceTimer);
  lanService?.stop().catch(() => {});
  workspaceService?.close().catch(() => {});
  database?.close();
});