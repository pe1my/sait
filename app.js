// Основная логика платформы «Живые страницы» (LivePages) — без БД, на localStorage

const STORAGE_KEY = 'livepages_state_v1';

const defaultState = {
  favorites: [],
  studiedBooks: [],
  chats: {}, // { [characterId]: [{ sender: 'user'|'bot', text: string }] }
  totalDialogs: 0,
  quizResults: {}, // { [bookId]: { correct: number, total: number } }
  essays: [], // [{ topic, text, words, scoreLabel, date }]
  mentorHistory: [
    {
      sender: 'bot',
      text: 'Здравствуйте! Я AI-наставник «Живых страниц». Выберите тему выше или задайте любой вопрос по теории литературы и написанию сочинений.'
    }
  ],
  aiSettings: {
    mode: 'local', // 'local' | 'api'
    endpoint: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
    apiKey: ''
  }
};

let state = loadState();
let currentCharacterId = CHARACTERS[0].id;
let currentQuizBookId = BOOKS[0].id;
let quizAnswersState = {}; // { [questionIndex]: selectedOptionIndex }

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaultState);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(defaultState),
      ...parsed,
      aiSettings: { ...defaultState.aiSettings, ...(parsed.aiSettings || {}) }
    };
  } catch {
    return structuredClone(defaultState);
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

// Навигация между разделами
function navigateTo(sectionId) {
  document.querySelectorAll('.page-section').forEach((sec) => {
    sec.classList.toggle('active', sec.id === `section-${sectionId}`);
  });
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === sectionId);
  });
  document.getElementById('sidebar').classList.remove('open');

  if (sectionId === 'home') renderHome();
  if (sectionId === 'library') renderLibrary();
  if (sectionId === 'dialogue') renderDialogue();
  if (sectionId === 'gallery') renderGallery();
  if (sectionId === 'quiz') renderQuiz();
  if (sectionId === 'progress') renderProgress();
  if (sectionId === 'mentor') renderMentor();
}

function markBookStudied(bookId) {
  if (!state.studiedBooks.includes(bookId)) {
    state.studiedBooks.push(bookId);
    saveState();
  }
}

// ---------------- 0. ГЛАВНАЯ ----------------
function renderHome() {
  document.getElementById('homeBooksCount').textContent = BOOKS.length;
  document.getElementById('homeCharsCount').textContent = CHARACTERS.length;
  document.getElementById('homeDialogsCount').textContent = state.totalDialogs;

  const container = document.getElementById('homeQuickCharacters');
  container.innerHTML = CHARACTERS.slice(0, 6)
    .map(
      (ch) => `
      <article class="card-milk">
        <div>
          <div class="card-top-row">
            <span class="badge-grade">${escapeHtml(ch.bookTitle)}</span>
          </div>
          <h3>${escapeHtml(ch.name)}</h3>
          <p class="book-author">${escapeHtml(ch.author)} · ${escapeHtml(ch.role)}</p>
          <p class="muted-text">${escapeHtml(ch.motives)}</p>
        </div>
        <div class="card-actions">
          <button class="btn-gold" onclick="openCharacterDialogue('${ch.id}')">Поговорить с героем</button>
        </div>
      </article>
    `
    )
    .join('');
}

window.openCharacterDialogue = function (characterId) {
  currentCharacterId = characterId;
  const ch = CHARACTERS.find((c) => c.id === characterId);
  if (ch) markBookStudied(ch.bookId);
  navigateTo('dialogue');
};

// ---------------- 1. МИР ПРОИЗВЕДЕНИЙ ----------------
function renderLibrary() {
  const query = document.getElementById('librarySearch').value.trim().toLowerCase();
  const grade = document.getElementById('libraryGradeFilter').value;
  const favOnly = document.getElementById('libraryFavOnly').checked;

  const filtered = BOOKS.filter((b) => {
    const matchesQuery =
      !query || b.title.toLowerCase().includes(query) || b.author.toLowerCase().includes(query);
    const matchesGrade = grade === 'all' || String(b.grade) === grade;
    const matchesFav = !favOnly || state.favorites.includes(b.id);
    return matchesQuery && matchesGrade && matchesFav;
  });

  const grid = document.getElementById('libraryGrid');
  if (!filtered.length) {
    grid.innerHTML = `<div class="card-milk"><p class="muted-text">По вашему запросу произведения не найдены.</p></div>`;
    return;
  }

  grid.innerHTML = filtered
    .map((book) => {
      const isFav = state.favorites.includes(book.id);
      const bookChars = CHARACTERS.filter((c) => book.characterIds.includes(c.id));
      return `
        <article class="card-milk">
          <div>
            <div class="card-top-row">
              <span class="badge-grade">${book.grade} класс · ${book.year}</span>
              <button class="fav-btn ${isFav ? 'active' : ''}" onclick="toggleFavorite('${book.id}')" title="Добавить в избранное">
                ${isFav ? '★' : '☆'}
              </button>
            </div>
            <h3>${escapeHtml(book.title)}</h3>
            <p class="book-author">${escapeHtml(book.author)}</p>
            <p class="muted-text">${escapeHtml(book.summary)}</p>
          </div>
          <div class="card-actions">
            ${bookChars
              .map(
                (ch) =>
                  `<button class="btn-gold" onclick="openCharacterDialogue('${ch.id}')">💬 ${escapeHtml(ch.name)}</button>`
              )
              .join('')}
            <button class="btn-outline-dark" onclick="openBookQuiz('${book.id}')">Тест</button>
          </div>
        </article>
      `;
    })
    .join('');
}

window.toggleFavorite = function (bookId) {
  if (state.favorites.includes(bookId)) {
    state.favorites = state.favorites.filter((id) => id !== bookId);
  } else {
    state.favorites.push(bookId);
  }
  saveState();
  renderLibrary();
};

window.openBookQuiz = function (bookId) {
  currentQuizBookId = bookId;
  quizAnswersState = {};
  navigateTo('quiz');
};

// ---------------- 2. ДИАЛОГ С ГЕРОЕМ ----------------
function initCharacterSelectors() {
  const select = document.getElementById('dialogueCharacterSelect');
  select.innerHTML = CHARACTERS.map(
    (c) => `<option value="${c.id}">${escapeHtml(c.name)} (${escapeHtml(c.bookTitle)})</option>`
  ).join('');
  select.value = currentCharacterId;
}

function renderDialogue() {
  const select = document.getElementById('dialogueCharacterSelect');
  select.value = currentCharacterId;
  const ch = CHARACTERS.find((c) => c.id === currentCharacterId) || CHARACTERS[0];
  markBookStudied(ch.bookId);

  document.getElementById('chatCharacterInfo').innerHTML = `
    <div class="char-avatar">${escapeHtml(ch.name[0])}</div>
    <h3>${escapeHtml(ch.name)}</h3>
    <p class="book-author">${escapeHtml(ch.bookTitle)} · ${escapeHtml(ch.author)}</p>
    <p><strong>Черты:</strong> ${ch.traits.map(escapeHtml).join(', ')}</p>
    <p class="muted-text"><strong>Мотивы:</strong> ${escapeHtml(ch.motives)}</p>
    <p class="muted-text"><strong>Поступки:</strong> ${escapeHtml(ch.deeds)}</p>
  `;

  if (!state.chats[ch.id] || state.chats[ch.id].length === 0) {
    state.chats[ch.id] = [{ sender: 'bot', text: ch.greeting }];
    saveState();
  }

  const messagesEl = document.getElementById('chatMessages');
  messagesEl.innerHTML = state.chats[ch.id]
    .map(
      (m) => `
      <div class="msg-bubble ${m.sender === 'user' ? 'msg-user' : 'msg-bot'}">
        <span class="msg-sender">${m.sender === 'user' ? 'Ученик' : escapeHtml(ch.name)}</span>
        <div>${escapeHtml(m.text)}</div>
      </div>
    `
    )
    .join('');
  messagesEl.scrollTop = messagesEl.scrollHeight;

  const chipsEl = document.getElementById('suggestedQuestions');
  chipsEl.innerHTML = ch.suggestedQuestions
    .map((q) => `<button type="button" class="chip-btn" onclick="askSuggestedQuestion('${escapeHtml(q)}')">${escapeHtml(q)}</button>`)
    .join('');
}

window.askSuggestedQuestion = function (questionText) {
  document.getElementById('chatInput').value = questionText;
  document.getElementById('chatForm').dispatchEvent(new Event('submit', { cancelable: true }));
};

function generateLocalCharacterReply(character, userText) {
  const lower = userText.toLowerCase();
  let bestMatch = null;
  let bestScore = 0;

  for (const item of character.qa) {
    let score = 0;
    for (const kw of item.keywords) {
      if (lower.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  if (bestMatch) {
    return `${bestMatch.answer}\n\nВстречный вопрос: ${bestMatch.followUp}`;
  }

  return `Если опираться на события произведения «${character.bookTitle}», мои поступки определялись главным: ${character.motives.toLowerCase()} Вспомните ключевой эпизод: ${character.deeds} А как бы вы сами оценили такой выбор?`;
}

async function callExternalLLM(systemPrompt, history, userMessage) {
  const { endpoint, model, apiKey } = state.aiSettings;
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-6).map((m) => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.text
    })),
    { role: 'user', content: userMessage }
  ];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({ model, messages, temperature: 0.7 })
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const data = await response.json();
  return data.choices?.[0]?.message?.content?.trim() || 'Не удалось получить ответ от модели.';
}

async function handleChatSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;

  const ch = CHARACTERS.find((c) => c.id === currentCharacterId) || CHARACTERS[0];
  state.chats[ch.id] = state.chats[ch.id] || [];
  state.chats[ch.id].push({ sender: 'user', text });
  state.totalDialogs += 1;
  input.value = '';
  saveState();
  renderDialogue();

  let reply = '';
  if (state.aiSettings.mode === 'api' && state.aiSettings.apiKey) {
    try {
      reply = await callExternalLLM(ch.systemPrompt, state.chats[ch.id], text);
    } catch {
      reply =
        generateLocalCharacterReply(ch, text) +
        '\n\n(Примечание: внешний API недоступен, использован встроенный движок.)';
    }
  } else {
    reply = generateLocalCharacterReply(ch, text);
  }

  state.chats[ch.id].push({ sender: 'bot', text: reply });
  saveState();
  renderDialogue();
}

// ---------------- 3. ГАЛЕРЕЯ ПЕРСОНАЖЕЙ ----------------
function renderGallery() {
  const cardsView = document.getElementById('galleryCardsView');
  cardsView.innerHTML = CHARACTERS.map(
    (ch) => `
      <article class="card-milk">
        <div>
          <div class="card-top-row">
            <span class="badge-grade">${escapeHtml(ch.bookTitle)}</span>
          </div>
          <h3>${escapeHtml(ch.name)}</h3>
          <p class="book-author">${escapeHtml(ch.author)} · ${escapeHtml(ch.role)}</p>
          <p><strong>Черты характера:</strong> ${ch.traits.map(escapeHtml).join(', ')}</p>
          <p class="muted-text"><strong>Главные поступки:</strong> ${escapeHtml(ch.deeds)}</p>
          <p class="muted-text"><strong>Эволюция образа:</strong> ${escapeHtml(ch.evolution)}</p>
        </div>
        <div class="card-actions">
          <button class="btn-gold" onclick="openCharacterDialogue('${ch.id}')">Диалог с героем</button>
        </div>
      </article>
    `
  ).join('');

  const selA = document.getElementById('compareCharA');
  const selB = document.getElementById('compareCharB');
  if (!selA.options.length) {
    const opts = CHARACTERS.map((c) => `<option value="${c.id}">${escapeHtml(c.name)} (${escapeHtml(c.bookTitle)})</option>`).join('');
    selA.innerHTML = opts;
    selB.innerHTML = opts;
    selA.value = 'grinev';
    selB.value = 'shvabrin';
  }
  renderComparisonTable();
}

function renderComparisonTable() {
  const idA = document.getElementById('compareCharA').value;
  const idB = document.getElementById('compareCharB').value;
  const a = CHARACTERS.find((c) => c.id === idA) || CHARACTERS[0];
  const b = CHARACTERS.find((c) => c.id === idB) || CHARACTERS[1];

  document.getElementById('compareTableContainer').innerHTML = `
    <table class="compare-table">
      <thead>
        <tr>
          <th>Критерий анализа</th>
          <th>${escapeHtml(a.name)}</th>
          <th>${escapeHtml(b.name)}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Отношение к чести и долгу</strong></td>
          <td>${escapeHtml(a.compare.honor)}</td>
          <td>${escapeHtml(b.compare.honor)}</td>
        </tr>
        <tr>
          <td><strong>Отношение к близким / любовь</strong></td>
          <td>${escapeHtml(a.compare.love)}</td>
          <td>${escapeHtml(b.compare.love)}</td>
        </tr>
        <tr>
          <td><strong>Нравственный выбор</strong></td>
          <td>${escapeHtml(a.compare.choice)}</td>
          <td>${escapeHtml(b.compare.choice)}</td>
        </tr>
        <tr>
          <td><strong>Ключевые поступки</strong></td>
          <td>${escapeHtml(a.deeds)}</td>
          <td>${escapeHtml(b.deeds)}</td>
        </tr>
      </tbody>
    </table>
  `;
}

// ---------------- 4. ПРОВЕРЬ СЕБЯ ----------------
function initQuizSelect() {
  const sel = document.getElementById('quizBookSelect');
  sel.innerHTML = BOOKS.map((b) => `<option value="${b.id}">${escapeHtml(b.title)} — ${escapeHtml(b.author)}</option>`).join('');
  sel.value = currentQuizBookId;
}

function renderQuiz() {
  const sel = document.getElementById('quizBookSelect');
  sel.value = currentQuizBookId;
  const questions = QUIZZES[currentQuizBookId] || [];
  const container = document.getElementById('quizContainer');
  markBookStudied(currentQuizBookId);

  if (!questions.length) {
    container.innerHTML = '<p class="muted-text">Вопросы для этого произведения скоро появятся.</p>';
    return;
  }

  let correctCount = 0;
  let answeredCount = 0;

  const html = questions
    .map((q, qIdx) => {
      const chosen = quizAnswersState[qIdx];
      const isAnswered = chosen !== undefined;
      if (isAnswered) {
        answeredCount += 1;
        if (chosen === q.correctIndex) correctCount += 1;
      }

      return `
        <div style="margin-bottom: 24px; padding-bottom: 18px; border-bottom: 1px solid var(--milk-border);">
          <h3>${qIdx + 1}. ${escapeHtml(q.question)}</h3>
          <div class="quiz-options">
            ${q.options
              .map((opt, optIdx) => {
                let cls = 'quiz-option-btn';
                if (isAnswered) {
                  if (optIdx === q.correctIndex) cls += ' correct';
                  else if (optIdx === chosen) cls += ' wrong';
                }
                return `<button class="${cls}" ${isAnswered ? 'disabled' : ''} onclick="answerQuiz(${qIdx}, ${optIdx})">${escapeHtml(opt)}</button>`;
              })
              .join('')}
          </div>
          ${
            isAnswered
              ? `<div class="quiz-explanation"><strong>Разбор:</strong> ${escapeHtml(q.explanation)}</div>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  if (answeredCount === questions.length) {
    state.quizResults[currentQuizBookId] = { correct: correctCount, total: questions.length };
    saveState();
  }

  container.innerHTML =
    html +
    `<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <strong>Результат: ${correctCount} из ${questions.length}</strong>
      <button class="btn-outline-dark" onclick="resetCurrentQuiz()">Пройти заново</button>
    </div>`;
}

window.answerQuiz = function (qIdx, optIdx) {
  quizAnswersState[qIdx] = optIdx;
  renderQuiz();
};

window.resetCurrentQuiz = function () {
  quizAnswersState = {};
  renderQuiz();
};

// ---------------- 5. МАСТЕРСКАЯ РЕЧИ ----------------
function initEssayTopics() {
  const sel = document.getElementById('essayTopicSelect');
  sel.innerHTML = ESSAY_TOPICS.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
}

function analyzeEssay() {
  const topic = document.getElementById('essayTopicSelect').value;
  const text = document.getElementById('essayText').value.trim();
  const feedbackEl = document.getElementById('essayFeedback');

  if (!text) {
    feedbackEl.innerHTML = `<h3>Анализ и рекомендации</h3><p class="muted-text">Введите текст сочинения, чтобы получить подробный разбор.</p>`;
    return;
  }

  const words = text.split(/\s+/).filter(Boolean);
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 2);

  // Поиск речевых повторов (слова длиннее 4 букв, встречающиеся >= 3 раз)
  const freq = {};
  for (const w of words) {
    const clean = w.toLowerCase().replace(/[^а-яёa-z]/gi, '');
    if (clean.length >= 4) {
      freq[clean] = (freq[clean] || 0) + 1;
    }
  }
  const repeats = Object.entries(freq)
    .filter(([, count]) => count >= 3)
    .map(([word, count]) => `«${word}» (${count} раза)`);

  // Проверка аргументации и литературных примеров
  const hasConnectors = /(потому что|так как|поэтому|например|во-первых|следовательно|таким образом|считаю|по моему мнению)/i.test(text);
  const hasLiteraryRef = /(грин[её]в|пугач[её]в|швабрин|татьяна|онегин|герасим|муму|митрофан|соня|раскольников|роман|повест|рассказ|комед|автор|геро)/i.test(text);

  // Базовые замечания по грамотности и оформлению
  const grammarHints = [];
  if (/^[а-яё]/.test(text)) grammarHints.push('Первое слово текста стоит начать с заглавной буквы.');
  if (!/[.!?]$/.test(text)) grammarHints.push('Проверьте знак препинания в конце последнего предложения.');
  if (/(незнаю|немогу|нехочу|небыло)/i.test(text)) {
    grammarHints.push('Обратите внимание на раздельное написание «не» с глаголами.');
  }
  if (/(потомучто|таккак)/i.test(text)) {
    grammarHints.push('Союзы «потому что» и «так как» пишутся раздельно.');
  }

  const tips = [];
  if (words.length < 35) {
    tips.push(`Объём текста сейчас ${words.length} слов. Постарайтесь развить мысль до 50–100 слов: добавьте тезис, пример из текста и вывод.`);
  } else {
    tips.push(`Хороший объём работы (${words.length} слов, предложений: ${sentences.length}).`);
  }

  if (hasConnectors) {
    tips.push('Логика рассуждения выстроена убедительно: использованы слова-связки для аргументации.');
  } else {
    tips.push('Добавьте связки аргументации («потому что», «например», «следовательно»), чтобы усилить логическую последовательность.');
  }

  if (hasLiteraryRef) {
    tips.push('Отлично: вы опираетесь на литературных героев и события произведения.');
  } else {
    tips.push('Укажите конкретный пример из произведения (имя героя и его поступок), чтобы подтвердить свою позицию.');
  }

  if (repeats.length) {
    tips.push(`Замечены речевые повторы: ${repeats.join(', ')}. Попробуйте заменить часть повторов синонимами или местоимениями.`);
  } else {
    tips.push('Лексика разнообразная, частых речевых повторов не обнаружено.');
  }

  if (grammarHints.length) {
    tips.push(`Пунктуация и орфография: ${grammarHints.join(' ')}`);
  } else {
    tips.push('Грубых базовых ошибок оформления не найдено — перечитайте текст вслух для проверки запятых.');
  }

  const scorePoints =
    (words.length >= 35 ? 1 : 0) +
    (hasConnectors ? 1 : 0) +
    (hasLiteraryRef ? 1 : 0) +
    (repeats.length === 0 ? 1 : 0) +
    (grammarHints.length === 0 ? 1 : 0);

  const scoreLabel = scorePoints >= 4 ? 'Отличная работа' : scorePoints >= 2 ? 'Хорошая основа' : 'Нужна доработка';

  state.essays.unshift({
    topic,
    text,
    words: words.length,
    scoreLabel,
    date: new Date().toLocaleDateString('ru-RU')
  });
  state.essays = state.essays.slice(0, 10);
  saveState();

  feedbackEl.innerHTML = `
    <h3>Анализ и рекомендации</h3>
    <span class="feedback-badge ${scorePoints >= 4 ? 'feedback-good' : 'feedback-warn'}">${scoreLabel} (${scorePoints}/5 критериев)</span>
    <ul class="clean-list">
      ${tips.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
    </ul>
    <p class="muted-text" style="margin-top: 12px;">
      <em>Принцип платформы: мы не переписываем текст за вас, а подсказываем, как усилить собственную речь.</em>
    </p>
  `;
}

// ---------------- 6. МОЙ ПРОГРЕСС ----------------
function renderProgress() {
  const quizzesDone = Object.keys(state.quizResults).length;
  const totalCorrect = Object.values(state.quizResults).reduce((acc, r) => acc + r.correct, 0);
  const totalQuestions = Object.values(state.quizResults).reduce((acc, r) => acc + r.total, 0);
  const quizPercent = totalQuestions ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  document.getElementById('progressSummaryGrid').innerHTML = `
    <div class="progress-stat-card">
      <strong>${state.studiedBooks.length} / ${BOOKS.length}</strong>
      <span class="muted-text">Произведений изучено</span>
    </div>
    <div class="progress-stat-card">
      <strong>${state.totalDialogs}</strong>
      <span class="muted-text">Сообщений в диалогах</span>
    </div>
    <div class="progress-stat-card">
      <strong>${quizzesDone} / ${BOOKS.length}</strong>
      <span class="muted-text">Тестов пройдено (${quizPercent}%)</span>
    </div>
    <div class="progress-stat-card">
      <strong>${state.essays.length}</strong>
      <span class="muted-text">Сочинений проверено</span>
    </div>
  `;

  const bookPct = Math.round((state.studiedBooks.length / BOOKS.length) * 100);
  const dialogPct = Math.min(100, state.totalDialogs * 10);
  const essayPct = Math.min(100, state.essays.length * 25);

  document.getElementById('progressBars').innerHTML = `
    <div class="progress-bar-row">
      <div class="progress-bar-label"><span>Знакомство с библиотекой</span><span>${bookPct}%</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${bookPct}%"></div></div>
    </div>
    <div class="progress-bar-row">
      <div class="progress-bar-label"><span>Активность в диалогах с героями</span><span>${dialogPct}%</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${dialogPct}%"></div></div>
    </div>
    <div class="progress-bar-row">
      <div class="progress-bar-label"><span>Точность в тестах</span><span>${quizPercent}%</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${quizPercent}%"></div></div>
    </div>
    <div class="progress-bar-row">
      <div class="progress-bar-label"><span>Практика письменной речи</span><span>${essayPct}%</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${essayPct}%"></div></div>
    </div>
  `;

  const recs = [];
  if (state.studiedBooks.length < BOOKS.length) {
    recs.push('Загляните в «Мир произведений» и откройте ещё не изученные книги.');
  }
  if (state.totalDialogs < 5) {
    recs.push('Проведите несколько диалогов с разными персонажами, чтобы лучше понять их мотивы.');
  }
  if (quizzesDone < 2) {
    recs.push('Пройдите тесты в разделе «Проверь себя» для закрепления сюжета.');
  }
  if (state.essays.length === 0) {
    recs.push('Напишите своё первое мини-сочинение в «Мастерской речи».');
  }
  if (!recs.length) {
    recs.push('Отличный темп! Попробуйте сравнить антагонистов в «Галерее персонажей».');
  }

  document.getElementById('progressRecommendations').innerHTML = recs
    .map((r) => `<li>${escapeHtml(r)}</li>`)
    .join('');

  const essaysContainer = document.getElementById('savedEssaysList');
  if (!state.essays.length) {
    essaysContainer.innerHTML = '<p class="muted-text">Вы ещё не проверяли сочинения.</p>';
  } else {
    essaysContainer.innerHTML = state.essays
      .map(
        (es) => `
        <div style="padding:10px 0; border-bottom:1px solid var(--milk-border);">
          <strong>${escapeHtml(es.topic)}</strong>
          <span class="badge-grade" style="margin-left:8px;">${escapeHtml(es.scoreLabel)}</span>
          <div class="muted-text">${escapeHtml(es.date)} · Слов: ${es.words}</div>
        </div>
      `
      )
      .join('');
  }
}

// ---------------- 7. AI-НАСТАВНИК ----------------
function renderMentor() {
  const topicsEl = document.getElementById('mentorQuickTopics');
  topicsEl.innerHTML = MENTOR_TOPICS.map(
    (t, idx) => `<button type="button" class="chip-btn" onclick="askMentorTopic(${idx})">${escapeHtml(t.label)}</button>`
  ).join('');

  const msgEl = document.getElementById('mentorMessages');
  msgEl.innerHTML = state.mentorHistory
    .map(
      (m) => `
      <div class="msg-bubble ${m.sender === 'user' ? 'msg-user' : 'msg-bot'}">
        <span class="msg-sender">${m.sender === 'user' ? 'Ученик' : 'AI-наставник'}</span>
        <div>${escapeHtml(m.text)}</div>
      </div>
    `
    )
    .join('');
  msgEl.scrollTop = msgEl.scrollHeight;
}

window.askMentorTopic = function (idx) {
  const topic = MENTOR_TOPICS[idx];
  if (!topic) return;
  state.mentorHistory.push({ sender: 'user', text: topic.label });
  state.mentorHistory.push({ sender: 'bot', text: topic.answer });
  saveState();
  renderMentor();
};

function generateMentorReply(question) {
  const lower = question.toLowerCase();
  for (const t of MENTOR_TOPICS) {
    const keywords = t.label.toLowerCase().split(/\s+/).filter((w) => w.length > 4);
    if (keywords.some((kw) => lower.includes(kw))) {
      return t.answer;
    }
  }
  return 'Хороший вопрос! Для точного литературного анализа всегда опирайтесь на три шага: 1) определите проблему или конфликт; 2) найдите конкретный поступок героя в тексте; 3) сформулируйте авторскую позицию. Вы можете также выбрать одну из быстрых тем выше.';
}

async function handleMentorSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('mentorInput');
  const text = input.value.trim();
  if (!text) return;

  state.mentorHistory.push({ sender: 'user', text });
  input.value = '';
  saveState();
  renderMentor();

  let reply = '';
  if (state.aiSettings.mode === 'api' && state.aiSettings.apiKey) {
    try {
      reply = await callExternalLLM(
        'Ты дружелюбный AI-наставник по русской литературе и русскому языку для школьников. Объясняй понятно, кратко и помогай ученику рассуждать самостоятельно.',
        state.mentorHistory,
        text
      );
    } catch {
      reply = generateMentorReply(text);
    }
  } else {
    reply = generateMentorReply(text);
  }

  state.mentorHistory.push({ sender: 'bot', text: reply });
  saveState();
  renderMentor();
}

// ---------------- НАСТРОЙКИ ИИ ----------------
function syncAiSettingsUI() {
  const mode = state.aiSettings.mode;
  document.getElementById('aiModeSelect').value = mode;
  document.getElementById('apiEndpointInput').value = state.aiSettings.endpoint;
  document.getElementById('apiModelInput').value = state.aiSettings.model;
  document.getElementById('apiKeyInput').value = state.aiSettings.apiKey;
  document.getElementById('apiFieldsWrap').classList.toggle('hidden', mode !== 'api');
  document.getElementById('aiModeIndicator').textContent =
    mode === 'api' && state.aiSettings.apiKey
      ? `Режим: Внешний API (${state.aiSettings.model})`
      : 'Режим: Встроенный ИИ-движок';
}

// ---------------- ИНИЦИАЛИЗАЦИЯ ----------------
document.addEventListener('DOMContentLoaded', () => {
  initCharacterSelectors();
  initQuizSelect();
  initEssayTopics();
  syncAiSettingsUI();

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.section));
  });

  document.querySelectorAll('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.goto));
  });

  document.getElementById('menuToggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  document.getElementById('librarySearch').addEventListener('input', renderLibrary);
  document.getElementById('libraryGradeFilter').addEventListener('change', renderLibrary);
  document.getElementById('libraryFavOnly').addEventListener('change', renderLibrary);

  document.getElementById('dialogueCharacterSelect').addEventListener('change', (e) => {
    currentCharacterId = e.target.value;
    renderDialogue();
  });

  document.getElementById('clearChatBtn').addEventListener('click', () => {
    delete state.chats[currentCharacterId];
    saveState();
    renderDialogue();
  });

  document.getElementById('chatForm').addEventListener('submit', handleChatSubmit);

  document.querySelectorAll('[data-gallery-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-gallery-tab]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const isCompare = btn.dataset.galleryTab === 'compare';
      document.getElementById('galleryCardsView').classList.toggle('hidden', isCompare);
      document.getElementById('galleryCompareView').classList.toggle('hidden', !isCompare);
    });
  });

  document.getElementById('compareCharA').addEventListener('change', renderComparisonTable);
  document.getElementById('compareCharB').addEventListener('change', renderComparisonTable);

  document.getElementById('quizBookSelect').addEventListener('change', (e) => {
    currentQuizBookId = e.target.value;
    quizAnswersState = {};
    renderQuiz();
  });

  document.getElementById('essayText').addEventListener('input', (e) => {
    const words = e.target.value.trim().split(/\s+/).filter(Boolean).length;
    document.getElementById('essayWordCount').textContent = `Слов: ${words}`;
  });
  document.getElementById('checkEssayBtn').addEventListener('click', analyzeEssay);

  document.getElementById('resetProgressBtn').addEventListener('click', () => {
    state = structuredClone(defaultState);
    saveState();
    renderProgress();
  });

  document.getElementById('mentorForm').addEventListener('submit', handleMentorSubmit);

  const modal = document.getElementById('aiModal');
  const openModal = () => modal.classList.remove('hidden');
  const closeModal = () => modal.classList.add('hidden');
  document.getElementById('openAiSettingsBtn').addEventListener('click', openModal);
  document.getElementById('mobileAiBtn').addEventListener('click', openModal);
  document.getElementById('closeAiModal').addEventListener('click', closeModal);

  document.getElementById('aiModeSelect').addEventListener('change', (e) => {
    document.getElementById('apiFieldsWrap').classList.toggle('hidden', e.target.value !== 'api');
  });

  document.getElementById('saveAiSettingsBtn').addEventListener('click', () => {
    state.aiSettings = {
      mode: document.getElementById('aiModeSelect').value,
      endpoint: document.getElementById('apiEndpointInput').value.trim() || defaultState.aiSettings.endpoint,
      model: document.getElementById('apiModelInput').value.trim() || defaultState.aiSettings.model,
      apiKey: document.getElementById('apiKeyInput').value.trim()
    };
    saveState();
    syncAiSettingsUI();
    closeModal();
  });

  renderHome();
});
