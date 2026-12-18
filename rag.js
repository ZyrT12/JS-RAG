import { readFile } from 'node:fs/promises';
import { Document } from '@langchain/core/documents';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { RunnableLambda } from '@langchain/core/runnables';
import { ChatOpenAI } from '@langchain/openai';

const materials = JSON.parse(await readFile(new URL('./materials.json', import.meta.url), 'utf8'));
const noAnswer = 'В материалах нет ответа на этот вопрос.';

function words(text) {
  const tokens = text.toLowerCase().replaceAll('ё', 'е').match(/[а-яa-z0-9]+/g) || [];
  const common = /^(как|котор|когда|где|кто|был|этот|реал|мадрид|real$|madrid|клуб|год|футбол|назыв|расск|про$|что$|игра|команд|стал|его$|принадлеж)/;
  return new Set(tokens.filter(word => word.length >= 3 && !common.test(word))
    .map(word => word.startsWith("лиг") ? "лиг" : word.slice(0, 4)));
}

const documents = materials.map(({ title, text, source }) => new Document({
  pageContent: text,
  metadata: { title, source, heading: words(title), terms: words(text) },
}));

// Заголовок точнее определяет тему, чем случайное упоминание в тексте.
const retrieve = RunnableLambda.from(question => {
  const terms = words(question);
  const ranked = documents.map(doc => {
    let score = 0;
    let hits = 0;
    for (const term of terms) {
      const inTitle = doc.metadata.heading.has(term);
      if (inTitle || doc.metadata.terms.has(term)) {
        hits++;
        score += inTitle ? 3 : 2;
      }
    }
    return { doc, score, hits };
  });
  const best = Math.max(...ranked.map(item => item.score));
  return ranked.filter(item => item.hits > terms.size / 2 && item.score === best)
    .slice(0, 2).map(item => item.doc);
});

const prompt = ChatPromptTemplate.fromMessages([
  ['system', 'Отвечай на русском языке только по приведённым фактам. Дай короткий точный ответ на вопрос, сохраняя даты и имена. Если ответа в фактах нет, скажи «В материалах нет ответа на этот вопрос.»'],
  ['human', 'Факты:\n{context}\n\nВопрос: {question}'],
]);

const model = new ChatOpenAI({
  model: 'madrid',
  configuration: { baseURL: 'http://model:8080/v1' },
  apiKey: 'local',
  temperature: 0,
  maxTokens: 110,
  maxRetries: 0,
  timeout: 90000,
});

const generate = prompt.pipe(model).pipe(new StringOutputParser());

export async function ask(question) {
  const matches = await retrieve.invoke(question);
  if (!matches.length) return { answer: noAnswer, sources: [] };

  const context = matches.map(doc => doc.pageContent).join('\n');
  const answer = await generate.invoke({ question, context });
  const sources = matches.map(({ metadata, pageContent }) => ({
    title: metadata.title, source: metadata.source, text: pageContent,
  }));
  return { answer: answer.trim(), sources };
}
