import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AccessCodeRecord,
  AuditLogEvent,
  CanonicalProduct,
  CreatorDonationRecord,
  EntityDefinition,
  MtcWorkListing,
  MtcWorkSocialChannel,
  MtcWorkSocialQueueItem,
  MtcWorkUserBalanceAccount,
  RegisteredApp,
  StockSyncEvent,
} from '../types/mtc';

/** Blueprint-synchronized volumetric limits & patterns (firebase-blueprint.json) */
export const BLUEPRINT_LIMITS = {
  idMax: 64,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  labelMax: 80,
  holderMax: 100,
  departmentMax: 64,
  maskedCodePattern: /^MTC-[A-Z]+-(TMP|PRM)-[A-Z0-9]{4}-\*{4}$/,
  sha256Pattern: /^[a-f0-9]{64}$/,
  skuPattern: /^[A-Z0-9-]+$/,
  eanPattern: /^[0-9]+$/,
  endpointMax: 200,
  urlMax: 300,
  noteMax: 400,
  actionMax: 240,
  reasonMax: 320,
  maxEntityScopes: 5,
  maxLinkedApps: 20,
  maxEndpointBindings: 32,
  maxAllowedMethods: 5,
} as const;

function sanitizeId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, BLUEPRINT_LIMITS.idMax);
  return cleaned.length >= 3 ? cleaned : `${fallbackPrefix}_${Date.now().toString(36)}`;
}

function clip(value: string, max: number, fallback = ''): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return fallback.slice(0, max);
  return trimmed.slice(0, max);
}

function normalizeSha256(hash: string): string {
  const clean = hash.toLowerCase().replace(/[^a-f0-9]/g, '');
  return clean.padEnd(64, '0').slice(0, 64);
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

const FIRESTORE_VALID_MODULES = new Set([
  'overview',
  'apps',
  'rbac',
  'syndication',
  'catalog',
  'orders',
  'finance',
  'social',
  'fleet',
  'patterns',
  'mtc-work',
]);

function toFirestoreModuleId(moduleId: string): string {
  if (FIRESTORE_VALID_MODULES.has(moduleId)) return moduleId;
  if (moduleId === 'reptiles') return 'patterns';
  return 'overview';
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;

  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: clip(user.displayName ?? user.email?.split('@')[0] ?? 'MTC Operator', 100, 'MTC Operator'),
        role: 'member',
        department: 'Operations',
        entityScopes: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  if (user.email) {
    try {
      const pRef = doc(db, 'users', user.uid, 'private', 'info');
      const pSnap = await getDoc(pRef);
      if (!pSnap.exists()) {
        await setDoc(pRef, {
          ownerId: user.uid,
          email: clip(user.email, 200),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privatePath);
    }
  }
}

export interface CloudWorkspaceSnapshot {
  seeded: boolean;
  accessCodes: AccessCodeRecord[];
  registeredApps: RegisteredApp[];
  products: Partial<CanonicalProduct>[];
  stockSyncEvents: StockSyncEvent[];
  auditLogs: AuditLogEvent[];
}

export async function loadCloudWorkspace(uid: string): Promise<CloudWorkspaceSnapshot> {
  const sentinelId = sanitizeId(`seed_${uid}`, 'seed');
  let seeded = false;

  try {
    const sSnap = await getDoc(doc(db, 'meta', sentinelId));
    seeded = sSnap.exists() && Boolean(sSnap.data()?.seeded);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `meta/${sentinelId}`);
  }

  let accessCodes: AccessCodeRecord[] = [];
  try {
    const qCodes = query(collection(db, 'accessCodes'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(qCodes);
    accessCodes = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        label: String(data.label ?? ''),
        partnerOrHolder: String(data.partnerOrHolder ?? ''),
        department: String(data.department ?? 'External Partner'),
        roleTemplate: String(data.roleTemplate ?? 'entity-manager'),
        type: data.type === 'permanent' ? 'permanent' : 'temporary',
        maskedCode: String(data.maskedCode ?? 'MTC-CORE-TMP-0000-****'),
        // Cloud stores SHA-256 hash only; raw secretCode is never retrieved from Firestore
        secretCode: '',
        codeHash: String(data.codeHash ?? ''),
        entityScopes: Array.isArray(data.entityScopes) ? data.entityScopes : [],
        allowAllEntities: Boolean(data.allowAllEntities),
        linkedAppIds: Array.isArray(data.linkedAppIds) ? data.linkedAppIds : [],
        modulePermissions: data.modulePermissions ?? {},
        endpointBindings: Array.isArray(data.endpointBindings) ? data.endpointBindings : [],
        allowedMethods: Array.isArray(data.allowedMethods) ? data.allowedMethods : ['GET'],
        status: data.status ?? 'active',
        createdAt: tsToIso(data.createdAt),
        createdBy: String(data.createdBy ?? ''),
        expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
        rotationIntervalDays: typeof data.rotationIntervalDays === 'number' ? data.rotationIntervalDays : null,
        maxUses: typeof data.maxUses === 'number' ? data.maxUses : null,
        useCount: typeof data.useCount === 'number' ? data.useCount : 0,
        lastUsedAt: typeof data.lastUsedAt === 'string' ? data.lastUsedAt : null,
        ipAllowlist: String(data.ipAllowlist ?? '0.0.0.0/0'),
        notes: String(data.notes ?? ''),
      } as AccessCodeRecord;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'accessCodes');
  }

  let registeredApps: RegisteredApp[] = [];
  try {
    const qApps = query(collection(db, 'registeredApps'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(qApps);
    registeredApps = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        name: String(data.name ?? ''),
        source: data.source ?? 'ai-studio',
        entityId: data.entityId ?? 'all',
        status: data.status ?? 'connected',
        endpointUrl: String(data.endpointUrl ?? ''),
        webhookUrl: String(data.webhookUrl ?? ''),
        linkedModules: Array.isArray(data.linkedModules) ? data.linkedModules : ['overview'],
        authMethod: data.authMethod ?? 'mtc_access_code',
        lastSyncAt: String(data.lastSyncAt ?? tsToIso(data.updatedAt)),
        recordsExchanged24h: Number(data.recordsExchanged24h ?? 0),
        autoDetected: Boolean(data.autoDetected),
        descriptionEn: String(data.descriptionEn ?? ''),
        descriptionPl: String(data.descriptionPl ?? ''),
        previewPath: String(data.previewPath ?? 'overview'),
      } as RegisteredApp;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'registeredApps');
  }

  let products: Partial<CanonicalProduct>[] = [];
  try {
    const qProd = query(collection(db, 'products'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(qProd);
    products = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        sku: String(data.sku ?? ''),
        ean: String(data.ean ?? ''),
        entityId: data.entityId,
        title: String(data.title ?? ''),
        categoryKey: String(data.categoryKey ?? ''),
        baseCostNetPln: Number(data.baseCostNetPln ?? 1),
        totalPhysicalStock: Number(data.totalPhysicalStock ?? 0),
        safetyStockBuffer: Number(data.safetyStockBuffer ?? 0),
        reservedStock: Number(data.reservedStock ?? 0),
        stockStrategy: data.stockStrategy ?? 'proportional',
        stockVersion: Number(data.stockVersion ?? 1),
        isRegulatedMedical: Boolean(data.isRegulatedMedical),
        isOversizedPallet: Boolean(data.isOversizedPallet),
        hasCeEn71: Boolean(data.hasCeEn71),
        channelStates: data.channelStates,
        pricingOverrides: data.pricingOverrides ?? {},
        updatedAt: tsToIso(data.updatedAt),
      } as Partial<CanonicalProduct>;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'products');
  }

  let stockSyncEvents: StockSyncEvent[] = [];
  try {
    const qStock = query(collection(db, 'stockSyncEvents'), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(qStock);
    stockSyncEvents = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          timestamp: tsToIso(data.createdAt),
          productId: String(data.productId ?? ''),
          sku: String(data.sku ?? ''),
          entityId: data.entityId,
          trigger: data.trigger,
          sourceChannel: data.sourceChannel,
          delta: Number(data.delta ?? 0),
          versionBefore: Number(data.versionBefore ?? 0),
          versionAfter: Number(data.versionAfter ?? 1),
          idempotencyKey: String(data.idempotencyKey ?? ''),
          dispatchedChannels: Array.isArray(data.dispatchedChannels) ? data.dispatchedChannels : [],
          status: data.status ?? 'synced',
          note: String(data.note ?? ''),
        } as StockSyncEvent;
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'stockSyncEvents');
  }

  let auditLogs: AuditLogEvent[] = [];
  try {
    const qAudit = query(collection(db, 'auditLogs'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(qAudit);
    auditLogs = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          timestamp: tsToIso(data.createdAt),
          actorType: data.actorType ?? 'master_admin',
          actorLabel: String(data.actorLabel ?? ''),
          codeId: typeof data.codeId === 'string' ? data.codeId : null,
          entityId: data.entityId ?? 'all',
          moduleId: data.moduleId ?? 'overview',
          endpoint: String(data.endpoint ?? '/api/v1'),
          method: data.method ?? 'GET',
          action: String(data.action ?? ''),
          permissionChecked: data.permissionChecked ?? 'read',
          outcome: data.outcome === 'DENY' ? 'DENY' : 'ALLOW',
          reason: String(data.reason ?? ''),
          sessionFingerprint: String(data.sessionFingerprint ?? ''),
          prevHash: String(data.prevHash ?? ''),
          eventHash: String(data.eventHash ?? ''),
        } as AuditLogEvent;
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auditLogs');
  }

  return { seeded, accessCodes, registeredApps, products, stockSyncEvents, auditLogs };
}

function buildAccessCodePayload(uid: string, code: AccessCodeRecord) {
  const id = sanitizeId(code.id, 'code');
  const masked = BLUEPRINT_LIMITS.maskedCodePattern.test(code.maskedCode)
    ? code.maskedCode
    : 'MTC-CORE-TMP-0000-****';
  return {
    id,
    ownerId: uid,
    label: clip(code.label, BLUEPRINT_LIMITS.labelMax, 'Scoped Key'),
    partnerOrHolder: clip(code.partnerOrHolder, BLUEPRINT_LIMITS.holderMax, 'Partner'),
    department: clip(code.department ?? 'External Partner', BLUEPRINT_LIMITS.departmentMax, 'Operations'),
    roleTemplate: clip(code.roleTemplate, 64, 'entity-manager'),
    type: code.type === 'permanent' ? 'permanent' : 'temporary',
    maskedCode: masked,
    codeHash: normalizeSha256(code.codeHash),
    entityScopes: code.entityScopes.slice(0, BLUEPRINT_LIMITS.maxEntityScopes),
    allowAllEntities: Boolean(code.allowAllEntities),
    linkedAppIds: code.linkedAppIds.slice(0, BLUEPRINT_LIMITS.maxLinkedApps).map((x) => clip(x, 64)),
    modulePermissions: code.modulePermissions,
    endpointBindings: (code.endpointBindings.length ? code.endpointBindings : ['/api/v1/entities/{entity}/catalog/*'])
      .slice(0, BLUEPRINT_LIMITS.maxEndpointBindings)
      .map((x) => clip(x, BLUEPRINT_LIMITS.endpointMax)),
    allowedMethods: (code.allowedMethods.length ? code.allowedMethods : ['GET']).slice(
      0,
      BLUEPRINT_LIMITS.maxAllowedMethods,
    ),
    status: code.status,
    createdBy: clip(code.createdBy, 128, uid),
    expiresAt: code.expiresAt ? clip(code.expiresAt, 40) : null,
    rotationIntervalDays:
      code.rotationIntervalDays !== null
        ? Math.min(365, Math.max(7, Math.round(code.rotationIntervalDays)))
        : null,
    maxUses: code.maxUses !== null ? Math.min(1000000, Math.max(1, Math.round(code.maxUses))) : null,
    useCount: Math.max(0, Math.round(code.useCount)),
    lastUsedAt: code.lastUsedAt ? clip(code.lastUsedAt, 40) : null,
    ipAllowlist: clip(code.ipAllowlist, 240, '0.0.0.0/0'),
    notes: clip(code.notes, BLUEPRINT_LIMITS.noteMax, ''),
  };
}

function buildAppPayload(uid: string, app: RegisteredApp) {
  return {
    id: sanitizeId(app.id, 'app'),
    ownerId: uid,
    name: clip(app.name, 100, 'App'),
    source: app.source,
    entityId: app.entityId,
    status: app.status,
    endpointUrl: clip(app.endpointUrl, BLUEPRINT_LIMITS.urlMax, 'https://mtc-os.internal/api'),
    webhookUrl: clip(app.webhookUrl, BLUEPRINT_LIMITS.urlMax, 'https://mtc-os.internal/webhook'),
    linkedModules: (app.linkedModules.length ? app.linkedModules : ['overview'])
      .slice(0, 10)
      .map((m) => toFirestoreModuleId(m)),
    authMethod: app.authMethod,
    lastSyncAt: clip(app.lastSyncAt, 40, new Date().toISOString()),
    recordsExchanged24h: Math.max(0, Math.round(app.recordsExchanged24h)),
    autoDetected: Boolean(app.autoDetected),
    descriptionEn: clip(app.descriptionEn, 400, ''),
    descriptionPl: clip(app.descriptionPl, 400, ''),
    previewPath: clip(app.previewPath, 40, 'overview'),
  };
}

function buildProductPayload(uid: string, p: CanonicalProduct) {
  const skuClean = p.sku.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 40) || 'MTC-SKU-001';
  const eanClean = p.ean.replace(/[^0-9]/g, '').slice(0, 18).padEnd(13, '0');
  return {
    id: sanitizeId(p.id, 'prod'),
    ownerId: uid,
    sku: skuClean,
    ean: eanClean,
    entityId: p.entityId,
    title: clip(p.title, 200, skuClean),
    categoryKey: clip(p.categoryKey, 64, 'general'),
    baseCostNetPln: Math.max(0.01, Number(p.baseCostNetPln) || 1),
    totalPhysicalStock: Math.max(0, Math.round(p.totalPhysicalStock)),
    safetyStockBuffer: Math.max(0, Math.round(p.safetyStockBuffer)),
    reservedStock: Math.max(0, Math.round(p.reservedStock)),
    stockStrategy: p.stockStrategy,
    stockVersion: Math.max(1, Math.round(p.stockVersion)),
    isRegulatedMedical: Boolean(p.isRegulatedMedical),
    isOversizedPallet: Boolean(p.isOversizedPallet),
    hasCeEn71: Boolean(p.hasCeEn71),
    channelStates: p.channelStates,
    pricingOverrides: p.pricingOverrides,
  };
}

/** Explicit user-initiated, quota-safe one-time cloud seed (<= 10 sample docs + sentinel). */
export async function seedInitialCloudData(
  user: User,
  entities: EntityDefinition[],
  codes: AccessCodeRecord[],
  apps: RegisteredApp[],
  products: CanonicalProduct[],
): Promise<number> {
  const uid = user.uid;
  const sentinelId = sanitizeId(`seed_${uid}`, 'seed');
  const sentinelRef = doc(db, 'meta', sentinelId);

  try {
    const existing = await getDoc(sentinelRef);
    if (existing.exists() && existing.data()?.seeded) {
      return 0;
    }

    const batch = writeBatch(db);
    let count = 0;

    // Seed up to 3 representative access codes (hashed only, zero plaintext secrets)
    for (const code of codes.slice(0, 3)) {
      const payload = buildAccessCodePayload(uid, code);
      batch.set(doc(db, 'accessCodes', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    // Seed up to 3 representative apps
    for (const app of apps.slice(0, 3)) {
      const payload = buildAppPayload(uid, app);
      batch.set(doc(db, 'registeredApps', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    // Seed up to 3 representative canonical products
    for (const prod of products.slice(0, 3)) {
      const payload = buildProductPayload(uid, prod);
      batch.set(doc(db, 'products', payload.id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }

    // Bootstrap root admin tenant docs only if user is the bootstrapped admin email
    if (user.email === 'rec.global2@gmail.com' && user.emailVerified) {
      const firstEnt = entities[0];
      if (firstEnt) {
        batch.set(doc(db, 'tenants', firstEnt.id), {
          entityId: firstEnt.id,
          ownerId: uid,
          name: firstEnt.name,
          shortCode: firstEnt.shortCode,
          taxId: firstEnt.taxId,
          warehouseCode: firstEnt.warehouseCode,
          regulated: firstEnt.regulated,
          apiNamespace: firstEnt.apiNamespace,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count += 1;
      }
    }

    batch.set(sentinelRef, {
      ownerId: uid,
      seeded: true,
      seededCount: count,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `meta/${sentinelId}`);
  }
}

export async function saveAccessCodeToCloud(uid: string, code: AccessCodeRecord): Promise<void> {
  const payload = buildAccessCodePayload(uid, code);
  const path = `accessCodes/${payload.id}`;
  try {
    await setDoc(doc(db, 'accessCodes', payload.id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAccessCodeUsageInCloud(
  codeId: string,
  nextUseCount: number,
  lastUsedAt: string,
): Promise<void> {
  const id = sanitizeId(codeId, 'code');
  const path = `accessCodes/${id}`;
  try {
    const ref = doc(db, 'accessCodes', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      useCount: nextUseCount,
      lastUsedAt: clip(lastUsedAt, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rotateAccessCodeInCloud(
  codeId: string,
  newMaskedCode: string,
  newHash: string,
): Promise<void> {
  const id = sanitizeId(codeId, 'code');
  const path = `accessCodes/${id}`;
  try {
    const ref = doc(db, 'accessCodes', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      maskedCode: newMaskedCode,
      codeHash: normalizeSha256(newHash),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeAccessCodeInCloud(codeId: string): Promise<void> {
  const id = sanitizeId(codeId, 'code');
  const path = `accessCodes/${id}`;
  try {
    const ref = doc(db, 'accessCodes', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveRegisteredAppToCloud(uid: string, app: RegisteredApp): Promise<void> {
  const payload = buildAppPayload(uid, app);
  const path = `registeredApps/${payload.id}`;
  try {
    await setDoc(doc(db, 'registeredApps', payload.id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRegisteredAppSyncInCloud(
  appId: string,
  lastSyncAt: string,
  recordsExchanged24h: number,
): Promise<void> {
  const id = sanitizeId(appId, 'app');
  const path = `registeredApps/${id}`;
  try {
    const ref = doc(db, 'registeredApps', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      status: 'connected',
      lastSyncAt: clip(lastSyncAt, 40),
      recordsExchanged24h: Math.max(0, Math.round(recordsExchanged24h)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveProductToCloud(uid: string, prod: CanonicalProduct): Promise<void> {
  const payload = buildProductPayload(uid, prod);
  const path = `products/${payload.id}`;
  try {
    await setDoc(doc(db, 'products', payload.id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProductStockAtomicInCloud(
  uid: string,
  prod: CanonicalProduct,
  ev: StockSyncEvent,
): Promise<void> {
  const prodId = sanitizeId(prod.id, 'prod');
  const evId = sanitizeId(ev.id, 'syn');
  const path = `stockSyncEvents/${evId}`;
  try {
    const prodRef = doc(db, 'products', prodId);
    const snap = await getDoc(prodRef);
    const batch = writeBatch(db);
    if (!snap.exists()) {
      batch.set(prodRef, {
        ...buildProductPayload(uid, prod),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(prodRef, {
        totalPhysicalStock: Math.max(0, Math.round(prod.totalPhysicalStock)),
        reservedStock: Math.max(0, Math.round(prod.reservedStock)),
        stockVersion: Math.max(1, Math.round(prod.stockVersion)),
        channelStates: prod.channelStates,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'stockSyncEvents', evId), {
      id: evId,
      ownerId: uid,
      productId: prodId,
      sku: clip(ev.sku, 40),
      entityId: ev.entityId,
      trigger: ev.trigger,
      sourceChannel: ev.sourceChannel,
      delta: Math.round(ev.delta),
      versionBefore: Math.round(ev.versionBefore),
      versionAfter: Math.round(ev.versionAfter),
      idempotencyKey: clip(ev.idempotencyKey, 100),
      dispatchedChannels: ev.dispatchedChannels.slice(0, 5),
      status: ev.status,
      note: clip(ev.note, 300),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function appendAuditLogToCloud(uid: string, ev: AuditLogEvent): Promise<void> {
  const id = sanitizeId(ev.id, 'aud');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      ownerId: uid,
      actorType: ev.actorType,
      actorLabel: clip(ev.actorLabel, 120, 'Actor'),
      codeId: ev.codeId ? clip(ev.codeId, 64) : null,
      entityId: ev.entityId,
      moduleId: toFirestoreModuleId(ev.moduleId),
      endpoint: clip(ev.endpoint, BLUEPRINT_LIMITS.endpointMax, '/api/v1'),
      method: ev.method,
      action: clip(ev.action, BLUEPRINT_LIMITS.actionMax, 'action'),
      permissionChecked: ev.permissionChecked,
      outcome: ev.outcome,
      reason: clip(ev.reason, BLUEPRINT_LIMITS.reasonMax, ''),
      sessionFingerprint: clip(ev.sessionFingerprint, 80, 'fp_web'),
      prevHash: clip(ev.prevHash.padEnd(24, '0'), 64),
      eventHash: clip(ev.eventHash.padEnd(24, '0'), 64),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/* ======================== MTCWORK.AI.STUDIO CLOUD DATABASE ======================== */

export interface MtcWorkCloudSnapshot {
  accounts: MtcWorkUserBalanceAccount[];
  donations: CreatorDonationRecord[];
  socialChannels: MtcWorkSocialChannel[];
  socialQueue: MtcWorkSocialQueueItem[];
  savedPostingsCount: number;
}

export async function loadMtcWorkCloudData(uid: string): Promise<MtcWorkCloudSnapshot> {
  let accounts: MtcWorkUserBalanceAccount[] = [];
  try {
    const qAcc = query(collection(db, 'users', uid, 'mtcWorkAccounts'), limit(50));
    const snap = await getDocs(qAcc);
    accounts = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        userName: String(data.userName ?? ''),
        role: data.role === 'creator' || data.role === 'employer' ? data.role : 'worker',
        city: String(data.city ?? 'Warszawa'),
        availablePln: Number(data.availablePln ?? 0),
        pendingPln: Number(data.pendingPln ?? 0),
        donatedPln: Number(data.donatedPln ?? 0),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/mtcWorkAccounts`);
  }

  let donations: CreatorDonationRecord[] = [];
  try {
    const qDon = query(collection(db, 'users', uid, 'mtcWorkDonations'), limit(50));
    const snap = await getDocs(qDon);
    donations = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          method: data.method === 'sms_premium' ? 'sms_premium' : 'blik',
          tierPln: (data.tierPln === 5 || data.tierPln === 20 ? data.tierPln : 10) as 5 | 10 | 20,
          grossPaidPln: Number(data.grossPaidPln ?? 0),
          operatorFeePln: Number(data.operatorFeePln ?? 0),
          creatorNetPln: Number(data.creatorNetPln ?? 0),
          donorLabel: String(data.donorLabel ?? ''),
          referenceCode: String(data.referenceCode ?? ''),
          smsCommand: typeof data.smsCommand === 'string' ? data.smsCommand : undefined,
          mode: data.mode === 'live_psp' ? 'live_psp' : 'recorded_demo',
          createdAt: tsToIso(data.createdAt),
        } as CreatorDonationRecord;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/mtcWorkDonations`);
  }

  let socialChannels: MtcWorkSocialChannel[] = [];
  try {
    const qCh = query(collection(db, 'users', uid, 'mtcWorkSocialChannels'), limit(50));
    const snap = await getDocs(qCh);
    socialChannels = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id ?? d.id),
        platform: data.platform ?? 'facebook_group',
        origin: data.origin ?? 'user_submitted',
        name: String(data.name ?? ''),
        handleOrSlug: String(data.handleOrSlug ?? ''),
        url: String(data.url ?? ''),
        countryScope: data.countryScope ?? 'PL',
        targetAppTab: data.targetAppTab ?? 'user_postings',
        bidirectionalSync: Boolean(data.bidirectionalSync),
        autoPublishDaily: Boolean(data.autoPublishDaily),
        dailyTimeSlot: String(data.dailyTimeSlot ?? '08:30'),
        dailyQuota: Number(data.dailyQuota ?? 6),
        status: data.status ?? 'awaiting_link',
        lastPublishedAt: typeof data.lastPublishedAt === 'string' ? data.lastPublishedAt : null,
        notes: String(data.notes ?? ''),
        updatedAt: tsToIso(data.updatedAt),
      } as MtcWorkSocialChannel;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/mtcWorkSocialChannels`);
  }

  let socialQueue: MtcWorkSocialQueueItem[] = [];
  try {
    const qQueue = query(collection(db, 'users', uid, 'mtcWorkSocialQueue'), limit(50));
    const snap = await getDocs(qQueue);
    socialQueue = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id ?? d.id),
          direction: data.direction === 'inbound_import' ? 'inbound_import' : 'outbound_publish',
          sourcePostingId: String(data.sourcePostingId ?? ''),
          targetChannelId: String(data.targetChannelId ?? ''),
          targetPlatform: data.targetPlatform ?? 'facebook_group',
          targetTab: data.targetTab ?? 'user_postings',
          headline: String(data.headline ?? ''),
          captionText: String(data.captionText ?? ''),
          targetUrl: String(data.targetUrl ?? ''),
          scheduledDateKey: String(data.scheduledDateKey ?? ''),
          scheduledTime: String(data.scheduledTime ?? '08:30'),
          status: data.status ?? 'ready_manual_copy',
          deliveryNote: String(data.deliveryNote ?? ''),
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        } as MtcWorkSocialQueueItem;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/mtcWorkSocialQueue`);
  }

  let savedPostingsCount = 0;
  try {
    const qPost = query(collection(db, 'users', uid, 'mtcWorkJobPostings'), limit(50));
    const snap = await getDocs(qPost);
    savedPostingsCount = snap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/mtcWorkJobPostings`);
  }

  return { accounts, donations, socialChannels, socialQueue, savedPostingsCount };
}

export async function saveMtcWorkAccountToCloud(
  uid: string,
  acc: MtcWorkUserBalanceAccount,
): Promise<void> {
  const id = sanitizeId(acc.id, 'mwa');
  const path = `users/${uid}/mtcWorkAccounts/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'mtcWorkAccounts', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        ownerId: uid,
        userName: clip(acc.userName, 120, 'Użytkownik'),
        role: acc.role,
        city: clip(acc.city, 80, 'Warszawa'),
        availablePln: Math.max(0, Number(acc.availablePln) || 0),
        pendingPln: Math.max(0, Number(acc.pendingPln) || 0),
        donatedPln: Math.max(0, Number(acc.donatedPln) || 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        userName: clip(acc.userName, 120, 'Użytkownik'),
        city: clip(acc.city, 80, 'Warszawa'),
        availablePln: Math.max(0, Number(acc.availablePln) || 0),
        pendingPln: Math.max(0, Number(acc.pendingPln) || 0),
        donatedPln: Math.max(0, Number(acc.donatedPln) || 0),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMtcWorkDonationToCloud(
  uid: string,
  don: CreatorDonationRecord,
): Promise<void> {
  const id = sanitizeId(don.id, 'don');
  const path = `users/${uid}/mtcWorkDonations/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'mtcWorkDonations', id), {
      id,
      ownerId: uid,
      method: don.method,
      tierPln: don.tierPln,
      grossPaidPln: Number(don.grossPaidPln),
      operatorFeePln: Number(don.operatorFeePln),
      creatorNetPln: Number(don.creatorNetPln),
      donorLabel: clip(don.donorLabel, 120, 'Użytkownik'),
      referenceCode: clip(don.referenceCode, 64, 'BLIK-DEMO'),
      smsCommand: don.smsCommand ? clip(don.smsCommand, 32) : null,
      mode: don.mode,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveMtcWorkPostingToCloud(
  uid: string,
  posting: {
    id: string;
    sourceChannel: 'user_posting' | 'foreign_agency_live' | 'pup_cbop_live' | 'fb_group_import';
    category:
      | 'dam_prace'
      | 'szukam_pracy'
      | 'zlecenie_pracy'
      | 'konserwacja_naprawa'
      | 'foreign_market'
      | 'pup_office';
    title: string;
    trade: string;
    description: string;
    city: string;
    country: 'PL' | 'NL' | 'DE' | 'BE' | 'NO' | 'AT' | 'EU';
    lat: number;
    lon: number;
    rateLabel: string;
    currency: 'PLN' | 'EUR' | 'NOK';
    sourceUrl: string;
    contentHash: string;
    status?: 'ACTIVE' | 'UPDATED' | 'EXPIRED';
    autoPublishFb?: boolean;
    isDemoSample?: boolean;
  },
): Promise<void> {
  const id = sanitizeId(posting.id, 'mw');
  const path = `users/${uid}/mtcWorkJobPostings/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'mtcWorkJobPostings', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        ownerId: uid,
        sourceChannel: posting.sourceChannel,
        category: posting.category,
        title: clip(posting.title, 240, 'Oferta MTC Work'),
        trade: clip(posting.trade, 120, 'Praca'),
        description: clip(posting.description, 2000, 'Oferta mtcwork.ai.studio'),
        city: clip(posting.city, 120, 'Warszawa'),
        country: posting.country,
        lat: Number(posting.lat) || 52.2297,
        lon: Number(posting.lon) || 21.0122,
        rateLabel: clip(posting.rateLabel, 80, 'Wg uzgodnień'),
        currency: posting.currency,
        sourceUrl: clip(posting.sourceUrl, 400, 'https://mtcwork.ai.studio'),
        contentHash: normalizeSha256(posting.contentHash),
        status: posting.status ?? 'ACTIVE',
        autoPublishFb: posting.autoPublishFb ?? true,
        isDemoSample: Boolean(posting.isDemoSample),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: posting.status ?? 'ACTIVE',
        title: clip(posting.title, 240, 'Oferta MTC Work'),
        description: clip(posting.description, 2000, 'Oferta mtcwork.ai.studio'),
        rateLabel: clip(posting.rateLabel, 80, 'Wg uzgodnień'),
        autoPublishFb: posting.autoPublishFb ?? true,
        contentHash: normalizeSha256(posting.contentHash),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMtcWorkListingAsPostingToCloud(
  uid: string,
  listing: MtcWorkListing,
  contentHash: string,
): Promise<void> {
  return saveMtcWorkPostingToCloud(uid, {
    id: listing.id,
    sourceChannel: 'user_posting',
    category: listing.category,
    title: listing.title,
    trade: listing.trade,
    description: listing.description,
    city: listing.city,
    country: listing.country,
    lat: listing.lat,
    lon: listing.lng,
    rateLabel: listing.rateLabel,
    currency: listing.currency,
    sourceUrl: 'https://mtcwork.ai.studio',
    contentHash,
    status: 'ACTIVE',
    autoPublishFb: true,
    isDemoSample: listing.isDemoSample,
  });
}

export async function saveMtcWorkSocialChannelToCloud(
  uid: string,
  channel: MtcWorkSocialChannel,
): Promise<void> {
  const id = sanitizeId(channel.id, 'soc');
  const path = `users/${uid}/mtcWorkSocialChannels/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'mtcWorkSocialChannels', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        ownerId: uid,
        platform: channel.platform,
        origin: channel.origin,
        name: clip(channel.name, 140, 'Kanał FB/IG'),
        handleOrSlug: clip(channel.handleOrSlug, 120, 'mtcwork'),
        url: clip(channel.url, 400, ''),
        countryScope: channel.countryScope,
        targetAppTab: channel.targetAppTab,
        bidirectionalSync: Boolean(channel.bidirectionalSync),
        autoPublishDaily: Boolean(channel.autoPublishDaily),
        dailyTimeSlot: clip(channel.dailyTimeSlot, 16, '08:30'),
        dailyQuota: Math.min(50, Math.max(1, Math.round(channel.dailyQuota))),
        status: channel.status,
        lastPublishedAt: channel.lastPublishedAt ? clip(channel.lastPublishedAt, 40) : null,
        notes: clip(channel.notes, 400, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        url: clip(channel.url, 400, ''),
        name: clip(channel.name, 140, 'Kanał FB/IG'),
        handleOrSlug: clip(channel.handleOrSlug, 120, 'mtcwork'),
        status: channel.status,
        autoPublishDaily: Boolean(channel.autoPublishDaily),
        bidirectionalSync: Boolean(channel.bidirectionalSync),
        dailyTimeSlot: clip(channel.dailyTimeSlot, 16, '08:30'),
        dailyQuota: Math.min(50, Math.max(1, Math.round(channel.dailyQuota))),
        lastPublishedAt: channel.lastPublishedAt ? clip(channel.lastPublishedAt, 40) : null,
        notes: clip(channel.notes, 400, ''),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMtcWorkSocialQueueToCloud(
  uid: string,
  item: MtcWorkSocialQueueItem,
): Promise<void> {
  const id = sanitizeId(item.id, 'sq');
  const path = `users/${uid}/mtcWorkSocialQueue/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'mtcWorkSocialQueue', id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id,
        ownerId: uid,
        direction: item.direction,
        sourcePostingId: clip(item.sourcePostingId, 64, 'mw-1'),
        targetChannelId: clip(item.targetChannelId, 64, 'soc-fb-master-group'),
        targetPlatform: item.targetPlatform,
        targetTab: item.targetTab,
        headline: clip(item.headline, 240, 'Post MTC Work'),
        captionText: clip(item.captionText, 2400, ''),
        targetUrl: clip(item.targetUrl, 400, 'https://mtcwork.ai.studio'),
        scheduledDateKey: clip(item.scheduledDateKey, 16, '2026-12-10'),
        scheduledTime: clip(item.scheduledTime, 16, '08:30'),
        status: item.status,
        deliveryNote: clip(item.deliveryNote, 400, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: item.status,
        captionText: clip(item.captionText, 2400, ''),
        deliveryNote: clip(item.deliveryNote, 400, ''),
        scheduledDateKey: clip(item.scheduledDateKey, 16, '2026-12-10'),
        scheduledTime: clip(item.scheduledTime, 16, '08:30'),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}


