const fs = require('fs');
const path = require('path');
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const XLSX = require('xlsx');
const KnowledgeChunk = require('../models/KnowledgeChunk');
const Post = require('../models/Post');
const { isDocumentFile, UPLOAD_DIR } = require('../config/upload');
const { emitToAll } = require('../socket');

const STOP_WORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'of', 'for', 'with', 'as',
  'by', 'from', 'or', 'that', 'this', 'are', 'be', 'it', 'its', 'was', 'were', 'have', 'has',
  'had', 'but', 'not', 'you', 'your', 'we', 'our', 'they', 'their', 'can', 'will', 'about',
  'what', 'when', 'where', 'why', 'how', 'who', 'explain', 'file', 'document', 'post', 'give',
  'tell', 'please', 'some', 'more', 'into', 'than', 'then', 'also', 'just', 'very', 'could',
  'would', 'should', 'does', 'did', 'been', 'being', 'there', 'here', 'them', 'these', 'those',
]);

function getActiveEngine() {
  if (process.env.NVIDIA_API_KEY) return 'nvidia';
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return 'local-rag';
}

function getEngineCapabilities() {
  const engine = getActiveEngine();
  const hasNvidiaEmbed = engine === 'nvidia' && Boolean(process.env.NVIDIA_EMBEDDING_MODEL);
  return {
    engine,
    label:
      engine === 'nvidia'
        ? `NVIDIA NIM (${process.env.NVIDIA_MODEL || 'nemotron-3.5-lightning-30b-a3b'}) + RAG`
        : engine === 'gemini'
          ? 'Gemini LLM + Vector RAG'
          : engine === 'openai'
            ? 'OpenAI LLM + Vector RAG'
            : 'Local Hybrid RAG Engine',
    embeddings: engine === 'gemini' || engine === 'openai' || hasNvidiaEmbed,
    vision: engine === 'gemini' || engine === 'openai',
    documents: true,
    supportedFiles: ['PDF', 'DOCX', 'XLSX', 'TXT', 'MD', 'CSV', 'JSON', 'Images'],
  };
}

function tokenize(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function extractTopKeywords(text, limit = 20) {
  const freq = new Map();
  for (const token of tokenize(text)) {
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);
}

function chunkText(text = '', chunkSize = 700, overlap = 120) {
  const cleaned = String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (!cleaned) return [];
  if (cleaned.length <= chunkSize) return [cleaned];

  const chunks = [];
  let start = 0;

  while (start < cleaned.length) {
    let end = Math.min(start + chunkSize, cleaned.length);
    if (end < cleaned.length) {
      const lastPeriod = cleaned.lastIndexOf('. ', end);
      const lastNewline = cleaned.lastIndexOf('\n', end);
      const breakPoint = Math.max(lastPeriod + 1, lastNewline);
      if (breakPoint > start + Math.floor(chunkSize * 0.45)) {
        end = breakPoint;
      }
    }
    const piece = cleaned.slice(start, end).trim();
    if (piece) chunks.push(piece);
    if (end >= cleaned.length) break;
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

function summarizeCsv(rawText) {
  const lines = rawText.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return '';
  const headers = lines[0];
  const sample = lines.slice(1, 25).join('\n');
  return `CSV Dataset (${lines.length - 1} data rows)\nColumns: ${headers}\nSample rows:\n${sample}`;
}

function summarizeJson(rawText) {
  try {
    const parsed = JSON.parse(rawText);
    const kind = Array.isArray(parsed)
      ? `JSON Array (${parsed.length} items)`
      : `JSON Object (keys: ${Object.keys(parsed).slice(0, 15).join(', ')})`;
    return `${kind}\n${JSON.stringify(parsed, null, 2).slice(0, 12000)}`;
  } catch {
    return rawText.slice(0, 12000);
  }
}

async function extractTextFromBuffer(buffer, filename = '', mimeType = '') {
  if (!buffer || buffer.length === 0) return '';
  const ext = path.extname(filename).toLowerCase();

  try {
    if (mimeType === 'application/pdf' || ext === '.pdf') {
      const data = await pdfParse(buffer);
      return String(data.text || '').trim().slice(0, 60000);
    }

    if (
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      ext === '.docx'
    ) {
      const result = await mammoth.extractRawText({ buffer });
      return String(result.value || '').trim().slice(0, 60000);
    }

    if (
      mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      mimeType === 'application/vnd.ms-excel' ||
      ext === '.xlsx' ||
      ext === '.xls'
    ) {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const parts = workbook.SheetNames.slice(0, 5).map((sheetName) => {
        const sheet = workbook.Sheets[sheetName];
        const csv = XLSX.utils.sheet_to_csv(sheet);
        const lines = csv.split(/\r?\n/).filter((l) => l.trim());
        const header = lines[0] || '';
        const sample = lines.slice(1, 35).join('\n');
        return `Sheet "${sheetName}" (${Math.max(0, lines.length - 1)} rows)\nColumns: ${header}\n${sample}`;
      });
      return parts.join('\n\n').trim().slice(0, 60000);
    }

    const rawText = buffer.toString('utf8');
    if (mimeType === 'text/csv' || mimeType === 'application/csv' || ext === '.csv') {
      return summarizeCsv(rawText);
    }
    if (mimeType === 'application/json' || ext === '.json') {
      return summarizeJson(rawText);
    }
    return rawText.trim().slice(0, 60000);
  } catch (err) {
    console.warn(`Text extraction failed for ${filename}:`, err.message);
    return '';
  }
}

async function getBufferForMediaItem(mediaItem) {
  if (!mediaItem?.url) return null;
  if (mediaItem.url.startsWith('/uploads/')) {
    const fullPath = path.join(UPLOAD_DIR, path.basename(mediaItem.url));
    if (fs.existsSync(fullPath)) return fs.readFileSync(fullPath);
    return null;
  }
  if (/^https?:\/\//i.test(mediaItem.url)) {
    const res = await fetch(mediaItem.url);
    if (!res.ok) return null;
    const arr = await res.arrayBuffer();
    return Buffer.from(arr);
  }
  return null;
}

// ---------- Embeddings & LLM Providers ----------

async function generateEmbedding(text, inputType = 'passage') {
  const engine = getActiveEngine();
  const clipped = String(text || '').slice(0, 4000);
  if (!clipped) return [];

  try {
    if (engine === 'nvidia' && process.env.NVIDIA_EMBEDDING_MODEL) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch('https://integrate.api.nvidia.com/v1/embeddings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: process.env.NVIDIA_EMBEDDING_MODEL,
            input: [clipped],
            input_type: inputType,
          }),
        });
        if (!res.ok) return [];
        const data = await res.json();
        return data.data?.[0]?.embedding || [];
      } finally {
        clearTimeout(timeout);
      }
    }

    if (engine === 'gemini') {
      const model = process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ content: { parts: [{ text: clipped }] } }),
        }
      );
      if (!res.ok) return [];
      const data = await res.json();
      return data.embedding?.values || [];
    }

    if (engine === 'openai') {
      const model = process.env.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small';
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({ model, input: clipped }),
      });
      if (!res.ok) return [];
      const data = await res.json();
      return data.data?.[0]?.embedding || [];
    }
  } catch (err) {
    console.warn('Embedding generation failed, falling back to lexical search:', err.message);
  }
  return [];
}

async function callLLM({ systemPrompt, prompt, imageBase64 = null, imageMime = '' }) {
  const engine = getActiveEngine();

  if (engine === 'nvidia') {
    const model = process.env.NVIDIA_MODEL || 'nvidia/nemotron-3.5-lightning-30b-a3b';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.NVIDIA_API_KEY}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.35,
          max_tokens: 1024,
          chat_template_kwargs: { enable_thinking: false },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`NVIDIA NIM error (${res.status}): ${txt.slice(0, 200)}`);
      }
      const data = await res.json();
      const msg = data.choices?.[0]?.message;
      const content = (msg?.content || '').trim();
      return content;
    } finally {
      clearTimeout(timeout);
    }
  }

  if (engine === 'gemini') {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
    const parts = [{ text: prompt }];
    if (imageBase64 && imageMime) {
      parts.push({ inline_data: { mime_type: imageMime, data: imageBase64 } });
    }
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature: 0.35, maxOutputTokens: 900 },
        }),
      }
    );
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Gemini API error: ${txt.slice(0, 200)}`);
    }
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
  }

  if (engine === 'openai') {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
    const userContent = imageBase64 && imageMime
      ? [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: `data:${imageMime};base64,${imageBase64}` } },
        ]
      : prompt;

    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.35,
        max_tokens: 900,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`OpenAI API error: ${txt.slice(0, 200)}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || '';
  }

  return '';
}

// ---------- Similarity & Local RAG Fallback ----------

function cosineSimilarity(a = [], b = []) {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function lexicalScore(queryTokens, chunkTextStr, chunkKeywords = []) {
  if (!queryTokens.length) return 0.1;
  const lower = chunkTextStr.toLowerCase();
  const kwSet = new Set(chunkKeywords);
  let score = 0;
  for (const tok of queryTokens) {
    if (kwSet.has(tok)) score += 2.2;
    else if (lower.includes(tok)) score += 1.0;
  }
  return score / Math.sqrt(queryTokens.length + 1);
}

function buildLocalSummary(fullText) {
  const clean = String(fullText || '').replace(/\s+/g, ' ').trim();
  if (!clean) {
    return { summary: '', keyPoints: [], topics: [] };
  }

  const sentences = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 320);

  const keywords = extractTopKeywords(clean, 10);
  const kwSet = new Set(keywords);

  const scored = sentences.map((sentence, idx) => {
    const tokens = tokenize(sentence);
    let score = idx === 0 ? 1.5 : 0;
    for (const t of tokens) {
      if (kwSet.has(t)) score += 1;
    }
    return { sentence, score: score / Math.max(1, Math.sqrt(tokens.length)), idx };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked = scored
    .slice(0, 4)
    .sort((a, b) => a.idx - b.idx)
    .map((s) => s.sentence);

  const summary =
    picked.length > 0
      ? picked.slice(0, 2).join(' ')
      : clean.slice(0, 280) + (clean.length > 280 ? '...' : '');

  const keyPoints =
    picked.length > 0
      ? picked.slice(0, 4)
      : [clean.slice(0, 180) + (clean.length > 180 ? '...' : '')];

  return {
    summary,
    keyPoints,
    topics: keywords.slice(0, 6),
  };
}

function buildLocalAnswer(question, matchedChunks, postSummary) {
  const qLower = question.toLowerCase();
  const isOverview =
    /summar|explain|overview|about|tldr|tl;dr|key point|takeaway|what is this/.test(qLower);

  if (!matchedChunks.length) {
    return postSummary
      ? `Based on this post: ${postSummary}`
      : 'I could not find enough indexed text in this post/file to answer that question yet.';
  }

  if (isOverview && postSummary) {
    const points = matchedChunks
      .slice(0, 3)
      .map((c) => `- **${c.sourceName} (#${c.chunkIndex + 1})**: ${c.text.slice(0, 220).replace(/\n/g, ' ')}${c.text.length > 220 ? '...' : ''}`)
      .join('\n');
    return `**Summary:** ${postSummary}\n\n**Relevant details from the source:**\n${points}\n\n_(Tip: Add \`GEMINI_API_KEY\` or \`OPENAI_API_KEY\` in \`server/.env\` to upgrade from Local RAG to full conversational LLM answers.)_`;
  }

  const queryTokens = tokenize(question);
  const bestSentences = [];
  for (const chunk of matchedChunks.slice(0, 3)) {
    const sents = chunk.text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 15);
    const scored = sents.map((s) => ({
      s,
      score: lexicalScore(queryTokens, s, tokenize(s)),
      source: `${chunk.sourceName} #${chunk.chunkIndex + 1}`,
    }));
    scored.sort((a, b) => b.score - a.score);
    if (scored[0]) bestSentences.push(scored[0]);
  }

  if (bestSentences.length === 0) {
    return `Here is the closest passage from **${matchedChunks[0].sourceName}**:\n\n> ${matchedChunks[0].text.slice(0, 350)}`;
  }

  const body = bestSentences.map((b) => `- ${b.s} _(${b.source})_`).join('\n');
  return `Here is what I found in the attached data:\n\n${body}\n\n_(Answered via Local Hybrid RAG — check the citations below for exact source text.)_`;
}

// ---------- Main Indexing & Analysis Pipeline ----------

async function analyzeAndIndexPost(postId, uploadedFiles = []) {
  try {
    const post = await Post.findById(postId);
    if (!post) return null;

    post.aiAnalysis = { ...(post.aiAnalysis || {}), status: 'processing' };
    await post.save();

    const sources = [];

    // 1. Post text content
    if (post.content && post.content.trim().length > 0) {
      sources.push({ name: 'Post caption', text: post.content.trim() });
    }

    // 2. Poll text if present
    if (post.poll?.options?.length) {
      const pollText = [
        post.poll.question ? `Poll question: ${post.poll.question}` : 'Poll:',
        ...post.poll.options.map((o) => `- ${o.text} (${(o.votes || []).length} votes)`),
      ].join('\n');
      sources.push({ name: 'Interactive Poll', text: pollText });
    }

    // 3. Newly uploaded document buffers (fastest, zero extra HTTP fetch)
    for (const file of uploadedFiles || []) {
      if (isDocumentFile(file)) {
        const buffer =
          file.buffer || (file.path && fs.existsSync(file.path) ? fs.readFileSync(file.path) : null);
        const extracted = await extractTextFromBuffer(
          buffer,
          file.originalname || file.filename,
          file.mimetype
        );
        if (extracted) {
          sources.push({ name: file.originalname || file.filename || 'Document', text: extracted });
        }
      }
    }

    // 4. Existing stored media documents (for re-analysis via /api/ai/analyze/:postId)
    if (!uploadedFiles?.length) {
      for (const item of post.media || []) {
        if (item.type === 'document') {
          const buffer = await getBufferForMediaItem(item);
          const extracted = await extractTextFromBuffer(
            buffer,
            item.filename || path.basename(item.url),
            item.mimeType
          );
          if (extracted) {
            sources.push({ name: item.filename || 'Document', text: extracted });
          }
        }
      }
    }

    // 5. Optional Vision captioning for images when a Vision LLM key is configured
    const engine = getActiveEngine();
    if (engine === 'gemini' || engine === 'openai') {
      const firstImage = (post.media || []).find((m) => m.type === 'image');
      if (firstImage) {
        try {
          const imgBuffer = await getBufferForMediaItem(firstImage);
          if (imgBuffer && imgBuffer.length <= 4 * 1024 * 1024) {
            const desc = await callLLM({
              systemPrompt: 'Describe this image clearly and concisely so users can ask questions about it.',
              prompt: 'Summarize what is visible in this image, any text present, and its key context.',
              imageBase64: imgBuffer.toString('base64'),
              imageMime: firstImage.mimeType || 'image/jpeg',
            });
            if (desc) {
              sources.push({ name: firstImage.filename || 'Attached image', text: desc });
            }
          }
        } catch (err) {
          console.warn('Vision analysis skipped:', err.message);
        }
      }
    }

    // Remove stale chunks before re-indexing
    await KnowledgeChunk.deleteMany({ post: post._id });

    // Chunk & index all extracted sources
    const chunkDocs = [];
    let totalChars = 0;

    for (const src of sources) {
      const pieces = chunkText(src.text);
      totalChars += src.text.length;
      for (let i = 0; i < pieces.length; i++) {
        const piece = pieces[i];
        const canEmbed =
          engine === 'gemini' ||
          engine === 'openai' ||
          (engine === 'nvidia' && Boolean(process.env.NVIDIA_EMBEDDING_MODEL));
        const embedding =
          canEmbed && chunkDocs.length < 30 ? await generateEmbedding(piece, 'passage') : [];
        chunkDocs.push({
          post: post._id,
          author: post.author,
          sourceName: src.name,
          chunkIndex: i,
          text: piece,
          keywords: extractTopKeywords(piece, 18),
          embedding,
        });
      }
    }

    if (chunkDocs.length > 0) {
      await KnowledgeChunk.insertMany(chunkDocs);
    }

    // Generate summary + key points + topics
    const combinedText = sources.map((s) => `[${s.name}]\n${s.text}`).join('\n\n');
    let summary = '';
    let keyPoints = [];
    let topics = [];

    if (engine !== 'local-rag' && combinedText) {
      try {
        const raw = await callLLM({
          systemPrompt:
            'You are FriendApp AI, a concise document and social post analyzer. Always respond in strict JSON with keys: "summary" (2 crisp sentences), "keyPoints" (array of 3-5 short bullet strings), "topics" (array of 3-6 single/two-word tags).',
          prompt: `Analyze the following post and attached files:\n\n${combinedText.slice(0, 14000)}`,
        });
        const jsonMatch = raw.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          summary = String(parsed.summary || '');
          keyPoints = Array.isArray(parsed.keyPoints) ? parsed.keyPoints.slice(0, 5) : [];
          topics = Array.isArray(parsed.topics) ? parsed.topics.slice(0, 6) : [];
        }
      } catch (err) {
        console.warn('LLM summary failed, using local summarizer:', err.message);
      }
    }

    if (!summary) {
      const local = buildLocalSummary(combinedText);
      summary = local.summary;
      keyPoints = local.keyPoints;
      topics = local.topics;
    }

    post.aiAnalysis = {
      status: chunkDocs.length > 0 ? 'ready' : 'none',
      summary,
      keyPoints,
      topics,
      engine,
      chunksCount: chunkDocs.length,
      charCount: totalChars,
      analyzedAt: new Date(),
    };
    await post.save();

    emitToAll('post:ai_ready', {
      postId: post._id.toString(),
      aiAnalysis: post.aiAnalysis,
    });

    return post.aiAnalysis;
  } catch (err) {
    console.error('RAG indexing failed:', err.message);
    await Post.findByIdAndUpdate(postId, { 'aiAnalysis.status': 'failed' }).catch(() => {});
    return null;
  }
}

async function retrieveRelevantChunks({ query, postId = null, allowedFilter = {}, topK = 4 }) {
  const filter = postId ? { post: postId } : allowedFilter;
  const chunks = await KnowledgeChunk.find(filter)
    .populate('post', 'content author createdAt')
    .limit(200)
    .lean();

  if (!chunks.length) return [];

  const queryTokens = tokenize(query);
  const eng = getActiveEngine();
  const canEmbed =
    eng === 'gemini' ||
    eng === 'openai' ||
    (eng === 'nvidia' && Boolean(process.env.NVIDIA_EMBEDDING_MODEL));
  const queryEmbedding = canEmbed ? await generateEmbedding(query, 'query') : [];

  const scored = chunks.map((chunk) => {
    const lex = lexicalScore(queryTokens, chunk.text, chunk.keywords);
    const vec = queryEmbedding.length ? cosineSimilarity(queryEmbedding, chunk.embedding) : 0;
    const score = queryEmbedding.length ? vec * 0.72 + Math.min(lex, 3) * 0.28 : lex;
    return { ...chunk, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}

async function answerPostQuestion({ postId, question, history = [] }) {
  const post = await Post.findById(postId).populate('author', 'name username').lean();
  if (!post) throw Object.assign(new Error('Post not found.'), { statusCode: 404 });

  // Auto-index on first ask if not yet analyzed
  let analysis = post.aiAnalysis;
  if (!analysis || analysis.status === 'none') {
    analysis = await analyzeAndIndexPost(post._id);
  }

  const matched = await retrieveRelevantChunks({ query: question, postId: post._id, topK: 4 });
  const engine = getActiveEngine();
  let answer = '';

  if (engine !== 'local-rag' && matched.length > 0) {
    try {
      const context = matched
        .map((c, idx) => `[Citation ${idx + 1} | ${c.sourceName}, chunk #${c.chunkIndex + 1}]\n${c.text}`)
        .join('\n\n');

      const recentHistory = (history || [])
        .slice(-4)
        .map((h) => `${h.role === 'assistant' ? 'Assistant' : 'User'}: ${String(h.content || '').slice(0, 400)}`)
        .join('\n');

      answer = await callLLM({
        systemPrompt:
          'You are FriendApp AI, a helpful RAG assistant embedded on a social network post. Answer strictly using the provided context from the post and its attached files. Format cleanly with short paragraphs, optional ### section headings, and clean "- " bullet points. Keep bold formatting minimal (only for key terms or numbers, never over-use **stars**). Put inline citations like [Citation 1] right after relevant facts. If the answer is not in the context, say so honestly.',
        prompt: `Post by @${post.author?.username || 'user'}.\n\nCONTEXT:\n${context}\n\n${recentHistory ? `CHAT HISTORY:\n${recentHistory}\n\n` : ''}USER QUESTION: ${question}`,
      });
    } catch (err) {
      console.warn('LLM Q&A failed, falling back to Local RAG:', err.message);
    }
  }

  if (!answer) {
    answer = buildLocalAnswer(question, matched, analysis?.summary || post.content);
  }

  return {
    answer,
    engine,
    analysis,
    citations: matched.map((c) => ({
      sourceName: c.sourceName,
      chunkIndex: c.chunkIndex + 1,
      excerpt: c.text.slice(0, 220) + (c.text.length > 220 ? '...' : ''),
      score: Number((c.score || 0).toFixed(3)),
    })),
  };
}

async function answerGlobalQuestion({ question, excludedAuthorIds = [] }) {
  const filter = excludedAuthorIds.length ? { author: { $nin: excludedAuthorIds } } : {};
  const matched = await retrieveRelevantChunks({ query: question, allowedFilter: filter, topK: 5 });
  const engine = getActiveEngine();
  let answer = '';

  if (engine !== 'local-rag' && matched.length > 0) {
    try {
      const context = matched
        .map((c, idx) => `[Source ${idx + 1} | ${c.sourceName}]\n${c.text}`)
        .join('\n\n');
      answer = await callLLM({
        systemPrompt:
          'You are FriendApp AI Assistant. Answer the user using only the retrieved posts and uploaded documents from FriendApp. Format cleanly with short paragraphs and "- " bullet points. Avoid excessive **stars**. Cite sources like [Source 1]. Be concise, clear, and friendly.',
        prompt: `RETRIEVED KNOWLEDGE:\n${context}\n\nQUESTION: ${question}`,
      });
    } catch (err) {
      console.warn('Global LLM Q&A failed, using local fallback:', err.message);
    }
  }

  if (!answer) {
    answer = buildLocalAnswer(question, matched, '');
  }

  return {
    answer,
    engine,
    citations: matched.map((c) => ({
      postId: c.post?._id || c.post,
      sourceName: c.sourceName,
      chunkIndex: c.chunkIndex + 1,
      excerpt: c.text.slice(0, 220) + (c.text.length > 220 ? '...' : ''),
      score: Number((c.score || 0).toFixed(3)),
    })),
  };
}

async function composeCaption({ draft = '', action = 'polish' }) {
  const cleanDraft = String(draft || '').trim();
  const engine = getActiveEngine();

  const ACTION_INSTRUCTIONS = {
    polish:
      'Fix grammar, spelling, and flow while keeping the EXACT same meaning and intent. Keep it concise (1-2 sentences). If the draft is a question, the output MUST stay a question addressed to the user\'s followers.',
    expand:
      'Expand this short draft into a slightly richer social media post (2-4 short sentences) while keeping the EXACT same topic/intent, plus 2-3 relevant #hashtags. If the draft is a question, keep asking the audience.',
    casual:
      'Rewrite this draft in a warm, friendly, casual tone for friends on a social network. Keep the EXACT same meaning and intent.',
    professional:
      'Rewrite this draft in a crisp, polished, professional tone suitable for tech/work creators. Keep the EXACT same meaning and intent.',
    hashtags:
      'Generate ONLY 4-6 relevant lowercase #hashtags separated by single spaces for the draft below. Do NOT write sentences, greetings, or explanations.',
  };

  const instruction = ACTION_INSTRUCTIONS[action] || ACTION_INSTRUCTIONS.polish;

  if (engine !== 'local-rag') {
    try {
      if (action === 'hashtags' && cleanDraft) {
        const rawTags = await callLLM({
          systemPrompt:
            'You are a hashtag generator. The text inside <draft> is a social media post written by a user. NEVER answer or reply to it as a chat message. Output ONLY 4-6 relevant lowercase #hashtags separated by spaces.',
          prompt: `Task: Generate hashtags for this social media post.\n<draft>\n${cleanDraft}\n</draft>\n\nExample input: <draft>how are you</draft>\nExample output: #checkin #friends #community #vibes\n\nNow output ONLY hashtags for the draft above:`,
        });
        const tags = (rawTags.match(/#[a-zA-Z0-9_]+/g) || []).slice(0, 6);
        if (tags.length > 0) {
          return {
            text: `${cleanDraft}\n\n${tags.map((t) => t.toLowerCase()).join(' ')}`,
            engine,
          };
        }
      } else {
        const output = await callLLM({
          systemPrompt: [
            'You are a strict social media POST EDITOR & REWRITER (NOT a chatbot).',
            'CRITICAL RULE: The text inside <draft>...</draft> is text the user wants to POST publicly to their followers.',
            'NEVER reply to, answer, greet back, or converse with the draft text.',
            'Even if the draft is a question (like "how are you" or "what is your favorite food"), treat it as a question FROM the user TO their followers, and rewrite/polish it while preserving it as a question.',
            'Return ONLY the finished rewritten post text — no quotes, no labels, no preamble like "Here is your post:", and no excessive **stars**.',
            'Example 1 (polish): <draft>how are you</draft> -> Hey everyone, how are you all doing today?',
            'Example 2 (casual): <draft>how are you</draft> -> Hey friends! How is everyone doing today? 😊',
            'Example 3 (professional): <draft>how are you</draft> -> Hope everyone in my network is having a productive week. How are you doing?',
            'Example 4 (expand): <draft>how are you</draft> -> Just checking in with everyone! How are you all doing today, and what are you working on this week? #checkin #community #friends',
          ].join('\n'),
          prompt: cleanDraft
            ? `Task: ${instruction}\n\n<draft>\n${cleanDraft}\n</draft>\n\nRewritten post:`
            : 'Write a short, engaging sample social media post checking in with friends or sharing a project update.',
        });
        if (output) {
          const cleaned = output
            .replace(/^(rewritten post|post|output|here is your post)\s*:\s*/i, '')
            .replace(/^["']|["']$/g, '')
            .trim();
          return { text: cleaned, engine };
        }
      }
    } catch (err) {
      console.warn('AI composer failed, using local fallback:', err.message);
    }
  }

  // Local zero-cost fallback
  const keywords = extractTopKeywords(cleanDraft, 5).map((k) => `#${k}`);
  const tagLine = keywords.length ? `\n\n${keywords.join(' ')}` : '\n\n#friendapp #community';
  if (action === 'hashtags') {
    return { text: `${cleanDraft}${tagLine}`.trim(), engine: 'local-rag' };
  }
  if (!cleanDraft) {
    return {
      text: 'Sharing a quick update with everyone today — excited for what we are building next! #update #community',
      engine: 'local-rag',
    };
  }
  return {
    text: `${cleanDraft}${cleanDraft.includes('#') ? '' : tagLine}`,
    engine: 'local-rag',
  };
}

async function generateCatchMeUpDigest({ posts = [], hours = 24 }) {
  const engine = getActiveEngine();
  const docsCount = posts.reduce(
    (sum, p) => sum + (p.media || []).filter((m) => m.type === 'document').length,
    0
  );
  const pollsCount = posts.filter((p) => p.poll?.options?.length > 0).length;

  const stats = {
    postsCount: posts.length,
    docsCount,
    pollsCount,
    hours,
  };

  if (!posts.length) {
    return {
      engine,
      stats,
      briefing: `Nothing new in the last ${hours >= 24 ? `${Math.round(hours / 24)} day(s)` : `${hours}h`} — you're completely caught up! 🎉`,
      highlights: [],
    };
  }

  const digestSource = posts
    .slice(0, 15)
    .map((p, idx) => {
      const docs = (p.media || [])
        .filter((m) => m.type === 'document')
        .map((m) => m.filename)
        .join(', ');
      const extra = [
        docs ? `[Attached files: ${docs}]` : '',
        p.poll?.question ? `[Poll: ${p.poll.question}]` : '',
      ]
        .filter(Boolean)
        .join(' ');
      return `[Post ${idx + 1}] @${p.author?.username || 'user'}: ${(p.content || '').slice(0, 300)} ${extra}`.trim();
    })
    .join('\n');

  let briefing = '';
  if (engine !== 'local-rag') {
    try {
      briefing = await callLLM({
        systemPrompt:
          'You are FriendApp Catch-Me-Up Assistant. Summarize recent feed activity into a friendly, crisp 30-second anti-doomscroll briefing. Use a short 1-sentence intro followed by 3-5 clean "- " bullet points mentioning @usernames, notable uploaded files, or polls. Keep bold minimal (avoid excessive **stars**).',
        prompt: `Summarize what the user missed in the last ${hours} hours:\n\n${digestSource}`,
      });
    } catch (err) {
      console.warn('Catch-Me-Up LLM failed, using local summary:', err.message);
    }
  }

  if (!briefing) {
    const lines = posts.slice(0, 4).map((p) => {
      const text = (p.content || 'Shared media').slice(0, 110);
      return `- @${p.author?.username || 'friend'}: ${text}`;
    });
    briefing = `You have ${posts.length} recent post${posts.length > 1 ? 's' : ''} (${docsCount} document${docsCount !== 1 ? 's' : ''}, ${pollsCount} poll${pollsCount !== 1 ? 's' : ''}):\n\n${lines.join('\n')}`;
  }

  const highlights = [...posts]
    .sort((a, b) => ((b.likes?.length || 0) + (b.commentsCount || 0) * 2) - ((a.likes?.length || 0) + (a.commentsCount || 0) * 2))
    .slice(0, 4)
    .map((p) => ({
      _id: p._id,
      author: p.author,
      content: (p.content || '').slice(0, 140),
      likesCount: (p.reactions?.length || p.likes?.length || 0),
      commentsCount: p.commentsCount || 0,
      hasDoc: (p.media || []).some((m) => m.type === 'document'),
      hasPoll: Boolean(p.poll?.options?.length),
      createdAt: p.createdAt,
    }));

  return { engine, stats, briefing, highlights };
}

async function generatePostQuiz({ postId, count = 5 }) {
  const post = await Post.findById(postId).populate('author', 'name username').lean();
  if (!post) throw Object.assign(new Error('Post not found.'), { statusCode: 404 });

  if (!post.aiAnalysis || post.aiAnalysis.status === 'none') {
    await analyzeAndIndexPost(post._id);
  }

  const chunks = await KnowledgeChunk.find({ post: post._id }).sort({ chunkIndex: 1 }).limit(12).lean();
  const contextText =
    chunks.map((c) => `[${c.sourceName}]\n${c.text}`).join('\n\n') || post.content || '';

  const engine = getActiveEngine();
  let questions = [];
  let flashcards = [];

  if (engine !== 'local-rag' && contextText.trim().length > 20) {
    try {
      const raw = await callLLM({
        systemPrompt: [
          'You are FriendApp Study Mode AI. Create an interactive quiz and flashcards strictly from the provided content.',
          'Respond ONLY with valid JSON (no markdown fences, no extra commentary) using this exact shape:',
          '{"questions":[{"question":"...","options":["A","B","C","D"],"answerIndex":0,"explanation":"..."}],"flashcards":[{"front":"...","back":"..."}]}',
          `Generate up to ${Math.min(6, Math.max(3, count))} MCQs (each with exactly 4 distinct options and answerIndex 0-3) and 4 concise flashcards.`,
        ].join('\n'),
        prompt: `CONTENT:\n${contextText.slice(0, 12000)}`,
      });
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed.questions)) {
          questions = parsed.questions
            .filter(
              (q) =>
                q?.question &&
                Array.isArray(q.options) &&
                q.options.length >= 2 &&
                typeof q.answerIndex === 'number'
            )
            .slice(0, 6)
            .map((q) => ({
              question: String(q.question),
              options: q.options.slice(0, 4).map(String),
              answerIndex: Math.min(Math.max(0, q.answerIndex), q.options.length - 1),
              explanation: String(q.explanation || 'Grounded directly in this post/document.'),
            }));
        }
        if (Array.isArray(parsed.flashcards)) {
          flashcards = parsed.flashcards
            .filter((f) => f?.front && f?.back)
            .slice(0, 6)
            .map((f) => ({ front: String(f.front), back: String(f.back) }));
        }
      }
    } catch (err) {
      console.warn('Quiz generation LLM failed, using local fallback:', err.message);
    }
  }

  // Graceful local fallback if no LLM key or JSON parse failed
  if (flashcards.length === 0 && contextText) {
    const kws = extractTopKeywords(contextText, 4);
    flashcards = kws.map((k) => ({
      front: `What does this post say about "${k}"?`,
      back:
        contextText
          .split(/(?<=[.!?])\s+/)
          .find((s) => s.toLowerCase().includes(k)) || post.aiAnalysis?.summary || contextText.slice(0, 160),
    }));
  }

  return {
    engine,
    sourceTitle: post.media?.find((m) => m.type === 'document')?.filename || `Post by @${post.author?.username || 'user'}`,
    questions,
    flashcards,
  };
}

module.exports = {
  getActiveEngine,
  getEngineCapabilities,
  analyzeAndIndexPost,
  answerPostQuestion,
  answerGlobalQuestion,
  composeCaption,
  generateCatchMeUpDigest,
  generatePostQuiz,
};
