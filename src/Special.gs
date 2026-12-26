/**
 * 女性No.1決定戦・中高生No.1決定戦
 *
 * - 管理者画面でボタンを押すと、対象の選手（女性 / 中高生）を次の順でランク付けして TOP10 を表示する
 *   1) 上位トーナメントで最後まで勝ち残った選手（進んだ回戦が先の人ほど上。同じ回戦なら勝ち残り中の人が上）
 *   2) 下位トーナメントで最後まで勝ち残った選手（同上）
 *   3) 1・2 で同じ場合: リーグ戦の勝利数 → 獲得ゲーム（セット）数 → リーグ戦の総得失点（得点−失点）→ 獲得得点
 * - 管理者が2名にチェックして「この2名で試合を作成」すると、「No.1決定戦」シートに試合が1つできる
 * - 試合は選手用画面のトーナメントのページに表示され、トーナメントと同じ手順で結果を入力する（台は割り当てない）
 */

const SKIND = {
  female: { id: 'W', label: '女性No.1決定戦', short: '女性' },
  youth: { id: 'Y', label: '中高生No.1決定戦', short: '中高生' },
};

const SHEET_SPECIAL = 'No.1決定戦';

const SCOL = {
  ID: 0, KIND: 1, P1: 2, N1: 3, P2: 4, N2: 5,
  STATUS: 6, BEST_OF: 7, C1: 8, C2: 9, WINNER: 10,
  SET0: 11, // 11..17
  UPDATED: 18, VER: 19,
};
const SPECIAL_HEADERS = [
  '試合ID', '種別', '選手1番号', '選手1名前', '選手2番号', '選手2名前',
  '状態', 'セット数', '選手1獲得セット', '選手2獲得セット', '勝者番号',
  '第1セット', '第2セット', '第3セット', '第4セット', '第5セット', '第6セット', '第7セット',
  '更新日時', '版',
];

function skindOf_(kind) {
  const k = SKIND[kind];
  if (!k) throw new Error('種類が正しくありません。');
  return k;
}

/** 中学生・高校生か（「学年」の列の値で判断: 中学生 / 高校生 / 中2 / 高1 など） */
function isYouth_(grade) {
  const g = String(grade == null ? '' : grade).replace(/\s/g, '');
  return /中学|高校|^中[1-3１-３]?年?生?$|^高[1-3１-３]?年?生?$/.test(g);
}

/* ------------------------------------------------------------------ */
/* シート                                                              */
/* ------------------------------------------------------------------ */

function specialSheet_(create) {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEET_SPECIAL);
  if (!sh && create) {
    sh = ss.insertSheet(SHEET_SPECIAL);
    sh.getRange(1, 1, 1, SPECIAL_HEADERS.length).setValues([SPECIAL_HEADERS]).setFontWeight('bold').setBackground('#fdf0d5');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readSMatches_() {
  const sh = specialSheet_(false);
  if (!sh) return [];
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, SPECIAL_HEADERS.length).getValues()
    .map(function (r, i) { const m = sRowToMatch_(r); m.row = i + 2; return m; })
    .filter(function (m) { return m.id; });
}

function sRowToMatch_(r) {
  const sets = [];
  for (let k = 0; k < MAX_SETS; k++) {
    const s = parseSetCell_(r[SCOL.SET0 + k]);
    if (!s) break;
    sets.push(s);
  }
  const st = String(r[SCOL.STATUS] || '');
  const updated = r[SCOL.UPDATED];
  const id = String(r[SCOL.ID] || '').trim();
  let kind = '';
  Object.keys(SKIND).forEach(function (k) { if (SKIND[k].id === id) kind = k; });
  return {
    id: id, kind: kind, label: kind ? SKIND[kind].label : String(r[SCOL.KIND] || ''),
    p1: toNum_(r[SCOL.P1]), n1: String(r[SCOL.N1] || ''),
    p2: toNum_(r[SCOL.P2]), n2: String(r[SCOL.N2] || ''),
    status: [TSTATUS.NONE, TSTATUS.PROGRESS, TSTATUS.DONE].indexOf(st) >= 0 ? st : TSTATUS.NONE,
    bestOf: toNum_(r[SCOL.BEST_OF]) || 3,
    c1: Number(r[SCOL.C1]) || 0,
    c2: Number(r[SCOL.C2]) || 0,
    winner: toNum_(r[SCOL.WINNER]),
    sets: sets,
    updated: updated instanceof Date ? Utilities.formatDate(updated, 'Asia/Tokyo', 'M/d HH:mm') : String(updated || ''),
    ver: Number(r[SCOL.VER]) || 0,
  };
}

function sMatchToRow_(m) {
  const row = new Array(SPECIAL_HEADERS.length).fill('');
  row[SCOL.ID] = m.id; row[SCOL.KIND] = SKIND[m.kind].label;
  row[SCOL.P1] = m.p1 || ''; row[SCOL.N1] = m.n1 || '';
  row[SCOL.P2] = m.p2 || ''; row[SCOL.N2] = m.n2 || '';
  row[SCOL.STATUS] = m.status; row[SCOL.BEST_OF] = m.bestOf;
  const hasScore = m.status === TSTATUS.PROGRESS || m.status === TSTATUS.DONE;
  row[SCOL.C1] = hasScore ? m.c1 : '';
  row[SCOL.C2] = hasScore ? m.c2 : '';
  row[SCOL.WINNER] = m.winner || '';
  for (let k = 0; k < MAX_SETS; k++) row[SCOL.SET0 + k] = m.sets && m.sets[k] ? formatSetCell_(m.sets[k]) : '';
  row[SCOL.UPDATED] = m.updatedAt || m.updated || '';
  row[SCOL.VER] = m.ver || 0;
  return row;
}

/** 1試合を書き込む（同じIDの行があれば上書き、無ければ追加）。ロックは呼び出し側 */
function writeSMatch_(m) {
  const sh = specialSheet_(true);
  const cur = readSMatches_().filter(function (x) { return x.id === m.id; })[0];
  const row = sMatchToRow_(m);
  const r = cur ? cur.row : Math.max(sh.getLastRow(), 1) + 1;
  sh.getRange(r, SCOL.SET0 + 1, 1, MAX_SETS).setNumberFormat('@');
  sh.getRange(r, 1, 1, SPECIAL_HEADERS.length).setValues([row]);
}

function deleteSMatch_(id) {
  const sh = specialSheet_(false);
  if (!sh) return;
  const cur = readSMatches_().filter(function (x) { return x.id === id; })[0];
  if (cur) sh.deleteRow(cur.row);
}

/** 公開用（boot）の形にする */
function specialsForBoot_(sms, byNum) {
  return sms.filter(function (m) { return m.kind; }).map(function (m) {
    const a = byNum[m.p1], b = byNum[m.p2];
    return {
      id: m.id, kind: m.kind, label: m.label,
      p1: m.p1, n1: a ? a.name : m.n1, team1: a ? a.team || '' : '',
      p2: m.p2, n2: b ? b.name : m.n2, team2: b ? b.team || '' : '',
      status: m.status, bestOf: m.bestOf, c1: m.c1, c2: m.c2, winner: m.winner, sets: m.sets, updated: m.updated, ver: m.ver,
    };
  });
}

/* ------------------------------------------------------------------ */
/* ランキング                                                          */
/* ------------------------------------------------------------------ */

/**
 * トーナメントでの成績。戻り値: { tier: 2(上位)/1(下位)/0(なし), reached, alive, champion, text }
 * reached = 進んだ回戦（優勝なら R+1）。3位決定戦は数えない。
 */
function tourProgress_(ms, num, withdrawn) {
  const own = ms.filter(function (m) { return (m.p1 === num || m.p2 === num) && !isThird_(ms, m); });
  if (!own.length) return { tier: 0, reached: 0, alive: false, champion: false, text: '' };
  const type = own[0].type;
  const R = roundsOf_(ms, type);
  let reached = 0, lost = false, lostRound = 0;
  own.forEach(function (m) {
    if (m.round > reached) reached = m.round;
    if (m.status === TSTATUS.DONE && m.winner && m.winner !== num) { lost = true; lostRound = m.round; }
  });
  const fin = own.filter(function (m) { return m.round === R && m.pos === 0; })[0];
  const champion = !!(fin && fin.status === TSTATUS.DONE && fin.winner === num);
  if (champion) reached = R + 1;
  const alive = !lost && !champion && !withdrawn;
  const tname = type + 'T ';
  let text;
  if (champion) text = tname + '優勝';
  else if (lost) text = tname + (lostRound === R ? '準優勝' : roundName_(R, lostRound, 0) + 'で敗退');
  else if (withdrawn) text = tname + roundName_(R, reached, 0) + '（棄権）';
  else text = tname + roundName_(R, reached, 0) + '・勝ち残り中';
  return { tier: type === TTYPE.UPPER ? 2 : 1, reached: reached, alive: alive, champion: champion, text: text };
}

/** 女性 / 中高生の TOP（上位 limit 名）を返す */
function rankSpecial_(kind, limit) {
  skindOf_(kind);
  const players = readPlayers_();
  const snap = buildSnapshot_({ players: players });
  const stat = {};
  snap.leagueList.forEach(function (no) {
    snap.leagues[no].standings.forEach(function (s) { stat[s.num] = { league: no, wins: s.wins, played: s.played, setsWon: s.setsWon, ptsWon: s.ptsWon, ptsLost: s.ptsLost }; });
  });
  const ms = readTMatches_();
  const targets = players.filter(function (p) {
    if (!isEntrant_(p) || p.num == null) return false;
    return kind === 'female' ? p.female : isYouth_(p.grade);
  });
  const seen = {};
  const list = targets.filter(function (p) { if (seen[p.num]) return false; seen[p.num] = true; return true; }).map(function (p) {
    const s = stat[p.num] || { league: null, wins: 0, played: 0, setsWon: 0, ptsWon: 0, ptsLost: 0 };
    const t = tourProgress_(ms, p.num, p.withdrawn);
    return {
      num: p.num, name: p.name, team: p.team, withdrawn: !!p.withdrawn,
      tier: t.tier, reached: t.reached, alive: t.alive, champion: t.champion, tourText: t.text,
      league: s.league, wins: s.wins, played: s.played, setsWon: s.setsWon, ptsDiff: s.ptsWon - s.ptsLost, ptsWon: s.ptsWon,
    };
  });
  const cmpLeague = function (x, y) {
    return (y.wins - x.wins) || (y.setsWon - x.setsWon) || (y.ptsDiff - x.ptsDiff) || (y.ptsWon - x.ptsWon);
  };
  const cmp = function (x, y) {
    return (y.tier - x.tier) || (y.reached - x.reached) || ((y.alive ? 1 : 0) - (x.alive ? 1 : 0)) || cmpLeague(x, y);
  };
  list.sort(function (x, y) { return cmp(x, y) || (x.num - y.num); });
  // 順位（完全に同じなら同順位）
  list.forEach(function (e, i) { e.rank = i > 0 && cmp(list[i - 1], e) === 0 ? list[i - 1].rank : i + 1; });
  return { total: list.length, list: list.slice(0, limit || 10) };
}

/* ------------------------------------------------------------------ */
/* 管理者 API                                                          */
/* ------------------------------------------------------------------ */

/** ランキング TOP10 と、作成済みの試合 */
function adminSpecialRanking(tid, pw, kind) {
  useTournament_(tid);
  checkAdmin_(pw);
  const k = skindOf_(kind);
  const r = rankSpecial_(kind, 10);
  const m = readSMatches_().filter(function (x) { return x.id === k.id; })[0] || null;
  return JSON.stringify({ kind: kind, label: k.label, total: r.total, list: r.list, match: m, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'HH:mm:ss') });
}

/** チェックした2名で No.1決定戦の試合を作る（作り直しも可） */
function adminCreateSpecialMatch(tid, pw, kind, nums, bestOf, force) {
  useTournament_(tid);
  checkAdmin_(pw);
  const k = skindOf_(kind);
  nums = (nums || []).map(Number).filter(function (n) { return n > 0; });
  if (nums.length !== 2 || nums[0] === nums[1]) throw new Error('選手を2名選んでください。');
  bestOf = Number(bestOf) || 3;
  if ([1, 3, 5, 7].indexOf(bestOf) < 0) throw new Error('セット数は 1 / 3 / 5 / 7 のいずれかにしてください。');
  const byNum = {};
  readPlayers_().forEach(function (p) { if (p.num != null && !byNum[p.num]) byNum[p.num] = p; });
  nums.forEach(function (n) { if (!byNum[n]) throw new Error('くじ番号 ' + n + ' の選手が見つかりません。'); });

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('他の処理が実行中です。少し待ってから再度実行してください。');
  try {
    const cur = readSMatches_().filter(function (x) { return x.id === k.id; })[0];
    if (cur && (cur.status === TSTATUS.PROGRESS || cur.status === TSTATUS.DONE) && !force) {
      return JSON.stringify({ needConfirm: true, current: cur });
    }
    const m = {
      id: k.id, kind: kind, p1: nums[0], n1: byNum[nums[0]].name, p2: nums[1], n2: byNum[nums[1]].name,
      status: TSTATUS.NONE, bestOf: bestOf, c1: 0, c2: 0, winner: null, sets: [], updatedAt: new Date(), ver: (cur ? cur.ver : 0) + 1,
    };
    writeSMatch_(m);
    writeLog_([{ kind: '管理', id: m.id, label: k.label, action: cur ? '試合を作り直し' : '試合を作成', before: cur ? cur.n1 + ' vs ' + cur.n2 : '', after: m.n1 + ' vs ' + m.n2 + '（' + bestOf + 'セット）' }], metaFrom_(arguments));
    clearCache_();
  } finally {
    lock.releaseLock();
  }
  return adminSpecialRanking(tid, pw, kind);
}

/** No.1決定戦の試合を削除する */
function adminDeleteSpecialMatch(tid, pw, kind) {
  useTournament_(tid);
  checkAdmin_(pw);
  const k = skindOf_(kind);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) throw new Error('他の処理が実行中です。少し待ってから再度実行してください。');
  try {
    const cur = readSMatches_().filter(function (x) { return x.id === k.id; })[0];
    if (cur) {
      deleteSMatch_(k.id);
      writeLog_([{ kind: '管理', id: k.id, label: k.label, action: '試合を削除', before: cur.n1 + ' vs ' + cur.n2 + '（' + cur.status + '）' }], metaFrom_(arguments));
    }
    clearCache_();
  } finally {
    lock.releaseLock();
  }
  return adminSpecialRanking(tid, pw, kind);
}

/* ------------------------------------------------------------------ */
/* 結果の保存（選手用）                                                 */
/* ------------------------------------------------------------------ */

function apiSaveSMatch(tid, p) {
  useTournament_(tid);
  p = p || {};
  const settings = checkEntryCode_(p.code);
  if (settings.lockTour) throw new Error('トーナメントの結果は締め切られました（編集不可）。修正が必要な場合は大会スタッフに連絡してください。');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw new Error('ただいま混み合っています。少し待ってからもう一度「保存」を押してください。');
  try {
    const m = readSMatches_().filter(function (x) { return x.id === String(p.matchId); })[0];
    if (!m || !m.kind) throw new Error('試合が見つかりません。試合が作り直された可能性があります。画面を更新してください。');
    if (!p.force && Number(p.ver) !== m.ver) return JSON.stringify({ conflict: true, current: m });

    const before = { status: m.status, c1: m.c1, c2: m.c2, sets: m.sets.slice(), bestOf: m.bestOf };
    if (p.bestOf !== undefined && p.bestOf !== null && Number(p.bestOf) !== m.bestOf) {
      const nb = Number(p.bestOf);
      if ([1, 3, 5, 7].indexOf(nb) < 0) throw new Error('セット数は 1 / 3 / 5 / 7 のいずれかにしてください。');
      m.bestOf = nb;
    }
    const d = decideResult_(p, m.bestOf);
    m.status = TSTATUS.NONE; m.winner = null; m.sets = []; m.c1 = 0; m.c2 = 0;
    if (d.status !== 'none') {
      m.sets = d.sets; m.c1 = d.a; m.c2 = d.b;
      m.status = d.status === 'done' ? TSTATUS.DONE : TSTATUS.PROGRESS;
      m.winner = d.winner === 1 ? m.p1 : d.winner === 2 ? m.p2 : null;
    }
    m.ver = m.ver + 1;
    m.updatedAt = new Date();
    let act = actionName_(before.status, m.status, p.force);
    if (before.bestOf !== m.bestOf) act = 'セット数を変更（' + before.bestOf + '→' + m.bestOf + 'セット）' + (act === '変更なし' ? '' : '・' + act);
    writeLog_([{
      kind: 'No.1決定戦', id: m.id, label: m.label + ' ' + m.n1 + ' vs ' + m.n2, action: act,
      before: matchSummary_(before.status, before.c1, before.c2, before.sets),
      after: matchSummary_(m.status, m.c1, m.c2, m.sets),
    }], p.meta);
    writeSMatch_(m);

    const snap = buildSnapshot_({ settings: settings });
    putSnapshotCache_(snap);
    SpreadsheetApp.flush();
    return JSON.stringify({ ok: true, specials: snap.boot.specials });
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* リーグ戦の全体順位（管理者画面）                                       */
/* ------------------------------------------------------------------ */

/**
 * 全リーグの選手を、リーグ戦の成績で1つの順位にする。
 * 順位: 勝率 → 獲得ゲーム（セット）数 → 総得失点（得点−失点）→ 獲得得点
 * （リーグの人数が違っても公平になるよう、勝利数ではなく勝率で比べる。試合をしていない選手は勝率0）
 */
function leagueOverall_() {
  const players = readPlayers_();
  const snap = buildSnapshot_({ players: players });
  const list = [];
  snap.leagueList.forEach(function (no) {
    const L = snap.leagues[no];
    L.standings.forEach(function (s) {
      list.push({
        num: s.num, name: s.name, team: s.team, league: no, leagueRank: s.rank,
        played: s.played, total: L.players.length - 1, wins: s.wins, losses: s.losses,
        setsWon: s.setsWon, setsLost: s.setsLost, ptsWon: s.ptsWon, ptsLost: s.ptsLost, ptsDiff: s.ptsWon - s.ptsLost,
        rate: s.played ? s.wins / s.played : 0,
      });
    });
  });
  const cmp = function (x, y) {
    return (y.rate - x.rate) || (y.setsWon - x.setsWon) || (y.ptsDiff - x.ptsDiff) || (y.ptsWon - x.ptsWon);
  };
  list.sort(function (x, y) { return cmp(x, y) || (x.num - y.num); });
  list.forEach(function (e, i) { e.rank = i > 0 && cmp(list[i - 1], e) === 0 ? list[i - 1].rank : i + 1; });
  let done = 0, all = 0;
  snap.leagueList.forEach(function (no) { done += snap.leagues[no].done || 0; all += snap.leagues[no].total || 0; });
  return { list: list, done: done, all: all };
}

function adminLeagueOverall(tid, pw) {
  useTournament_(tid);
  checkAdmin_(pw);
  const r = leagueOverall_();
  return JSON.stringify({ list: r.list, done: r.done, all: r.all, at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'HH:mm:ss') });
}
