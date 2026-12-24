/**
 * スプレッドシートの読み書き
 */

const SETTING_DEFS = [
  { key: 'title', label: '大会名', def: '卓球大会', type: 'string', desc: 'Webページのタイトルに表示されます' },
  { key: 'status', label: '開催ステータス', def: '開催中', type: 'string', desc: '開催前（参加者リストとルールのみ公開）/ 開催中（試合の入力・閲覧）/ 終了（閲覧のみ）' },
  { key: 'venue', label: '場所', def: '', type: 'string', desc: '会場名（大会トップに表示）' },
  { key: 'address', label: '住所', def: '', type: 'string', desc: '会場の住所（Googleマップのリンクになります）' },
  { key: 'startTime', label: '開始時間', def: '', type: 'string', desc: '例: 9:00受付 / 9:30開始' },
  { key: 'contact', label: '当日の連絡先', def: '', type: 'string', desc: '電話番号やメールアドレスなど（大会トップに公開されます）' },
  { key: 'memo', label: 'メモ', def: '', type: 'string', desc: '持ち物・駐車場など（大会トップに表示）' },
  { key: 'rules', label: 'ルール', def: '', type: 'string', desc: 'Webの「ルール」に表示する文章（管理者メニューから編集できます）' },
  { key: 'leagueCount', label: 'リーグ戦の数', def: 4, type: 'int', desc: 'リーグ（グループ）の数' },
  { key: 'playersPerLeague', label: '各リーグの標準選手数', def: 4, type: 'int', desc: 'リーグ数の目安計算に使います。人数が割り切れない場合は ±1 名で調整されます' },
  { key: 'leagueSets', label: 'リーグ戦のセット数', def: 3, type: 'sets', desc: '3 = 3セットマッチ（2セット先取）' },
  { key: 'upperSets', label: '上位トーナメントのセット数', def: 5, type: 'sets', desc: '5 = 5セットマッチ（3セット先取）' },
  { key: 'lowerSets', label: '下位トーナメントのセット数', def: 3, type: 'sets', desc: '3 = 3セットマッチ（2セット先取）' },
  { key: 'tableCount', label: '台の数', def: 4, type: 'int', desc: 'トーナメントで使う卓球台の数。空いた台に次の試合を自動で割り当てます' },
  { key: 'lockLeague', label: 'リーグ戦の結果を編集不可にする', def: false, type: 'bool', desc: 'TRUE なら Web からリーグ戦の結果の入力・修正ができなくなります（閲覧のみ）。管理者画面のチェックで切り替え' },
  { key: 'lockTour', label: 'トーナメントの結果を編集不可にする', def: false, type: 'bool', desc: 'TRUE なら Web からトーナメントの結果の入力・修正・試合開始ができなくなります（閲覧のみ）。管理者画面のチェックで切り替え' },
  { key: 'leagueNoDeuce', label: 'リーグ戦はデュースなし（11点先取）', def: false, type: 'bool', desc: 'TRUE ならリーグ戦は10-10になってもデュースにせず、先に11点取った方がそのセットの勝ち（11-10で終了）。トーナメントは通常どおり（10-10以降は2点差）' },
  { key: 'thirdPlace', label: '3位決定戦を行う', def: true, type: 'bool', desc: 'TRUE なら上位・下位トーナメントそれぞれで準決勝の敗者どうしの3位決定戦を行います' },
  { key: 'advanceCount', label: '上位トーナメント進出人数（各リーグ）', def: 2, type: 'int', desc: '各リーグの上位何名が上位トーナメントに進むか' },
  { key: 'autoAssignLate', label: '遅れて来た選手をリーグに自動追加', def: true, type: 'bool', desc: 'TRUE なら、リーグ作成後に参加確認が付いた選手を人数の少ないリーグへ自動で追加します（シード選手はシード選手のいないリーグへ）（くじ番号が空欄なら自動で付けます）' },
  { key: 'feeAdult', label: '参加費（大人・大学生）', def: 1000, type: 'int', desc: '当日受付の画面に表示する参加費（円）' },
  { key: 'feeChild', label: '参加費（小学生・中学生・高校生）', def: 500, type: 'int', desc: '「学年」が小学生・中学生・高校生の選手の参加費（円）' },
  { key: 'feeClosingAdult', label: '打ち納めの追加料金（大人・大学生）', def: 500, type: 'int', desc: '「打ち納め参加」にチェックした選手に加える料金（円）' },
  { key: 'feeClosingChild', label: '打ち納めの追加料金（小学生・中学生・高校生）', def: 100, type: 'int', desc: '小学生・中学生・高校生の打ち納めの追加料金（円）' },
  { key: 'feeExemptTeams', label: '参加費を免除する所属', def: 'Dynamic ピンポンズ Jr.', type: 'string', desc: 'この所属の選手は参加費・打ち納めの料金が0円（当日受付の表示）。複数ある場合は「,」で区切る。空白・全角半角・大文字小文字の違いは無視します' },
  { key: 'adminPassword', label: '管理者パスワード', def: 'admin', type: 'string', desc: 'Web の管理者メニューに入るためのパスワード。必ず変更してください' },
  { key: 'entryCode', label: '選手入力パスコード', def: '', type: 'string', desc: '空欄なら不要。設定すると「選手用」に入るときに入力を求めます' },
];

// 「メールアドレス」は管理者用（Web には表示しない・送らない）
const PLAYER_HEADERS = ['名前', 'ふりがな', '所属', '学年', '参加確認', '支払確認', 'くじ番号', 'リーグ', '備考', 'トーナメント棄権', 'シード選手', '午後から参加', '打ち納め参加', '女性', 'メールアドレス'];
const LEAGUE_HEADERS = ['リーグ', 'くじ番号', '名前', '所属'];
const STANDING_HEADERS = ['リーグ', '順位', 'くじ番号', '名前', '所属', '試合数', '勝', '敗', '勝率', '獲得セット', '失セット', 'セット率', '得点', '失点', '進出先', '状態'];

function ss_() {
  if (CTX.ss) return CTX.ss;
  if (CTX.ssId) {
    CTX.ss = SpreadsheetApp.openById(CTX.ssId);
    return CTX.ss;
  }
  // スプレッドシートに紐付いたスクリプトとして使う場合（メニューからの実行）
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) throw new Error('大会が選択されていません。トップに戻って大会を選んでください。');
  return active;
}

function sheet_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh) {
    throw new Error('シート「' + name + '」が見つかりません。スプレッドシートのメニュー「🏓 卓球大会 > 初期セットアップ」を実行してください。');
  }
  return sh;
}

/* ------------------------------------------------------------------ */
/* セットアップ                                                        */
/* ------------------------------------------------------------------ */

function setupSheets_() {
  const ss = ss_();

  // 設定
  let sh = ss.getSheetByName(SHEET.SETTINGS) || ss.insertSheet(SHEET.SETTINGS);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, 3).setValues([['項目', '値', '説明']]).setFontWeight('bold').setBackground('#e8eef7');
  }
  const existing = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function (r) { return String(r[0]); }) : [];
  SETTING_DEFS.forEach(function (d) {
    if (existing.indexOf(d.label) < 0) sh.appendRow([d.label, d.def, d.desc]);
  });
  sh.setColumnWidth(1, 280);
  sh.setColumnWidth(2, 160);
  sh.setColumnWidth(3, 480);
  sh.setFrozenRows(1);

  // 参加者
  sh = ss.getSheetByName(SHEET.PLAYERS) || ss.insertSheet(SHEET.PLAYERS, 0);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, PLAYER_HEADERS.length).setValues([PLAYER_HEADERS]).setFontWeight('bold').setBackground('#e8eef7');
    sh.setFrozenRows(1);
    sh.setColumnWidth(1, 160);
    sh.setColumnWidth(2, 140);
    sh.setColumnWidth(7, 240);
  }
  const pc = playerColumns_(sh);
  const rule = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  sh.getRange(2, pc.attend + 1, 500, 1).setDataValidation(rule);
  sh.getRange(2, pc.paid + 1, 500, 1).setDataValidation(rule);
  ensureWithdrawColumn_();
  ensureSeedColumn_();
  ensureAfternoonColumn_();
  ensureClosingColumn_();
  ensureFemaleColumn_();
  ensureGradeColumn_();
  ensureKanaColumn_();
  ensureEmailColumn_(true);

  // リーグ（システムが書き込む）
  sh = ss.getSheetByName(SHEET.LEAGUES) || ss.insertSheet(SHEET.LEAGUES);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, LEAGUE_HEADERS.length).setValues([LEAGUE_HEADERS]).setFontWeight('bold').setBackground('#f3e8d6');
    sh.setFrozenRows(1);
  }

  // 試合（システムが書き込む）
  sh = ss.getSheetByName(SHEET.MATCHES) || ss.insertSheet(SHEET.MATCHES);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, MATCH_HEADERS.length).setValues([MATCH_HEADERS]).setFontWeight('bold').setBackground('#f3e8d6');
    sh.setFrozenRows(1);
  }
  sh.getRange(2, MCOL.SET0 + 1, Math.max(sh.getMaxRows() - 1, 1), MAX_SETS).setNumberFormat('@');

  // トーナメント（システムが書き込む）
  tourSheet_(true);

  // 順位（システムが書き込む）
  sh = ss.getSheetByName(SHEET.STANDINGS) || ss.insertSheet(SHEET.STANDINGS);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, STANDING_HEADERS.length).setValues([STANDING_HEADERS]).setFontWeight('bold').setBackground('#f3e8d6');
    sh.setFrozenRows(1);
  }

  clearCache_();
}

function addSamplePlayers_(n) {
  const sh = sheet_(SHEET.PLAYERS);
  const pc = playerColumns_(sh);
  const last = ['佐藤', '鈴木', '高橋', '田中', '伊藤', '渡辺', '山本', '中村', '小林', '加藤', '吉田', '山田', '佐々木', '山口', '松本', '井上', '木村', '林', '清水', '森'];
  const first = ['翔太', '陽菜', '蓮', '結衣', '大翔', 'さくら', '悠真', '美咲', '湊', '葵'];
  const teams = ['A中学', 'B中学', 'Cクラブ', 'D高校'];
  const nums = shuffle_(Array.from({ length: n }, function (_, i) { return i + 1; }));
  const width = Math.max(sh.getLastColumn(), PLAYER_HEADERS.length);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const row = new Array(width).fill('');
    row[pc.name] = last[i % last.length] + ' ' + first[(i * 3) % first.length];
    row[pc.team] = teams[i % teams.length];
    if (pc.grade >= 0) row[pc.grade] = (i % 3) + 1;
    row[pc.attend] = true;
    row[pc.paid] = true;
    row[pc.num] = nums[i];
    rows.push(row);
  }
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, width).setValues(rows);
  clearCache_();
}

/* ------------------------------------------------------------------ */
/* 設定                                                                */
/* ------------------------------------------------------------------ */

function getSettings_() {
  const sh = sheet_(SHEET.SETTINGS);
  const values = sh.getDataRange().getValues();
  const byLabel = {};
  for (let i = 1; i < values.length; i++) byLabel[String(values[i][0]).trim()] = values[i][1];
  const s = {};
  SETTING_DEFS.forEach(function (d) {
    const v = byLabel[d.label];
    s[d.key] = normalizeSetting_(d, v === undefined || v === '' ? d.def : v);
  });
  return s;
}

function normalizeSetting_(d, v) {
  if (d.type === 'bool') return truthy_(v);
  if (d.key === 'status') { const st = String(v == null ? '' : v).trim(); return TOUR_STATUSES.indexOf(st) >= 0 ? st : '開催中'; }
  if (d.type === 'string') return String(v == null ? '' : v).trim();
  const n = parseInt(String(v == null ? '' : v).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }), 10);
  return isNaN(n) ? d.def : n;
}

/** 入力値チェック。エラーなら例外。 */
function validateSettings_(s) {
  const errs = [];
  ['leagueCount', 'playersPerLeague', 'advanceCount', 'tableCount'].forEach(function (k) {
    if (!(Number.isInteger(s[k]) && s[k] >= 1)) errs.push(labelOf_(k) + ' は 1 以上の整数で入力してください');
  });
  ['leagueSets', 'upperSets', 'lowerSets'].forEach(function (k) {
    if ([1, 3, 5, 7].indexOf(s[k]) < 0) errs.push(labelOf_(k) + ' は 1 / 3 / 5 / 7 のいずれかにしてください');
  });
  if (TOUR_STATUSES.indexOf(s.status) < 0) errs.push('開催ステータスは ' + TOUR_STATUSES.join(' / ') + ' のいずれかにしてください');
  if (errs.length) throw new Error(errs.join('\n'));
}

/** 大会の開催ステータス */
const TOUR_STATUSES = ['開催前', '開催中', '終了'];

/** 文字の設定で「=」「+」「-」「@」から始まる値は、数式と解釈されないよう文字列として書き込む */
function cellValue_(d, v) {
  if (d.type === 'string' && /^[=+\-@]/.test(String(v))) return "'" + v;
  return v;
}

function labelOf_(key) {
  for (let i = 0; i < SETTING_DEFS.length; i++) if (SETTING_DEFS[i].key === key) return SETTING_DEFS[i].label;
  return key;
}

/** 「設定」シートに無い項目だけを、初期値で一番下に追加する（既存の行は変更しない） */
function ensureSettingRows_() {
  const sh = ss_().getSheetByName(SHEET.SETTINGS);
  if (!sh) return false;
  const have = {};
  sh.getDataRange().getValues().forEach(function (r) { have[String(r[0]).trim()] = true; });
  const add = SETTING_DEFS.filter(function (d) { return !have[d.label]; })
    .map(function (d) { return [d.label, cellValue_(d, d.def), d.desc]; });
  if (!add.length) return false;
  sh.getRange(sh.getLastRow() + 1, 1, add.length, 3).setValues(add);
  return true;
}

function saveSettings_(input) {
  const cur = getSettings_();
  const next = {};
  SETTING_DEFS.forEach(function (d) {
    next[d.key] = input && input[d.key] !== undefined && input[d.key] !== null ? normalizeSetting_(d, input[d.key]) : cur[d.key];
  });
  if (!next.adminPassword) next.adminPassword = cur.adminPassword; // 空にはさせない
  validateSettings_(next);

  const sh = sheet_(SHEET.SETTINGS);
  const values = sh.getDataRange().getValues();
  SETTING_DEFS.forEach(function (d) {
    let row = -1;
    for (let i = 1; i < values.length; i++) if (String(values[i][0]).trim() === d.label) row = i + 1;
    if (row < 0) {
      sh.appendRow([d.label, cellValue_(d, next[d.key]), d.desc]);
    } else {
      sh.getRange(row, 2).setValue(cellValue_(d, next[d.key]));
    }
  });
  return next;
}

/* ------------------------------------------------------------------ */
/* 参加者                                                              */
/* ------------------------------------------------------------------ */

function playerColumns_(sh) {
  const width = Math.max(sh.getLastColumn(), 1);
  const header = sh.getRange(1, 1, 1, width).getValues()[0].map(function (h) { return String(h).trim(); });
  const find = function (names) {
    for (let i = 0; i < names.length; i++) {
      const idx = header.indexOf(names[i]);
      if (idx >= 0) return idx;
    }
    return -1;
  };
  const c = {
    name: find(['名前', '氏名', '選手名']),
    kana: find(['ふりがな', 'フリガナ', 'よみがな', 'ヨミガナ', '読み', 'よみ', 'カナ', 'かな']), // 当日受付の検索用
    team: find(['所属', 'チーム', 'クラブ']),
    grade: find(['学年']),
    email: find(['メールアドレス', 'メアド', 'メール', 'Eメール', 'email', 'Email', 'E-mail']),
    attend: find(['参加確認', '参加']),
    paid: find(['支払確認', '支払', '支払い確認']),
    num: find(['くじ番号', '番号', 'くじ']),
    league: find(['リーグ']),
    note: find(['備考']),
    withdrawn: find(['トーナメント棄権', '棄権', '途中帰宅', '帰宅']),
    seed: find(['シード選手', 'シード']),
    afternoon: find(['午後から参加', '午後参加']),
    closing: find(['打ち納め参加', '打ち納め']), // 記録用（アプリの動作には使わない）
    female: find(['女性']), // 記録用（Web には表示しない）
  };
  const missing = [];
  if (c.name < 0) missing.push('名前');
  if (c.attend < 0) missing.push('参加確認');
  if (c.paid < 0) missing.push('支払確認');
  if (c.num < 0) missing.push('くじ番号');
  if (missing.length) {
    throw new Error('「参加者」シートの1行目に次の見出しが必要です: ' + missing.join('、'));
  }
  return c;
}

function truthy_(v) {
  if (v === true) return true;
  const s = String(v == null ? '' : v).trim().toLowerCase();
  return ['true', '済', '済み', '○', '〇', '◯', 'o', 'ok', 'はい', 'yes', 'y', '1', '✓', '✔', 'レ'].indexOf(s) >= 0;
}

function toNum_(v) {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }).trim());
  return Number.isInteger(n) && n > 0 ? n : null;
}

function readPlayers_() {
  const sh = sheet_(SHEET.PLAYERS);
  const c = playerColumns_(sh);
  const values = sh.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    const name = String(r[c.name] == null ? '' : r[c.name]).trim();
    if (!name) continue;
    out.push({
      row: i + 1,
      name: name,
      // 表示用の所属は「所属・学年」（例: A中学・2年）。名前の表示はすべて「名前（所属・学年）」になる
      team: teamLabel_(c.team >= 0 ? r[c.team] : '', c.grade >= 0 ? r[c.grade] : ''),
      teamRaw: c.team >= 0 ? String(r[c.team] == null ? '' : r[c.team]).trim() : '',
      grade: c.grade >= 0 ? gradeLabel_(r[c.grade]) : '',
      attend: truthy_(r[c.attend]),
      withdrawn: c.withdrawn >= 0 ? truthy_(r[c.withdrawn]) : false,
      paid: truthy_(r[c.paid]),
      seed: c.seed >= 0 ? truthy_(r[c.seed]) : false,
      afternoon: c.afternoon >= 0 ? truthy_(r[c.afternoon]) : false,
      female: c.female >= 0 ? truthy_(r[c.female]) : false, // 管理者画面だけで使う（公開APIには出さない）
      num: toNum_(r[c.num]),
      rawNum: r[c.num],
      league: c.league >= 0 ? r[c.league] : '',
    });
  }
  return out;
}

/**
 * 「参加者」シートに「トーナメント棄権」列（チェックボックス）が無ければ追加する（旧名「棄権」は改名する）。
 * 途中で帰った選手にチェックを入れると、トーナメントの試合が不戦敗になる。
 */
/** 学年の表示（数字だけなら「2年」のように「年」を付ける。全角数字も可） */
function gradeLabel_(v) {
  const s = String(v == null ? '' : v).trim().replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); });
  if (!s) return '';
  return /^\d+$/.test(s) ? s + '年' : s;
}

/** 表示用の所属: 「所属・学年」 */
function teamLabel_(team, grade) {
  const t = String(team == null ? '' : team).trim();
  const g = gradeLabel_(grade);
  return t && g ? t + '・' + g : t || g;
}

/** 「参加者」シートに「学年」列が無ければ追加する（列の位置は自由に移動してよい） */
/**
 * 「参加者」シートに「メールアドレス」列（管理者用）が無ければ追加する。
 * メールアドレスの形式でない値には警告の印が出る（入力は可能）。
 * この列の内容は Web 画面には一切表示しない（readPlayers_ でも読み込まない）。
 */
function ensureEmailColumn_(applyRule) {
  const sh = sheet_(SHEET.PLAYERS);
  const c = playerColumns_(sh);
  let col = c.email + 1;
  let added = false;
  if (c.email < 0) {
    col = Math.max(sh.getLastColumn(), 1) + 1;
    sh.getRange(1, col).setValue('メールアドレス').setFontWeight('bold').setBackground('#fff4e5');
    added = true;
  }
  try {
    const rule = SpreadsheetApp.newDataValidation().requireTextIsEmail().setAllowInvalid(true)
      .setHelpText('メールアドレスの形式で入力してください（管理者用。Webには表示されません）').build();
    if (added || applyRule) sh.getRange(2, col, 500, 1).setDataValidation(rule);
  } catch (err) {
    // 入力規則が設定できなくても動作には影響しない
  }
  return added;
}

/** 「ふりがな」列が無ければ追加する（当日受付で、ひらがなの苗字で検索するため） */
function ensureKanaColumn_() {
  const sh = sheet_(SHEET.PLAYERS);
  const c = playerColumns_(sh);
  if (c.kana >= 0) return false;
  const col = Math.max(sh.getLastColumn(), 1) + 1;
  sh.getRange(1, col).setValue('ふりがな').setFontWeight('bold').setBackground('#e8eef7');
  return true;
}

function ensureGradeColumn_() {
  const sh = sheet_(SHEET.PLAYERS);
  const c = playerColumns_(sh);
  if (c.grade >= 0) return false;
  const col = Math.max(sh.getLastColumn(), 1) + 1;
  sh.getRange(1, col).setValue('学年').setFontWeight('bold').setBackground('#e8eef7');
  return true;
}

/**
 * 「参加者」シートに「シード選手」列（チェックボックス）が無ければ追加する。
 * チェックした選手は、リーグ戦では同じリーグにならないように、トーナメントではできるだけ離れた山に入る。
 */
function ensureSeedColumn_() {
  return ensureCheckboxColumn_('seed', 'シード選手', '#fff8d6');
}

/**
 * 「参加者」シートに「午後から参加」列（チェックボックス）が無ければ追加する。
 * チェックした選手はリーグ戦には入らず、トーナメント作成時に下位トーナメントに入る（参加確認も必要）。
 */
function ensureAfternoonColumn_() {
  return ensureCheckboxColumn_('afternoon', '午後から参加', '#e8f4fd');
}

/** 「参加者」シートに「打ち納め参加」列（チェックボックス・記録用）が無ければ追加する。アプリの動作には影響しない */
function ensureClosingColumn_() {
  return ensureCheckboxColumn_('closing', '打ち納め参加', '#eef7ee');
}

/** 「参加者」シートに「女性」列（チェックボックス・記録用）が無ければ追加する。Web には表示しない */
function ensureFemaleColumn_() {
  return ensureCheckboxColumn_('female', '女性', '#fdeef4');
}

/** チェックボックスの列を用意する（見出しだけある場合はチェックボックスにする。無ければ右端に追加） */
function ensureCheckboxColumn_(key, header, bg) {
  const sh = sheet_(SHEET.PLAYERS);
  const c = playerColumns_(sh);
  const rule = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  if (c[key] >= 0) {
    // 見出しだけある場合（新規作成時は見出しをまとめて書くため）はチェックボックスにする
    const col = c[key] + 1;
    if (hasCheckbox_(sh, col)) return false;
    sh.getRange(2, col, Math.max(500, sh.getLastRow() + 100), 1).setDataValidation(rule);
    return true;
  }
  const col = Math.max(sh.getLastColumn(), 1) + 1;
  sh.getRange(1, col).setValue(header).setFontWeight('bold').setBackground(bg);
  sh.getRange(2, col, 500, 1).setDataValidation(rule);
  return true;
}

/** 2行目のセルがチェックボックスになっているか */
function hasCheckbox_(sh, col) {
  try {
    const dv = sh.getRange(2, col).getDataValidation();
    return !!dv && dv.getCriteriaType && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX;
  } catch (err) {
    return false;
  }
}

function ensureWithdrawColumn_() {
  const sh = sheet_(SHEET.PLAYERS);
  const c = playerColumns_(sh);
  const rule = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  if (c.withdrawn >= 0) {
    // 旧バージョンの見出し「棄権」は、トーナメントだけの棄権だと分かるように「トーナメント棄権」に変える
    let renamed = false;
    const head = sh.getRange(1, c.withdrawn + 1);
    if (String(head.getValue()).trim() === '棄権') { head.setValue('トーナメント棄権'); renamed = true; }
    // 列はあるがチェックボックスになっていない場合（見出しだけ作られたシートなど）はチェックボックスにする
    const col = c.withdrawn + 1;
    let has = false;
    try {
      const dv = sh.getRange(2, col).getDataValidation();
      has = !!dv && dv.getCriteriaType && dv.getCriteriaType() === SpreadsheetApp.DataValidationCriteria.CHECKBOX;
    } catch (err) {
      has = false;
    }
    if (!has) {
      sh.getRange(2, col, Math.max(500, sh.getLastRow() + 100), 1).setDataValidation(rule);
      return true;
    }
    return renamed;
  }
  const col = Math.max(sh.getLastColumn(), 1) + 1;
  sh.getRange(1, col).setValue('トーナメント棄権').setFontWeight('bold').setBackground('#fdecec');
  sh.getRange(2, col, 500, 1).setDataValidation(rule);
  return true;
}

/** 棄権した選手のくじ番号 → true */
function withdrawnSet_(players) {
  const w = {};
  (players || readPlayers_()).forEach(function (p) { if (p.withdrawn && p.num != null) w[p.num] = true; });
  return w;
}

/**
 * リーグ戦に入れる選手かどうか。支払いは後からでもよいので、参加確認だけで判断する
 * （支払確認は受付の記録用。未払いの人は管理者画面に一覧で出る）。
 */
function isEntrant_(p) {
  return !!p.attend;
}

/** リーグ戦に入る選手か（参加確認あり・「午後から参加」ではない） */
function isLeagueEntrant_(p) {
  return isEntrant_(p) && !p.afternoon;
}

/** リーグ戦の対象（参加確認あり・午後から参加ではない・くじ番号あり） */
function eligiblePlayers_(players) {
  return players.filter(function (p) { return isLeagueEntrant_(p) && p.num != null; });
}

/** 午後から参加の選手（参加確認あり。リーグ戦に入っていない人だけがトーナメントの対象） */
function afternoonPlayers_(players) {
  return players.filter(function (p) { return isEntrant_(p) && p.afternoon; });
}

/** シード選手のくじ番号 → true */
function seedSet_(players) {
  const s = {};
  (players || readPlayers_()).forEach(function (p) { if (p.seed && p.num != null) s[p.num] = true; });
  return s;
}

/** くじ番号の重複チェック（参加確認済みの選手のみ） */
function duplicateNumbers_(players) {
  const seen = {};
  players.filter(function (p) { return isEntrant_(p) && p.num != null; }).forEach(function (p) { // 午後から参加の選手も含めて重複を見る
    (seen[p.num] = seen[p.num] || []).push(p.name);
  });
  return Object.keys(seen)
    .filter(function (k) { return seen[k].length > 1; })
    .map(function (k) { return { num: Number(k), names: seen[k] }; });
}

/** 参加確認済みでくじ番号が空欄の選手に、未使用の番号をランダムに割り当てる（ロックは呼び出し側） */
function assignMissingNumbersCore_(onlyFn) {
  const sh = sheet_(SHEET.PLAYERS);
  const c = playerColumns_(sh);
  const players = readPlayers_();
  const used = {};
  players.forEach(function (p) { if (p.num != null) used[p.num] = true; });
  const targets = players.filter(function (p) { return isEntrant_(p) && p.num == null && String(p.rawNum == null ? '' : p.rawNum).trim() === '' && (!onlyFn || onlyFn(p)); });
  const free = [];
  for (let n = 1; free.length < targets.length; n++) if (!used[n]) free.push(n);
  const picks = shuffle_(free);
  return targets.map(function (p, i) {
    sh.getRange(p.row, c.num + 1).setValue(picks[i]);
    return { name: p.name, team: p.team, num: picks[i] };
  });
}

function autoAssignNumbers_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const assigned = assignMissingNumbersCore_();
    clearCache_();
    return { assigned: assigned };
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------------------------------------------ */
/* リーグ / 試合                                                       */
/* ------------------------------------------------------------------ */

function readLeagueRows_() {
  const sh = sheet_(SHEET.LEAGUES);
  const values = sh.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const league = toNum_(values[i][0]);
    const num = toNum_(values[i][1]);
    if (league == null || num == null) continue;
    out.push({ league: league, num: num, name: String(values[i][2] || ''), team: String(values[i][3] || '') });
  }
  return out;
}

function readMatchValues_() {
  const sh = sheet_(SHEET.MATCHES);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, MATCH_HEADERS.length).getValues();
}

function rowToMatch_(r) {
  const sets = [];
  for (let k = 0; k < MAX_SETS; k++) {
    const s = parseSetCell_(r[MCOL.SET0 + k]);
    if (!s) break;
    sets.push(s);
  }
  const status = String(r[MCOL.STATUS] || STATUS.NONE);
  const updated = r[MCOL.UPDATED];
  return {
    id: String(r[MCOL.ID]),
    league: toNum_(r[MCOL.LEAGUE]),
    no: toNum_(r[MCOL.NO]),
    p1: toNum_(r[MCOL.P1]),
    n1: String(r[MCOL.N1] || ''),
    p2: toNum_(r[MCOL.P2]),
    n2: String(r[MCOL.N2] || ''),
    status: status === STATUS.DONE || status === STATUS.PROGRESS ? status : STATUS.NONE,
    bestOf: toNum_(r[MCOL.BEST_OF]) || 3,
    c1: Number(r[MCOL.C1]) || 0,
    c2: Number(r[MCOL.C2]) || 0,
    winner: toNum_(r[MCOL.WINNER]),
    sets: sets,
    updated: updated instanceof Date ? Utilities.formatDate(updated, 'Asia/Tokyo', 'M/d HH:mm') : String(updated || ''),
    ver: Number(r[MCOL.VER]) || 0,
  };
}

function valuesToMatches_(values) {
  return values
    .filter(function (r) { return String(r[MCOL.ID]).trim() !== ''; })
    .map(rowToMatch_);
}

/** 順位シートを書き直す */
function writeStandingsSheet_(snap) {
  const sh = sheet_(SHEET.STANDINGS);
  const rows = [];
  snap.leagueList.forEach(function (no) {
    const L = snap.leagues[no];
    L.standings.forEach(function (s) {
      rows.push([
        no, s.rank, s.num, s.name, s.team, s.played, s.wins, s.losses,
        s.played ? Math.round((s.wins / s.played) * 1000) / 1000 : '',
        s.setsWon, s.setsLost,
        s.ratioInf ? '∞' : s.played ? Math.round(s.ratio * 1000) / 1000 : '',
        s.ptsWon, s.ptsLost,
        s.advance === 'upper' ? '上位トーナメント' : '下位トーナメント',
        L.complete ? '確定' : '暫定',
      ]);
    });
  });
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, STANDING_HEADERS.length).clearContent();
  if (rows.length) sh.getRange(2, 1, rows.length, STANDING_HEADERS.length).setValues(rows);
}
