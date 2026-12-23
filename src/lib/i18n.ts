import type { Locale, ModuleId, PermissionLevel, PublicationStatus } from '../types/mtc';

export const LOCALE_STORAGE_KEY = 'mtc_os_locale_v1';

export interface LocaleMeta {
  code: Locale;
  shortLabel: string;
  nativeName: string;
  intlTag: string;
}

export const SUPPORTED_LOCALES: LocaleMeta[] = [
  { code: 'pl', shortLabel: 'PL', nativeName: 'Polski', intlTag: 'pl-PL' },
  { code: 'en', shortLabel: 'EN', nativeName: 'English', intlTag: 'en-US' },
  { code: 'de', shortLabel: 'DE', nativeName: 'Deutsch', intlTag: 'de-DE' },
  { code: 'fr', shortLabel: 'FR', nativeName: 'Français', intlTag: 'fr-FR' },
  { code: 'es', shortLabel: 'ES', nativeName: 'Español', intlTag: 'es-ES' },
  { code: 'uk', shortLabel: 'UK', nativeName: 'Українська', intlTag: 'uk-UA' },
];

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return SUPPORTED_LOCALES.some((item) => item.code === value);
}

export function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isSupportedLocale(saved)) return saved;
  } catch {
    // ignore storage read issues
  }
  if (typeof navigator !== 'undefined') {
    const candidates = [...(navigator.languages ?? []), navigator.language].filter(Boolean);
    for (const raw of candidates) {
      const base = raw.toLowerCase().split('-')[0];
      if (isSupportedLocale(base)) return base;
    }
  }
  return 'pl';
}

export const MODULE_LABELS: Record<ModuleId, Record<Locale, string>> = {
  overview: {
    pl: 'Przegląd',
    en: 'Overview',
    de: 'Übersicht',
    fr: 'Aperçu',
    es: 'Resumen',
    uk: 'Огляд',
  },
  'ai-brain': {
    pl: 'Cyfrowy Mózg AI',
    en: 'AI Digital Brain',
    de: 'KI-Steuerzentrale',
    fr: 'Cerveau IA',
    es: 'Cerebro Digital IA',
    uk: 'Цифровий мозок ШІ',
  },
  'entity-hub': {
    pl: 'Baza podmiotu',
    en: 'Entity Workspace',
    de: 'Einheits-Hub',
    fr: 'Espace entité',
    es: 'Panel de entidad',
    uk: 'Простір підрозділу',
  },
  apps: {
    pl: 'Moje aplikacje',
    en: 'My Apps',
    de: 'Meine Apps',
    fr: 'Mes applications',
    es: 'Mis aplicaciones',
    uk: 'Мої додатки',
  },
  rbac: {
    pl: 'Kody i RBAC',
    en: 'Access Codes & RBAC',
    de: 'Zugangscodes & RBAC',
    fr: 'Codes d’accès & RBAC',
    es: 'Códigos y RBAC',
    uk: 'Коди доступу та RBAC',
  },
  syndication: {
    pl: 'Syndykacja Marketplace',
    en: 'Syndication Engine',
    de: 'Syndizierung',
    fr: 'Syndication',
    es: 'Sindicación',
    uk: 'Синдикація Marketplace',
  },
  catalog: {
    pl: 'Katalog',
    en: 'Catalog',
    de: 'Katalog',
    fr: 'Catalogue',
    es: 'Catálogo',
    uk: 'Каталог',
  },
  orders: {
    pl: 'Zamówienia',
    en: 'Orders',
    de: 'Bestellungen',
    fr: 'Commandes',
    es: 'Pedidos',
    uk: 'Замовлення',
  },
  finance: {
    pl: 'Rozliczenia',
    en: 'Settlements',
    de: 'Abrechnungen',
    fr: 'Règlements',
    es: 'Liquidaciones',
    uk: 'Розрахунки',
  },
  social: {
    pl: 'Social Media',
    en: 'Social Media',
    de: 'Social Media',
    fr: 'Réseaux sociaux',
    es: 'Redes sociales',
    uk: 'Соцмережі',
  },
  fleet: {
    pl: 'Flota i mapa live',
    en: 'Fleet & Live Map',
    de: 'Flotte & Live-Karte',
    fr: 'Flotte & carte live',
    es: 'Flota y mapa live',
    uk: 'Флот і жива карта',
  },
  patterns: {
    pl: 'Wzory i szwalnia',
    en: 'Patterns & Sewing',
    de: 'Schnittmuster & Näherei',
    fr: 'Patrons & atelier',
    es: 'Patrones y taller',
    uk: 'Лекала та швейний цех',
  },
  reptiles: {
    pl: 'Karty krokodyli',
    en: 'Crocodile Cards',
    de: 'Krokodil-Karten',
    fr: 'Cartes crocodiles',
    es: 'Tarjetas cocodrilos',
    uk: 'Картки крокодилів',
  },
  studio: {
    pl: 'Studio i Mosty',
    en: 'Studio & Bridges',
    de: 'Studio & Bridges',
    fr: 'Studio & Ponts',
    es: 'Estudio y Puentes',
    uk: 'Студія та мости',
  },
  accounting: {
    pl: 'Księgowość i Księgi',
    en: 'Accounting & Ledgers',
    de: 'Buchhaltung & Bücher',
    fr: 'Comptabilité & Livres',
    es: 'Contabilidad y Libros',
    uk: 'Бухгалтерія та книги',
  },
  'global-agents': {
    pl: 'Sieć Agentów AI',
    en: 'Global AI Network',
    de: 'Globales KI-Netzwerk',
    fr: 'Réseau IA Global',
    es: 'Red IA Global',
    uk: 'Глобальна мережа ШІ',
  },
  'drive-vault': {
    pl: 'Dysk Google i Projekty',
    en: 'Google Drive & Docs',
    de: 'Google Drive & Projekte',
    fr: 'Google Drive & Projets',
    es: 'Google Drive y Proyectos',
    uk: 'Google Диск і проєкти',
  },
  'crypto-treasury': {
    pl: 'Krypto, Tokeny i Podatki',
    en: 'Crypto, Tokens & Tax',
    de: 'Krypto, Token & Steuern',
    fr: 'Crypto, Jetons & Fiscalité',
    es: 'Cripto, Tokens e Impuestos',
    uk: 'Крипто, токени й податки',
  },
  'capital-control': {
    pl: 'Kapitał i Wycena 18:30',
    en: 'Capital & Valuation 18:30',
    de: 'Kapital & Bewertung 18:30',
    fr: 'Capital & Valorisation 18:30',
    es: 'Capital y Valoración 18:30',
    uk: 'Капітал і оцінка 18:30',
  },
  'ai-chat': {
    pl: 'Czat AI (Bez limitu)',
    en: 'AI Command Chat',
    de: 'KI-Kommando-Chat',
    fr: 'Chat IA Illimité',
    es: 'Chat IA Ilimitado',
    uk: 'Чат ШІ (Без ліміту)',
  },
  'mtc-work': {
    pl: 'mtcwork.ai.studio',
    en: 'mtcwork.ai.studio',
    de: 'mtcwork.ai.studio',
    fr: 'mtcwork.ai.studio',
    es: 'mtcwork.ai.studio',
    uk: 'mtcwork.ai.studio',
  },
  'git-agent': {
    pl: 'Agent Git & Hosting AI',
    en: 'Git & Hosting Agent AI',
    de: 'Git- & Hosting-Agent KI',
    fr: 'Agent Git & Hébergement IA',
    es: 'Agente Git y Hosting IA',
    uk: 'Агент Git і Хостинг ШІ',
  },
  'law-supervisor': {
    pl: 'Kontrola Prawa & Foldery App',
    en: 'Law Control & App Folders',
    de: 'Rechtskontrolle & App-Ordner',
    fr: 'Contrôle Légal & Dossiers App',
    es: 'Control Legal y Carpetas App',
    uk: 'Правовий контроль і Теки App',
  },
  'developer-agent': {
    pl: 'MTCDeveloper — Licencje & Huby',
    en: 'MTCDeveloper — Licenses & Hubs',
    de: 'MTCDeveloper — Lizenzen & Hubs',
    fr: 'MTCDeveloper — Licences & Hubs',
    es: 'MTCDeveloper — Licencias y Hubs',
    uk: 'MTCDeveloper — Ліцензії та Хаби',
  },
};

export const PERMISSION_LABELS: Record<PermissionLevel, Record<Locale, string>> = {
  none: { pl: 'Brak', en: 'None', de: 'Keine', fr: 'Aucun', es: 'Ninguno', uk: 'Немає' },
  read: { pl: 'Odczyt', en: 'Read', de: 'Lesen', fr: 'Lecture', es: 'Lectura', uk: 'Читання' },
  write: { pl: 'Edycja', en: 'Write', de: 'Schreiben', fr: 'Écriture', es: 'Escritura', uk: 'Запис' },
  approve: {
    pl: 'Akceptacja',
    en: 'Approve',
    de: 'Freigabe',
    fr: 'Validation',
    es: 'Aprobación',
    uk: 'Затвердження',
  },
  admin: { pl: 'Admin', en: 'Admin', de: 'Admin', fr: 'Admin', es: 'Admin', uk: 'Адмін' },
};

export const PUB_STATUS_LABELS: Record<PublicationStatus, Record<Locale, string>> = {
  published: {
    pl: 'Opublikowano',
    en: 'Published',
    de: 'Veröffentlicht',
    fr: 'Publié',
    es: 'Publicado',
    uk: 'Опубліковано',
  },
  pending_approval: {
    pl: 'Do akceptacji',
    en: 'Pending review',
    de: 'Prüfung ausstehend',
    fr: 'En attente',
    es: 'Pendiente',
    uk: 'Очікує перевірки',
  },
  draft: {
    pl: 'Szkic',
    en: 'Draft',
    de: 'Entwurf',
    fr: 'Brouillon',
    es: 'Borrador',
    uk: 'Чернетка',
  },
  paused: {
    pl: 'Wstrzymano',
    en: 'Paused',
    de: 'Pausiert',
    fr: 'En pause',
    es: 'Pausado',
    uk: 'Призупинено',
  },
  blocked: {
    pl: 'Zablokowano',
    en: 'Blocked',
    de: 'Blockiert',
    fr: 'Bloqué',
    es: 'Bloqueado',
    uk: 'Заблоковано',
  },
  sync_error: {
    pl: 'Błąd sync',
    en: 'Sync error',
    de: 'Sync-Fehler',
    fr: 'Erreur sync',
    es: 'Error sync',
    uk: 'Помилка синхр.',
  },
};

type ExtraLocale = Exclude<Locale, 'en' | 'pl'>;

/** Full dictionary mapping English UI phrases used by tx() into DE, FR, ES, and UK. */
const EXTRA_LOCALE_DICT: Record<string, Record<ExtraLocale, string>> = {
  // Navigation groups & shell
  Command: { de: 'Zentrale', fr: 'Commande', es: 'Centro', uk: 'Керування' },
  Commerce: { de: 'Betrieb', fr: 'Opérations', es: 'Operaciones', uk: 'Операції' },
  'Entity Modules': {
    de: 'Einheitsmodule',
    fr: 'Modules d’entité',
    es: 'Módulos por entidad',
    uk: 'Модулі підрозділів',
  },
  Entities: {
    de: 'Einheiten (Tabs)',
    fr: 'Entités (Onglets)',
    es: 'Entidades (Pestañas)',
    uk: 'Підрозділи',
  },
  'AI Digital Brain': {
    de: 'KI-Steuerzentrale',
    fr: 'Cerveau numérique IA',
    es: 'Cerebro digital IA',
    uk: 'Цифровий мозок ШІ',
  },
  'Chief Agent & Outbox': {
    de: 'Haupt-Agent & Versand',
    fr: 'Agent principal & envois',
    es: 'Agente principal y envíos',
    uk: 'Головний агент і відправка',
  },
  'Grants & Funding': {
    de: 'Fördermittel & Anträge',
    fr: 'Subventions & dossiers',
    es: 'Subvenciones y ayudas',
    uk: 'Гранти та заявки',
  },
  'Partner Scout': {
    de: 'Partner-Scouting',
    fr: 'Recherche partenaires',
    es: 'Búsqueda de socios',
    uk: 'Пошук партнерів',
  },
  'Partner Ads': {
    de: 'Partnerwerbung',
    fr: 'Publicités partenaires',
    es: 'Publicidad de socios',
    uk: 'Партнерська реклама',
  },
  'Ops & Sales Agent': {
    de: 'Betriebs- & Vertriebs-Agent',
    fr: 'Agent ops & ventes',
    es: 'Agente operativo y ventas',
    uk: 'Операційний агент',
  },
  'DilloCrocodillo — Digital Crocodile Cards & Adoption': {
    de: 'DilloCrocodillo — Digitale Krokodil-Karten & Patenschaft',
    fr: 'DilloCrocodillo — Cartes digitales crocodiles & parrainage',
    es: 'DilloCrocodillo — Tarjetas digitales y adopción de cocodrilos',
    uk: 'DilloCrocodillo — Цифрові картки крокодилів та опіка',
  },
  'Issue Guardian Certificate': {
    de: 'Patenschaftszertifikat ausstellen',
    fr: 'Émettre un certificat',
    es: 'Emitir certificado de tutor',
    uk: 'Видати сертифікат опікуна',
  },
  'Log vet exam / monitoring update': {
    de: 'Untersuchung / Monitoring eintragen',
    fr: 'Ajouter un suivi vétérinaire',
    es: 'Registrar examen veterinario',
    uk: 'Додати огляд / моніторинг',
  },
  'Send to Chief Agent': {
    de: 'An Haupt-Agent senden',
    fr: 'Envoyer à l’agent principal',
    es: 'Enviar al agente principal',
    uk: 'Передати головному агенту',
  },
  'Edit Registry': {
    de: 'Stammdaten bearbeiten',
    fr: 'Modifier la fiche',
    es: 'Editar registro',
    uk: 'Редагувати дані',
  },
  'Save Registry': {
    de: 'Stammdaten speichern',
    fr: 'Enregistrer',
    es: 'Guardar cambios',
    uk: 'Зберегти дані',
  },
  Language: { de: 'Sprache', fr: 'Langue', es: 'Idioma', uk: 'Мова' },
  'All Entities': {
    de: 'Alle Einheiten',
    fr: 'Toutes les entités',
    es: 'Todas las entidades',
    uk: 'Усі підрозділи',
  },
  'Entity Isolation Scope': {
    de: 'Einheiten-Isolation',
    fr: 'Périmètre d’isolation',
    es: 'Ámbito de entidad',
    uk: 'Ізоляція підрозділу',
  },
  'All 5 Entities (MTC Grupa)': {
    de: 'Alle 5 Einheiten (MTC Grupa)',
    fr: 'Les 5 entités (MTC Grupa)',
    es: 'Las 5 entidades (MTC Grupa)',
    uk: 'Усі 5 підрозділів (MTC Grupa)',
  },
  'Full root permissions': {
    de: 'Volle Root-Rechte',
    fr: 'Accès administrateur complet',
    es: 'Permisos totales',
    uk: 'Повні права адміністратора',
  },
  entity: { de: 'Einheit', fr: 'entité', es: 'entidad', uk: 'підрозділ' },
  'Reset demo snapshot': {
    de: 'Demo-Daten zurücksetzen',
    fr: 'Réinitialiser la démo',
    es: 'Restablecer datos demo',
    uk: 'Скинути демо-дані',
  },
  'Exit code': { de: 'Code beenden', fr: 'Quitter le code', es: 'Salir del código', uk: 'Вийти з коду' },
  'Enter code': { de: 'Code eingeben', fr: 'Entrer un code', es: 'Ingresar código', uk: 'Ввести код' },
  'RBAC Scoped Session:': {
    de: 'RBAC-Sitzung:',
    fr: 'Session RBAC restreinte :',
    es: 'Sesión RBAC limitada:',
    uk: 'Обмежена сесія RBAC:',
  },
  'Restore Master Admin': {
    de: 'Master-Admin wiederherstellen',
    fr: 'Restaurer l’admin principal',
    es: 'Restaurar administrador',
    uk: 'Відновити головного адміна',
  },
  'Return to Master Admin': {
    de: 'Zurück zum Master-Admin',
    fr: 'Retour à l’admin principal',
    es: 'Volver al administrador',
    uk: 'Повернутися до адміна',
  },

  // Cloud auth & errors
  'Checking cloud auth…': {
    de: 'Cloud-Anmeldung wird geprüft…',
    fr: 'Vérification du compte…',
    es: 'Comprobando sesión…',
    uk: 'Перевірка авторизації…',
  },
  'Cloud Account': {
    de: 'Cloud-Konto',
    fr: 'Compte cloud',
    es: 'Cuenta en la nube',
    uk: 'Хмарний акаунт',
  },
  'Seed cloud': {
    de: 'Cloud befüllen',
    fr: 'Initialiser cloud',
    es: 'Cargar datos',
    uk: 'Заповнити базу',
  },
  'Refresh from Firestore': {
    de: 'Aus Firestore aktualisieren',
    fr: 'Actualiser depuis Firestore',
    es: 'Actualizar desde Firestore',
    uk: 'Оновити з Firestore',
  },
  Sync: { de: 'Sync', fr: 'Sync', es: 'Sync', uk: 'Синхр.' },
  'Sign out': { de: 'Abmelden', fr: 'Déconnexion', es: 'Cerrar sesión', uk: 'Вийти' },
  Out: { de: 'Abm.', fr: 'Sortir', es: 'Salir', uk: 'Вихід' },
  'Sign in with Google': {
    de: 'Mit Google anmelden',
    fr: 'Connexion avec Google',
    es: 'Iniciar sesión con Google',
    uk: 'Увійти через Google',
  },
  'Open quota details': {
    de: 'Kontingent prüfen',
    fr: 'Voir les quotas',
    es: 'Ver cuotas',
    uk: 'Перевірити ліміти',
  },
  'Signed in:': { de: 'Angemeldet:', fr: 'Connecté :', es: 'Conectado:', uk: 'Вхід виконано:' },
  'Signed out of cloud sync.': {
    de: 'Von der Cloud-Synchronisierung abgemeldet.',
    fr: 'Déconnecté de la synchronisation cloud.',
    es: 'Sesión cerrada de la nube.',
    uk: 'Ви вийшли з хмарної синхронізації.',
  },
  'Cloud workspace was already seeded.': {
    de: 'Cloud-Arbeitsbereich wurde bereits initialisiert.',
    fr: 'L’espace cloud est déjà initialisé.',
    es: 'El espacio cloud ya fue inicializado.',
    uk: 'Хмарну базу вже ініціалізовано.',
  },
  'Your Google account email must be verified to access cloud Firestore.': {
    de: 'Die E-Mail-Adresse Ihres Google-Kontos muss verifiziert sein.',
    fr: 'L’adresse e-mail Google doit être vérifiée pour accéder à Firestore.',
    es: 'Tu correo de Google debe estar verificado para usar Firestore.',
    uk: 'Електронна адреса Google має бути підтверджена для доступу до Firestore.',
  },

  // Notifications & toasts
  'Ecosystem Notifications': {
    de: 'Ökosystem-Benachrichtigungen',
    fr: 'Notifications de l’écosystème',
    es: 'Notificaciones del ecosistema',
    uk: 'Сповіщення екосистеми',
  },
  'Mark read': {
    de: 'Als gelesen markieren',
    fr: 'Tout marquer lu',
    es: 'Marcar leídas',
    uk: 'Позначити прочитаними',
  },
  'Access denied by active RBAC code.': {
    de: 'Zugriff durch aktiven RBAC-Code verweigert.',
    fr: 'Accès refusé par le code RBAC actif.',
    es: 'Acceso denegado por el código RBAC activo.',
    uk: 'Доступ заборонено активним кодом RBAC.',
  },
  'Entity isolated — outside code scope.': {
    de: 'Einheit isoliert — außerhalb des Code-Bereichs.',
    fr: 'Entité isolée — hors périmètre du code.',
    es: 'Entidad aislada — fuera del alcance del código.',
    uk: 'Підрозділ ізольовано — поза межами коду.',
  },
  'Scoped session active:': {
    de: 'Eingeschränkte Sitzung aktiv:',
    fr: 'Session restreinte active :',
    es: 'Sesión limitada activa:',
    uk: 'Активна сесія коду:',
  },
  'Enter an access code first.': {
    de: 'Bitte zuerst einen Zugangscode eingeben.',
    fr: 'Veuillez d’abord saisir un code d’accès.',
    es: 'Introduce primero un código de acceso.',
    uk: 'Спочатку введіть код доступу.',
  },
  'Verifying SHA-256 digest against cloud vault…': {
    de: 'SHA-256-Hash wird im Cloud-Tresor geprüft…',
    fr: 'Vérification du condensat SHA-256…',
    es: 'Verificando hash SHA-256 en la nube…',
    uk: 'Перевірка SHA-256 у хмарному сховищі…',
  },
  'DENY — Invalid access code. Logged to audit trail.': {
    de: 'ABLEHNUNG — Ungültiger Code. Im Audit-Log protokolliert.',
    fr: 'REFUS — Code invalide. Journalisé dans l’audit.',
    es: 'DENEGADO — Código inválido. Registrado en auditoría.',
    uk: 'ВІДМОВА — Недійсний код доступу. Записано в аудит.',
  },
  'Master Administrator session restored.': {
    de: 'Master-Administrator-Sitzung wiederhergestellt.',
    fr: 'Session administrateur principal restaurée.',
    es: 'Sesión de administrador restaurada.',
    uk: 'Повний доступ адміністратора відновлено.',
  },
  'Demo workspace reset to initial snapshot.': {
    de: 'Demo-Arbeitsbereich auf Ausgangszustand zurückgesetzt.',
    fr: 'Espace de démonstration réinitialisé.',
    es: 'Datos demo restablecidos al estado inicial.',
    uk: 'Демо-дані скинуто до початкового стану.',
  },

  // Overview
  'MTC Grupa Command Center': {
    de: 'MTC Grupa Leitstelle',
    fr: 'Centre de commande MTC Grupa',
    es: 'Centro de mando MTC Grupa',
    uk: 'Центр керування MTC Grupa',
  },
  'Unified control plane connecting isolated MicroTechCorpo entities, My Apps registry, zero-trust RBAC access codes, and Marketplace syndication.': {
    de: 'Zentrale Steuerungsebene für isolierte MicroTechCorpo-Einheiten, App-Verzeichnis, Zero-Trust-RBAC-Codes und Marketplace-Syndizierung.',
    fr: 'Plan de contrôle unifié reliant les entités isolées MicroTechCorpo, Mes applications, les codes RBAC zero-trust et la syndication Marketplace.',
    es: 'Plano de control unificado para entidades aisladas de MicroTechCorpo, registro de aplicaciones, códigos RBAC y sindicación Marketplace.',
    uk: 'Єдина панель керування для ізольованих підрозділів MicroTechCorpo, реєстру додатків, RBAC-кодів та синдикації Marketplace.',
  },
  'Syndication Architecture': {
    de: 'Syndizierungs-Architektur',
    fr: 'Architecture syndication',
    es: 'Arquitectura sindicación',
    uk: 'Архітектура синдикації',
  },
  'Manage Access Codes': {
    de: 'Zugangscodes verwalten',
    fr: 'Gérer les codes d’accès',
    es: 'Gestionar códigos',
    uk: 'Керувати кодами',
  },
  '30-Day Gross Revenue (Scoped)': {
    de: '30-Tage-Bruttoumsatz (Bereich)',
    fr: 'Chiffre d’affaires 30j',
    es: 'Ingresos brutos 30d',
    uk: 'Валовий дохід за 30 днів',
  },
  'isolated entities': {
    de: 'isolierte Einheiten',
    fr: 'entités isolées',
    es: 'entidades aisladas',
    uk: 'ізольованих підрозділів',
  },
  'recent orders': {
    de: 'aktuelle Bestellungen',
    fr: 'commandes récentes',
    es: 'pedidos recientes',
    uk: 'останніх замовлень',
  },
  'Syndicated Channel Listings': {
    de: 'Syndizierte Kanal-Angebote',
    fr: 'Annonces syndiquées',
    es: 'Ofertas sindicadas',
    uk: 'Опубліковані оголошення',
  },
  pending: { de: 'ausstehend', fr: 'en attente', es: 'pendientes', uk: 'очікують' },
  blocked: { de: 'blockiert', fr: 'bloquées', es: 'bloqueadas', uk: 'заблоковано' },
  'My Apps Registry (Auto-Linked)': {
    de: 'Meine Apps (Auto-verknüpft)',
    fr: 'Registre Mes apps (auto-lié)',
    es: 'Mis apps (auto-vinculadas)',
    uk: 'Реєстр додатків (автозв’язок)',
  },
  'records synced / 24h': {
    de: 'Datensätze / 24h',
    fr: 'enregistrements / 24h',
    es: 'registros / 24h',
    uk: 'записів / 24 год',
  },
  'Active RBAC Access Codes': {
    de: 'Aktive RBAC-Zugangscodes',
    fr: 'Codes RBAC actifs',
    es: 'Códigos RBAC activos',
    uk: 'Активні коди RBAC',
  },
  'audit events': {
    de: 'Audit-Ereignisse',
    fr: 'événements d’audit',
    es: 'eventos de auditoría',
    uk: 'подій аудиту',
  },
  'Isolated Entity Workspaces': {
    de: 'Isolierte Einheits-Arbeitsbereiche',
    fr: 'Espaces d’entités isolés',
    es: 'Espacios aislados por entidad',
    uk: 'Ізольовані простори підрозділів',
  },
  'Each entity maintains dedicated catalogs, tax IDs, API namespaces, compliance locks, and settlement ledgers.': {
    de: 'Jede Einheit besitzt eigene Kataloge, USt-IDs, API-Namensräume, Compliance-Sperren und Abrechnungen.',
    fr: 'Chaque entité dispose de catalogues, numéros fiscaux, espaces API, verrous de conformité et journaux dédiés.',
    es: 'Cada entidad mantiene catálogos, NIF, espacios API, bloqueos de cumplimiento y liquidaciones propios.',
    uk: 'Кожен підрозділ має окремий каталог, ІПН, простір API, блокування відповідності та розрахунки.',
  },
  'Show all 5 entities': {
    de: 'Alle 5 Einheiten anzeigen',
    fr: 'Afficher les 5 entités',
    es: 'Mostrar las 5 entidades',
    uk: 'Показати всі 5 підрозділів',
  },
  Entity: { de: 'Einheit', fr: 'Entité', es: 'Entidad', uk: 'Підрозділ' },
  'API Namespace': { de: 'API-Namensraum', fr: 'Espace API', es: 'Espacio API', uk: 'Простір API' },
  'Warehouse / VAT': { de: 'Lager / MwSt.', fr: 'Entrepôt / TVA', es: 'Almacén / IVA', uk: 'Склад / ПДВ' },
  'Sellable Units': { de: 'Verfügbare Stk.', fr: 'Unités vendables', es: 'Unidades disponibles', uk: 'Доступно шт.' },
  '30d Revenue': { de: 'Umsatz 30T', fr: 'Revenus 30j', es: 'Ingresos 30d', uk: 'Дохід 30д' },
  'Compliance Gate': { de: 'Compliance-Prüfung', fr: 'Conformité', es: 'Cumplimiento', uk: 'Відповідність' },
  Workspace: { de: 'Bereich', fr: 'Espace', es: 'Vista', uk: 'Простір' },
  'MDR IIa Lock': { de: 'MDR IIa Sperre', fr: 'Verrou MDR IIa', es: 'Bloqueo MDR IIa', uk: 'Блокування MDR IIa' },
  'Standard EU': { de: 'EU-Standard', fr: 'Standard UE', es: 'Estándar UE', uk: 'Стандарт ЄС' },
  Focused: { de: 'Aktiv', fr: 'Sélectionné', es: 'Activo', uk: 'Обрано' },
  Isolate: { de: 'Isolieren', fr: 'Isoler', es: 'Aislar', uk: 'Ізолювати' },
  'Syndication & Compliance Queue': {
    de: 'Syndizierungs- & Compliance-Warteschlange',
    fr: 'File de syndication et conformité',
    es: 'Cola de sindicación y cumplimiento',
    uk: 'Черга синдикації та відповідності',
  },
  'Open engine': { de: 'Engine öffnen', fr: 'Ouvrir le moteur', es: 'Abrir motor', uk: 'Відкрити модуль' },
  Inspect: { de: 'Prüfen', fr: 'Inspecter', es: 'Inspeccionar', uk: 'Перегляд' },
  'Instant RBAC Code Sandboxes': {
    de: 'Schnelltest für RBAC-Codes',
    fr: 'Test rapide des codes RBAC',
    es: 'Prueba rápida de códigos RBAC',
    uk: 'Швидкий тест кодів RBAC',
  },
  'Recent Scoped Audit Activity': {
    de: 'Aktuelle Audit-Aktivität',
    fr: 'Activité d’audit récente',
    es: 'Actividad de auditoría reciente',
    uk: 'Останні події аудиту',
  },
  'Audit log': { de: 'Audit-Log', fr: 'Journal d’audit', es: 'Registro de auditoría', uk: 'Журнал аудиту' },
  Simulate: { de: 'Simulieren', fr: 'Simuler', es: 'Simular', uk: 'Симулювати' },

  // My Apps
  'Shared (All Entities)': {
    de: 'Gemeinsam (Alle Einheiten)',
    fr: 'Partagé (Toutes entités)',
    es: 'Compartido (Todas)',
    uk: 'Спільний (Усі підрозділи)',
  },
  'My Apps (Moje aplikacje)': {
    de: 'Meine Apps (Zentrale)',
    fr: 'Mes applications (Hub)',
    es: 'Mis aplicaciones (Centro)',
    uk: 'Мої додатки (Центр)',
  },
  'Central hub detecting, registering, and syncing Google AI Studio apps, Webnode storefronts, and entity modules.': {
    de: 'Zentrale zur Erkennung, Registrierung und Synchronisierung von Google AI Studio-Apps, Webnode-Shops und Einheitsmodulen.',
    fr: 'Hub central détectant, enregistrant et synchronisant les applications Google AI Studio, boutiques Webnode et modules.',
    es: 'Centro que detecta, registra y sincroniza aplicaciones de Google AI Studio, tiendas Webnode y módulos por entidad.',
    uk: 'Центральний вузол виявлення, реєстрації та синхронізації додатків Google AI Studio, Webnode і модулів.',
  },
  'Auto-detect apps': { de: 'Apps erkennen', fr: 'Auto-détecter', es: 'Autodetectar apps', uk: 'Автопошук додатків' },
  'Register app': { de: 'App registrieren', fr: 'Enregistrer app', es: 'Registrar app', uk: 'Додати додаток' },
  'All sources': { de: 'Alle Quellen', fr: 'Toutes sources', es: 'Todas las fuentes', uk: 'Усі джерела' },
  'Filter by name or endpoint…': {
    de: 'Nach Name oder Endpoint filtern…',
    fr: 'Filtrer par nom ou endpoint…',
    es: 'Filtrar por nombre o endpoint…',
    uk: 'Фільтр за назвою або endpoint…',
  },
  Application: { de: 'Anwendung', fr: 'Application', es: 'Aplicación', uk: 'Додаток' },
  'Source & Entity': { de: 'Quelle & Einheit', fr: 'Source & entité', es: 'Fuente y entidad', uk: 'Джерело та підрозділ' },
  'Linked Modules': { de: 'Verknüpfte Module', fr: 'Modules liés', es: 'Módulos vinculados', uk: 'Пов’язані модулі' },
  Status: { de: 'Status', fr: 'Statut', es: 'Estado', uk: 'Статус' },
  '24h Sync': { de: '24h Sync', fr: 'Sync 24h', es: 'Sync 24h', uk: 'Синхр. 24г' },
  Actions: { de: 'Aktionen', fr: 'Actions', es: 'Acciones', uk: 'Дії' },
  'No applications match the active filters.': {
    de: 'Keine Anwendungen entsprechen den aktiven Filtern.',
    fr: 'Aucune application ne correspond aux filtres.',
    es: 'Ninguna aplicación coincide con los filtros.',
    uk: 'Немає додатків за обраними фільтрами.',
  },
  Connected: { de: 'Verbunden', fr: 'Connecté', es: 'Conectado', uk: 'Підключено' },
  Degraded: { de: 'Eingeschränkt', fr: 'Dégradé', es: 'Degradado', uk: 'Погіршено' },
  Paused: { de: 'Pausiert', fr: 'En pause', es: 'Pausado', uk: 'Призупинено' },
  'Test webhook & sync': {
    de: 'Webhook testen & syncen',
    fr: 'Tester webhook & sync',
    es: 'Probar webhook y sync',
    uk: 'Тест webhook і синхр.',
  },
  Config: { de: 'Konfig.', fr: 'Config', es: 'Config', uk: 'Налашт.' },
  Cancel: { de: 'Abbrechen', fr: 'Annuler', es: 'Cancelar', uk: 'Скасувати' },
  'Connect application': {
    de: 'Anwendung verbinden',
    fr: 'Connecter l’application',
    es: 'Conectar aplicación',
    uk: 'Підключити додаток',
  },
  'Register Application in My Apps': {
    de: 'Anwendung in Meine Apps registrieren',
    fr: 'Enregistrer une application',
    es: 'Registrar aplicación en Mis apps',
    uk: 'Реєстрація додатка',
  },
  'Application name': { de: 'Anwendungsname', fr: 'Nom de l’application', es: 'Nombre de la app', uk: 'Назва додатка' },
  'Source platform': { de: 'Quellplattform', fr: 'Plateforme source', es: 'Plataforma origen', uk: 'Платформа' },
  'Bound entity': { de: 'Zugeordnete Einheit', fr: 'Entité liée', es: 'Entidad vinculada', uk: 'Підрозділ' },
  'All Entities (Shared)': {
    de: 'Alle Einheiten (Geteilt)',
    fr: 'Toutes entités (Partagé)',
    es: 'Todas (Compartido)',
    uk: 'Усі підрозділи (Спільний)',
  },
  'Endpoint URL': { de: 'Endpoint-URL', fr: 'URL d’endpoint', es: 'URL de endpoint', uk: 'URL endpoint' },
  'Webhook URL': { de: 'Webhook-URL', fr: 'URL de webhook', es: 'URL de webhook', uk: 'URL webhook' },
  'Linked ecosystem modules': {
    de: 'Verknüpfte Ökosystem-Module',
    fr: 'Modules liés de l’écosystème',
    es: 'Módulos vinculados',
    uk: 'Пов’язані модулі екосистеми',
  },
  'Purpose / notes': { de: 'Zweck / Notizen', fr: 'Objet / notes', es: 'Propósito / notas', uk: 'Призначення / нотатки' },
  'Send test ping': { de: 'Test-Ping senden', fr: 'Envoyer un ping', es: 'Enviar ping de prueba', uk: 'Надіслати тест-пінг' },
  'Registered:': { de: 'Registriert:', fr: 'Enregistré :', es: 'Registrado:', uk: 'Підключено:' },
  'Webhook synced': { de: 'Webhook synchronisiert', fr: 'Webhook synchronisé', es: 'Webhook sincronizado', uk: 'Webhook синхронізовано' },
  'All ecosystem apps are already registered.': {
    de: 'Alle erkannten Apps sind bereits registriert.',
    fr: 'Toutes les applications sont déjà enregistrées.',
    es: 'Todas las aplicaciones ya están registradas.',
    uk: 'Усі виявлені додатки вже підключено.',
  },
  'Auto-linked:': { de: 'Automatisch verknüpft:', fr: 'Lié automatiquement :', es: 'Vinculado:', uk: 'Автопідключено:' },

  // RBAC
  'Role-Based Access Control & Codes': {
    de: 'Rollenbasierte Zugriffskontrolle & Codes',
    fr: 'Contrôle d’accès RBAC et codes',
    es: 'Control de acceso RBAC y códigos',
    uk: 'Контроль доступу RBAC і коди',
  },
  'Generate temporary (TTL/quota) and permanent entity-scoped administrative codes mapped to exact endpoints with hash-chained audit logs.': {
    de: 'Erstellen Sie temporäre (TTL/Limit) und permanente, einheitsbezogene Admin-Codes mit exakten Endpoint-Bindungen und Hash-Audit-Logs.',
    fr: 'Générez des codes temporaires (TTL/quota) et permanents par entité liés à des endpoints précis avec journal d’audit chaîné.',
    es: 'Genera códigos administrativos temporales (TTL/cuota) y permanentes por entidad vinculados a endpoints exactos con auditoría encadenada.',
    uk: 'Генеруйте тимчасові (TTL/ліміт) та постійні адміністративні коди з прив’язкою до підрозділів, endpoints та журналом аудиту.',
  },
  'Generate access code': {
    de: 'Zugangscode erstellen',
    fr: 'Générer un code',
    es: 'Generar código',
    uk: 'Згенерувати код',
  },
  'New administrative access code generated': {
    de: 'Neuer administrativer Zugangscode erstellt',
    fr: 'Nouveau code d’accès administrateur généré',
    es: 'Nuevo código administrativo generado',
    uk: 'Згенеровано новий адміністративний код',
  },
  Copied: { de: 'Kopiert', fr: 'Copié', es: 'Copiado', uk: 'Скопійовано' },
  'Copy code': { de: 'Code kopieren', fr: 'Copier le code', es: 'Copiar código', uk: 'Копіювати код' },
  'Test in sandbox': { de: 'In Sandbox testen', fr: 'Tester en sandbox', es: 'Probar en sandbox', uk: 'Тест у пісочниці' },
  'Type:': { de: 'Typ:', fr: 'Type :', es: 'Tipo:', uk: 'Тип:' },
  All: { de: 'Alle', fr: 'Tous', es: 'Todos', uk: 'Усі' },
  Temporary: { de: 'Temporär', fr: 'Temporaire', es: 'Temporal', uk: 'Тимчасовий' },
  Permanent: { de: 'Permanent', fr: 'Permanent', es: 'Permanente', uk: 'Постійний' },
  'State:': { de: 'Status:', fr: 'État :', es: 'Estado:', uk: 'Стан:' },
  Active: { de: 'Aktiv', fr: 'Actif', es: 'Activo', uk: 'Активний' },
  'Expired / Revoked': {
    de: 'Abgelaufen / Widerrufen',
    fr: 'Expiré / Révoqué',
    es: 'Expirado / Revocado',
    uk: 'Прострочений / Відкликаний',
  },
  keys: { de: 'Schlüssel', fr: 'clés', es: 'claves', uk: 'ключів' },
  'Holder & Label': { de: 'Inhaber & Bezeichnung', fr: 'Titulaire & libellé', es: 'Titular y etiqueta', uk: 'Власник і назва' },
  'Code / SHA-256 Digest': {
    de: 'Code / SHA-256-Hash',
    fr: 'Code / condensat SHA-256',
    es: 'Código / hash SHA-256',
    uk: 'Код / SHA-256 хеш',
  },
  'Type & Expiry': { de: 'Typ & Ablauf', fr: 'Type & expiration', es: 'Tipo y vencimiento', uk: 'Тип і термін' },
  'Entity & Endpoint Scope': {
    de: 'Einheit & Endpoints',
    fr: 'Entité & endpoints',
    es: 'Entidad y endpoints',
    uk: 'Підрозділ і endpoints',
  },
  Usage: { de: 'Nutzung', fr: 'Utilisation', es: 'Uso', uk: 'Використання' },
  'Temporary (TTL)': { de: 'Temporär (TTL)', fr: 'Temporaire (TTL)', es: 'Temporal (TTL)', uk: 'Тимчасовий (TTL)' },
  Rotate: { de: 'Rotieren', fr: 'Rotation', es: 'Rotar', uk: 'Ротація' },
  'All 5 entities': { de: 'Alle 5 Einheiten', fr: 'Les 5 entités', es: 'Las 5 entidades', uk: 'Усі 5 підрозділів' },
  modules: { de: 'Module', fr: 'modules', es: 'módulos', uk: 'модулів' },
  endpoints: { de: 'Endpoints', fr: 'endpoints', es: 'endpoints', uk: 'endpoints' },
  Expired: { de: 'Abgelaufen', fr: 'Expiré', es: 'Expirado', uk: 'Прострочено' },
  'Quota used': { de: 'Limit erreicht', fr: 'Quota atteint', es: 'Cuota agotada', uk: 'Ліміт вичерпано' },
  Revoked: { de: 'Widerrufen', fr: 'Révoqué', es: 'Revocado', uk: 'Відкликано' },
  Enter: { de: 'Öffnen', fr: 'Entrer', es: 'Entrar', uk: 'Увійти' },
  'Rotate secret code': {
    de: 'Geheimcode rotieren',
    fr: 'Renouveler le code secret',
    es: 'Rotar código secreto',
    uk: 'Оновити секретний код',
  },
  Revoke: { de: 'Widerrufen', fr: 'Révoquer', es: 'Revocar', uk: 'Відкликати' },
  'Revoked:': { de: 'Widerrufen:', fr: 'Révoqué :', es: 'Revocado:', uk: 'Відкликано:' },
  'Key rotated:': { de: 'Schlüssel rotiert:', fr: 'Clé renouvelée :', es: 'Clave rotada:', uk: 'Ключ оновлено:' },
  'Access code': { de: 'Zugangscode', fr: 'Code d’accès', es: 'Código de acceso', uk: 'Код доступу' },
  'Verify & unlock scoped session': {
    de: 'Prüfen & eingeschränkte Sitzung starten',
    fr: 'Vérifier et déverrouiller la session',
    es: 'Verificar y abrir sesión limitada',
    uk: 'Перевірити та відкрити сесію',
  },
  'Redeem Administrative / Partner Access Code': {
    de: 'Admin- / Partner-Zugangscode einlösen',
    fr: 'Utiliser un code d’accès admin / partenaire',
    es: 'Canjear código de acceso admin / socio',
    uk: 'Вхід за адміністративним / партнерським кодом',
  },
  'Generate Scoped Administrative Code': {
    de: 'Eingeschränkten Admin-Code erstellen',
    fr: 'Générer un code d’accès restreint',
    es: 'Generar código administrativo limitado',
    uk: 'Створити обмежений адміністративний код',
  },
  'Issue SHA-256 access code': {
    de: 'SHA-256-Zugangscode ausstellen',
    fr: 'Émettre le code SHA-256',
    es: 'Emitir código SHA-256',
    uk: 'Видати SHA-256 код доступу',
  },
  'Multi-Tenant Firestore RBAC Architecture': {
    de: 'Mandantenfähige Firestore-RBAC-Architektur',
    fr: 'Architecture RBAC Firestore multi-locataire',
    es: 'Arquitectura RBAC Firestore multi-tenant',
    uk: 'Мультитенантна архітектура Firestore RBAC',
  },
  Copy: { de: 'Kopieren', fr: 'Copier', es: 'Copiar', uk: 'Копіювати' },
  'All outcomes': { de: 'Alle Ergebnisse', fr: 'Tous résultats', es: 'Todos los resultados', uk: 'Усі результати' },
  'All entities': { de: 'Alle Einheiten', fr: 'Toutes entités', es: 'Todas las entidades', uk: 'Усі підрозділи' },
  'Search endpoint, actor, hash…': {
    de: 'Endpoint, Akteur, Hash suchen…',
    fr: 'Rechercher endpoint, acteur, hash…',
    es: 'Buscar endpoint, actor, hash…',
    uk: 'Пошук endpoint, актора, хешу…',
  },
  Timestamp: { de: 'Zeitstempel', fr: 'Horodatage', es: 'Marca de tiempo', uk: 'Час' },
  Outcome: { de: 'Ergebnis', fr: 'Résultat', es: 'Resultado', uk: 'Результат' },
  'Actor / Code': { de: 'Akteur / Code', fr: 'Acteur / Code', es: 'Actor / Código', uk: 'Актор / Код' },
  'Entity & Endpoint': { de: 'Einheit & Endpoint', fr: 'Entité & Endpoint', es: 'Entidad y Endpoint', uk: 'Підрозділ і Endpoint' },
  'Action & Policy Reason': {
    de: 'Aktion & Richtliniengrund',
    fr: 'Action & motif de politique',
    es: 'Acción y motivo de política',
    uk: 'Дія та причина політики',
  },
  'Chain Hash': { de: 'Ketten-Hash', fr: 'Hash chaîné', es: 'Hash encadenado', uk: 'Хеш ланцюга' },
  'Role Template': { de: 'Rollenvorlage', fr: 'Modèle de rôle', es: 'Plantilla de rol', uk: 'Шаблон ролі' },
  'Department / Tier': { de: 'Abteilung / Stufe', fr: 'Département / Niveau', es: 'Departamento / Nivel', uk: 'Відділ / Рівень' },
  'Policy check recorded in audit log.': {
    de: 'Richtlinienprüfung im Audit-Log gespeichert.',
    fr: 'Vérification enregistrée dans l’audit.',
    es: 'Comprobación registrada en auditoría.',
    uk: 'Перевірку політики записано в аудит.',
  },

  // Syndication
  'Centralized Product Syndication Engine': {
    de: 'Zentrale Produkt-Syndizierungs-Engine',
    fr: 'Moteur centralisé de syndication produit',
    es: 'Motor centralizado de sindicación de productos',
    uk: 'Централізований модуль синдикації товарів',
  },
  'Canonical field mapping, automated margin pricing, compliance eligibility blocks, and live stock synchronization across OLX, Allegro, Temu, eBay, and Amazon.': {
    de: 'Kanonisches Feld-Mapping, automatische Margenpreisbildung, Compliance-Sperren und Live-Bestandssynchronisierung für OLX, Allegro, Temu, eBay und Amazon.',
    fr: 'Mappage canonique, tarification automatique par marge, blocages de conformité et synchronisation des stocks sur OLX, Allegro, Temu, eBay et Amazon.',
    es: 'Mapeo canónico de campos, precios automáticos por margen, bloqueos de cumplimiento y stock en vivo para OLX, Allegro, Temu, eBay y Amazon.',
    uk: 'Канонічне зіставлення полів, автоматичне ціноутворення, блокування відповідності та жива синхронізація залишків для OLX, Allegro, Temu, eBay і Amazon.',
  },
  'Add canonical offer': { de: 'Angebot hinzufügen', fr: 'Ajouter une offre', es: 'Añadir oferta', uk: 'Додати пропозицію' },
  'Product & Entity': { de: 'Produkt & Einheit', fr: 'Produit & entité', es: 'Producto y entidad', uk: 'Товар і підрозділ' },
  'Cost / Sellable': { de: 'Kosten / Bestand', fr: 'Coût / Stock', es: 'Coste / Stock', uk: 'Собівартість / Залишок' },
  Mapper: { de: 'Mapper', fr: 'Mappeur', es: 'Mapeador', uk: 'Мапер' },
  'Approve & publish': {
    de: 'Freigeben & veröffentlichen',
    fr: 'Valider & publier',
    es: 'Aprobar y publicar',
    uk: 'Затвердити й опублікувати',
  },
  Approve: { de: 'Freigeben', fr: 'Valider', es: 'Aprobar', uk: 'Затвердити' },
  Publish: { de: 'Veröffentlichen', fr: 'Publier', es: 'Publicar', uk: 'Опублікувати' },
  Pause: { de: 'Pausieren', fr: 'Mettre en pause', es: 'Pausar', uk: 'Пауза' },
  'Map & price': { de: 'Mapping & Preis', fr: 'Mappage & prix', es: 'Mapeo y precio', uk: 'Мапінг і ціна' },
  Saved: { de: 'Gespeichert', fr: 'Enregistré', es: 'Guardado', uk: 'Збережено' },
  'Save rule': { de: 'Regel speichern', fr: 'Enregistrer la règle', es: 'Guardar regla', uk: 'Зберегти правило' },
  'Published Price': { de: 'Verkaufspreis', fr: 'Prix publié', es: 'Precio publicado', uk: 'Ціна публікації' },
  'Net Profit / Unit': { de: 'Nettogewinn / Stk.', fr: 'Marge nette / unité', es: 'Beneficio neto / ud.', uk: 'Чистий прибуток / шт.' },
  'Copy JSON': { de: 'JSON kopieren', fr: 'Copier JSON', es: 'Copiar JSON', uk: 'Копіювати JSON' },
  'Add rule': { de: 'Regel hinzufügen', fr: 'Ajouter une règle', es: 'Añadir regla', uk: 'Додати правило' },
  'Mapping rule added.': { de: 'Mapping-Regel hinzugefügt.', fr: 'Règle de mappage ajoutée.', es: 'Regla añadida.', uk: 'Правило мапінгу додано.' },
  'Connector ping OK': { de: 'Connector-Ping OK', fr: 'Ping connecteur OK', es: 'Ping de conector OK', uk: 'З’єднання OK' },
  'Offer queued:': { de: 'Angebot eingereiht:', fr: 'Offre en file :', es: 'Oferta añadida:', uk: 'Додано пропозицію:' },
  Test: { de: 'Test', fr: 'Tester', es: 'Probar', uk: 'Тест' },
  Disable: { de: 'Deaktivieren', fr: 'Désactiver', es: 'Desactivar', uk: 'Вимкнути' },
  Enable: { de: 'Aktivieren', fr: 'Activer', es: 'Activar', uk: 'Увімкнути' },
  'Add Offer to Syndication Engine': {
    de: 'Angebot zur Syndizierung hinzufügen',
    fr: 'Ajouter une offre à la syndication',
    es: 'Añadir oferta al motor',
    uk: 'Додати пропозицію до синдикації',
  },
  'Product title': { de: 'Produkttitel', fr: 'Titre du produit', es: 'Título del producto', uk: 'Назва товару' },
  'Category key': { de: 'Kategorieschlüssel', fr: 'Clé de catégorie', es: 'Clave de categoría', uk: 'Ключ категорії' },
  'Queue for syndication': {
    de: 'Zur Syndizierung einreihen',
    fr: 'Mettre en file de syndication',
    es: 'Enviar a sindicación',
    uk: 'Додати в чергу',
  },

  // Operations views
  'Entity Product Catalog': {
    de: 'Produktkatalog der Einheiten',
    fr: 'Catalogue produits des entités',
    es: 'Catálogo de productos',
    uk: 'Каталог товарів підрозділів',
  },
  Syndicate: { de: 'Syndizieren', fr: 'Syndiquer', es: 'Sindicar', uk: 'Синдикувати' },
  'Unified Orders & Fulfillment': {
    de: 'Einheitliche Bestellungen & Versand',
    fr: 'Commandes unifiées et expédition',
    es: 'Pedidos unificados y envío',
    uk: 'Єдині замовлення та виконання',
  },
  'Advance stage': { de: 'Nächste Stufe', fr: 'Étape suivante', es: 'Avanzar estado', uk: 'Наступний етап' },
  'Order fulfillment stage updated.': {
    de: 'Bestellstatus aktualisiert.',
    fr: 'Statut de commande mis à jour.',
    es: 'Estado del pedido actualizado.',
    uk: 'Статус замовлення оновлено.',
  },
  'Separated Entity Settlements': {
    de: 'Getrennte Einheits-Abrechnungen',
    fr: 'Règlements séparés par entité',
    es: 'Liquidaciones separadas por entidad',
    uk: 'Окремі розрахунки підрозділів',
  },
  'Entity Social Media Scheduler': {
    de: 'Social-Media-Planer je Einheit',
    fr: 'Planificateur réseaux sociaux',
    es: 'Programador de redes sociales',
    uk: 'Планувальник соцмереж',
  },
  'Publish now': { de: 'Jetzt posten', fr: 'Publier maintenant', es: 'Publicar ahora', uk: 'Опублікувати' },
  'Schedule Post': { de: 'Beitrag planen', fr: 'Planifier un post', es: 'Programar publicación', uk: 'Запланувати пост' },
  'Add to queue': { de: 'Zur Warteschlange', fr: 'Ajouter à la file', es: 'Añadir a la cola', uk: 'Додати в чергу' },
  'Social post scheduled.': { de: 'Beitrag geplant.', fr: 'Publication planifiée.', es: 'Publicación programada.', uk: 'Публікацію заплановано.' },
  'Social post published.': { de: 'Beitrag veröffentlicht.', fr: 'Publication mise en ligne.', es: 'Publicación emitida.', uk: 'Пост опубліковано.' },
  'Rec Global Eco — Live Fleet & Site Map': {
    de: 'Rec Global Eco — Live-Flotte & Karte',
    fr: 'Rec Global Eco — Flotte & carte live',
    es: 'Rec Global Eco — Flota y mapa live',
    uk: 'Rec Global Eco — Флот і жива карта',
  },
  'DilloCrocodillo — Patterns & Sewing Studio': {
    de: 'DilloCrocodillo — Schnittmuster & Näherei',
    fr: 'DilloCrocodillo — Patrons & atelier de couture',
    es: 'DilloCrocodillo — Patrones y taller de costura',
    uk: 'DilloCrocodillo — Лекала та швейний цех',
  },
  Synced: { de: 'Synchronisiert', fr: 'Synchronisé', es: 'Sincronizado', uk: 'Синхронізовано' },
  'Release to WMS': { de: 'An WMS freigeben', fr: 'Libérer vers WMS', es: 'Enviar a WMS', uk: 'Передати в WMS' },
};

export function tx(locale: Locale, en: string, pl: string): string {
  if (locale === 'pl') return pl;
  if (locale === 'en') return en;
  return EXTRA_LOCALE_DICT[en]?.[locale] ?? en;
}

export function getIntlTag(locale: Locale): string {
  return SUPPORTED_LOCALES.find((l) => l.code === locale)?.intlTag ?? 'pl-PL';
}

export function formatPln(value: number, locale: Locale = 'pl'): string {
  return new Intl.NumberFormat(getIntlTag(locale), {
    style: 'currency',
    currency: 'PLN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatCurrency(value: number, currency: 'PLN' | 'EUR' | 'USD'): string {
  const localeMap = { PLN: 'pl-PL', EUR: 'de-DE', USD: 'en-US' } as const;
  return new Intl.NumberFormat(localeMap[currency], {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatShortTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}
