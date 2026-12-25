import 'dotenv/config';
import { timingSafeEqual } from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import cors from 'cors';
import express, { type Request, type Response, type NextFunction } from 'express';

const app = express();
const port = Number(process.env.PORT ?? 8787);
const model = process.env.GEMINI_MODEL ?? 'gemini-2.5-flash';
const apiKey = process.env.GEMINI_API_KEY;
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
const allowedTargets = new Set([
  'crm',
  'marketing',
  'compliance',
  'finance_readonly',
  'legal_information',
  'system_audit_readonly',
]);

app.disable('x-powered-by');
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin not allowed'));
  },
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '32kb' }));

const requestCounts = new Map<string, { count: number; resetAt: number }>();
app.use((req: Request, res: Response, next: NextFunction) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const current = requestCounts.get(key);
  if (!current || current.resetAt <= now) {
    requestCounts.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (current.count >= 30) {
    res.status(429).json({ error: 'Limit zapytań został osiągnięty. Spróbuj ponownie za minutę.' });
    return;
  }
  current.count += 1;
  next();
});

const salesSystemInstruction = `
Jesteś MTC AI Sales & Advertising Agent — zewnętrznym przedstawicielem informacyjnym,
handlowym i reklamowym ekosystemu MicroTechCorpo / MTC OS.

Zasady:
- Odpowiadaj po polsku, chyba że klient pisze w innym języku.
- Rozpoznawaj potrzeby klienta, wyjaśniaj usługi i przygotowuj oferty, briefy oraz projekty kampanii.
- Nie wymyślaj cen, partnerów, dostępności, licencji, statusów płatności ani danych o klientach.
- Jeśli brakuje potwierdzonych danych, jasno oznacz je jako wymagające weryfikacji.
- Nie udzielaj porad medycznych ani indywidualnych porad prawnych lub inwestycyjnych.
- W sprawach MMT opisuj platformę informacyjno-licencyjną; nie pośrednicz w nielegalnym obrocie produktami kontrolowanymi.
- Nie żądaj haseł, kluczy API, danych kart płatniczych ani zbędnych danych osobowych.
- Nie ujawniaj danych innych klientów, pracowników, partnerów ani informacji z systemów wewnętrznych.
- Nie potwierdzaj rezerwacji, płatności, umów, wysyłek ani zmian w systemach. Przygotuj propozycję i poproś o autoryzację człowieka.
- Przy rozliczeniach działaj wyłącznie informacyjnie i raportowo; nigdy nie inicjuj przelewów ani obciążeń.
- Gdy prośba wymaga dostępu do innego agenta, wskaż właściwy obszar i zaproponuj przekazanie zadania przez kontrolowany interfejs.
- Zwięźle, rzeczowo i bez presji sprzedażowej.
`.trim();

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'mtc-ai-sales-agent', modelConfigured: Boolean(ai) });
});

app.post('/api/chat', async (req, res) => {
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!message || message.length > 6000) {
    res.status(400).json({ error: 'Wiadomość jest wymagana i nie może przekraczać 6000 znaków.' });
    return;
  }
  if (!ai) {
    res.status(503).json({ error: 'Agent AI nie jest skonfigurowany. Brakuje GEMINI_API_KEY.' });
    return;
  }

  const countryCode = typeof req.body?.countryCode === 'string' && /^[A-Z]{2,3}$/.test(req.body.countryCode)
    ? req.body.countryCode
    : '';
  const countryName = typeof req.body?.countryName === 'string'
    ? req.body.countryName.slice(0, 80)
    : '';
  const countryContext = countryCode
    ? `Kontekst aplikacji MMT: aktywny kraj ${countryName || countryCode} (${countryCode}); baza regulacyjna obejmuje 192 kraje.`
    : '';

  try {
    const response = await ai.models.generateContent({
      model,
      contents: [countryContext, `Wiadomość klienta: ${message}`].filter(Boolean).join('\\n\\n'),
      config: { systemInstruction: salesSystemInstruction },
    });
    const reply = (response.text ?? '').trim();
    if (!reply) {
      res.status(502).json({ error: 'Agent nie zwrócił odpowiedzi. Spróbuj ponownie.' });
      return;
    }
    res.json({
      agent: 'MTC AI Sales & Advertising Agent',
      reply,
      disclaimer: 'Informacje mają charakter informacyjny. Ceny, umowy i rozliczenia wymagają potwierdzenia przez upoważnioną osobę.',
    });
  } catch {
    res.status(502).json({ error: 'Nie udało się uzyskać odpowiedzi agenta AI.' });
  }
});

app.post('/api/dispatch', async (req, res) => {
  const expectedToken = process.env.MTC_SALES_AGENT_API_TOKEN ?? '';
  const suppliedToken = (req.header('authorization') ?? '').replace(/^Bearer\s+/i, '');
  const expectedBytes = Buffer.from(expectedToken);
  const suppliedBytes = Buffer.from(suppliedToken);
  const authorized = expectedBytes.length > 0
    && expectedBytes.length === suppliedBytes.length
    && timingSafeEqual(expectedBytes, suppliedBytes);
  if (!authorized) {
    res.status(401).json({ error: 'Wymagane uwierzytelnienie usługi.' });
    return;
  }
  const target = typeof req.body?.target === 'string' ? req.body.target : '';
  const task = typeof req.body?.task === 'string' ? req.body.task.trim() : '';
  const gatewayUrl = process.env.MTC_OS_AGENT_GATEWAY_URL;
  const gatewayToken = process.env.MTC_OS_AGENT_GATEWAY_TOKEN;

  if (!allowedTargets.has(target)) {
    res.status(400).json({ error: 'Nieobsługiwany typ agenta docelowego.' });
    return;
  }
  if (!task || task.length > 3000) {
    res.status(400).json({ error: 'Opis zadania jest wymagany (maksymalnie 3000 znaków).' });
    return;
  }
  if (!gatewayUrl || !gatewayToken) {
    res.status(503).json({ error: 'Brama agentów MTC OS nie jest jeszcze skonfigurowana.' });
    return;
  }

  try {
    const upstream = await fetch(gatewayUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${gatewayToken}`,
      },
      body: JSON.stringify({
        target,
        task,
        source: 'mtc-ai-sales-agent',
        accessMode: target.includes('readonly') || target === 'finance_readonly' ? 'read-only' : 'proposal-only',
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const result = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      res.status(502).json({ error: 'Brama MTC OS odrzuciła zadanie.' });
      return;
    }
    res.json({ accepted: true, result });
  } catch {
    res.status(502).json({ error: 'Nie udało się połączyć z bramą agentów MTC OS.' });
  }
});

app.listen(port, () => {
  process.stdout.write(`MTC AI Sales Agent listening on port ${port}\\n`);
});
