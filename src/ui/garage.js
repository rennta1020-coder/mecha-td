// ガレージ画面：装備枠ごとにパーツを選んで付け替える
import { SLOTS, slotKind, BASES, describeItem, RARITIES } from '../data/parts.js';
import { computeLoadout } from '../game/loadout.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

/**
 * @param root ガレージの入れ物
 * @param save セーブデータ（items / equipped を直接書き換える）
 * @param onChange 装備が変わったら呼ぶ（保存用）
 */
export function createGarage(root, save, onChange) {
  let selected = 'main';

  function itemCard(item, { equipped, onClick }) {
    const d = describeItem(item);
    const card = el('button', `part-card${equipped ? ' equipped' : ''}`);
    card.type = 'button';
    card.style.setProperty('--rarity', d.rarity.color);
    const head = el('span', 'part-head');
    head.append(el('span', 'part-name', d.name), el('span', 'part-meta', `${d.rarity.name}・Lv${item.ilvl}・重さ${d.weight}`));
    card.append(head);
    for (const line of d.lines) card.append(el('span', line.startsWith('★') ? 'part-line unique' : 'part-line', line));
    if (equipped) card.append(el('span', 'part-badge', '装備中'));
    card.addEventListener('click', onClick);
    return card;
  }

  function render() {
    const lo = computeLoadout(save.items, save.equipped);
    const byId = new Map(save.items.map((i) => [i.id, i]));

    // 性能のまとめ
    const dps = Math.round((lo.main.damage * lo.main.pellets * lo.dmgMul) / lo.main.interval);
    const summary = root.querySelector('#garage-summary');
    summary.replaceChildren(
      ...[
        ['主武器 毎秒', dps],
        ['HP', Math.round(lo.maxHp)],
        ['シールド', Math.round(lo.maxShield)],
        ['速さ', Math.round(lo.speed)],
        ['重量', `${lo.weight} / ${Math.round(lo.capacity)}`],
      ].map(([k, v]) => {
        const s = el('span', k === '重量' && lo.overweight ? 'stat over' : 'stat');
        s.append(el('small', '', k), el('b', '', String(v)));
        return s;
      }),
    );
    root.querySelector('#garage-warn').textContent = lo.overweight ? '重量オーバー：移動とジャンプが遅くなっています。脚部を重量脚にするか、軽いパーツにしてください。' : '';

    // 装備枠
    const eqList = root.querySelector('#equip-list');
    eqList.replaceChildren(
      ...SLOTS.map((slot) => {
        const item = byId.get(save.equipped[slot.key]);
        const b = el('button', `equip-slot${selected === slot.key ? ' selected' : ''}`);
        b.type = 'button';
        b.append(el('small', '', slot.name));
        if (item) {
          const d = describeItem(item);
          const n = el('b', '', d.name);
          n.style.color = d.rarity.color;
          b.append(n);
        } else {
          b.append(el('b', 'empty', '（なし）'));
        }
        b.addEventListener('click', () => {
          selected = slot.key;
          render();
        });
        return b;
      }),
    );

    // 選んだ枠に付けられるパーツ
    const kind = slotKind(selected);
    const otherModSlot = selected === 'mod1' ? 'mod2' : selected === 'mod2' ? 'mod1' : null;
    const rIndex = (it) => RARITIES.findIndex((r) => r.key === it.rarity);
    const list = save.items
      .filter((it) => BASES[it.base].kind === kind && it.id !== save.equipped[otherModSlot])
      .sort((a, b) => rIndex(b) - rIndex(a) || b.ilvl - a.ilvl);
    const inv = root.querySelector('#inv-list');
    const cards = list.map((item) =>
      itemCard(item, {
        equipped: save.equipped[selected] === item.id,
        onClick: () => {
          save.equipped[selected] = item.id;
          onChange();
          render();
        },
      }),
    );
    const canEmpty = ['sub', 'mod1', 'mod2'].includes(selected) && save.equipped[selected];
    if (canEmpty) {
      const off = el('button', 'part-card unequip', '外す');
      off.type = 'button';
      off.addEventListener('click', () => {
        save.equipped[selected] = null;
        onChange();
        render();
      });
      cards.unshift(off);
    }
    if (!cards.length) cards.push(el('p', 'inv-empty', 'この枠に付けられるパーツをまだ持っていません。敵を倒すとパーツを落とすことがあります。'));
    inv.replaceChildren(...cards);
    root.querySelector('#inv-title').textContent = `${SLOTS.find((s) => s.key === selected).name}の候補（${list.length}）`;
  }

  return { render };
}
