import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { ask } from './rag.js';

const page = await readFile(new URL('./public/index.html', import.meta.url));

createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(page);
  }

  function json(status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
  }

  if (req.method !== 'POST' || req.url !== '/api/ask') {
    return json(404, { message: 'Адрес не найден.' });
  }

  let question;
  try {
    let body = '';
    req.setEncoding('utf8');
    for await (const part of req) {
      body += part;
      if (body.length > 4096) return json(413, { message: 'Слишком большой запрос.' });
    }
    question = JSON.parse(body).question?.trim();
    if (!question || question.length > 400) throw new Error();
  } catch {
    return json(400, { message: 'Введите вопрос длиной от 1 до 400 символов.' });
  }

  try {
    json(200, await ask(question));
  } catch (error) {
    console.error(error.message);
    json(503, { message: 'Модель не ответила. Повторите запрос позже.' });
  }
}).listen(3000, '0.0.0.0');
