// Dashboard del duelo, en tres pestañas: Duelo (marcador, check-in, historial), Chat y Logros.
import { supabase } from './supabase.js';
import { COPY } from './copy.js';
import { todayIn, addDays, dayRange, weekStart } from './dates.js';
import { computeToday, POINTS } from './scoring.js';
import { computeSeason, projectedMove, LEAGUES } from './season.js';
import { monthChallenge, monthBadges, goalWeeks, achievements } from './challenges.js';
import { coachPhrase, slotFor } from './coach.js';
import { kudosEmoji } from './kudos.js';
import { deriveAlerts } from './alerts.js';
import { fetchAll } from './pages.js';
import { createFeed, loadMessages } from './messages.js';
import { topbar } from './duel.js';
import { createPushControl } from './push.js';
import { createTabs } from './tabs.js';
import { face } from './rivals.js';
import { posterFor, shareWeek } from './share.js';
import { h, icon, ICONS, render, toast, confirmDialog, isNetworkError } from './ui.js';
import { figure, figureKind, figureState, hasAura, setFigureState } from './figure.js';
import { figureDialog } from './figure-picker.js';
import { activityInfo, isSpecial, canReject } from './activities.js';
import { activityDialog } from './activity-picker.js';
import { PAUSES, REST, SICK, isPause, pauseInfo, pauseCheck, sickLeft } from './pauses.js';
import { calendarDialog } from './calendar.js';
import { breakdownDialog, goalButtons, goalDialog, dayDialog, photoSourceDialog, kudosButtons, resultDialog, pactDialog, createTrophies, weeksCard } from './week-ui.js';
import { needsSourceChoice, pickPhoto, shrinkPhoto, savePhoto, removePhoto, dropFile, preloadPhotos } from './photos.js';
import { confetti, popPoints } from './fx.js';

let cleanup = null;

export function hide() {
  if (cleanup) { cleanup(); cleanup = null; }
}

export async function show(root, { duel, myId, account, rivals, onLost, onEnded }) {
  hide();
  cleanup = () => { alive = false; };   // por si se sale durante la carga inicial

  const tz = duel.timezone;
  const rivalId = duel.player_a === myId ? duel.player_b : duel.player_a;

  let today = todayIn(tz);
  let profiles = {};
  let checkins = [];            // [{ user_id, day, activity, created_at, rejected_at, photo_path, mark_id }]
  let goals = [];               // [{ user_id, week_start, goal }]
  let pacts = [];               // [{ week_start, requested_by, rematch, stake, accepted_at }]
  let kudos = [];               // [{ from_user, day, kind }]
  let season = null;            // computeSeason
  let todayMe = null;           // computeToday
  let todayRival = null;
  let ephemeral = [];           // alertas efímeras visibles
  let pending = false;          // hay una operación en curso
  let needsRefresh = false;
  let alive = true;

  // ---------- Esqueleto ----------
  const start = duel.league_start || duel.start_date;   // primer día de la temporada
  const rivalName = () => profiles[rivalId]?.display_name || COPY.rival;
  const accountCtx = Object.assign(account, { duel, rivalName });

  const weekEl = h('section', { class: 'week', 'aria-label': 'Semana' });
  const pactEl = h('section', { class: 'pact-slot' });
  const goalEl = h('section', { class: 'goal-slot' });
  const cheerEl = h('section', { class: 'cheer-slot' });
  const challengeEl = h('section', { class: 'card challenge', 'aria-labelledby': 'ch-title' });
  const scoreEl = h('section', { class: 'score', 'aria-label': 'Marcador' });
  const barsEl = h('section', { class: 'bars' });
  const alertsEl = h('section', { class: 'alerts', 'aria-live': 'polite' });
  const offlineEl = h('p', { class: 'offline-note', hidden: true }, icon(ICONS.wifiOff, 18), COPY.offline);
  const mainBtn = h('button', { class: 'checkin', type: 'button', onclick: () => tapDay(todayIn(tz)) });
  const photoBtn = h('button', { class: 'photo-btn', type: 'button', hidden: true, onclick: () => tapPhoto() }, icon(ICONS.camera, 28));
  const chatHead = h('div', { class: 'who' });
  const weeksEl = h('section', { class: 'card stack' });
  const trophies = createTrophies();
  const historyEl = h('section', { class: 'card history', 'aria-labelledby': 'hist-title' });

  render(root, h('div', { class: 'stack stack--lg' },
    topbar(accountCtx),
    rivals.el,
    h('p', { class: 'muted center' }, COPY.loading),
  ));
  rivals.restoreScroll();

  // ---------- Datos ----------
  /** Todo lo que define el duelo: check-ins, metas, pactos y felicitaciones. */
  async function fetchGame() {
    // El orden es la clave de cada tabla: así las páginas no repiten ni saltan filas.
    const get = (table, cols, ...order) => fetchAll(() => order.reduce((q, k) => q.order(k),
      supabase.from(table).select(cols, { count: 'exact' }).eq('duel_id', duel.id)));
    const [c, g, p, k] = await Promise.all([
      get('checkins', 'user_id, day, activity, created_at, rejected_at, photo_path, mark_id', 'day', 'user_id'),
      get('weekly_goals', 'user_id, week_start, goal', 'week_start', 'user_id'),
      get('week_pacts', 'week_start, requested_by, rematch, stake, accepted_at', 'week_start'),
      get('kudos', 'from_user, day, kind', 'day', 'from_user'),
    ]);
    return { c, g, p, k };
  }

  function setGame({ c, g, p, k }) {
    checkins = c; goals = g; pacts = p; kudos = k;
  }

  async function fetchProfiles() {
    const { data, error } = await supabase
      .from('profiles').select('*').in('id', [duel.player_a, duel.player_b]);
    if (error) throw error;
    return Object.fromEntries(data.map((p) => [p.id, p]));
  }

  async function refreshGame() {
    if (pending) { needsRefresh = true; return; }
    try {
      const data = await fetchGame();
      if (!alive || pending) { needsRefresh = needsRefresh || pending; return; }
      setGame(data);
      today = todayIn(tz);
      recompute(null);
    } catch (err) {
      if (isNetworkError(err)) toast(COPY.networkError);
    }
  }

  /** El rival salió, bloqueó o borró su cuenta: el duelo ya no existe. */
  async function stillAlive() {
    const { data, error } = await supabase.from('duels').select('id').eq('id', duel.id).maybeSingle();
    if (error) throw error;
    return !!data;
  }

  async function refreshAll() {
    try {
      const [p, g, m, exists] = await Promise.all([fetchProfiles(), fetchGame(), loadMessages(duel.id), stillAlive()]);
      if (!alive) return;
      if (!exists) { if (!accountCtx.busy) onEnded(); return; }
      profiles = p;
      if (!pending) setGame(g);
      const newWeek = weekStart(today) !== weekStart(todayIn(tz));
      today = todayIn(tz);
      feed.setMessages(m);
      drawUnread();
      recompute(null);
      if (newWeek) showResult(true);
    } catch (err) {
      if (isNetworkError(err)) toast(COPY.networkError);
      else toast(COPY.duelErrors.generic);
    }
  }

  // ---------- Cálculo y render ----------
  function recompute(prevWk) {
    season = computeSeason({ checkins, goals, pacts, players: [duel.player_a, duel.player_b], start, today });
    const state = (id) => computeToday({ checkins: checkins.filter((c) => c.user_id === id), startDate: duel.start_date, today });
    todayMe = state(myId);
    todayRival = state(rivalId);

    rivals.setLive({ id: duel.id, diff: season.current[myId].points - season.current[rivalId].points, rivalToday: todayRival.checkedToday });

    const alerts = currentAlerts(prevWk);
    for (const a of alerts.filter((x) => x.ephemeral)) {
      if (ephemeral.some((e) => e.id === a.id)) continue;
      ephemeral.push(a);
      setTimeout(() => {
        ephemeral = ephemeral.filter((e) => e !== a);
        if (alive) drawAlerts(currentAlerts(null));
      }, 5000);
    }
    if (!season.current[myId].goalMet) ephemeral = [];

    drawWeek();
    drawPact();
    drawGoal();
    drawScore();
    drawBars();
    drawAlerts(alerts.filter((x) => !x.ephemeral));
    drawButton();
    drawCheer();
    drawHistory();
    drawChatHead();
    drawTrophies();
    feed.setTruce(todayRival.pauseToday === SICK);
  }

  function currentAlerts(prevWk) {
    const got = kudos.filter((k) => k.from_user === rivalId && k.day >= addDays(today, -1))
      .sort((a, b) => b.day.localeCompare(a.day))
      .find((k) => { const c = findCheckin(myId, k.day); return c && !c.rejected_at && !isPause(c.activity); });
    return deriveAlerts({
      me: todayMe, rival: todayRival, wk: season.current[myId], prevWk,
      daysLeft: season.daysLeft, kudos: got ? kudosEmoji(got.kind) : null,
    });
  }

  // ---------- Semana, resultado y pactos ----------
  function drawWeek() {
    const { totals } = season;
    const pact = weekPact();
    render(weekEl,
      h('div', { class: 'week__row' },
        h('div', null,
          h('h1', { class: 'week__title' }, COPY.weekTitle(season.number)),
          h('p', { class: 'week__left' }, COPY.daysLeft(season.daysLeft))),
        h('button', {
          class: 'week__medals', type: 'button', onclick: () => tabs.show('logros'),
          'aria-label': COPY.medalsLabel(totals[myId].medals, totals[rivalId].medals),
        },
          h('span', { 'aria-hidden': 'true' }, '🥇'),
          h('b', { class: 'is-me' }, String(totals[myId].medals)), '–',
          h('b', { class: 'is-rival' }, String(totals[rivalId].medals)))),
      season.truce && h('p', { class: 'week__tag' }, COPY.weekTruce),
      season.rematch && h('p', { class: 'week__tag week__tag--hot' }, COPY.weekRematch),
      pact?.accepted_at && pact.stake && h('p', { class: 'week__tag' }, COPY.weekStake(COPY.pactStake(pact.stake))),
    );
  }

  function weekPact() {
    return pacts.find((p) => p.week_start === season.week) || null;
  }

  function drawPact() {
    const pact = weekPact();
    if (!pact || pact.accepted_at) { render(pactEl); return; }
    const mine = pact.requested_by === myId;
    render(pactEl, h('div', { class: 'card stack pact' },
      h('p', { class: 'pact__text' }, mine ? COPY.pactMine : COPY.pactTheirs(rivalName(), pact.rematch)),
      pact.stake && h('p', null, COPY.pactStake(pact.stake)),
      h('div', { class: 'row' },
        !mine && h('button', { class: 'btn btn--me', type: 'button', onclick: () => answerPact(true) }, COPY.pactAccept),
        h('button', { class: 'btn btn--ghost', type: 'button', onclick: () => answerPact(false) }, mine ? COPY.pactCancel : COPY.pactDecline))));
  }

  /** Ejecuta una operación del servidor y recarga. Devuelve true si salió bien. */
  async function action(fn, errors = COPY.pactErrors) {
    if (pending || !navigator.onLine) return false;
    pending = true;
    drawButton();
    let failed = null;
    try { await fn(); } catch (err) { failed = err; }
    pending = false;
    needsRefresh = false;
    if (!alive) return false;
    if (failed) {
      const msg = String(failed.message || '');
      const key = Object.keys(errors).find((k) => msg.includes(k));
      toast(isNetworkError(failed) ? COPY.networkError : errors[key] || errors.generic);
    }
    await refreshGame();
    drawButton();
    return !failed;
  }
  async function call(name, args) {
    const { data, error } = await supabase.rpc(name, { p_duel: duel.id, ...args });
    if (error) throw error;
    return data;
  }

  async function answerPact(accept) {
    if (await action(() => call('answer_pact', { p_accept: accept })) && accept) { toast(COPY.pactAccepted); confetti(24); }
  }

  async function proposePact(rematch) {
    const r = await pactDialog({ rematch });
    if (!r || !alive) return;
    if (await action(() => call('propose_pact', { p_rematch: r.rematch, p_stake: r.stake }))) toast(COPY.pactSent);
  }

  /** Resultado de la última semana cerrada. `auto`: solo la primera vez que se ve. */
  async function showResult(auto) {
    const w = season.weeks.at(-1);
    if (!w || document.querySelector('dialog[open]')) return;
    const key = `tym-result-${duel.id}-${myId}`;
    if (auto) {
      if (localStorage.getItem(key) === w.week) return;
      localStorage.setItem(key, w.week);
    }
    const r = await resultDialog({
      w, myId, rivalId, rivalName: rivalName(), totals: season.totals,
      figures: { me: profiles[myId]?.figure, rival: profiles[rivalId]?.figure },
      canPropose: !weekPact(),
      onShare: sharer(w),
    });
    if (r && alive) proposePact(r === 'rematch');
  }

  /** Abre la imagen de una semana, o null si no hay nada que compartir. */
  function sharer(w) {
    if (!posterFor(w, myId, rivalId)) return null;
    const person = (id, name) => ({ name, kind: profiles[id]?.figure, league: season.totals[id].league });
    return () => shareWeek({
      w, myId, rivalId,
      people: { me: person(myId, profiles[myId]?.display_name || COPY.you), rival: person(rivalId, rivalName()) },
    });
  }

  // ---------- Meta ----------
  function drawGoal() {
    if (goals.some((g) => g.user_id === myId)) { render(goalEl); return; }
    render(goalEl, h('div', { class: 'card stack' },
      h('h2', { class: 'goal__ask' }, COPY.goalFirst),
      goalButtons({ value: null, onPick: (g) => saveGoal(g, true) }),
      h('p', { class: 'hint' }, COPY.goalFirstHint)));
  }

  async function saveGoal(goal, first) {
    if (await action(() => call('set_weekly_goal', { p_goal: goal }))) toast(COPY.goalSaved(first));
  }

  async function changeGoal() {
    const own = goals.filter((g) => g.user_id === myId).sort((a, b) => a.week_start.localeCompare(b.week_start));
    if (!own.length) { goalEl.scrollIntoView({ block: 'center' }); return; }
    const value = own.at(-1).goal;
    const g = await goalDialog({ value });
    if (g && g !== value && alive) saveGoal(g, false);
  }

  // Personajes: se reutilizan entre renders para que el cambio de animación sea suave.
  const figs = {};
  function figureFor(side, profile, todayState, league, streak) {
    const kind = figureKind(profile?.figure);
    const state = figureState(todayState);
    const aura = hasAura(streak) ? side : null;
    const key = `${kind}-${league}-${aura}`;
    const cached = figs[side];
    if (cached && cached.key === key) {
      setFigureState(cached.el, state);
      return cached.el;
    }
    const el = figure({ kind, state, size: 142, league, aura });
    figs[side] = { key, el };
    return el;
  }

  async function pickFigure() {
    const kind = await figureDialog({ userId: myId, value: profiles[myId]?.figure ?? null });
    if (kind && alive && profiles[myId]) {
      profiles[myId] = { ...profiles[myId], figure: kind };
      drawScore();
    }
  }

  function playerCol(side, id, state) {
    const wk = season.current[id];
    const { league, streakShown } = season.totals[id];
    const name = side === 'me' ? COPY.you : rivalName();
    const fig = figureFor(side, profiles[id], state, league, streakShown);
    const dots = h('span', { class: 'dots', 'aria-hidden': 'true' },
      Array.from({ length: wk.needed }, (_, i) => h('i', { class: i < wk.trained ? 'is-on' : '' })));
    const goalText = wk.goalMet ? COPY.goalDone : COPY.goalShort(wk.trained, wk.needed);
    return h('div', { class: `score__col score__col--${side}` },
      side === 'me'
        ? h('button', { class: 'score__fig', type: 'button', 'aria-label': COPY.figureChange, title: COPY.figureChange, onclick: pickFigure }, fig)
        : h('div', { class: 'score__fig' }, fig),
      h('span', { class: 'score__name' }, name),
      h('button', {
        class: 'score__points', type: 'button', 'aria-label': `${wk.points} ${COPY.points}. ${COPY.pointsOpen(name)}`,
        onclick: () => breakdownDialog({ name: side === 'me' ? (profiles[myId]?.display_name || COPY.you) : name, wk }),
      },
        h('span', { class: 'score__num' }, String(wk.points)),
        h('span', { class: 'score__unit' }, COPY.pointsLong)),
      side === 'me'
        ? h('button', { class: 'score__goal', type: 'button', title: COPY.goalChange, 'aria-label': `${goalText}. ${COPY.goalChange}`, onclick: changeGoal }, dots, goalText)
        : h('p', { class: 'score__goal' }, dots, goalText),
      h('p', { class: 'score__today' },
        `${LEAGUES[league].name} · `, icon(ICONS.flame, 14),
        h('span', { 'aria-hidden': 'true' }, ` ${COPY.streakShort(streakShown)}`),
        h('span', { class: 'sr-only' }, `${COPY.streakLabel} ${COPY.streakWeeks(streakShown)}`)),
      // La pausa se escribe; si entrenó, ya lo dicen el personaje, el botón y la fila de rivales.
      h('p', { class: state.pauseToday ? 'score__today' : 'sr-only' },
        `${COPY.todayLabel}: ${state.pauseToday
          ? `${pauseInfo(state.pauseToday).emoji} ${COPY.pauseTodayLabel[state.pauseToday]}`
          : (state.checkedToday ? COPY.yes : COPY.no)}`),
    );
  }

  function drawScore() {
    const mine = season.current[myId].points; const theirs = season.current[rivalId].points;
    scoreEl.setAttribute('aria-label',
      `Marcador: ${profiles[myId]?.display_name || COPY.you} ${mine} puntos, ${rivalName()} ${theirs} puntos`);
    render(scoreEl, playerCol('me', myId, todayMe), playerCol('rival', rivalId, todayRival));
  }

  /** Tira y afloja: cuánto del total lleva cada uno. */
  function drawBars() {
    const a = season.current[myId].points; const b = season.current[rivalId].points;
    const share = a + b ? (a / (a + b)) * 100 : 50;
    if (!barsEl.firstChild) {
      barsEl.append(
        h('div', { class: 'tug', 'aria-hidden': 'true' }, h('div', { class: 'tug__me' }), h('div', { class: 'tug__knot' })),
        h('p', { class: 'tug__text' }));
    }
    const [tug, text] = barsEl.children;
    tug.classList.toggle('is-empty', a + b === 0);
    tug.style.setProperty('--share', `${Math.min(94, Math.max(6, share))}%`);
    const move = projectedMove(season, myId, rivalId);
    const league = season.totals[myId].league + (move === 'up' ? 1 : move === 'down' ? -1 : 0);
    // A mitad de semana aún no hay nada perdido: la bajada solo se avisa los dos últimos días.
    const early = move === 'down' && season.daysLeft > 2;
    text.textContent = `${COPY.lead(a - b)}: ${early ? COPY.goalMissing(season.current[myId].left) : COPY.projection[move](LEAGUES[league].name)}.`;
  }

  function drawAlerts(persistent) {
    const list = [...ephemeral, ...persistent].slice(0, 2);
    if (list.length) {
      render(alertsEl, list.map((a) => h('p', { class: `alert ${a.ephemeral ? 'alert--win' : ''}` }, a.text)));
      return;
    }
    if (todayMe.checkedToday || todayMe.pauseToday === REST) {
      render(alertsEl, h('p', { class: 'alert alert--idle' }, todayMe.checkedToday ? COPY.idleTrained : COPY.idleRest));
      return;
    }
    const wk = season.current[myId];
    const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    render(alertsEl, h('p', { class: 'alert alert--idle' }, coachPhrase({
      slot: slotFor(hour), day: today, sick: todayMe.pauseToday === SICK, trained: false, resting: false,
      goalMet: wk.goalMet, left: wk.left, daysLeft: season.daysLeft,
    })));
  }

  function drawButton() {
    const paused = todayMe.pauseToday;
    const done = todayMe.checkedToday || !!paused;
    const offline = !navigator.onLine;
    mainBtn.className = `checkin ${paused ? 'checkin--pause' : done ? 'checkin--done' : ''}`;
    const mine = findCheckin(myId, today);
    mainBtn.textContent = paused ? COPY.pauseDoneToday[paused]
      : done ? COPY.checkedIn(activityInfo(mine?.activity).label) : COPY.checkIn;
    mainBtn.setAttribute('aria-pressed', String(done));
    mainBtn.disabled = offline || pending;
    offlineEl.hidden = !offline;
    photoBtn.hidden = !todayMe.checkedToday;
    photoBtn.disabled = offline || pending;
    const photoLabel = mine?.photo_path ? COPY.photoSee : COPY.photoAdd;
    photoBtn.setAttribute('aria-label', photoLabel);
    photoBtn.title = photoLabel;
    photoBtn.classList.toggle('has-photo', !!mine?.photo_path);
  }

  /** Felicitar al rival si entrenó hoy. */
  function drawCheer() {
    if (!todayRival.checkedToday) { render(cheerEl); return; }
    const sent = sentKudos(today);
    render(cheerEl, h('div', { class: 'card cheer' },
      h('p', null, sent ? COPY.kudosSent(rivalName()) : COPY.kudosAsk(rivalName())),
      kudosButtons({ value: sent?.kind, onPick: (kind) => sendKudos(today, kind) })));
  }

  const sentKudos = (day) => kudos.find((k) => k.from_user === myId && k.day === day);

  async function sendKudos(day, kind) {
    const ok = await action(() => call('send_kudos', { p_day: day, p_kind: kind }));
    if (ok && kind) confetti(18);
  }


  function findCheckin(userId, day) {
    return checkins.find((c) => c.user_id === userId && c.day === day);
  }

  /** Primer día que se puede marcar: lunes de esta semana (o el inicio del duelo). */
  function firstEditableDay() {
    const ws = weekStart(today);
    return ws > duel.start_date ? ws : duel.start_date;
  }

  function dayLabel(day) {
    if (day === today) return COPY.today;
    if (day === addDays(today, -1)) return COPY.yesterday;
    return COPY.onWeekday(COPY.weekdaysLong[new Date(day + 'T00:00:00Z').getUTCDay()]);
  }

  /** Símbolo, clase y descripción de un día (historial y calendario). */
  function dayCell(userId, d) {
    const c = findCheckin(userId, d);
    let sym; let cls; let label;
    if (d < duel.start_date) { sym = ''; cls = 'is-none'; label = 'sin duelo'; }
    else if (c && isPause(c.activity)) {
      const p = pauseInfo(c.activity);
      sym = p.emoji; cls = 'is-pause'; label = COPY.pauseCell[c.activity];
    }
    else if (c) {
      const act = activityInfo(c.activity);
      sym = isSpecial(c.activity) ? act.emoji : '✓';
      cls = isSpecial(c.activity) ? 'is-special' : 'is-yes';
      label = act.label;
      if (c.rejected_at) { cls = 'is-rejected'; label = `${act.label} (${COPY.rejectedMark})`; }
    }
    else if (d < today) { sym = '–'; cls = 'is-no'; label = 'día libre'; }
    else { sym = '·'; cls = 'is-open'; label = 'hoy sin marcar'; }
    return { sym, cls, label };
  }

  function openCalendar() {
    const ids = { me: myId, rival: rivalId };
    calendarDialog({
      players: [
        { side: 'me', name: COPY.you, checkins: mine() },
        { side: 'rival', name: profiles[rivalId]?.display_name || COPY.rival, checkins: checkins.filter((c) => c.user_id === rivalId) },
      ],
      startDate: duel.start_date,
      today,
      cellFor: (side, d) => dayCell(ids[side], d),
    });
  }

  function historyCell(side, userId, d) {
    const c = findCheckin(userId, d);
    const { sym, cls, label } = dayCell(userId, d);
    const trained = c && !isPause(c.activity) && !c.rejected_at;
    const cheer = trained && kudos.find((k) => k.from_user !== userId && k.day === d);
    const extras = [
      c?.photo_path && h('span', { class: 'hist__photo' }),
      cheer && h('span', { class: 'hist__cheer' }, kudosEmoji(cheer.kind)),
    ];
    const text = [label, c?.photo_path && 'con foto', cheer && 'felicitado'].filter(Boolean).join(', ');
    const editable = side === 'me' && d >= firstEditableDay() && d <= today;
    const reject = side === 'rival' && canReject(c);
    const tap = editable ? (!c?.rejected_at || c.photo_path) : trained;
    if (!tap) return h('span', { class: `hist__cell ${cls}`, title: `${d}: ${text}` }, sym, ...extras);
    return h('button', {
      class: `hist__cell ${cls} ${editable ? 'is-tap' : ''} ${reject ? 'is-reject' : ''}`, type: 'button', title: `${d}: ${text}`,
      'aria-label': `${dayLabel(d)}: ${text}`, disabled: pending || !navigator.onLine,
      onclick: () => (side === 'me' ? tapDay(d) : openRivalDay(d)),
    }, sym, ...extras);
  }

  function historyRow(side, userId, days) {
    const name = side === 'me' ? COPY.you : (profiles[userId]?.display_name || COPY.rival);
    return h('div', { class: `hist__row hist__row--${side}` },
      h('span', { class: 'hist__name' }, name),   // ocupa su propia línea: los días miden 44 px
      ...days.map((d) => historyCell(side, userId, d)));
  }

  let preloaded = null;
  /** Descarga antes de tiempo las fotos de estos días, para que salgan al instante. */
  function preload(since) {
    const paths = checkins.filter((c) => c.photo_path && c.day >= since).sort((a, b) => (a.day < b.day ? 1 : -1)).map((c) => c.photo_path);
    const key = paths.join();
    if (key === preloaded || !navigator.onLine) return;
    preloaded = key;
    setTimeout(() => { if (alive) preloadPhotos({ duelId: duel.id, paths, since }).catch(() => {}); }, 600);   // primero, la pantalla
  }

  function drawHistory() {
    const days = dayRange(addDays(today, -6), today);
    preload(days[0]);
    const head = days.map((d) =>
      h('span', { class: 'hist__day' }, COPY.weekdaysShort[new Date(d + 'T00:00:00Z').getUTCDay()]));
    render(historyEl,
      h('div', { class: 'hist__top' },
        h('h2', { id: 'hist-title', class: 'subtitle' }, COPY.historyTitle),
        h('button', { class: 'btn btn--sm hist__month', type: 'button', onclick: openCalendar }, COPY.calOpen)),
      h('div', { class: 'hist' },
        h('div', { class: 'hist__row' }, ...head),
        historyRow('me', myId, days),
        historyRow('rival', rivalId, days),
      ),
      h('p', { class: 'hist__hint' }, COPY.historyHint),
    );
  }

  // ---------- Desafío del mes y vitrina ----------
  const challengeInput = (id) => ({ userId: id, checkins, kudos, weeks: goalWeeks(season, id), startDate: duel.start_date });

  function drawChallenge() {
    const ym = today.slice(0, 7);
    const c = monthChallenge({ ym, ...challengeInput(myId) });
    const r = monthChallenge({ ym, ...challengeInput(rivalId) });
    render(challengeEl,
      h('h2', { id: 'ch-title', class: 'subtitle' }, COPY.challengeOf(COPY.months[Number(ym.slice(5)) - 1])),
      h('div', { class: 'challenge__main' },
        h('span', { class: `challenge__badge ${c.done ? 'is-done' : ''}`, 'aria-hidden': 'true' }, c.emoji),
        h('div', { class: 'challenge__info' },
          h('b', null, c.name),
          h('p', { class: 'muted' }, c.done ? COPY.challengeDone : COPY.challengeText[c.type](c.target)),
          h('progress', { max: c.target, value: c.count, 'aria-label': c.name }),
          h('p', { class: 'hint' }, `${COPY.challengeRival(COPY.you, c.count, c.target)} · ${COPY.challengeRival(rivalName(), r.count, r.target)}`))));
  }

  /** Con quién hablo y cómo va el duelo, encima del chat. */
  function drawChatHead() {
    render(chatHead,
      face(profiles[rivalId]?.figure, { size: 'face--sm' }),
      h('p', null, h('b', null, rivalName()), h('small', null, COPY.lead(season.current[myId].points - season.current[rivalId].points))));
  }

  /** Punto en la pestaña del chat si mi rival escribió después de lo último que vi en este dispositivo. */
  function drawUnread() {
    const key = `tym-seen-${duel.id}`;
    const last = feed.lastFrom(rivalId);
    if (last && tabs.current === 'chat' && document.visibilityState === 'visible') localStorage.setItem(key, last.created_at);
    tabs.setDot('chat', !!last && tabs.current !== 'chat' && last.created_at > (localStorage.getItem(key) || ''));
  }

  /** La pestaña de logros solo se dibuja cuando se ve. */
  function drawTrophies() {
    if (tabs.current !== 'logros') return;
    const view = (side, id, name) => ({
      side, name, totals: season.totals[id],
      badges: monthBadges({ ...challengeInput(id), today }),
      achievements: achievements({ userId: id, checkins, kudos, totals: season.totals[id] }),
    });
    trophies.set([view('me', myId, COPY.you), view('rival', rivalId, rivalName())]);
    drawChallenge();
    render(weeksEl, ...weeksCard({
      weeks: season.weeks.slice(-12).reverse().map((w) => ({
        number: w.number,
        label: `${COPY.weekTitle(w.number)}${w.truce ? ' 🤒' : ''}${w.medals > 1 ? ' ×2' : ''}`,
        text: `${w.winner === myId ? '🥇 ' : ''}${w.stats[myId].points} – ${w.stats[rivalId].points}${w.winner === rivalId ? ' 🥇' : ''}`,
      })),
      onResult: () => showResult(false),
      onShare: sharer(season.weeks.at(-1)),
    }));
  }

  function mine() {
    return checkins.filter((c) => c.user_id === myId);
  }

  /** Opciones de pausa para el diálogo de un día. */
  function pauseOptions(day) {
    return PAUSES.map((p) => {
      const r = pauseCheck({ checkins: mine(), startDate: duel.start_date, today, day, kind: p.key });
      const note = !r.ok ? (COPY.pauseReasons[r.reason] || COPY.pauseReasons.bad_kind)
        : p.key === REST ? COPY.pauseRestNote
        : COPY.pauseSickNote(sickLeft(mine(), day.slice(0, 7)));
      return { key: p.key, emoji: p.emoji, label: COPY.pauseOption[p.key], ok: r.ok, note };
    });
  }

  // ---------- Detalle de un día, fotos y felicitaciones ----------
  /** Toca un día mío: si está vacío se marca; si ya tiene algo, se abre el detalle. */
  async function tapDay(day) {
    if (pending || !navigator.onLine) return;
    if (todayIn(tz) !== today) { await refreshAll(); return; }
    const c = findCheckin(myId, day);
    if (!c) { markDay(day); return; }
    const open = day >= firstEditableDay();
    const training = !isPause(c.activity);
    const got = training && kudos.find((k) => k.from_user === rivalId && k.day === day);
    const { label } = dayCell(myId, day);
    const r = await dayDialog({
      title: capital(dayLabel(day)),
      detail: c.rejected_at ? COPY.rejectedLocked : !c.photo_path && capital(label),
      photoPath: c.photo_path,
      photoNote: photoNote(c),
      kudosText: got && COPY.kudosReceived(rivalName(), kudosEmoji(got.kind)),
      can: { uncheck: open && !c.rejected_at, addPhoto: open && training && !c.rejected_at },
    });
    if (!r || !alive) return;
    if (r.do === 'uncheck') markDay(day);
    if (r.do === 'addPhoto') addPhoto(day);
    if (r.do === 'removePhoto') action(() => removePhoto({ duelId: duel.id, day, path: c.photo_path }));
  }

  async function openRivalDay(day) {
    const c = findCheckin(rivalId, day);
    if (!c) return;
    const recent = day >= addDays(today, -6);
    const r = await dayDialog({
      title: `${rivalName()}, ${dayLabel(day)}`,
      detail: (c.rejected_at || !c.photo_path) && capital(dayCell(rivalId, day).label),
      photoPath: c.photo_path,
      photoNote: photoNote(c),
      kudosValue: sentKudos(day)?.kind,
      can: { kudos: recent && !c.rejected_at, reject: canReject(c) },
    });
    if (!r || !alive) return;
    if (r.do === 'kudos') sendKudos(day, r.kind);
    if (r.do === 'reject') rejectDay(day);
  }

  /** Lo que va escrito en el marco de la foto (con foto, sustituye a la línea de la actividad). */
  const photoNote = (c) => ({ text: COPY.photoNote(c.activity, activityInfo(c.activity).label), date: COPY.photoDate(c.day) });

  const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  function tapPhoto() {
    if (findCheckin(myId, today)?.photo_path) tapDay(today);
    else addPhoto(today);
  }

  async function addPhoto(day) {
    const file = await (needsSourceChoice() ? photoSourceDialog() : pickPhoto());
    if (!file || !alive) return;
    toast(COPY.photoSaving, 15000);
    const ok = await action(async () => {
      const blob = await shrinkPhoto(file);
      await savePhoto({ duelId: duel.id, userId: myId, day, blob, oldPath: findCheckin(myId, day)?.photo_path });
    }, { ...COPY.photoErrors, day_closed: COPY.dayClosed });
    if (ok) toast(COPY.photoSaved(rivalName()));
  }

  // ---------- Check-in ----------
  /** Marca o desmarca un día de la semana en curso (hoy incluido), en todos mis duelos a la vez. */
  async function markDay(day) {
    if (pending || !navigator.onLine) return;
    if (todayIn(tz) !== today) { await refreshAll(); return; }
    if (day > today || day < firstEditableDay()) { toast(COPY.dayClosed); return; }

    const existing = findCheckin(myId, day);
    if (existing?.rejected_at) { toast(COPY.rejectedLocked); return; }

    let activity = null;
    const linked = rivals.linked(duel.id, existing?.mark_id);
    if (existing) {
      // El detalle del día ya pidió "Desmarcar"; solo se confirma otra vez si se pierde una foto.
      const photo = existing.photo_path || linked.some((c) => c.photo_path);
      const ok = !photo || await confirmDialog({ text: COPY.confirmUncheck(dayLabel(day)), yes: COPY.confirmYes, no: COPY.confirmNo });
      if (!ok) return;
    } else {
      const comeback = findCheckin(myId, addDays(day, -1))?.activity === SICK;
      activity = await activityDialog({
        dayLabel: dayLabel(day),
        pauses: pauseOptions(day),
        specialPoints: comeback ? POINTS.comeback : POINTS.special,
      });
      if (!activity) return;
    }
    if (!alive || pending) return;

    const has = !!existing;
    const prevWk = season.current[myId];
    const snapshot = checkins;
    checkins = has
      ? checkins.filter((c) => !(c.user_id === myId && c.day === day))
      : [...checkins, { user_id: myId, day, activity, created_at: new Date().toISOString(), rejected_at: null, photo_path: null }];
    pending = true;
    recompute(has ? null : prevWk);   // optimista
    const gained = season.current[myId].points - prevWk.points;

    let failed = null;
    let marked = 0;      // en cuántos duelos quedó
    let photos = [];     // archivos que se quedaron sin día
    try {
      // El servidor valida la fecha y los límites de cada duelo. Las pausas dejan un aviso en
      // el chat, sin push.
      const { data, error } = has
        ? await supabase.rpc('unmark_day', { p_duel: duel.id, p_day: day })
        : await supabase.rpc('mark_day', { p_duel: duel.id, p_day: day, p_activity: activity });
      if (error) failed = error;
      else if (has) photos = data ?? [];
      else marked = data;
    } catch (err) {
      failed = err;
    }
    pending = false;

    if (failed) {
      checkins = snapshot;          // revertir
      recompute(null);
      const net = isNetworkError(failed);
      const reason = String(failed.message || '');
      toast(net ? COPY.networkError
        : isPause(activity) && reason in COPY.pauseReasons ? COPY.pauseError(reason)
        : (day === today ? COPY.dayOver : COPY.dayClosed));
      if (!net) await refreshAll();
    } else {
      drawButton();
      drawHistory();
      photos.forEach(dropFile);
      const total = has ? linked.length + 1 : marked;
      if (total > 1) toast(has ? COPY.unmarkedAll(total) : COPY.markedAll(total));
      rivals.refresh();
      if (!has && !isPause(activity)) {
        // Aviso a mis rivales. La función comprueba el día y no lo repite si desmarco y vuelvo a marcar.
        if (day === today && marked > 0) {
          supabase.functions.invoke('notify-message', { body: { trained: true } }).catch(() => {});
        }
        popPoints(scoreEl.querySelector('.score__col--me .score__num'), gained);
        confetti(season.current[myId].goalMet && !prevWk.goalMet ? 70 : 30);
      }
      if (needsRefresh) { needsRefresh = false; refreshGame(); }
    }
  }

  /** Rechaza una actividad especial del rival. */
  async function rejectDay(day) {
    if (pending || !navigator.onLine) return;
    const c = findCheckin(rivalId, day);
    if (!canReject(c)) { toast(COPY.rejectNotAllowed); return; }
    const name = profiles[rivalId]?.display_name || COPY.rival;
    const ok = await confirmDialog({
      text: COPY.confirmReject(name, activityInfo(c.activity).label, dayLabel(day)),
      yes: COPY.rejectYes, no: COPY.confirmNo,
    });
    if (!ok || !alive || pending) return;

    pending = true;
    drawButton();
    let failed = null;
    try {
      const { error } = await supabase.rpc('reject_checkin', { p_duel: duel.id, p_user: rivalId, p_day: day });
      if (error) failed = error;
    } catch (err) {
      failed = err;
    }
    pending = false;

    if (failed) {
      const msg = String(failed.message || '');
      toast(isNetworkError(failed) ? COPY.networkError
        : msg.includes('reject_window_over') ? COPY.rejectOver : COPY.rejectNotAllowed);
    } else {
      toast(COPY.rejectDone);
    }
    await refreshAll();
  }

  // ---------- Feed ----------
  const feed = createFeed({
    duelId: duel.id,
    myId,
    head: chatHead,
    // Texto libre: solo si el servidor lo permite en este duelo (los creados con código).
    allowText: duel.free_text === true,
    names: { get rival() { return profiles[rivalId]?.display_name || COPY.rival; } },
  });

  // ---------- Carga inicial ----------
  try {
    const [p, g, m] = await Promise.all([fetchProfiles(), fetchGame(), loadMessages(duel.id)]);
    profiles = p; setGame(g);
    feed.setMessages(m);
  } catch (err) {
    feed.destroy();
    if (!alive) return;
    onLost?.(err);
    return;
  }
  if (!alive) { feed.destroy(); return; }
  const askFigure = profiles[myId] && profiles[myId].figure == null;

  const duelPanel = h('div', { class: 'panel' },
    topbar(accountCtx),
    rivals.el,
    weekEl,
    pactEl,
    goalEl,
    scoreEl,
    barsEl,
    alertsEl,
    h('div', { class: 'checkin-wrap' }, h('div', { class: 'checkin-row' }, mainBtn, photoBtn), offlineEl),
    cheerEl,
    historyEl,
    createPushControl(),
  );
  const chatPanel = h('div', { class: 'panel panel--chat' }, feed.el);
  const trophyPanel = h('div', { class: 'panel' },
    h('h1', { class: 'week__title' }, COPY.tabs.logros), trophies.tabs, trophies.league, challengeEl, weeksEl, trophies.more);
  const tabs = createTabs({
    label: COPY.tabs.label,
    tabs: [
      { key: 'duelo', text: COPY.tabs.duelo, icon: ICONS.duel, panel: duelPanel },
      { key: 'chat', text: COPY.tabs.chat, icon: ICONS.chat, panel: chatPanel, dotLabel: COPY.tabs.unread },
      { key: 'logros', text: COPY.tabs.logros, icon: ICONS.trophy, panel: trophyPanel },
    ],
    onShow: (key) => {
      if (key === 'duelo') rivals.restoreScroll();
      if (key === 'logros') drawTrophies();
      drawUnread();
    },
  });
  render(root, h('div', { class: 'duel' }, tabs.el, duelPanel, chatPanel, trophyPanel));
  rivals.restoreScroll();
  recompute(null);
  drawUnread();

  // Jugadores que ya tenían perfil antes de los personajes: se les pide elegir una vez.
  if (askFigure && 'figure' in profiles[myId] && !localStorage.getItem('tym-figure-asked')) {
    localStorage.setItem('tym-figure-asked', '1');
    pickFigure();
  } else {
    showResult(true);
  }

  // ---------- Realtime ----------
  let debounce;
  const scheduleRefresh = () => { clearTimeout(debounce); debounce = setTimeout(refreshGame, 250); };

  const channel = supabase
    .channel(`duel-${duel.id}`)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'checkins', filter: `duel_id=eq.${duel.id}` },
      scheduleRefresh)
    // UPDATE: un check-in rechazado por el rival.
    .on('postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'checkins', filter: `duel_id=eq.${duel.id}` },
      scheduleRefresh)
    // Los DELETE no admiten filtro en Supabase Realtime: se filtra aquí por duel_id.
    .on('postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'checkins' },
      (payload) => { if (!payload.old?.duel_id || payload.old.duel_id === duel.id) scheduleRefresh(); })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'duels' },
      (payload) => { if (alive && !accountCtx.busy && payload.old?.id === duel.id) onEnded(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'kudos', filter: `duel_id=eq.${duel.id}` }, scheduleRefresh)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'kudos', filter: `duel_id=eq.${duel.id}` }, scheduleRefresh)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'week_pacts', filter: `duel_id=eq.${duel.id}` }, scheduleRefresh)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'week_pacts', filter: `duel_id=eq.${duel.id}` }, scheduleRefresh)
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'week_pacts' },
      (payload) => { if (!payload.old?.duel_id || payload.old.duel_id === duel.id) scheduleRefresh(); })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'weekly_goals', filter: `duel_id=eq.${duel.id}` }, scheduleRefresh)
    .on('postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `duel_id=eq.${duel.id}` },
      (payload) => { feed.addMessage(payload.new); drawUnread(); })
    .subscribe();

  // ---------- Cambio de día, visibilidad y conexión ----------
  const timer = setInterval(() => {
    if (todayIn(tz) !== today) refreshAll();
    feed.tick();
  }, 60000);
  const onVis = () => { if (document.visibilityState === 'visible') refreshAll(); };
  const onNet = () => { drawButton(); feed.setEnabled(navigator.onLine); if (navigator.onLine) refreshAll(); };
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);
  feed.setEnabled(navigator.onLine);

  cleanup = () => {
    alive = false;
    clearInterval(timer);
    clearTimeout(debounce);
    feed.destroy();
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('online', onNet);
    window.removeEventListener('offline', onNet);
    supabase.removeChannel(channel);
  };
}
