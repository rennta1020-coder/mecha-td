// ガレージ画面：装備・ショップ・分解と強化・機体・（デバッグ）
import {
  SLOTS, slotKind, BASES, describeItem, RARITIES, rarityIndex, MODULE_SLOTS,
  dismantleValue, upgradeCost, shopPrice, generateItem, UPGRADE, weaponDps, rarityOf,
} from '../data/parts.js';
import { RESEARCH, researchLevel } from '../data/research.js';
import { FRAMES, SKILLS } from '../data/frames.js';
import { computeLoadout } from '../game/loadout.js';
import { CLEAR_CORES, DROP } from '../config.js';
import { addItems, refreshShop, resetSave, shopLevel } from '../save.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const btn = (label, cls, onClick, { disabled = false } = {}) => {
  const b = el('button', cls, label);
  b.type = 'button';
  b.disabled = disabled;
  b.addEventListener('click', onClick);
  return b;
};
const byRarity = (a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity) || b.ilvl - a.ilvl || (b.up ?? 0) - (a.up ?? 0);

/**
 * @param root ガレージの入れ物
 * @param save セーブデータ（直接書き換える）
 * @param onChange 変更があったら呼ぶ（保存用）
 */
export function createGarage(root, save, onChange, { debug = false } = {}) {
  let tab = 'equip';
  let selectedSlot = 'main';
  let selectedItem = null; // 分解・強化タブで選んだパーツの id
  let armed = null; // 2回押しで実行するボタン（確認ダイアログの代わり）
  let debugOn = debug;
  let titleTaps = 0;
  let moduleGroup = 'すべて'; // モジュールの絞り込み
  const bulkRarities = new Set([0, 1]); // 一括分解するレア度（初期はコモン・アンコモン）
  let bulkKeepUpgraded = true; // 一括分解で強化済み（+1以上）を残す
  let multi = false; // 複数選択モード
  const picked = new Set(); // 複数選択で選んだパーツの id

  const equippedIds = () => new Set(Object.values(save.equipped).filter(Boolean));
  const changed = () => {
    onChange();
    render();
  };

  // タイトルを5回タップするとデバッグタブを出す
  root.querySelector('#garage-title').addEventListener('click', () => {
    if (++titleTaps >= 5 && !debugOn) {
      debugOn = true;
      render();
    }
  });

  /** パーツのカード。actions は下に並べるボタン */
  function card(item, { equipped = false, selected = false, onClick, extra, actions = [] } = {}) {
    const d = describeItem(item);
    const c = el(onClick ? 'button' : 'div', `part-card${equipped ? ' equipped' : ''}${selected ? ' selected' : ''}`);
    if (onClick) {
      c.type = 'button';
      c.addEventListener('click', onClick);
    }
    c.style.setProperty('--rarity', d.rarity.color);
    const head = el('span', 'part-head');
    const typeLabel = d.kind === 'module' ? `${d.coded ? `${d.typeName}・` : ''}${d.group}系・` : d.coded ? `${d.typeName}・` : '';
    head.append(el('span', 'part-name', d.name), el('span', 'part-meta', `${typeLabel}${d.rarity.name}・Lv${item.ilvl}・重さ${d.weight}`));
    c.append(head);
    for (const line of d.lines) c.append(el('span', line.startsWith('★') ? 'part-line special' : line.startsWith('◆') ? 'part-line implicit' : 'part-line', line));
    if (equipped) c.append(el('span', 'part-badge', '装備中'));
    if (extra) c.append(el('span', 'part-extra', extra));
    if (actions.length) {
      const row = el('span', 'part-actions');
      row.append(...actions);
      c.append(row);
    }
    return c;
  }

  // ---------- 装備 ----------
  function renderEquip(box) {
    const frame = FRAMES[save.frame];
    const lo = computeLoadout(save.items, save.equipped, save.frame);
    const byId = new Map(save.items.map((i) => [i.id, i]));
    const slots = SLOTS.filter((s) => !s.minModules || frame.modules >= s.minModules);
    if (!slots.some((s) => s.key === selectedSlot)) selectedSlot = 'main';

    const dps = Math.round(weaponDps(lo.main) * lo.dmgMul);
    const summary = el('div', 'summary');
    for (const [k, v] of [
      ['機体', frame.name],
      ['主武器 毎秒', dps],
      ['HP', lo.maxHp],
      ['シールド', Math.round(lo.maxShield)],
      ['速さ', Math.round(lo.speed)],
      ['重量', `${lo.weight} / ${Math.round(lo.capacity)}`],
      ['スキル', `${lo.skill.name} ${Math.round(lo.skill.cooldown)}秒`],
    ]) {
      const s = el('span', k === '重量' && lo.overweight ? 'stat over' : 'stat');
      s.append(el('small', '', k), el('b', '', String(v)));
      summary.append(s);
    }
    box.append(summary);
    if (lo.overweight) box.append(el('p', 'warn', '重量オーバー：移動とジャンプが遅くなっています。重量脚にするか、軽いパーツにしてください。'));

    const body = el('div', 'garage-body');
    const eqList = el('div', 'equip-list');
    for (const slot of slots) {
      const item = byId.get(save.equipped[slot.key]);
      const b = btn('', `equip-slot${selectedSlot === slot.key ? ' selected' : ''}`, () => {
        selectedSlot = slot.key;
        render();
      });
      b.append(el('small', '', slot.name));
      if (item) {
        const d = describeItem(item);
        const n = el('b', '', d.name);
        n.style.color = d.rarity.color;
        b.append(n);
      } else {
        b.append(el('b', 'empty', '（なし）'));
      }
      eqList.append(b);
    }

    const kind = slotKind(selectedSlot);
    const otherMods = MODULE_SLOTS.filter((m) => m !== selectedSlot).map((m) => save.equipped[m]);
    let list = save.items.filter((it) => BASES[it.base].kind === kind && !otherMods.includes(it.id)).sort(byRarity);
    const inv = el('div', 'inv');
    if (kind === 'module') {
      // モジュールは種類が多いので系統で絞り込める
      const groups = ['すべて', '攻撃', '防御', '機動', '支援', '経済', '汎用'];
      const row = el('div', 'filter-row');
      for (const gname of groups) {
        const n = gname === 'すべて' ? list.length : list.filter((it) => BASES[it.base].group === gname).length;
        row.append(btn(`${gname} ${n}`, `chip-btn${moduleGroup === gname ? ' active' : ''}`, () => {
          moduleGroup = gname;
          render();
        }));
      }
      inv.append(row);
      if (moduleGroup !== 'すべて') list = list.filter((it) => BASES[it.base].group === moduleGroup);
    }
    inv.append(el('p', 'inv-title', `${SLOTS.find((s) => s.key === selectedSlot).name}の候補（${list.length}）`));
    const grid = el('div', 'inv-list');
    if (['sub', ...MODULE_SLOTS].includes(selectedSlot) && save.equipped[selectedSlot]) {
      grid.append(btn('外す', 'part-card unequip', () => {
        save.equipped[selectedSlot] = null;
        changed();
      }));
    }
    for (const item of list) {
      grid.append(card(item, {
        equipped: save.equipped[selectedSlot] === item.id,
        onClick: () => {
          save.equipped[selectedSlot] = item.id;
          changed();
        },
      }));
    }
    if (!list.length) grid.append(el('p', 'inv-empty', 'この枠に付けられるパーツをまだ持っていません。敵のドロップかショップで手に入ります。'));
    inv.append(grid);
    body.append(eqList, inv);
    box.append(body);
  }

  // ---------- ショップ ----------
  function renderShop(box) {
    const head = el('div', 'tab-head');
    head.append(el('p', 'note', `品ぞろえは出撃するたびに入れ替わります（ショップのレベル ${shopLevel(save)}：勝つほど良い品が並びます）`));
    const rerollCost = 100;
    head.append(btn(`入れ替える（${rerollCost} クレジット）`, 'small-btn', () => {
      save.credits -= rerollCost;
      refreshShop(save);
      changed();
    }, { disabled: save.credits < rerollCost }));
    box.append(head);
    const grid = el('div', 'inv-list');
    if (!save.shop.items.length) grid.append(el('p', 'inv-empty', '売り切れです。次の出撃のあとに入荷します。'));
    for (const item of save.shop.items) {
      const price = shopPrice(item);
      const buy = btn(`買う ${price}`, 'small-btn buy', () => {
        if (save.credits < price) return;
        save.credits -= price;
        save.shop.items = save.shop.items.filter((x) => x !== item);
        addItems(save, [item]);
        changed();
      }, { disabled: save.credits < price });
      grid.append(card(item, { actions: [buy] }));
    }
    box.append(grid);
  }

  // ---------- 分解・強化 ----------
  function renderForge(box) {
    const eq = equippedIds();
    const head = el('div', 'tab-head');
    if (!multi) head.append(el('p', 'note', `パーツを選んで、素材で強化（最大 +${UPGRADE.max}）するか、分解して素材にします。装備中のパーツは分解できません。`));
    // 分解の共通処理（2回押しで実行）
    const dismantle = (list) => {
      const ids = new Set(list.map((b) => b.id));
      save.materials += list.reduce((a, it) => a + dismantleValue(it), 0);
      save.items = save.items.filter((it) => !ids.has(it.id));
      for (const id of ids) picked.delete(id);
      if (ids.has(selectedItem)) selectedItem = null;
      armed = null;
      changed();
    };
    const armedBtn = (key, idle, label, list) => btn(armed === key ? `もう一度押すと分解（${list.length}個）` : label, `small-btn${armed === key ? ' danger' : ''}`, () => {
      if (armed !== key) {
        armed = key;
        render();
        return;
      }
      dismantle(list);
    }, { disabled: !list.length });

    // --- 一括分解：レア度を選ぶ（複数可） ---
    const bulkBox = el('div', 'bulk-box');
    bulkBox.append(el('p', 'bulk-title', '一括分解するレア度'));
    const chips = el('div', 'filter-row');
    RARITIES.forEach((r, i) => {
      const n = save.items.filter((it) => !eq.has(it.id) && rarityIndex(it.rarity) === i).length;
      const b = btn(`${r.name} ${n}`, `chip-btn rarity-chip${bulkRarities.has(i) ? ' active' : ''}`, () => {
        if (bulkRarities.has(i)) bulkRarities.delete(i);
        else bulkRarities.add(i);
        armed = null;
        render();
      });
      b.style.setProperty('--rarity', r.color);
      chips.append(b);
    });
    const keep = btn(`${bulkKeepUpgraded ? '☑' : '☐'} 強化済み（+1以上）は残す`, 'chip-btn', () => {
      bulkKeepUpgraded = !bulkKeepUpgraded;
      armed = null;
      render();
    });
    chips.append(keep);
    bulkBox.append(chips);
    const bulk = save.items.filter((it) => !eq.has(it.id) && bulkRarities.has(rarityIndex(it.rarity)) && !(bulkKeepUpgraded && (it.up ?? 0) > 0));
    const bulkGain = bulk.reduce((a, it) => a + dismantleValue(it), 0);
    const high = bulk.some((it) => rarityIndex(it.rarity) >= 4);
    bulkBox.append(armedBtn('bulk', null, bulkRarities.size ? `選んだレア度を一括分解（${bulk.length}個・素材 +${bulkGain}）` : 'レア度を選んでください', bulk));
    if (high) bulkBox.append(el('p', 'bulk-warn', '⚠ レジェンダリー以上が含まれています'));
    if (!multi) head.append(bulkBox); // 複数選択中はカードを広く見せるため隠す

    // --- 複数選択：カードをタップして選び、まとめて分解 ---
    const multiRow = el('div', 'multi-row');
    multiRow.append(btn(multi ? '複数選択をやめる' : '複数選択', `small-btn${multi ? ' active' : ''}`, () => {
      multi = !multi;
      picked.clear();
      armed = null;
      selectedItem = null;
      render();
    }));
    if (multi) {
      const list = save.items.filter((it) => picked.has(it.id));
      const gain = list.reduce((a, it) => a + dismantleValue(it), 0);
      multiRow.append(el('span', 'multi-count', `${list.length}個選択中・素材 +${gain}`));
      multiRow.append(armedBtn('multi', null, '選んだパーツを分解', list));
      multiRow.append(btn('選択を解除', 'small-btn', () => {
        picked.clear();
        armed = null;
        render();
      }, { disabled: !picked.size }));
    }
    head.append(multiRow);
    if (multi) multiRow.append(el('span', 'multi-hint', 'カードをタップで選択／解除（装備中は不可）'));
    box.append(head);

    const grid = el('div', 'inv-list');
    for (const item of [...save.items].sort(byRarity)) {
      const isEq = eq.has(item.id);
      const sel = selectedItem === item.id;
      const actions = [];
      if (sel) {
        const cost = upgradeCost(item);
        actions.push(btn(cost === null ? '最大まで強化済み' : `強化 +${(item.up ?? 0) + 1}（素材 ${cost}）`, 'small-btn', (e) => {
          e.stopPropagation();
          if (cost === null || save.materials < cost) return;
          save.materials -= cost;
          item.up = (item.up ?? 0) + 1;
          changed();
        }, { disabled: cost === null || save.materials < cost }));
        const key = `dis-${item.id}`;
        actions.push(btn(isEq ? '装備中' : armed === key ? 'もう一度押すと分解' : `分解（素材 +${dismantleValue(item)}）`, `small-btn${armed === key ? ' danger' : ''}`, (e) => {
          e.stopPropagation();
          if (isEq) return;
          if (armed !== key) {
            armed = key;
            render();
            return;
          }
          armed = null;
          save.materials += dismantleValue(item);
          save.items = save.items.filter((x) => x !== item);
          selectedItem = null;
          changed();
        }, { disabled: isEq }));
      }
      if (multi) {
        const on = picked.has(item.id);
        grid.append(card(item, {
          equipped: isEq,
          selected: on,
          extra: isEq ? null : on ? '✔ 選択中' : null,
          onClick: () => {
            if (isEq) return;
            if (on) picked.delete(item.id);
            else picked.add(item.id);
            armed = null;
            render();
          },
        }));
        continue;
      }
      grid.append(card(item, {
        equipped: isEq,
        selected: sel,
        onClick: () => {
          selectedItem = sel ? null : item.id;
          armed = null;
          render();
        },
        actions,
      }));
    }
    box.append(grid);
  }

  /** コア結晶の入手方法（機体・研究の画面に出す） */
  function coreGuide() {
    const box = el('div', 'core-guide');
    box.append(el('p', 'core-guide-title', `◆ コア結晶の入手方法（所持 ${save.cores}）`));
    const ul = document.createElement('ul');
    for (const t of [
      `作戦成功：${1 + CLEAR_CORES}個（ボス撃破 1個＋成功報酬 ${CLEAR_CORES}個）`,
      `エリートを倒す：${Math.round(DROP.eliteCore * 100)}%の確率で1個落とす（紫のひし形）`,
      'イベント：故障した友軍機・墜落した敵の指揮機（2個）・流れの商人・放棄された研究所',
      '作戦に失敗しても、それまでに拾ったコア結晶はなくならない',
    ]) {
      const li = document.createElement('li');
      li.textContent = t;
      ul.append(li);
    }
    box.append(ul);
    return box;
  }

  // ---------- 機体 ----------
  function renderFrames(box) {
    box.append(el('p', 'note', 'コア結晶で新しい機体を解放できます。名前付きの機体は、決められた脅威レベルをクリアすると解放できるようになります。'));
    box.append(coreGuide());
    const grid = el('div', 'frame-list');
    for (const [key, f] of Object.entries(FRAMES)) {
      const owned = save.frames.includes(key);
      const using = save.frame === key;
      const c = el('div', `frame-card${using ? ' using' : ''}`);
      const r = rarityOf(f.rarity);
      c.style.setProperty('--frame', f.palette.B);
      c.style.setProperty('--rarity', r.color);
      const nm = el('b', 'frame-name', rarityIndex(f.rarity) >= 4 ? `《${f.name}》` : f.name);
      c.append(nm, el('span', 'frame-rarity', r.name), el('span', 'frame-desc', f.desc));
      const stats = [
        `HP ×${f.hpMul}`,
        `速さ ×${f.speedMul}`,
        `積載 ${f.capacity >= 0 ? '+' : ''}${f.capacity}`,
        `モジュール ${f.modules}つ`,
      ].join('・');
      c.append(el('span', 'frame-stats', stats));
      const sk = SKILLS[f.skill];
      c.append(el('span', 'frame-skill', `スキル「${sk.name}」${sk.cooldown}秒：${sk.desc}`));
      if (using) c.append(el('span', 'frame-state', '使用中'));
      else if (owned) c.append(btn('この機体にする', 'small-btn', () => {
        save.frame = key;
        changed();
      }));
      else if (f.req && (save.stats.threatCleared ?? 0) < f.req) c.append(el('span', 'frame-lock', `脅威レベル ${f.req} をクリアすると解放できます（コア結晶 ${f.cost}）`));
      else c.append(btn(`解放（コア結晶 ${f.cost}）`, 'small-btn buy', () => {
        if (save.cores < f.cost) return;
        save.cores -= f.cost;
        save.frames.push(key);
        save.frame = key;
        changed();
      }, { disabled: save.cores < f.cost }));
      grid.append(c);
    }
    box.append(grid);
  }

  // ---------- 研究 ----------
  function renderResearch(box) {
    box.append(el('p', 'note', 'コア結晶を使って、出撃をずっと有利にする研究を進めます。機体の解放とコア結晶を取り合うので、計画的に。'));
    box.append(coreGuide());
    const grid = el('div', 'frame-list');
    for (const [key, r] of Object.entries(RESEARCH)) {
      const lv = researchLevel(save, key);
      const max = r.levels.length;
      const c = el('div', 'frame-card research-card');
      c.append(el('b', 'frame-name', r.name), el('span', 'frame-desc', r.desc));
      const pips = el('span', 'pips');
      for (let i = 0; i < max; i++) pips.append(el('i', i < lv ? 'on' : ''));
      c.append(pips);
      if (lv >= max) c.append(el('span', 'frame-state', '完了'));
      else {
        const cost = r.levels[lv];
        c.append(btn(`研究する（コア結晶 ${cost}）`, 'small-btn buy', () => {
          if (save.cores < cost) return;
          save.cores -= cost;
          save.research = { ...save.research, [key]: lv + 1 };
          changed();
        }, { disabled: save.cores < cost }));
      }
      grid.append(c);
    }
    box.append(grid);
  }

  // ---------- デバッグ ----------
  function renderDebug(box) {
    box.append(el('p', 'note', 'テスト用です。好きなパーツや通貨をすぐに手に入れられます（製品版では隠します）。'));
    const form = el('div', 'debug-form');
    const sel = (options, value) => {
      const s = document.createElement('select');
      for (const [v, label] of options) {
        const o = document.createElement('option');
        o.value = v;
        o.textContent = label;
        s.append(o);
      }
      s.value = value;
      return s;
    };
    const baseSel = sel([['', 'ランダム'], ...Object.entries(BASES).map(([k, b]) => [k, b.name])], '');
    const raritySel = sel(RARITIES.map((r) => [r.key, r.name]), 'unique');
    const lvl = document.createElement('input');
    lvl.type = 'number';
    lvl.min = '1';
    lvl.max = '30';
    lvl.value = '10';
    const count = sel([['1', '1個'], ['5', '5個'], ['10', '10個']], '1');
    const label = (t, input) => {
      const l = el('label', 'debug-field');
      l.append(el('small', '', t), input);
      return l;
    };
    const make = (n, rarity, baseKey, ilvl) => {
      const items = [];
      for (let i = 0; i < n; i++) items.push(generateItem(Math.random, { ilvl, rarity: rarityIndex(rarity), baseKey: baseKey || undefined }));
      addItems(save, items);
      const r = RARITIES[rarityIndex(rarity)];
      flash(`${r.name}を${n}個入手しました`);
      changed();
    };
    form.append(
      label('種類', baseSel),
      label('レアリティ', raritySel),
      label('アイテムレベル', lvl),
      label('個数', count),
      btn('生成', 'small-btn buy', () => make(Number(count.value), raritySel.value, baseSel.value, Math.max(1, Math.min(30, Number(lvl.value) || 1)))),
    );
    box.append(form);

    const quick = el('div', 'debug-row');
    quick.append(
      btn('ユニーク×5', 'small-btn', () => make(5, 'unique', '', 10)),
      btn('レジェンダリー×5', 'small-btn', () => make(5, 'legendary', '', 10)),
      btn('全種類のユニーク', 'small-btn', () => {
        addItems(save, Object.keys(BASES).map((k) => generateItem(Math.random, { ilvl: 10, rarity: rarityIndex('unique'), baseKey: k })));
        flash('全種類のユニークを入手しました');
        changed();
      }),
    );
    box.append(quick);

    const money = el('div', 'debug-row');
    money.append(
      btn('クレジット +5000', 'small-btn', () => { save.credits += 5000; changed(); }),
      btn('素材 +500', 'small-btn', () => { save.materials += 500; changed(); }),
      btn('コア結晶 +5', 'small-btn', () => { save.cores += 5; changed(); }),
      btn('機体をすべて解放', 'small-btn', () => { save.frames = Object.keys(FRAMES); changed(); }),
      btn('脅威レベルを最大に', 'small-btn', () => { save.stats.threatCleared = 9; changed(); }),
      btn('ショップを入れ替え（無料）', 'small-btn', () => { refreshShop(save); changed(); }),
    );
    box.append(money);

    const danger = el('div', 'debug-row');
    const key = 'reset';
    danger.append(
      btn(armed === key ? 'もう一度押すとすべて消えます' : 'セーブを初期化', `small-btn danger${armed === key ? ' armed' : ''}`, () => {
        if (armed !== key) {
          armed = key;
          render();
          return;
        }
        armed = null;
        resetSave(save);
        tab = 'equip';
        flash('セーブを初期化しました');
        changed();
      }),
    );
    box.append(danger);
    const msg = el('p', 'debug-msg');
    msg.id = 'debug-msg';
    box.append(msg);
  }

  let flashText = '';
  function flash(t) {
    flashText = t;
  }

  // ---------- 全体 ----------
  function render() {
    const wallet = root.querySelector('#wallet');
    wallet.replaceChildren(
      ...[
        ['クレジット', save.credits],
        ['素材', save.materials],
        ['コア結晶', save.cores],
      ].map(([k, v]) => {
        const s = el('span', 'stat');
        s.append(el('small', '', k), el('b', '', v.toLocaleString()));
        return s;
      }),
    );

    const tabs = [
      ['equip', '装備'],
      ['shop', 'ショップ'],
      ['forge', '分解・強化'],
      ['frames', '機体'],
      ['research', '研究'],
      ...(debugOn ? [['debug', 'デバッグ']] : []),
    ];
    root.querySelector('#garage-tabs').replaceChildren(
      ...tabs.map(([key, name]) => {
        const b = btn(name, `tab${tab === key ? ' active' : ''}`, () => {
          tab = key;
          armed = null;
          render();
        });
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(tab === key));
        return b;
      }),
    );

    const box = root.querySelector('#garage-content');
    const scroll = box.querySelector('.inv-list')?.scrollTop ?? 0;
    const boxScroll = box.dataset.tab === tab ? box.scrollTop : 0;
    box.replaceChildren();
    box.dataset.tab = tab;
    ({ equip: renderEquip, shop: renderShop, forge: renderForge, frames: renderFrames, research: renderResearch, debug: renderDebug })[tab](box);
    const list = box.querySelector('.inv-list');
    if (list) list.scrollTop = scroll; // 操作のたびに一覧の先頭へ戻らないように
    box.scrollTop = boxScroll;
    if (flashText && tab === 'debug') {
      box.querySelector('#debug-msg').textContent = flashText;
      flashText = '';
    }
  }

  return { render };
}
