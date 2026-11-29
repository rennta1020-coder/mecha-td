// ランの画面：出撃準備（脅威レベル）、分岐マップ、強化カード、闇市・修理工場・イベント
import { NODE_KINDS, nextNodes, threatMods, MAX_THREAT } from '../run/run.js';
import { CARDS, CARD_RARITY, TAGS, cardBonuses } from '../data/cards.js';
import { describeItem, shopPrice } from '../data/parts.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const btn = (label, cls, onClick, { disabled = false, sub } = {}) => {
  const b = el('button', cls, label);
  b.type = 'button';
  b.disabled = disabled;
  if (sub) b.append(el('span', 'sub', sub));
  b.addEventListener('click', onClick);
  return b;
};

/** 出撃準備：脅威レベルを選ぶ */
export function renderSortie(root, { maxThreat, threat, onChange, onGo, onBack }) {
  const m = threatMods(threat);
  root.replaceChildren();
  const panel = el('div', 'panel sortie-panel');
  panel.append(el('p', 'title', '出撃準備'));
  const row = el('div', 'threat-row');
  row.append(
    btn('◀', 'small-btn', () => onChange(threat - 1), { disabled: threat <= 1 }),
    el('span', 'threat-value', `脅威レベル ${threat}`),
    btn('▶', 'small-btn', () => onChange(threat + 1), { disabled: threat >= maxThreat }),
  );
  panel.append(row);
  panel.append(
    el('p', 'note', threat === 1
      ? '標準の強さです。クリアすると次の脅威レベルが解放されます。'
      : `敵の耐久 ×${m.hp.toFixed(2)}・攻撃 ×${m.damage.toFixed(2)}。そのぶん、パーツのレベル +${m.ilvl}・クレジット ×${m.credits.toFixed(2)}・レアが出やすくなります。`),
  );
  if (maxThreat < MAX_THREAT) panel.append(el('p', 'note', `脅威レベル ${maxThreat} をクリアすると、${maxThreat + 1} に挑めます。`));
  const btns = el('div', 'btn-row');
  btns.append(btn('戻る', 'secondary', onBack), btn('出撃', 'primary', onGo));
  panel.append(btns);
  root.append(panel);
}

/** 分岐マップ */
export function renderMap(root, run, { onPick, onRetreat, onHelp, credits }) {
  root.replaceChildren();
  const wrap = el('div', 'map-wrap');
  const head = el('div', 'map-head');
  const hp = el('span', 'stat');
  hp.append(el('small', '', '拠点HP'), el('b', '', `${Math.ceil(run.baseHp)} / ${run.baseMaxHp}`));
  const th = el('span', 'stat');
  th.append(el('small', '', '脅威レベル'), el('b', '', String(run.threat)));
  const en = el('span', 'stat');
  en.append(el('small', '', 'エネルギー'), el('b', '', String(run.energy)));
  const cr = el('span', 'stat');
  cr.append(el('small', '', 'クレジット'), el('b', '', credits.toLocaleString()));
  const pt = el('span', 'stat');
  pt.append(el('small', '', '回収パーツ'), el('b', '', String(run.loot.length)));
  head.append(el('p', 'map-title', '作戦マップ'), hp, th, en, cr, pt);
  if (onHelp) head.append(btn('操作方法', 'small-btn map-help', onHelp));
  head.append(btn('撤退', 'small-btn danger map-retreat', onRetreat));
  wrap.append(head);

  // マップ本体：層を左から右へ。線は SVG（% 座標）
  const area = el('div', 'map-area');
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.classList.add('map-lines');
  const L = run.map.length;
  const pos = (n) => ({ x: 6 + (n.layer / (L - 1)) * 88, y: ((n.index + 1) / (run.map[n.layer].length + 1)) * 100 });
  const avail = new Set(nextNodes(run).map((n) => n.id));
  const visited = new Set(run.visited);
  for (const layer of run.map) {
    for (const n of layer) {
      for (const id of n.next) {
        const m = run.map[n.layer + 1].find((x) => x.id === id);
        const a = pos(n);
        const b = pos(m);
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', a.x);
        line.setAttribute('y1', a.y);
        line.setAttribute('x2', b.x);
        line.setAttribute('y2', b.y);
        const walked = visited.has(n.id) && visited.has(m.id);
        const open = (n.id === run.pos || (run.pos === null && false)) && avail.has(m.id);
        line.setAttribute('class', walked ? 'walked' : open ? 'open' : '');
        svg.append(line);
      }
    }
  }
  area.append(svg);
  for (const layer of run.map) {
    for (const n of layer) {
      const k = NODE_KINDS[n.kind];
      const p = pos(n);
      const state = n.id === run.pos ? 'current' : visited.has(n.id) ? 'visited' : avail.has(n.id) ? 'available' : 'locked';
      const b = btn(k.icon, `map-node ${state}`, () => state === 'available' && onPick(n), { disabled: state !== 'available' });
      b.style.left = `${p.x}%`;
      b.style.top = `${p.y}%`;
      b.style.setProperty('--node', k.color);
      b.title = k.name;
      b.append(el('span', 'node-label', k.name));
      area.append(b);
    }
  }
  wrap.append(area);

  // 取ったカード
  const cb = cardBonuses(run.cards);
  const cards = el('div', 'map-cards');
  if (!run.cards.length) cards.append(el('span', 'note', '強化カード：まだありません'));
  for (const key of run.cards) {
    const c = CARDS[key];
    const chip = el('span', 'card-chip', c.name);
    chip.style.setProperty('--tag', TAGS[c.tag].color);
    cards.append(chip);
  }
  for (const t of cb.synergies) {
    const chip = el('span', 'card-chip synergy', `${TAGS[t].name}シナジー：${TAGS[t].synergy}`);
    chip.style.setProperty('--tag', TAGS[t].color);
    cards.append(chip);
  }
  wrap.append(cards);
  root.append(wrap);
}

/** 強化カードを選ぶ */
export function renderCardPick(root, { choices, owned, title, onPick, onSkip }) {
  root.replaceChildren();
  const panel = el('div', 'panel pick-panel');
  panel.append(el('p', 'title', title ?? '強化カードを選ぶ'));
  const tagCount = cardBonuses(owned).tagCount;
  panel.append(el('p', 'note', `同じ系統を3枚そろえるとシナジーが発動します（いま：${Object.entries(TAGS).map(([k, t]) => `${t.name}${tagCount[k] ?? 0}`).join('・')}）`));
  const row = el('div', 'card-row');
  for (const key of choices) {
    const c = CARDS[key];
    const r = CARD_RARITY[c.rarity];
    const b = btn('', 'pick-card', () => onPick(key));
    b.style.setProperty('--rarity', r.color);
    b.style.setProperty('--tag', TAGS[c.tag].color);
    b.append(el('span', 'card-tag', `${TAGS[c.tag].name}・${r.name}`), el('b', 'card-name', c.name), el('span', 'card-desc', c.desc));
    row.append(b);
  }
  panel.append(row);
  if (onSkip) panel.append(btn('選ばない', 'secondary', onSkip));
  root.append(panel);
}

/** 闇市・修理工場・イベントの共通パネル */
export function renderNodePanel(root, { title, text, options, footer }) {
  root.replaceChildren();
  const panel = el('div', 'panel node-panel');
  panel.append(el('p', 'title', title));
  if (text) panel.append(el('p', 'node-text', text));
  const list = el('div', 'node-options');
  for (const o of options) {
    const b = btn(o.label, `node-option${o.item ? ' with-item' : ''}`, o.onClick, { disabled: o.disabled, sub: o.desc });
    if (o.color) b.style.setProperty('--rarity', o.color);
    list.append(b);
  }
  panel.append(list);
  if (footer) panel.append(footer);
  root.append(panel);
}

/** 闇市の品：パーツの説明文 */
export function partOptionLabel(item) {
  const d = describeItem(item);
  return { label: `${d.name}（${d.rarity.name} Lv${item.ilvl}）`, desc: `${d.typeName}：${d.lines.join('／')}`, color: d.rarity.color, price: Math.round(shopPrice(item) * 0.8 / 10) * 10 };
}
