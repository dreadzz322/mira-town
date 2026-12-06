/* Автопроверка «Мириного городка» (зона Claude).
   Встраивается в тестовую копию игры скриптом make_test.py и прогоняет чек-лист из PRAVILA.md, раздел 7.
   Работает в несколько этапов с перезагрузкой страницы; этап хранится в sessionStorage.
   Результат: панель поверх игры, window._selftest и localStorage['selftest_result']. */
(() => {
  'use strict';
  const PHASE = 'selftest_phase', RES = 'selftest_partial', KEY = 'mira-town-v1';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const S = () => JSON.parse(localStorage.getItem(KEY) || 'null');
  const results = JSON.parse(sessionStorage.getItem(RES) || '[]');
  const ok = (name, pass, detail = '') => results.push({ name, pass: !!pass, detail: String(detail) });
  const save = () => sessionStorage.setItem(RES, JSON.stringify(results));
  const go = phase => { save(); keepTts(); sessionStorage.setItem(PHASE, phase); location.reload(); };
  const waitFor = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (fn()) return true; } catch (e) {} await sleep(60); } return false; };

  const place = t => $$('#townMap .place').find(b => b.textContent.includes(t));
  // мини-игры места: обычные плитки и особые кнопки в сцене (например, Груффало в лесу)
  const acts = () => $$('#townActivities > *, #sceneAnimals .forest-gruffalo').map(x => x.textContent.replace(/\s+/g, ' ').trim());
  // главное в сохранении: сравниваем смысл, а не строку (порядок полей после загрузки может меняться)
  const core = s => s && JSON.stringify({ place: s.place, rides: s.rides, day: s.day, level: s.level, carrots: s.carrots, soup: s.soup, plant: s.plant, plantRides: s.plantRides,
    animals: (s.animals || []).map(a => [a.place, a.food, a.energy, a.mood, !!a.checked]), mission: s.mission && [s.mission.patient, s.mission.stage, s.mission.place, !!s.mission.fed],
    stickers: (s.stickers || []).map(x => [x.patient, x.part, x.count, !!x.shiny]), today: s.today, journalSeen: s.journalSeen });
  // всё, что прозвучало синтезатором, копим за все этапы
  const keepTts = () => { const all = new Set(JSON.parse(sessionStorage.getItem('selftest_tts') || '[]')); (window._log || []).filter(x => x.startsWith('tts: ')).forEach(x => all.add(x.slice(5))); sessionStorage.setItem('selftest_tts', JSON.stringify([...all])); return [...all]; };
  async function ride(name) {
    const r0 = S().rides;
    const p = place(name); p.click(); p.click();                       // двойной щелчок по карте
    await waitFor(() => !$('#townTickets').hidden, 3000);
    for (const b of $$('#townTickets .ticket-pass')) { b.click(); b.click(); }   // двойное касание каждого билета
    for (let i = 0; i < 6; i++) {                                     // вопрос «сколько билетов» (уровни 2–3)
      const a = $$('#townTickets .ticket-answer'); if (!a.length) break;
      a[i % a.length].click(); await sleep(80);
    }
    await waitFor(() => $('#townTickets').hidden && S().place && !$('#townMap').getAttribute('aria-busy')?.includes('true'), 10000);
    await sleep(400);
    return S().rides - r0;
  }
  async function pickUntil(stage) {
    for (let i = 0; i < 8 && S().mission.stage === stage; i++) {
      const b = $$('#townMission .mission-choice')[i]; if (!b) break; b.click(); await sleep(60);
    }
    return S().mission.stage !== stage;
  }
  async function longPress(el) {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); await sleep(1100);
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); el.click();
  }

  async function phaseMain() {
    // 1. загрузка
    ok('Игра загрузилась, на карте 4 места', $$('#townMap .place').length === 4, $$('#townMap .place').map(b => b.textContent.trim()).join(', '));
    ok('Есть карточка «Сегодня»', !!$('#townToday'), $('#townToday')?.textContent);
    // 2. места мини-игр (уровень 1)
    const rooms = {};
    for (const t of ['Комната', 'Кухня', 'Огород']) {
      $$('#homeRooms button').find(x => x.textContent.includes(t))?.click(); await sleep(80); rooms[t] = acts();
    }
    $$('#homeRooms button').find(x => x.textContent.includes('Комната'))?.click(); await sleep(80);
    ok('Комната: доктор, цвета, фигуры, счёт до 3', ['Доктор Мира', 'Цвета', 'Фигуры', 'Счёт до 3'].every(n => rooms['Комната'].some(a => a.includes(n))), rooms['Комната'].join(' | '));
    ok('Уровень 1: нет умножения и счёта до 10', !rooms['Комната'].some(a => /Умножение|Счёт до 10/.test(a)), rooms['Комната'].join(' | '));
    ok('Кухня: повар и фрукты', ['Повар Мира', 'Фрукты'].every(n => rooms['Кухня'].some(a => a.includes(n))), rooms['Кухня'].join(' | '));
    // 3. вызов ветстанции целиком
    const m0 = S().mission, home = { forest: 'Лес', park: 'Парк' }[m0.place];
    const stickers0 = S().stickers.reduce((n, x) => n + x.count, 0);
    let d = await ride(home);
    ok('Поездка к пациенту: двойные щелчки засчитаны как одна поездка', d === 1, 'поездок: ' + d);
    ok('Пациент на месте с жалобой', !!$('#townMission .mission-bubble'), $('#townMission .mission-bubble')?.textContent);
    if (place('Парк') && home === 'Парк') ok('Парк: зверята и трамвай', ['Зверята', 'Трамвай Миры'].every(n => acts().some(a => a.includes(n))), acts().join(' | '));
    if (home === 'Лес') ok('Лес: Груффало', acts().some(a => a.includes('Груффало')), acts().join(' | '));
    $('#townMission .board-pet')?.click();
    d = await ride('Ветцентр');
    ok('Пациент приехал на ветстанцию', S().mission.stage === 'exam' && S().mission.place === 'clinic', JSON.stringify(S().mission) + ', поездок: ' + d);
    ok('В ветцентре нет лишних мини-игр', acts().length === 0, acts().join(' | '));
    ok('Осмотр: верная часть тела находится', await pickUntil('exam'), S().mission.stage);
    ok('Лечение: верное лечение находится', await pickUntil('treat'), S().mission.stage);
    if (!(await pickUntil('healed'))) $$('#townMission button').find(b => /Пропустить/.test(b.textContent))?.click();
    await sleep(100);
    ok('Угощение выбрано или пропущено', S().mission.fed || S().mission.skipFeed, JSON.stringify(S().mission));
    $('#townMission .board-pet')?.click();
    await ride(home);
    const stickers1 = S().stickers.reduce((n, x) => n + x.count, 0);
    ok('Пациент дома, наклейка в журнале', S().mission.stage === 'done' && stickers1 === stickers0 + 1, `наклеек ${stickers0} → ${stickers1}`);
    await ride('Дом');
    const sleepBtn = $$('#townMission .mission-choice').find(b => /Спать/.test(b.textContent));
    ok('Дома кнопка «Спать — новый день» (уровень 1)', !!sleepBtn, $('#townToday')?.textContent);
    const day0 = S().day; sleepBtn?.click(); await sleep(100);
    ok('Новый день начался, пришёл следующий пациент', S().day === day0 + 1 && S().mission.stage === 'sick', JSON.stringify(S().mission));
    // 4. уровень 2: панель взрослого, мини-игры и дела дня
    await longPress($('#townToday')); await sleep(100);
    $$('#townParent button').find(b => /Постарше/.test(b.textContent))?.click(); await sleep(100);
    ok('Панель взрослого: уровень 2 включён', S().level === 2, 'level=' + S().level);
    $$('#townParent button').find(b => /Закрыть/.test(b.textContent))?.click();
    $$('#homeRooms button').find(x => x.textContent.includes('Комната'))?.click(); await sleep(80);
    ok('Уровень 2: умножение и счёт до 10 видны', ['Умножение', 'Счёт до 10'].every(n => acts().some(a => a.includes(n))), acts().join(' | '));
    ok('Уровень 2: в деле дня есть огород', /огород/i.test($('#townToday')?.textContent || ''), $('#townToday')?.textContent);
    // 5. снимок сохранения → перезагрузка
    sessionStorage.setItem('selftest_snapshot', localStorage.getItem(KEY));
    go('reload');
  }

  async function phaseReload() {
    const before = core(JSON.parse(sessionStorage.getItem('selftest_snapshot'))), after = core(S());
    ok('После перезагрузки сохранение то же самое', before === after, before === after ? '' : before + '  →  ' + after);
    ok('После перезагрузки на месте наклейки и уровень', S().stickers.length >= 1 && S().level === 2, 'наклеек ' + S().stickers.length + ', level=' + S().level);
    localStorage.setItem(KEY, '{"place":"park",');          // повреждённое сохранение
    go('broken');
  }

  async function phaseBroken() {
    ok('Повреждённое сохранение: копия отложена', !!localStorage.getItem(KEY + '-broken'));
    ok('Повреждённое сохранение: игра началась заново с сообщением', /повреждено/i.test($('#townNotice')?.textContent || ''), $('#townNotice')?.textContent);
    localStorage.setItem(KEY, JSON.stringify({ place: 'lab', pet: 1, animals: [{ food: 10 }, {}, { place: 'zoo' }], stickers: [{ patient: 'fox', part: 'bones', count: 2 }] }));
    go('old');
  }

  async function phaseOld() {
    const s = S();
    ok('Старое сохранение загрузилось', !!s && s.place === 'clinic' && s.stickers[0]?.count === 2, JSON.stringify({ place: s?.place, stickers: s?.stickers }));
    finish();
  }

  function finish() {
    // фразы механики без записи: проговариваем каждую и смотрим, что прозвучало — запись или синтезатор
    // (не зависит от того, как модуль звука хранит записи: sceneLines, recordedLines и т. п.)
    const phr = window.miraPhrases || {};
    const noRec = [];
    // miraVoice объявлен через const — его нет в window, поэтому проверяем через typeof
    const voice = typeof miraVoice !== 'undefined' ? miraVoice : null;
    ok('Модуль звука на месте', !!voice);
    if (voice) for (const [k, t] of Object.entries(phr)) {
      if (/^task_/.test(k)) continue;
      const n = (window._log || []).length; voice.say(t);
      const got = (window._log || []).slice(n);
      if (!got.some(x => x.startsWith('audio:'))) noRec.push(k + ': ' + t);
      voice.stop && voice.stop();
    }
    const tts = JSON.parse(sessionStorage.getItem('selftest_tts') || '[]'); sessionStorage.removeItem('selftest_tts');
    ok('Ширина: страница не шире экрана', document.documentElement.scrollWidth <= innerWidth + 1, document.documentElement.scrollWidth + ' / ' + innerWidth);
    ok('Нет ошибок в консоли', !(window._errors || []).length, (window._errors || []).join(' ; '));
    const report = { when: new Date().toISOString(), passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, results, phrasesWithoutRecording: noRec, spokenBySynth: tts };
    window._selftest = report;
    try { localStorage.setItem('selftest_result', JSON.stringify(report)); } catch (e) {}
    sessionStorage.removeItem(PHASE); sessionStorage.removeItem(RES);
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:8px;z-index:99999;overflow:auto;background:#fff;color:#222;font:14px/1.45 system-ui;padding:14px;border:3px solid ' + (report.failed ? '#c33' : '#3a3') + ';border-radius:12px';
    box.innerHTML = `<h2 style="margin:0 0 8px">Автопроверка: ${report.passed} ✓, ${report.failed} ✗</h2>` +
      results.map(r => `<div>${r.pass ? '✓' : '<b style="color:#c33">✗</b>'} ${r.name}${r.detail ? ` <small style="color:#777">— ${r.detail.replace(/</g, '&lt;')}</small>` : ''}</div>`).join('') +
      `<h3>Фразы механики без живой записи (${noRec.length})</h3><div style="font-size:12px">${noRec.map(x => x.replace(/</g, '&lt;')).join('<br>')}</div>` +
      `<h3>Прозвучало синтезатором во время проверки (${tts.length})</h3><div style="font-size:12px">${tts.map(x => x.replace(/</g, '&lt;')).join('<br>')}</div>`;
    document.body.append(box);
    console.log('SELFTEST', JSON.stringify(report));
  }

  async function run() {
    const phase = sessionStorage.getItem(PHASE);
    await sleep(500);
    try {
      if (!phase) { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '-broken'); sessionStorage.removeItem('selftest_tts'); go('main'); }
      else if (phase === 'main') await phaseMain();
      else if (phase === 'reload') await phaseReload();
      else if (phase === 'broken') await phaseBroken();
      else if (phase === 'old') await phaseOld();
    } catch (e) {
      ok('Проверка не упала', false, e && e.stack || e); finish();
    }
  }
  if (document.readyState === 'complete') run(); else addEventListener('load', run);
})();
