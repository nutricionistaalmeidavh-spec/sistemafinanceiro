/// <reference types="vite/client" />

declare global {
  type FinanceiroRole = 'ADMIN' | 'FINANCE' | 'MANAGER' | 'READONLY' | 'CRM';
  type FinanceiroKind = 'PAYABLE' | 'RECEIVABLE';
  type CategoryNature = 'REVENUE' | 'EXPENSE';
  type CashDirection = 'IN' | 'OUT';
  type CashMovementType = 'OPENING' | 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER' | 'ADJUSTMENT' | 'SETTLEMENT';
  type StatementSourceType = 'CSV' | 'OFX' | 'PDF' | 'MANUAL' | 'XLSX' | 'ODS' | 'QIF';


  type CrmStage = 'NEW'|'QUALIFIED'|'PROPOSAL'|'WON'|'LOST';
  type CrmQuoteStatus = 'DRAFT'|'SENT'|'ACCEPTED'|'REJECTED';
  interface CrmImportRow {name:string;email?:string;phone?:string;document?:string;source?:string;notes?:string}
  interface CrmImportPreview {rows:Array<CrmImportRow&{index:number;status:'INVALID'|'DUPLICATE'|'READY';reason:string}>;ready:number;duplicates:number;invalid:number}
  interface CrmPipelineStage {id:string;pipelineId:string;name:string;legacyStage:CrmStage;probabilityBps:number;position:number;active:boolean}
  interface CrmPipeline {id:string;name:string;isDefault:boolean;active:boolean;stages:CrmPipelineStage[]}
  interface CrmOwner {id:string;name:string;role:FinanceiroRole}
  interface CrmGoalProgress {id:string;ownerId:string;ownerName:string;month:string;targetCents:number;actualCents:number;achievementBps:number;remainingCents:number}
  interface CrmAppointment {id:string;opportunityId:string;title:string;scheduledDate:string;scheduledTime:string;durationMinutes:number;kind:'MEETING'|'CALL'|'FOLLOWUP'|'OTHER';status:'PLANNED'|'DONE'|'CANCELLED';ownerId:string|null;notes:string|null;createdAt:string;updatedAt:string}
  interface CrmAgendaItem {id:string;type:'TASK'|'APPOINTMENT';opportunityId:string;title:string;date:string;time:string|null;status:string;ownerId:string|null;kind?:string}
  interface CrmFollowups {overdue:CrmAgendaItem[];today:CrmAgendaItem[];upcoming:CrmAgendaItem[]}
  interface CrmSalesReport {from:string;to:string;ownerId:string|null;pipelineId:string|null;leadCount:number;leadConvertedCount:number;createdCount:number;wonCount:number;lostCount:number;winRateBps:number;leadConversionBps:number;wonCents:number;lostCents:number;openPipelineCents:number;lossReasons:Array<{reason:string;count:number;amountCents:number}>}
  interface CrmForecast {from:string;to:string;openCents:number;weightedCents:number;unscheduledCents:number;months:Array<{month:string;openCents:number;weightedCents:number;count:number}>}
  interface PageResult<T>{items:T[];hasMore:boolean;nextCursor:string|null;total?:number}
  interface CrmLead {id:string;name:string;document:string|null;phone:string|null;email:string|null;source:string;status:'NEW'|'QUALIFIED'|'CONVERTED'|'DISCARDED';customerId:string|null;notes:string|null;ownerId:string|null;createdAt:string;updatedAt:string}
  interface CrmOpportunity {partyName?:string|null;id:string;leadId:string|null;customerId:string|null;title:string;amountCents:number;stage:CrmStage;pipelineId:string|null;stageId:string|null;expectedCloseAt:string|null;ownerId:string|null;lossReason:string|null;closedAt:string|null;createdAt:string;updatedAt:string}
  interface CrmStageHistory {id:string;opportunityId:string;fromStage:CrmStage|null;toStage:CrmStage;actorId:string|null;changedAt:string}
  interface CrmActivity {id:string;opportunityId:string;kind:'CALL'|'EMAIL'|'WHATSAPP'|'MEETING'|'NOTE';note:string;occurredAt:string;createdAt:string}
  interface CrmTask {id:string;opportunityId:string;title:string;dueAt:string|null;doneAt:string|null;done:boolean;createdAt:string;updatedAt:string}
  interface CrmQuoteItem {id:string;description:string;quantity:number;unitPriceCents:number;totalCents:number;position:number}
  interface CrmQuote {id:string;opportunityId:string;version:number;status:CrmQuoteStatus;totalCents:number;notes:string|null;createdAt:string;items:CrmQuoteItem[]}
  interface CrmBillingPreview {quoteId:string;quoteVersion:number;opportunityId:string;customerId:string;customerName:string;totalCents:number;installments:Array<{number:number;amountCents:number;dueAt:string}>}
  interface CrmBillingLink {id:string;quote_id:string;opportunity_id:string;installment_no:number;financial_entry_id:string;amount_cents:number;due_at:string;entry:FinanceEntry|null}
  interface CrmMetrics {stageTotalsCents:Record<CrmStage,number>;wonCount:number;leadCount:number;overdueTasks:number}

  interface FinanceiroUser { id:string; login:string; name:string; role:FinanceiroRole; permissions?:string[]; active:boolean; createdAt?:string; updatedAt?:string }
  interface FinanceiroSession { user:FinanceiroUser; permissions:string[] }
  interface FinanceiroLicenseStatus { active:boolean; reason:string; mode:'licensed'; message?:string; type?:'TRIAL'|'TERM'|'PERPETUAL'; licenseId?:string; customer?:string; expiresAt?:string; daysRemaining?:number }
  interface FinanceiroUpdateStatus { state:'idle'|'checking'|'available'|'up-to-date'|'downloading'|'downloaded'|'error'|'disabled'; currentVersion:string; availableVersion?:string; releaseNotes?:string; percent?:number; message?:string }
  interface FinanceiroHealth { ok:boolean; storage:'sqlite'; userVersion:number; path:string }
  interface FinanceAccount { id:string; name:string; type:'CASH'|'BANK'|'CARD'|'OTHER'; active:boolean }
  interface FinanceSettlement { id:string; entryId:string; accountId?:string|null; amountCents:number; method?:string|null; note?:string|null; occurredAt:string; createdAt:string; reversedAt?:string|null }
  interface FinanceEntry { id:string; kind:FinanceiroKind; description:string; categoryId?:string|null; accountId?:string|null; customerId?:string|null; creditorId?:string|null; amountCents:number; issueAt?:string|null; dueAt:string; status:'OPEN'|'PARTIAL'|'SETTLED'|'CANCELLED'; sourceType?:string|null; sourceId?:string|null; notes?:string|null; recurrenceRuleId?:string|null; recurrenceKey?:string|null; settledCents:number; openCents:number; isOverdue:boolean; settlements:FinanceSettlement[]; approval:{status:'NOT_REQUIRED'|'REQUIRED'|'PENDING'|'APPROVED';policyId:string|null} }
  interface FinancialSummary { payableTotalCents:number; payableSettledCents:number; payableOpenCents:number; receivableTotalCents:number; receivableSettledCents:number; receivableOpenCents:number; overduePayableCents:number; overdueReceivableCents:number }
  interface PartyRecord { id:string; name:string; document?:string|null; phone?:string|null; email?:string|null; notes?:string|null; active:boolean }
  interface FinancialCategory { id:string; name:string; nature:CategoryNature; dreGroup:string; active:boolean }
  interface CashflowMovement { id:string; accountId:string; direction:CashDirection; type:CashMovementType; amountCents:number; occurredAt:string; note?:string|null; transferId?:string|null; sourceType:'MANUAL'|'SETTLEMENT'; sourceId?:string|null; createdAt:string }
  interface AccountBalance { id:string; name:string; type:FinanceAccount['type']; active:boolean; balanceCents:number }
  interface CashflowSummary { openingBalanceCents:number; inCents:number; outCents:number; netCents:number; closingBalanceCents:number }
  interface DreGroup { group:string; revenueCents:number; expenseCents:number; resultCents:number }
  interface DreReport { basis:'realized'|'accrual'; from:string; to:string; groups:DreGroup[]; totals:{revenueCents:number;expenseCents:number;resultCents:number} }
  interface FinancialIndicators extends FinancialSummary { receivedCents:number; paidCents:number; resultCents:number; bankBalanceCents:number; totalBalanceCents:number }
  interface DashboardSnapshot { year:number; range:{from:string;to:string}; balanceAsOf:string; cards:FinancialIndicators; accountBalances:AccountBalance[]; monthly:Array<{month:string;inCents:number;outCents:number;netCents:number}>; topExpenses:Array<{description:string;amountCents:number}>; dre:DreReport }
  interface RecurringRule { id:string; kind:FinanceiroKind; description:string; categoryId?:string|null; accountId?:string|null; customerId?:string|null; creditorId?:string|null; amountCents:number; startDate:string; endDate?:string|null; dueDay:number; intervalMonths:number; intervalDays?:number|null; annualAdjustmentBps:number; maxOccurrences?:number|null; generatedCount:number; nextDueAt:string; notes?:string|null; active:boolean; lifecycleStatus:'ACTIVE'|'PAUSED'|'COMPLETED'; createdAt:string; updatedAt:string }
  interface RecurringForecast { ruleId:string; kind:FinanceiroKind; description:string; dueAt:string; amountCents:number; status:'FORECAST'; accountId?:string|null; categoryId?:string|null }
  interface RecurringOccurrencePreview { dueAt:string; amountCents:number }

  interface StatementClassification { matched:boolean; ruleId:string|null; confidence:number; reason:string; assignments?:Record<string,unknown> }
  interface StatementCanonicalTransaction { id:string; accountId:string; date:string; description:string; amountCents:number; direction:'credit'|'debit'; counterparty?:string; normalized?:string; category?:string; sourceFingerprint:string; businessFingerprint:string; classification:StatementClassification }
  interface StatementPreview { sourceType:StatementSourceType; documentId:string; transactions:StatementCanonicalTransaction[]; duplicates:StatementCanonicalTransaction[]; summary:{parsed:number;accepted:number;duplicates:number;classified:number;needsReview:number} }
  interface StatementStoredTransaction { id:string; batch_id:string; account_id:string; account_name:string; occurred_at:string; description:string; normalized_description:string; counterparty?:string|null; amount_cents:number; direction:'credit'|'debit'; category_label?:string|null; source_fingerprint:string; business_fingerprint:string; rule_id?:string|null; rule_reason?:string|null; rule_confidence:number; review_status:'PENDING'|'AUTO_CLASSIFIED'|'REVIEWED'|'MATCHED'; created_at:string }
  interface StatementInput { sourceType:StatementSourceType; accountId:string; documentId?:string; filename?:string; content?:string; text?:string; dataBase64?:string; rows?:Array<Record<string,unknown>>; columnMapping?:Record<string,string>; qifDateOrder?:'AUTO'|'DMY'|'MDY'; rules?:Array<Record<string,unknown>> }
  interface StatementSuggestion { transactionId:string; allocations:Array<{obligationId:string;amountCents:number}>; confidence:number; kind:string; reason:string; evidence?:Record<string,unknown> }
  interface StatementTransferSuggestions { internalTransfers:Array<Record<string,unknown>>; withdrawals:Array<Record<string,unknown>>; returns:Array<Record<string,unknown>>; matchedTransactionIds:string[] }

  interface WorkspaceItem { name:string; path:string; parentPath:string; type:'folder'|'file'; extension:string; size:number; modifiedAt:string; createdAt:string }
  interface WorkspaceListing { path:string; parentPath:string; items:WorkspaceItem[] }
  interface WorkspaceTreeNode { name:string; path:string; children:WorkspaceTreeNode[] }
  interface WorkspaceTrashItem { id:string; name:string; originalPath:string; storedName?:string; deletedAt:string; type:'folder'|'file' }
  interface WorkspacePreferences { viewMode:'list'|'grid'; sortBy:'name'|'modifiedAt'|'size'|'type'; sortDirection:'asc'|'desc' }

  interface FinanceAlert { key:string; type:'DUE_TODAY'|'OVERDUE'|'LOW_BALANCE'|'INTERNAL'; severity:'INFO'|'WARNING'|'CRITICAL'; title:string; body:string; entityType:string; entityId:string; amountCents?:number; thresholdCents?:number; dueAt?:string; state?:'READ'|'DISMISSED'|null; read:boolean; dismissed:boolean }
  interface AlertThreshold { accountId:string; accountName:string; thresholdCents:number; enabled:boolean; updatedAt?:string }
  interface FinancialReportRow { id:string; dueAt:string; kind:FinanceiroKind; description:string; status:string; amountCents:number; settledCents:number; openCents:number; isOverdue:boolean; account:string; category:string; counterparty:string; costCenters?:string; tags?:string }
  interface CostCenterReportTotal { centerId:string; code:string; name:string; revenueCents:number; expenseCents:number; settledCents:number; openCents:number; entries:number }
  interface FinancialReport { kind:'FINANCIAL_REPORT'; generatedAt:string; filters:Record<string,unknown>; rows:FinancialReportRow[]; totals:{amountCents:number;settledCents:number;openCents:number}; costCenterTotals?:CostCenterReportTotal[]; indicators?:FinancialIndicators }
  interface SettlementReceipt { kind:'SETTLEMENT_RECEIPT'; title:string; number:string; generatedAt:string; entry:{id:string;kind:FinanceiroKind;description:string;amountCents:number}; settlement:{id:string;amountCents:number;method?:string|null;occurredAt:string;note?:string|null}; counterparty?:{id:string;name:string;document?:string|null}|null; account?:{id:string;name:string;type:string}|null; category?:{id:string;name:string;nature:string;dreGroup:string}|null }
  interface BackupRecord { id:string; kind:'MANUAL'|'AUTO'|'PRE_MIGRATION'|'PRE_RESTORE'; path:string; sha256:string; bytes:number; schema_version?:number; schemaVersion?:number; status?:string; created_at?:string; createdAt?:string; verified_at?:string|null }
  interface LanStatus { enabled:boolean; host:string; port:number; updatedAt?:string|null; running:boolean; address?:{host:string;port:number}|null; urls:string[] }
  interface LanPairingCode { id:string; code:string; expiresAt:string }

  interface Window {
    financeiro?: {
      system:{ health():Promise<FinanceiroHealth> };
      license:{ status():Promise<FinanceiroLicenseStatus>; activate(code:string):Promise<FinanceiroLicenseStatus> };
      updates:{ status():Promise<FinanceiroUpdateStatus>; check():Promise<FinanceiroUpdateStatus>; download():Promise<FinanceiroUpdateStatus>; install():Promise<void>; onStatus(callback:(status:FinanceiroUpdateStatus)=>void):()=>void };
      auth:{ recoveryRequest(email:string):Promise<{accepted:boolean}>; recoveryConfirm(input:{code:string;password:string}):Promise<{reset:boolean}>; needsBootstrap():Promise<boolean>; bootstrap(input:{name?:string;password:string}):Promise<FinanceiroUser>; login(login:string,password:string):Promise<{token:string;expiresAt:number;user:FinanceiroUser;permissions:string[]}>; session(token:string):Promise<FinanceiroSession>; logout(token:string):Promise<void>; listUsers(token:string):Promise<FinanceiroUser[]>; permissionCatalog(token:string):Promise<{delegable:string[];presets:Record<FinanceiroRole,string[]>}>; createUser(token:string,input:{name:string;login:string;password:string;role:FinanceiroRole;permissions?:string[]}):Promise<FinanceiroUser>; updateUser(token:string,userId:string,input:{name:string;login:string;password?:string;permissions?:string[]}):Promise<FinanceiroUser>; setUserActive(token:string,userId:string,active:boolean):Promise<FinanceiroUser> };
      finance:{ listAccounts(token:string,filters?:{includeInactive?:boolean}):Promise<FinanceAccount[]>; createAccount(token:string,input:{name:string;type:FinanceAccount['type']}):Promise<FinanceAccount>; listEntries(token:string,filters?:Record<string,unknown>):Promise<FinanceEntry[]>; listEntriesPage(token:string,filters?:Record<string,unknown>):Promise<PageResult<FinanceEntry>>; createEntry(token:string,input:Record<string,unknown>):Promise<FinanceEntry>; updateEntry(token:string,entryId:string,input:Record<string,unknown>):Promise<FinanceEntry>; onDataChanged(callback:(payload:{generated?:number;scope?:string})=>void):()=>void; settleEntry(token:string,entryId:string,input:{amountCents:number;method?:string;occurredAt?:string;accountId?:string;note?:string}):Promise<{settlement:FinanceSettlement;entry:FinanceEntry}>; reverseSettlement(token:string,settlementId:string,reason:string):Promise<{settlement:FinanceSettlement;entry:FinanceEntry}>; cancelEntry(token:string,entryId:string,reason:string):Promise<FinanceEntry>; summary(token:string,filters?:Record<string,unknown>):Promise<FinancialSummary> };
      statements:{ preview(token:string,input:StatementInput):Promise<StatementPreview>; inspectXlsx(token:string,dataBase64:string):Promise<{headers:string[];rowCount:number;previewRows:string[][]}>; inspectOds(token:string,dataBase64:string):Promise<{headers:string[];rowCount:number;previewRows:string[][]}>; commit(token:string,input:StatementInput):Promise<{batchId:string;inserted:number;duplicates:number;summary:StatementPreview['summary']}>; list(token:string,filters?:Record<string,unknown>):Promise<StatementStoredTransaction[]>; suggestTransfers(token:string,filters?:Record<string,unknown>):Promise<StatementTransferSuggestions>; suggestEntries(token:string,filters?:Record<string,unknown>):Promise<StatementSuggestion[]>; decision(token:string,input:{transactionId:string;entryId:string;decision:'accepted'|'rejected'|'manual';amountCents?:number}):Promise<{transactionId:string;entryId:string;decision:string;stats:{accepted:number;rejected:number;manual:number}}> };
      workspace:{ list(token:string,path?:string):Promise<WorkspaceListing>; tree(token:string):Promise<WorkspaceTreeNode>; search(token:string,query:string):Promise<WorkspaceItem[]>; listTrash(token:string):Promise<WorkspaceTrashItem[]>; preferences(token:string):Promise<WorkspacePreferences>; setPreferences(token:string,input:Partial<WorkspacePreferences>):Promise<WorkspacePreferences>; createFolder(token:string,parentPath:string,name:string):Promise<WorkspaceItem>; createFile(token:string,parentPath:string,name:string,content?:string):Promise<WorkspaceItem>; importFiles(token:string,targetPath:string):Promise<{canceled:boolean;items:WorkspaceItem[]}>; importDropped(token:string,targetPath:string,files:File[]):Promise<WorkspaceItem[]>; rename(token:string,path:string,name:string):Promise<WorkspaceItem>; move(token:string,path:string,targetPath:string):Promise<WorkspaceItem>; copy(token:string,path:string,targetPath:string):Promise<WorkspaceItem>; trash(token:string,path:string):Promise<WorkspaceTrashItem>; restore(token:string,id:string):Promise<WorkspaceItem>; deleteForever(token:string,id:string):Promise<boolean>; open(token:string,path:string):Promise<{opened:boolean;reason?:string}>; reveal(token:string,path:string):Promise<{revealed:boolean;reason?:string}> };
      cashflow:{ docx(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;dataBase64:string}>; savePdf(token:string,filters?:Record<string,unknown>):Promise<{canceled:boolean;path?:string;bytes?:number}>; listMovements(token:string,filters?:{from?:string;to?:string;accountId?:string}):Promise<CashflowMovement[]>; createMovement(token:string,input:{accountId:string;type:Exclude<CashMovementType,'TRANSFER'|'SETTLEMENT'>;direction?:CashDirection;amountCents:number;occurredAt?:string;note?:string}):Promise<CashflowMovement>; transfer(token:string,input:{fromAccountId:string;toAccountId:string;amountCents:number;occurredAt?:string;note?:string}):Promise<{transferId:string;out:CashflowMovement;in:CashflowMovement}>; balances(token:string,filters?:{asOf?:string;includeInactive?:boolean}):Promise<AccountBalance[]>; summary(token:string,filters?:{from?:string;to?:string;accountId?:string}):Promise<CashflowSummary> };
      analytics:{ dre(token:string,filters?:{from?:string;to?:string;basis?:'realized'|'accrual'}):Promise<DreReport>; dreXlsx(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;dataBase64:string}>; dreDocx(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;dataBase64:string}>; drePdf(token:string,filters?:Record<string,unknown>):Promise<{canceled:boolean;path?:string;bytes?:number}>; indicators(token:string,filters?:Record<string,unknown>):Promise<FinancialIndicators>; dashboard(token:string,filters?:{year?:number}):Promise<DashboardSnapshot> };
      recurrence:{ list(token:string,filters?:{includeInactive?:boolean}):Promise<RecurringRule[]>; upcoming(token:string,filters?:{from?:string;to?:string;limit?:number}):Promise<RecurringForecast[]>; preview(token:string,input:Record<string,unknown>):Promise<RecurringOccurrencePreview[]>; create(token:string,input:Record<string,unknown>):Promise<RecurringRule>; update(token:string,id:string,input:Record<string,unknown>):Promise<RecurringRule>; setActive(token:string,id:string,active:boolean):Promise<RecurringRule>; generate(token:string,asOf:string):Promise<FinanceEntry[]>; generateNext(token:string,id:string,expectedDueAt:string):Promise<FinanceEntry[]> };
      alerts:{ list(token:string,filters?:{asOf?:string;includeDismissed?:boolean}):Promise<FinanceAlert[]>; acknowledge(token:string,alertKey:string,state:'READ'|'DISMISSED'):Promise<{alertKey:string;userId:string;state:string}>; listThresholds(token:string):Promise<AlertThreshold[]>; setThreshold(token:string,accountId:string,thresholdCents:number,enabled:boolean):Promise<AlertThreshold>; saveInternal(token:string,input:{id?:string;title:string;body?:string;severity?:'INFO'|'WARNING'|'CRITICAL';startsAt?:string;endsAt?:string;active?:boolean}):Promise<Record<string,unknown>> };
      reports:{ financial(token:string,filters?:Record<string,unknown>):Promise<FinancialReport>; receipt(token:string,settlementId:string):Promise<SettlementReceipt>; csv(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;data:string}>; xlsx(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;dataBase64:string}>; ods(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;dataBase64:string}>; docx(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;dataBase64:string}>; json(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;data:string}>; package(token:string,filters?:Record<string,unknown>):Promise<{filename:string;mime:string;dataBase64:string}>; selectArchive(token:string):Promise<{canceled:boolean;archiveId?:string;filename?:string;preview?:{valid:boolean;summary:{rows:number;amountCents:number;settledCents:number;openCents:number}}}>; importArchive(token:string,id:string):Promise<{imported:boolean;sha256:string;rows:number;mode:string}>; selectPdfForm(token:string):Promise<{canceled:boolean;formId?:string;filename?:string;fields?:Array<{name:string;type:string;options:string[]}>}>; fillPdfForm(token:string,id:string,values:Record<string,string|boolean>):Promise<{canceled:boolean;path?:string;bytes?:number}>; mergePdf(token:string):Promise<{canceled:boolean;path?:string;bytes?:number}>; savePdf(token:string,filters?:Record<string,unknown>):Promise<{canceled:boolean;path?:string;bytes?:number}>; print(token:string,filters?:Record<string,unknown>):Promise<{printed:boolean}>; saveReceiptPdf(token:string,settlementId:string):Promise<{canceled:boolean;path?:string;bytes?:number}>; printReceipt(token:string,settlementId:string):Promise<{printed:boolean}> };
      backup:{ list(token:string,filters?:Record<string,unknown>):Promise<BackupRecord[]>; create(token:string):Promise<BackupRecord>; verify(token:string,filePath:string):Promise<{valid:boolean;reason:string;sha256?:string;bytes?:number;schemaVersion?:number}>; restoreSelect(token:string):Promise<{canceled:boolean;restored?:boolean;restarting?:boolean;safetyBackup?:string}> };
      lan:{ status(token:string):Promise<LanStatus>; configure(token:string,input:{enabled:boolean;host:string;port:number}):Promise<LanStatus>; pairingCode(token:string):Promise<LanPairingCode> };
      crmIntelligence:{
        listOwners(token:string):Promise<CrmOwner[]>;
        listPipelines(token:string,filters?:{includeInactive?:boolean}):Promise<CrmPipeline[]>;
        savePipeline(token:string,input:{id?:string;name:string;active?:boolean}):Promise<CrmPipeline>;
        setDefaultPipeline(token:string,id:string):Promise<CrmPipeline>;
        saveStage(token:string,input:{id?:string;pipelineId:string;name:string;legacyStage?:CrmStage;probabilityBps?:number;position?:number;active?:boolean}):Promise<CrmPipelineStage>;
        assignPipeline(token:string,id:string,pipelineId:string):Promise<CrmOpportunity>;
        moveToStage(token:string,id:string,stageId:string,options?:{lossReason?:string}):Promise<CrmOpportunity>;
        setExpectedClose(token:string,id:string,date:string|null):Promise<CrmOpportunity>;
        assignOwner(token:string,id:string,ownerId:string|null):Promise<CrmOpportunity>;
        listStageMovements(token:string,id:string):Promise<Array<{id:string;fromStageId:string|null;stageId:string|null;fromStage:CrmStage;toStage:CrmStage;changedAt:string}>>;
        listGoals(token:string,filters?:{month?:string;ownerId?:string}):Promise<CrmGoalProgress[]>;
        saveGoal(token:string,input:{ownerId:string;month:string;targetCents:number}):Promise<CrmGoalProgress>;
        listAppointments(token:string,filters?:{from?:string;to?:string;opportunityId?:string;ownerId?:string}):Promise<CrmAppointment[]>;
        saveAppointment(token:string,input:{id?:string;opportunityId:string;title:string;scheduledDate:string;scheduledTime:string;durationMinutes?:number;kind?:CrmAppointment['kind'];ownerId?:string;notes?:string}):Promise<CrmAppointment>;
        setAppointmentStatus(token:string,id:string,status:'PLANNED'|'DONE'|'CANCELLED'):Promise<CrmAppointment>;
        agenda(token:string,filters:{from:string;to:string;ownerId?:string}):Promise<CrmAgendaItem[]>;
        followups(token:string,filters?:{asOf?:string;ownerId?:string}):Promise<CrmFollowups>;
        report(token:string,filters:{from:string;to:string;ownerId?:string;pipelineId?:string}):Promise<CrmSalesReport>;
        forecast(token:string,filters:{from:string;to:string;ownerId?:string;pipelineId?:string}):Promise<CrmForecast>;
        exportCsv(token:string,filters:{from:string;to:string;ownerId?:string;pipelineId?:string}):Promise<{filename:string;mime:string;data:string}>;
      };
      crm:{
        listLeads(token:string,filters?:{query?:string;status?:string}):Promise<CrmLead[]>;
        listLeadsPage(token:string,filters?:{query?:string;status?:string;cursor?:string|null;limit?:number}):Promise<PageResult<CrmLead>>;
        saveLead(token:string,input:{id?:string;name:string;document?:string;phone?:string;email?:string;source?:string;notes?:string}):Promise<CrmLead>;
        previewLeadImport(token:string,rows:CrmImportRow[]):Promise<CrmImportPreview>;
        commitLeadImport(token:string,rows:CrmImportRow[]):Promise<{created:number;skipped:number}>;
        setLeadStatus(token:string,id:string,status:'NEW'|'QUALIFIED'|'DISCARDED'):Promise<CrmLead>;
        convertLead(token:string,id:string,input?:{customerId?:string}):Promise<PartyRecord>;
        listOpportunities(token:string,filters?:{query?:string;stage?:CrmStage}):Promise<CrmOpportunity[]>;
        listOpportunitiesPage(token:string,filters?:{query?:string;stage?:CrmStage;pipelineId?:string;quoteOnly?:boolean;cursor?:string|null;limit?:number}):Promise<PageResult<CrmOpportunity>&{stageTotals:Record<string,{count:number;amountCents:number}>}>;
        getOpportunity(token:string,id:string):Promise<CrmOpportunity>;
        saveOpportunity(token:string,input:{id?:string;leadId?:string;customerId?:string;title:string;amountCents:number;ownerId?:string;expectedCloseAt?:string;pipelineId?:string}):Promise<CrmOpportunity>;
        moveOpportunity(token:string,id:string,stage:CrmStage,options?:{lossReason?:string}):Promise<CrmOpportunity>;
        listStageHistory(token:string,opportunityId:string):Promise<CrmStageHistory[]>;
        listActivities(token:string,opportunityId:string):Promise<CrmActivity[]>;
        addActivity(token:string,input:{opportunityId:string;kind:CrmActivity['kind'];note:string}):Promise<CrmActivity>;
        listTasks(token:string,filters?:{opportunityId?:string;pending?:boolean}):Promise<CrmTask[]>;
        listTasksPage(token:string,filters?:{opportunityId?:string;pending?:boolean;cursor?:string|null;limit?:number}):Promise<PageResult<CrmTask>>;
        saveTask(token:string,input:{opportunityId:string;title:string;dueAt?:string}):Promise<CrmTask>;
        setTaskDone(token:string,id:string,done:boolean):Promise<CrmTask>;
        listQuotes(token:string,opportunityId:string):Promise<CrmQuote[]>;
        createQuote(token:string,input:{opportunityId:string;items:Array<{description:string;quantity:number;unitPriceCents:number}>;notes?:string}):Promise<CrmQuote>;
        setQuoteStatus(token:string,id:string,status:CrmQuoteStatus):Promise<CrmQuote>;
        saveQuotePdf(token:string,id:string):Promise<{canceled:boolean;path?:string;bytes?:number}>;
        previewReceivables(token:string,input:{quoteId:string;installments:number;firstDueAt:string}):Promise<CrmBillingPreview>;
        confirmReceivables(token:string,input:{quoteId:string;installments:number;firstDueAt:string;expectedTotalCents:number;accountId?:string;categoryId?:string}):Promise<{alreadyConfirmed:boolean;entries:FinanceEntry[]}>;
        listBillingLinks(token:string,opportunityId:string):Promise<CrmBillingLink[]>;
        metrics(token:string):Promise<CrmMetrics>;
      };
      registry:{ listCustomers(token:string,filters?:Record<string,unknown>):Promise<PartyRecord[]>; listCustomersPage(token:string,filters?:{query?:string;includeInactive?:boolean;cursor?:string|null;limit?:number}):Promise<PageResult<PartyRecord>>; getCustomer(token:string,id:string):Promise<PartyRecord|null>; saveCustomer(token:string,input:Partial<PartyRecord>&{name:string}):Promise<PartyRecord>; setCustomerActive(token:string,id:string,active:boolean):Promise<PartyRecord>; listCreditors(token:string,filters?:Record<string,unknown>):Promise<PartyRecord[]>; listCreditorsPage(token:string,filters?:{query?:string;includeInactive?:boolean;cursor?:string|null;limit?:number}):Promise<PageResult<PartyRecord>>; getCreditor(token:string,id:string):Promise<PartyRecord|null>; saveCreditor(token:string,input:Partial<PartyRecord>&{name:string}):Promise<PartyRecord>; setCreditorActive(token:string,id:string,active:boolean):Promise<PartyRecord>; listCategories(token:string,filters?:{nature?:CategoryNature;includeInactive?:boolean}):Promise<FinancialCategory[]>; saveCategory(token:string,input:Partial<FinancialCategory>&{name:string;nature:CategoryNature}):Promise<FinancialCategory>; setCategoryActive(token:string,id:string,active:boolean):Promise<FinancialCategory> };
    };
  }
}

export {};
