'use strict';

const players = [
  {name:'だいき', image:'daiki'},
  {name:'たくと', image:'takuto'},
  {name:'たいせー', image:'taisei'},
  {name:'いつき', image:'itsuki'}
];
const key = 'pokeca-tournament:v1';
const labels = ['準決勝 A', '準決勝 B', '決勝', '3位決定戦'];
const $ = id => document.getElementById(id);
const matches = ['a','b','f','t'].map($);
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const portrait = id => `<span class="portrait p${id}"><img alt="" src="assets/${players[id].image}.png"></span>`;
const defaultNames = players.map(player => player.name);
const nameLimit = 12;
const fresh = (order = [0,1,2,3], names = defaultNames) => ({order, names, wins:[null,null,null,null]});

// Player IDs stay the same when a name changes or the draw is shuffled.
function pairs({order, wins}) {
  const semis = [order.slice(0,2), order.slice(2)];
  const losers = semis.map((pair,i) =>
    wins[i] === null ? null : pair.find(id => id !== wins[i]));
  return [...semis, wins.slice(0,2), losers];
}

function validName(name) {
  return typeof name === 'string' && name.trim() !== '' &&
    [...name].length <= nameLimit && !/[\u0000-\u001f\u007f]/u.test(name);
}

function encode({order,wins,names}) {
  const bracket = order.join('') + '.' + wins.map(w => w ?? '-').join('');
  if (names.every((name,i) => name === defaultNames[i])) return bracket;
  return bracket + '&names=' + encodeURIComponent(JSON.stringify(names));
}

function decode(code) {
  if (!code || code.length > 1024) return null;
  const [bracket, custom, ...extra] = code.split('&names=');
  if (extra.length || !/^[0-3]{4}\.[0-3-]{4}$/.test(bracket)) return null;
  // Older saved tournaments and shared links use the original four names.
  let names = defaultNames;
  if (custom !== undefined) {
    try { names = JSON.parse(decodeURIComponent(custom)); }
    catch { return null; }
    if (!Array.isArray(names) || names.length !== players.length || !names.every(validName)) return null;
  }
  const order = [...bracket.slice(0,4)].map(Number);
  if (new Set(order).size !== 4) return null;
  const wins = [...bracket.slice(5)].map(c => c === '-' ? null : Number(c));
  const draw = {order,wins,names};
  if (!pairs(draw).every((pair,i) => wins[i] === null ||
      (!pair.includes(null) && pair.includes(wins[i])))) return null;
  return draw;
}

function load() {
  try { return decode(localStorage.getItem(key)) || fresh(); }
  catch { $('save-warning').hidden = false; return fresh(); }
}

const shared = location.hash.startsWith('#cup=');
const snapshot = shared && decode(location.hash.slice(5));
let state = shared ? snapshot || fresh() : load();
const modal = $('popup');
const completed = () => state.wins.filter(w => w !== null).length;
let timer;

function notify(message) {
  clearTimeout(timer);
  $('notice').textContent = message;
  timer = setTimeout(() => $('notice').textContent = '', 2400);
}

function commit(draw) {
  state = draw;
  try { localStorage.setItem(key, encode(draw)); $('save-warning').hidden = true; }
  catch { $('save-warning').hidden = false; }
  render();
}

function render() {
  pairs(state).forEach((pair,i) => {
    const match = matches[i];
    const winner = state.wins[i];
    const locked = shared || pair.includes(null);
    const rows = pair.map((id,j) => {
      const pending = id === null;
      const status = pending ? 'empty' : winner === null ? '' : winner === id ? 'winner' : 'loser';
      const image = pending ? '<span class="portrait" aria-hidden="true">?</span>' : portrait(id);
      return `<button type="button" class="player ${pending ? '' : 'p'+id} ${status}"
          aria-pressed="${!pending && id === winner}" ${locked ? 'disabled' : ''}>
          ${image}<span class="name"></span><span class="pick">${icon('check')}</span>
        </button>`;
    });
    const panel = match.querySelector('.players');
    panel.innerHTML = rows.join('<div class="vs" lang="en">VS</div>');
    panel.querySelectorAll('button').forEach((button,j) => {
      const id = pair[j];
      button.querySelector('.name').textContent = id === null
        ? labels[j] + ' の' + (i === 2 ? '勝者' : '敗者') : state.names[id];
      if (!locked) button.onclick = () => choose(i, id, j);
    });
    if (i < 2) document.querySelectorAll('.lines')[i].classList.toggle('done',winner !== null);
  });
  const count = completed();
  $('count').textContent = count + ' / 4 試合終了';
  [...$('segments').children].forEach((bar,i) => bar.classList.toggle('done',i < count));
  $('results').hidden = count !== 4;
  $('shuffle').hidden = shared || count === 4;
  $('edit').hidden = shared;
  $('reset').hidden = shared;
  $('shared').hidden = !shared;
  $('tip').hidden = shared;
  $('tip').querySelector('span').textContent = count === 4
    ? '全試合終了！ 「最終結果」で順位を確認できます'
    : count ? '勝者をもう一度タップすると取り消せます' : '勝ったプレイヤーをタップして結果を記録';
}

function choose(i,id,row) {
  const wins = [...state.wins];
  wins[i] = wins[i] === id ? null : id;
  function finish() {
    const keyboard = matches[i].contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    commit({...state, wins});
    if (keyboard) matches[i].querySelectorAll('.player')[row].focus({preventScroll:true});
    if (completed() === 4) showResults();
    else if (wins[i] === null) notify(labels[i] + ' の結果を取り消しました');
    else if (i < 2 && !wins.slice(0,2).includes(null)) notify('決勝と3位決定戦の組み合わせが決まりました！');
  }
  if (i < 2 && wins.slice(2).some(w => w !== null)) {
    wins[2] = wins[3] = null;
    confirmChange('準決勝の結果を変更しますか？','対戦相手が変わるため、決勝と3位決定戦の結果も取り消します。','変更する',finish);
  } else finish();
}

// A redraw always gives everyone a different opponent.
function shuffle() {
  let order;
  do {
    order = [0,1,2,3];
    for (let i=3; i>0; i--) {
      const j = Math.floor(Math.random()*(i+1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } while (state.order.slice(0,2).includes(order[0]) === state.order.slice(0,2).includes(order[1]));
  commit(fresh(order, state.names));
  const board = $('bracket');
  board.classList.remove('draw');
  void board.offsetWidth;
  board.classList.add('draw');
  notify('組み合わせをシャッフルしました');
}

function askShuffle() {
  if (!completed()) return shuffle();
  confirmChange('組み合わせを変えますか？','すべての試合結果を消して、準決勝の対戦相手を入れ替えます。','シャッフル',shuffle);
}

function openDialog(title,html,actions) {
  $('dialog-title').textContent = title;
  $('content').innerHTML = html;
  $('buttons').replaceChildren();
  actions.forEach(({label,style='',run,symbol,stay}) => {
    const button = document.createElement('button');
    button.className = 'btn '+style;
    button.innerHTML = (symbol ? icon(symbol) : '') + label;
    button.onclick = () => {
      if (!stay) modal.close();
      if (run) run(button);
    };
    $('buttons').append(button);
  });
  modal.showModal();
}

function confirmChange(title,message,action,run) {
  openDialog(title,`<p>${message}</p>`,[{label:'キャンセル'},{label:action,style:'yellow',run}]);
}

function editNames() {
  const ids = state.order;
  openDialog('プレイヤー名を変更',`
    <p>1人${nameLimit}文字まで。勝敗は変わりません。</p>
    <div id="names">
      ${ids.map((id,i) => `<label>${portrait(id)}
        <input type="text" autocomplete="off" spellcheck="false"
          aria-label="${labels[Math.floor(i/2)]} の${i%2+1}人目の名前"
          enterkeyhint="${i === ids.length-1 ? 'done' : 'next'}" placeholder="名前を入力">
      </label>`).join('')}
    </div>
    <p id="name-error" role="alert"></p>
    <button id="restore-names" type="button">最初の4人の名前に戻す</button>`,
    [{label:'キャンセル'},{label:'保存',style:'yellow',symbol:'check',stay:true,run:save}]);

  const inputs = [...$('names').querySelectorAll('input')];
  function fill(names) {
    inputs.forEach((field,i) => field.value = names[ids[i]]);
    $('name-error').textContent = '';
  }
  function save() {
    const names = [...state.names];
    for (const [i,field] of inputs.entries()) {
      const name = field.value.trim().normalize('NFC');
      if (!validName(name)) {
        $('name-error').textContent = name ? `名前は${nameLimit}文字以内で入力してください。` : '名前を入力してください。';
        field.focus();
        return;
      }
      names[ids[i]] = name;
    }
    modal.close();
    commit({...state, names});
    notify('名前を変更しました');
  }
  fill(state.names);
  $('restore-names').onclick = () => fill(defaultNames);
  inputs.forEach((field,i) => {
    field.oninput = () => $('name-error').textContent = '';
    field.onkeydown = event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      if (inputs[i+1]) inputs[i+1].focus();
      else save();
    };
  });
}

function showResults() {
  const [final,third] = pairs(state).slice(2);
  const [,,first,bronze] = state.wins;
  const ranking = [first, final.find(id => id !== first), bronze, third.find(id => id !== bronze)];
  openDialog('最終結果',`
    <div class="champion"><img src="assets/cup.png" alt=""><strong></strong></div>
    <ol>${ranking.map((id,i) => `<li><b>${i+1}位</b>${portrait(id)}<span class="name"></span></li>`).join('')}</ol>`,
    [...(shared ? [] : [{label:'次の大会',symbol:'shuffle',run:askShuffle}]),
      {label:'結果を共有',style:'yellow',symbol:'share',run:share}]);
  modal.querySelector('.champion strong').textContent = '優勝　'+state.names[first];
  modal.querySelectorAll('li .name').forEach((el,i) => el.textContent = state.names[ranking[i]]);
}

function share() {
  const link = new URL(location.href);
  link.hash = 'cup='+encode(state);
  const intro = location.protocol === 'file:' ? 'ローカルファイルのリンクは同じ端末でのみ開けます。' : 'リンクを開くと、今の名前・組み合わせ・結果を閲覧できます。';
  openDialog('対戦表を共有',`<p>${intro} 変更後は新しいリンクを送ってください。</p>
    <input id="link" aria-label="共有リンク" readonly><p id="copy-status" role="status"></p>`,[
    {label:'リンクをコピー',style:'yellow',symbol:'copy',stay:true,run:async button=>{
      const field = $('link');
      try {
        await navigator.clipboard.writeText(field.value);
        button.innerHTML = icon('check')+'コピーしました';
      } catch {
        field.focus();field.select();
        $('copy-status').textContent = '選択したリンクをコピーしてください。';
      }
    }}
  ]);
  $('link').value = link.href;
  $('link').onclick = event => event.target.select();
}

$('close').onclick = () => modal.close();
modal.onclick = e => { if (e.target === modal) modal.close(); };
$('help').onclick = () => openDialog('あそびかた',`
  <div class="guide">
    <b>1. 名前と組み合わせを決める</b>
    <p>「名前変更」で4人の名前を編集できます。「シャッフル」で対戦相手を変えられます。</p>
    <b>2. 準決勝の勝者をタップ</b>
    <p>勝者は決勝へ、敗者は3位決定戦へ進みます。勝者をもう一度タップすると取り消せます。</p>
    <b>3. 順位を決める</b>
    <p>決勝と3位決定戦はどちらからでも遊べます。両方の勝者を選ぶと最終順位が出ます。</p>
    <p>結果はこのブラウザに自動保存されます。「共有」で送れるのは、その時点の閲覧用リンクです。記録は1台で行ってください。</p>
  </div>`,[{label:'閉じる',style:'yellow'}]);
$('share').onclick = share;
$('edit').onclick = editNames;
$('results').onclick = showResults;
$('reset').onclick = () => confirmChange('結果をリセットしますか？','今の組み合わせを残して、すべての試合結果を消します。','リセット',() => {
  commit(fresh(state.order, state.names));notify('結果をリセットしました');
});
$('shuffle').onclick = askShuffle;
window.addEventListener('hashchange', () => location.reload());
window.addEventListener('storage', e => {
  if (!shared && e.key === key) {
    modal.close(); state = load(); render(); notify('別のタブで対戦表が更新されました');
  }
});

if (shared && !snapshot) {
  $('shared').querySelector('span').textContent = '共有リンクが正しくありません。';
  $('shared').hidden = false;
  document.querySelector('section').hidden = true;
  $('share').hidden = true;
} else render();
