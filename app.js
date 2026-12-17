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
const fresh = (order = [0,1,2,3]) => ({order, wins:[null,null,null,null]});

// Only the draw and the four winners are stored. Derive both later matches.
function pairs({order, wins}) {
  const semis = [order.slice(0,2), order.slice(2)];
  const losers = semis.map((pair,i) =>
    wins[i] === null ? null : pair.find(id => id !== wins[i]));
  return [...semis, wins.slice(0,2), losers];
}

function encode({order,wins}) {
  return order.join('') + '.' + wins.map(w => w ?? '-').join('');
}

function decode(code) {
  if (!code || !/^[0-3]{4}\.[0-3-]{4}$/.test(code)) return null;
  const order = [...code.slice(0,4)].map(Number);
  if (new Set(order).size !== 4) return null;
  const wins = [...code.slice(5)].map(c => c === '-' ? null : Number(c));
  const draw = {order,wins};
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
      const text = pending ? labels[j] + ' の' + (i === 2 ? '勝者' : '敗者') : players[id].name;
      const status = pending ? 'empty' : winner === null ? '' : winner === id ? 'winner' : 'loser';
      const image = pending ? '<span class="portrait" aria-hidden="true">?</span>' : portrait(id);
      return `<button type="button" class="player ${pending ? '' : 'p'+id} ${status}"
          aria-pressed="${!pending && id === winner}" ${locked ? 'disabled' : ''}>
          ${image}<span>${text}</span><span class="pick">${icon('check')}</span>
        </button>`;
    });
    const panel = match.querySelector('.players');
    panel.innerHTML = rows.join('<div class="vs" lang="en">VS</div>');
    if (!locked) panel.querySelectorAll('button').forEach((button,j) => {
      button.onclick = () => choose(i, pair[j], j);
    });
    if (i < 2) document.querySelectorAll('.lines')[i].classList.toggle('done',winner !== null);
  });
  const count = completed();
  $('count').textContent = count + ' / 4 試合終了';
  [...$('segments').children].forEach((bar,i) => bar.classList.toggle('done',i < count));
  $('results').hidden = count !== 4;
  $('shuffle').hidden = shared || count === 4;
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
    commit({order:state.order, wins});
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
  commit(fresh(order));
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

function showResults() {
  const [final,third] = pairs(state).slice(2);
  const [,,first,bronze] = state.wins;
  const ranking = [first, final.find(id => id !== first), bronze, third.find(id => id !== bronze)];
  openDialog('最終結果',`
    <div class="champion"><img src="assets/cup.png" alt=""><strong>優勝　${players[first].name}</strong></div>
    <ol>${ranking.map((id,i) => `<li><b>${i+1}位</b>${portrait(id)}${players[id].name}</li>`).join('')}</ol>`,
    [...(shared ? [] : [{label:'次の大会',symbol:'shuffle',run:askShuffle}]),
      {label:'結果を共有',style:'yellow',symbol:'share',run:share}]);
}

function share() {
  const link = new URL(location.href);
  link.hash = 'cup='+encode(state);
  const intro = location.protocol === 'file:' ? 'ローカルファイルのリンクは同じ端末でのみ開けます。' : 'リンクを開くと、今の組み合わせと結果を閲覧できます。';
  openDialog('対戦表を共有',`<p>${intro} 結果が変わったら新しいリンクを送ってください。</p>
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
    <b>1. 組み合わせを決める</b>
    <p>そのまま始めるか、「シャッフル」で対戦相手を変えます。</p>
    <b>2. 準決勝の勝者をタップ</b>
    <p>勝者は決勝へ、敗者は3位決定戦へ進みます。勝者をもう一度タップすると取り消せます。</p>
    <b>3. 順位を決める</b>
    <p>決勝と3位決定戦はどちらからでも遊べます。両方の勝者を選ぶと最終順位が出ます。</p>
    <p>結果はこのブラウザに自動保存されます。「共有」で送れるのは、その時点の閲覧用リンクです。記録は1台で行ってください。</p>
  </div>`,[{label:'閉じる',style:'yellow'}]);
$('share').onclick = share;
$('results').onclick = showResults;
$('reset').onclick = () => confirmChange('結果をリセットしますか？','今の組み合わせを残して、すべての試合結果を消します。','リセット',() => {
  commit(fresh(state.order));notify('結果をリセットしました');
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
