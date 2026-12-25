/**
 * 当日受付（管理者画面）
 *
 * - 名前（苗字）・所属・くじ番号で検索し、選手ごとに
 *   参加確認 / 支払確認 / 午後から参加 / トーナメント棄権 / 打ち納め参加 のチェックと、くじ番号の記入をする
 * - 複数のPCで同時に受付しても衝突しないように:
 *   ・変更は「その選手のそのセル1つ」だけを書き込む（行全体は書かない）
 *   ・書き込みはロックの中で行い、画面で見ていた値と今のシートの値が違えば（他のPCが先に変えた）書かずに最新を返す
 *   ・行は番号だけでなく名前でも確かめる（シートを並べ替えても別の人を書き換えない）
 */

const RECEPTION_FIELDS = {
  attend: { label: '参加確認', type: 'check' },
  paid: { label: '支払確認', type: 'check' },
  afternoon: { label: '午後から参加', type: 'check' },
  withdrawn: { label: 'トーナメント棄権', type: 'check' },
  closing: { label: '打ち納め参加', type: 'check' },
  num: { label: 'くじ番号', type: 'num' },
};

/** 小学生・中学生・高校生か（料金の区分。学年が空欄・大人・大学生などは大人料金） */
function isChildFee_(grade) {
  const g = String(grade == null ? '' : grade).replace(/\s/g, '');
  return /小学|中学|高校|^[小中高][1-6１-６]?年?生?$/.test(g);
}

/** 料金表（設定シートの値） */
function receptionFees_(s) {
  const n = function (v, d) { const x = Number(v); return isFinite(x) && x >= 0 ? x : d; };
  return {
    adult: n(s.feeAdult, 1000), child: n(s.feeChild, 500),
    closingAdult: n(s.feeClosingAdult, 500), closingChild: n(s.feeClosingChild, 100),
    exempt: String(s.feeExemptTeams == null ? '' : s.feeExemptTeams).split(/[,、，\n]/).map(function (x) { return x.trim(); }).filter(String),
  };
}

/** 受付用に1人分の値を読む（行の値から） */
function receptionRow_(r, c, row) {
  const v = function (k) { return c[k] >= 0 ? r[c[k]] : ''; };
  const num = toNum_(v('num'));
  const raw = v('num');
  return {
    row: row,
    name: String(v('name') == null ? '' : v('name')).trim(),
    kana: c.kana >= 0 ? String(v('kana') == null ? '' : v('kana')).trim() : '',
    team: teamLabel_(v('team'), v('grade')),
    teamRaw: String(v('team') == null ? '' : v('team')).trim(),
    grade: gradeLabel_(v('grade')),
    attend: truthy_(v('attend')),
    paid: truthy_(v('paid')),
    afternoon: c.afternoon >= 0 ? truthy_(v('afternoon')) : false,
    withdrawn: c.withdrawn >= 0 ? truthy_(v('withdrawn')) : false,
    closing: c.closing >= 0 ? truthy_(v('closing')) : false,
    seed: c.seed >= 0 ? truthy_(v('seed')) : false,
    num: num,
    numText: num != null ? String(num) : String(raw == null ? '' : raw).trim(), // 数字以外が書かれている場合も見せる
    league: String(v('league') == null ? '' : v('league')).trim(),
    child: isChildFee_(gradeLabel_(v('grade'))),
  };
}

function receptionList_() {
  const sh = sheet_(SHEET.PLAYERS);
  const c = playerColumns_(sh);
  const values = sh.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const p = receptionRow_(values[i], c, i + 1);
    if (p.name) out.push(p);
  }
  return out;
}

function adminReceptionList(tid, pw) {
  useTournament_(tid);
  const settings = checkAdmin_(pw);
  ensureKanaColumn_();
  ensureAfternoonColumn_();
  ensureClosingColumn_();
  ensureWithdrawColumn_();
  return JSON.stringify({ players: receptionList_(), fees: receptionFees_(settings), at: Utilities.formatDate(new Date(), 'Asia/Tokyo', 'HH:mm:ss') });
}

/**
 * 1人の1項目を変更する。
 * q = { row, name, field, value, expected, force }
 *   expected: 画面で見ていた値（チェックは true/false、番号は文字列）。今の値と違えば conflict を返す
 */
function adminReceptionSet(tid, pw, q) {
  useTournament_(tid);
  checkAdmin_(pw);
  q = q || {};
  const f = RECEPTION_FIELDS[q.field];
  if (!f) throw new Error('項目が正しくありません。');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('ただいま混み合っています。少し待ってからもう一度操作してください。');
  try {
    if (q.field === 'afternoon') ensureAfternoonColumn_();
    if (q.field === 'closing') ensureClosingColumn_();
    if (q.field === 'withdrawn') ensureWithdrawColumn_();
    const sh = sheet_(SHEET.PLAYERS);
    const c = playerColumns_(sh);
    const values = sh.getDataRange().getValues();
    const name = String(q.name || '').trim();

    // 行を名前で確かめる（並べ替え・行の追加で位置が変わっていたら名前で探し直す）
    let row = Number(q.row) || 0;
    const nameAt = function (r) { return r >= 2 && r <= values.length ? String(values[r - 1][c.name] == null ? '' : values[r - 1][c.name]).trim() : ''; };
    if (!name || nameAt(row) !== name) {
      const hits = [];
      for (let i = 1; i < values.length; i++) if (nameAt(i + 1) === name) hits.push(i + 1);
      if (hits.length !== 1) {
        return JSON.stringify({ moved: true, message: hits.length ? '同じ名前の選手が複数います。一覧を読み込み直してください。' : '「' + name + '」さんが見つかりません。シートが変更された可能性があります。一覧を読み込み直します。', players: receptionList_() });
      }
      row = hits[0];
    }
    const cur = receptionRow_(values[row - 1], c, row);

    // 他のPCが先に変更していないか
    const now = f.type === 'check' ? !!cur[q.field] : cur.numText;
    const exp = f.type === 'check' ? !!q.expected : String(q.expected == null ? '' : q.expected).trim();
    if (now !== exp && !q.force) return JSON.stringify({ conflict: true, player: cur });

    let write, after;
    if (f.type === 'check') {
      write = !!q.value;
      after = write;
    } else {
      const s = String(q.value == null ? '' : q.value).trim();
      if (s === '') { write = ''; after = ''; }
      else {
        const n = toNum_(s);
        if (n == null) throw new Error('くじ番号は1以上の数字で入力してください。');
        // 番号の重複は不可
        for (let i = 1; i < values.length; i++) {
          if (i + 1 === row) continue;
          const o = receptionRow_(values[i], c, i + 1);
          if (o.name && o.num === n) throw new Error('くじ番号 ' + n + ' は「' + o.name + '」さんが使っています。別の番号にしてください。');
        }
        write = n; after = String(n);
      }
      // リーグに入った後の番号変更は確認してから
      if (cur.league && after !== cur.numText && !q.confirmLeague) {
        return JSON.stringify({ needConfirm: true, player: cur, message: '「' + cur.name + '」さんは既にリーグ' + cur.league + 'に入っています。くじ番号を変えるとリーグ戦の表示と合わなくなります。本当に変更しますか？' });
      }
    }
    if (c[q.field] < 0) throw new Error('「参加者」シートに「' + f.label + '」の列がありません。');
    const before = f.type === 'check' ? (cur[q.field] ? 'チェックあり' : 'チェックなし') : (cur.numText || '（空欄）');
    sh.getRange(row, c[q.field] + 1).setValue(write);
    writeLog_([{
      kind: '受付', id: '行' + row, label: cur.name, action: f.label + 'を変更',
      before: before, after: f.type === 'check' ? (after ? 'チェックあり' : 'チェックなし') : (after || '（空欄）'),
    }], metaFrom_(arguments));
    clearCache_();
    SpreadsheetApp.flush();
    cur[q.field] = f.type === 'check' ? after : (after === '' ? null : Number(after));
    if (q.field === 'num') cur.numText = after;
    return JSON.stringify({ ok: true, player: cur });
  } finally {
    lock.releaseLock();
  }
}

/**
 * 1人分の変更（チェック・くじ番号）をまとめて保存する。
 * q = { row, name, changes: { field: { value, expected } }, confirmLeague }
 * 1つでも他のPCが先に変えた項目があれば、何も書き込まずに最新を返す（conflict）。
 */
function adminReceptionSave(tid, pw, q) {
  useTournament_(tid);
  checkAdmin_(pw);
  q = q || {};
  const changes = q.changes || {};
  const fields = Object.keys(changes).filter(function (k) { return RECEPTION_FIELDS[k]; });
  if (!fields.length) throw new Error('変更がありません。');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('ただいま混み合っています。少し待ってからもう一度「保存」を押してください。');
  try {
    if (fields.indexOf('afternoon') >= 0) ensureAfternoonColumn_();
    if (fields.indexOf('closing') >= 0) ensureClosingColumn_();
    if (fields.indexOf('withdrawn') >= 0) ensureWithdrawColumn_();
    const sh = sheet_(SHEET.PLAYERS);
    const c = playerColumns_(sh);
    const values = sh.getDataRange().getValues();
    const name = String(q.name || '').trim();

    // 行を名前で確かめる（並べ替え・行の追加で位置が変わっていたら名前で探し直す）
    let row = Number(q.row) || 0;
    const nameAt = function (r) { return r >= 2 && r <= values.length ? String(values[r - 1][c.name] == null ? '' : values[r - 1][c.name]).trim() : ''; };
    if (!name || nameAt(row) !== name) {
      const hits = [];
      for (let i = 1; i < values.length; i++) if (nameAt(i + 1) === name) hits.push(i + 1);
      if (hits.length !== 1) {
        return JSON.stringify({ moved: true, message: hits.length ? '同じ名前の選手が複数います。一覧を読み込み直しました。もう一度操作してください。' : '「' + name + '」さんが見つかりません。シートが変更された可能性があります。一覧を読み込み直しました。', players: receptionList_() });
      }
      row = hits[0];
    }
    const cur = receptionRow_(values[row - 1], c, row);

    // 他のPCが先に変更していないか（1項目でも違えば保存しない）
    const conflicts = fields.filter(function (k) {
      const f = RECEPTION_FIELDS[k];
      const now = f.type === 'check' ? !!cur[k] : cur.numText;
      const exp = f.type === 'check' ? !!changes[k].expected : String(changes[k].expected == null ? '' : changes[k].expected).trim();
      return now !== exp;
    });
    if (conflicts.length) {
      return JSON.stringify({ conflict: true, fields: conflicts.map(function (k) { return RECEPTION_FIELDS[k].label; }), player: cur });
    }

    // 書き込む値を決める（くじ番号の検査）
    const writes = [], logs = [];
    fields.forEach(function (k) {
      const f = RECEPTION_FIELDS[k];
      if (c[k] < 0) throw new Error('「参加者」シートに「' + f.label + '」の列がありません。');
      if (f.type === 'check') {
        const v = !!changes[k].value;
        if (v === !!cur[k]) return;
        writes.push([c[k] + 1, v]);
        logs.push(f.label + ': ' + (cur[k] ? '✓' : '－') + '→' + (v ? '✓' : '－'));
        cur[k] = v;
      } else {
        const s = String(changes[k].value == null ? '' : changes[k].value).trim();
        let n = null;
        if (s !== '') {
          n = toNum_(s);
          if (n == null) throw new Error('くじ番号は1以上の数字で入力してください。');
          for (let i = 1; i < values.length; i++) {
            if (i + 1 === row) continue;
            const o = receptionRow_(values[i], c, i + 1);
            if (o.name && o.num === n) throw new Error('くじ番号 ' + n + ' は「' + o.name + '」さんが使っています。別の番号にしてください。');
          }
        }
        const after = n == null ? '' : String(n);
        if (after === cur.numText) return;
        if (cur.league && !q.confirmLeague) throw new Error('「' + cur.name + '」さんは既にリーグ' + cur.league + 'に入っています。くじ番号を変更する場合は確認画面で変更を選んでください。');
        writes.push([c[k] + 1, n == null ? '' : n]);
        logs.push('くじ番号: ' + (cur.numText || '空欄') + '→' + (after || '空欄'));
        cur.num = n; cur.numText = after;
      }
    });
    if (!writes.length) return JSON.stringify({ ok: true, player: cur, nothing: true });

    writes.forEach(function (w) { sh.getRange(row, w[0]).setValue(w[1]); });
    writeLog_([{ kind: '受付', id: '行' + row, label: cur.name, action: '受付の変更を保存', after: logs.join(' / ') }], metaFrom_(arguments));
    clearCache_();
    SpreadsheetApp.flush();
    return JSON.stringify({ ok: true, player: cur });
  } finally {
    lock.releaseLock();
  }
}
