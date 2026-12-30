import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { extractLabel, getReaderNames } from './ai-extractor.ts';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const label = { productName: '간식', ingredientsVisibility: 'complete', analysisVisibility: 'complete', ingredients: ['고구마', '설탕'], nutrients: [] };
const text = JSON.stringify(label);

/** geminiDown이면 Gemini가 모두 붐벼 두 번 다 Groq이 읽는다. */
function mock(geminiDown: boolean, groqModel = '') {
  process.env.GROQ_MODEL = groqModel;
  process.env.GEMINI_API_KEY = 'test';
  process.env.GROQ_API_KEY = 'test';
  globalThis.fetch = async (url) => {
    if (String(url).includes('groq')) return Response.json({ choices: [{ message: { content: text } }] });
    if (geminiDown) return Response.json({ error: { message: 'overloaded' } }, { status: 503 });
    return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }] });
  };
}

test('Groq이 두 번 똑같이 읽은 것은 확인한 것으로 보지 않는다', async () => {
  mock(true, 'qwen/qwen3.8-27b');
  const result = await extractLabel({ base64: 'AA==', mimeType: 'image/png' });
  assert.deepEqual(result.readers, ['qwen/qwen3.8-27b', 'qwen/qwen3.8-27b']);
  assert.deepEqual([result.agreed, result.label.ingredientsVisibility], [false, 'partial']);
});

test('GROQ_MODEL을 넣지 않으면 Groq을 부르지 않는다', () => {
  mock(false);
  assert.ok(getReaderNames().every((name) => name.startsWith('gemini-')));
});

test('Gemini가 두 번 같게 읽으면 확인한 것으로 본다', async () => {
  mock(false);
  const result = await extractLabel({ base64: 'AA==', mimeType: 'image/png' });
  assert.deepEqual([result.agreed, result.label.ingredientsVisibility], [true, 'complete']);
  const small = await extractLabel({ base64: 'AA==', mimeType: 'image/png' }, false);
  assert.deepEqual([small.agreed, small.label.ingredientsVisibility], [false, 'partial']);
});
