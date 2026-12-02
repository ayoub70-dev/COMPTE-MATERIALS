import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Promise Rejection:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const HOST = '0.0.0.0';

const distDir = path.join(__dirname, 'dist');
const publicDir = path.join(__dirname, 'public');
const staticDir = fs.existsSync(distDir) ? distDir : publicDir;

app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.post('/api/generate', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
    }

    const { prompt } = req.body ?? {};
    if (typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({
        error: 'Request body must include a non-empty "prompt" string.',
      });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt.trim(),
    });

    return res.status(200).json({ text: response.text ?? '' });
  } catch (error) {
    console.error('Error in /api/generate:', error);
    return res.status(500).json({
      error: 'Failed to generate content from Gemini API.',
    });
  }
});

app.use(express.static(staticDir));

app.get('*', (_req, res) => {
  try {
    const indexPath = path.join(staticDir, 'index.html');
    if (!fs.existsSync(indexPath)) {
      return res.status(404).send('Application build not found.');
    }
    return res.sendFile(indexPath);
  } catch (error) {
    console.error('Error serving SPA route:', error);
    return res.status(500).send('Internal Server Error');
  }
});

app.use((err, _req, res, _next) => {
  console.error('Express error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

try {
  const server = app.listen(PORT, HOST, () => {
    console.log(`Server listening on port ${PORT} (http://${HOST}:${PORT})`);
  });

  server.on('error', (error) => {
    console.error('HTTP server failed to start:', error);
    process.exit(1);
  });
} catch (error) {
  console.error('Unexpected startup error:', error);
  process.exit(1);
}
