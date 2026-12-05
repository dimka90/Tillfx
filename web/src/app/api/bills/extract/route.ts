import { inflateSync } from 'node:zlib';
import { NextRequest, NextResponse } from 'next/server';

const MAX_BYTES = 4 * 1024 * 1024; // 4 MB
const TEXT_EXTENSIONS = new Set(['txt', 'md', 'csv', 'json', 'log']);
const IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

function decodePdfLiteralString(raw: string): string {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
}

/**
 * Lightweight zero-dependency PDF text extractor:
 * Scans uncompressed & FlateDecode PDF content streams for text operators (Tj / TJ).
 */
function extractBasicPdfText(buffer: Buffer): string {
  const chunks: string[] = [];
  const latin = buffer.toString('latin1');

  const collectTextOperators = (source: string) => {
    // Match (text) Tj
    const tjRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
    let m: RegExpExecArray | null;
    while ((m = tjRe.exec(source)) !== null) {
      const text = decodePdfLiteralString(m[1]).trim();
      if (text) chunks.push(text);
    }

    // Match [(text) -20 (more)] TJ
    const tjArrRe = /\[([\s\S]*?)\]\s*TJ/g;
    while ((m = tjArrRe.exec(source)) !== null) {
      const inner = m[1];
      const parts: string[] = [];
      const litRe = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
      let lm: RegExpExecArray | null;
      while ((lm = litRe.exec(inner)) !== null) {
        parts.push(decodePdfLiteralString(lm[1]));
      }
      const joined = parts.join('').trim();
      if (joined) chunks.push(joined);
    }
  };

  collectTextOperators(latin);

  // Also decompress FlateDecode streams
  const streamRe = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let sm: RegExpExecArray | null;
  while ((sm = streamRe.exec(latin)) !== null) {
    const rawStream = Buffer.from(sm[1], 'latin1');
    try {
      const inflated = inflateSync(rawStream).toString('latin1');
      collectTextOperators(inflated);
    } catch {
      // Not a zlib stream or encrypted stream — skip safely
    }
  }

  return chunks
    .join('\n')
    .replace(/[^\x20-\x7E\n₦$€£.,:#/@\-_()]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractTextViaVision(base64DataUrl: string): Promise<string | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const baseUrl = (
    process.env.OPENAI_BASE_URL ?? 'https://inference-api.openserv.ai/v1'
  ).replace(/\/+$/, '');
  const model = process.env.OPENAI_MODEL ?? 'gpt-5.4-mini';

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content:
            'You are a strict invoice OCR transcriber. Transcribe ALL visible text from this invoice image verbatim as clean plain text (invoice number, supplier name, item descriptions, Naira/USDT total, and any payment notes or wallet addresses exactly as shown so downstream security checks can inspect them). Output ONLY the transcribed invoice text with no commentary or markdown fences.',
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Transcribe this supplier invoice verbatim.' },
            { type: 'image_url', image_url: { url: base64DataUrl } },
          ],
        },
      ],
    }),
  });

  if (!res.ok) return null;
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  return json.choices?.[0]?.message?.content?.trim() || null;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No invoice file provided.' }, { status: 400 });
    }
    if (file.size === 0) {
      return NextResponse.json({ error: 'The uploaded file is empty.' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: 'Invoice file is too large. Please upload a file under 4 MB.' },
        { status: 413 },
      );
    }

    const name = file.name || 'invoice';
    const ext = name.split('.').pop()?.toLowerCase() ?? '';
    const mime = (file.type || '').toLowerCase();
    const bytes = Buffer.from(await file.arrayBuffer());

    // 1. Plain text files (.txt, .md, .csv, .json)
    if (TEXT_EXTENSIONS.has(ext) || mime.startsWith('text/') || mime === 'application/json') {
      const text = bytes.toString('utf8').trim().slice(0, 3800);
      if (text.length < 5) {
        return NextResponse.json(
          { error: 'Could not find readable invoice text in this file.' },
          { status: 400 },
        );
      }
      return NextResponse.json({ fileName: name, text, method: 'text' });
    }

    // 2. PDF invoices (.pdf)
    if (ext === 'pdf' || mime === 'application/pdf') {
      const extracted = extractBasicPdfText(bytes).slice(0, 3800);
      if (extracted.length >= 10) {
        return NextResponse.json({ fileName: name, text: extracted, method: 'pdf_text' });
      }
      return NextResponse.json(
        {
          error:
            'This PDF looks scanned or image-only. Take a screenshot (PNG/JPG) or upload a text-based PDF/TXT invoice so TillFX can read it accurately.',
        },
        { status: 422 },
      );
    }

    // 3. Invoice images (.png, .jpg, .webp) via multimodal OCR
    if (
      IMAGE_MIME_TYPES.has(mime) ||
      ['png', 'jpg', 'jpeg', 'webp'].includes(ext)
    ) {
      const safeMime = IMAGE_MIME_TYPES.has(mime)
        ? mime
        : ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/jpeg';
      const dataUrl = `data:${safeMime};base64,${bytes.toString('base64')}`;
      const ocrText = await extractTextViaVision(dataUrl);
      if (!ocrText || ocrText.length < 5) {
        return NextResponse.json(
          {
            error:
              'Could not extract readable text from that invoice image. Try a clearer photo or upload a .txt / .pdf invoice.',
          },
          { status: 422 },
        );
      }
      return NextResponse.json({
        fileName: name,
        text: ocrText.slice(0, 3800),
        method: 'vision_ocr',
      });
    }

    return NextResponse.json(
      {
        error:
          'Unsupported file format. Upload a .txt, .pdf, .csv, .json, .png, or .jpg invoice.',
      },
      { status: 400 },
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Failed to read uploaded invoice file.',
      },
      { status: 500 },
    );
  }
}
