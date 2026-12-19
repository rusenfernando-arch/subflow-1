import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import cors from 'cors';
import path from 'path';
import {fileURLToPath} from 'url';
import {GoogleGenAI} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.use(cors({origin: true}));
app.use(express.json({limit: '256kb'}));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {headers: {'User-Agent': 'aistudio-build'}},
});

interface TranslateRequestBody {
  texts?: unknown;
  targetLang?: unknown;
  targetLangName?: unknown;
  sourceLang?: unknown;
}

const MAX_BATCH_SIZE = 24;
const MAX_LINE_LENGTH = 500;

async function translateBatchWithRetry(
  texts: string[],
  targetLang: string,
  targetLangName: string,
  sourceLang: string,
): Promise<string[]> {
  const prompt = JSON.stringify({
    source_language: sourceLang,
    target_language_code: targetLang,
    target_language_name: targetLangName,
    lines: texts,
  });

  const systemInstruction = [
    'You are an expert film subtitle translator.',
    `Translate each line in the input JSON "lines" array into natural, idiomatic ${targetLangName} (${targetLang}) suitable for movie subtitles.`,
    'Preserve the exact number and order of lines. Keep translations concise, readable, emotionally faithful to spoken dialogue, and properly punctuated in the target script.',
    'Do not add speaker labels, brackets, explanations, or transliteration unless it is standard for that script.',
    'Return strictly a JSON object matching the schema with a "translations" array of the exact same length as "lines".',
  ].join(' ');

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              translations: {
                type: 'array',
                items: {type: 'string'},
                description: 'Translated subtitle lines matching the input order and length.',
              },
            },
            required: ['translations'],
          },
        },
        store: false,
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        throw new Error('Empty translation response from model.');
      }

      const parsed = JSON.parse(raw) as {translations?: unknown};
      if (!Array.isArray(parsed.translations) || parsed.translations.length !== texts.length) {
        throw new Error('Translation response length did not match requested subtitle lines.');
      }

      return parsed.translations.map((item) => String(item ?? '').trim());
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes('429') ||
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('length did not match');
      if (!isRetryable || attempt === 1) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 650 * (attempt + 1)));
    }
  }

  throw lastError;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ok: true});
});

app.post('/api/translate', async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as TranslateRequestBody;
    if (!Array.isArray(body.texts) || body.texts.length === 0) {
      res.status(400).json({error: 'Provide a non-empty "texts" array of caption lines.'});
      return;
    }

    if (body.texts.length > MAX_BATCH_SIZE) {
      res.status(400).json({error: `Maximum batch size is ${MAX_BATCH_SIZE} caption lines.`});
      return;
    }

    const texts = body.texts.map((item) => {
      if (typeof item !== 'string') {
        return '';
      }
      return item.trim().slice(0, MAX_LINE_LENGTH);
    });

    if (texts.some((t) => t.length === 0)) {
      res.status(400).json({error: 'Caption lines must be non-empty strings.'});
      return;
    }

    const targetLang = typeof body.targetLang === 'string' ? body.targetLang.trim() : '';
    if (!targetLang || !/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(targetLang)) {
      res.status(400).json({error: 'Provide a valid BCP-47 "targetLang" code.'});
      return;
    }

    const targetLangName =
      typeof body.targetLangName === 'string' && body.targetLangName.trim()
        ? body.targetLangName.trim().slice(0, 64)
        : targetLang;

    const sourceLang =
      typeof body.sourceLang === 'string' && body.sourceLang.trim()
        ? body.sourceLang.trim().slice(0, 32)
        : 'auto';

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error:
          'Server translation key is not configured. Check the Secrets panel in Settings to enable live AI subtitle translation.',
      });
      return;
    }

    const translations = await translateBatchWithRetry(
      texts,
      targetLang,
      targetLangName,
      sourceLang,
    );

    res.json({
      targetLang,
      translations,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Translation request failed.';
    if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
      res.status(403).json({
        error: 'Translation API key was rejected. Check Settings > Secrets and try again.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Translation rate limit reached. Please wait a moment and try again.',
      });
      return;
    }
    res.status(502).json({error: `Translation failed: ${message}`});
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SubFlow server listening on http://localhost:${PORT}`);
  });
}

startServer();
