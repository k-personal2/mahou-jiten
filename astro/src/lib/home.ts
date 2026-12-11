/**
 * トップページ（/ と英語版の /en）で並べるデータ。どちらも同じ魔法・同じ件数を出すため、選び方はここ1か所にまとめる。
 * 表示する文言は各ページ側で持つ
 */
import {
  EL, FX, PAGE_MAGICS, REP_GAMES, NAMING, STAGE_DOC, elById, chainOfMagic, leadParts,
  compareRows, compareUrl, magicUrl, todayMagic,
} from './dict';

// ヒーローの対訳表：タブで切り替える属性・用途と、各作品の系統の最初の名前（表は先頭の作品だけ。続きは比較ページで）
export const HERO_START = 'ice';
const HERO_ROWS = 8;
export const heroTabs = ([
  { key: 'fire', el: 'fire', fx: 'atk' },
  { key: 'ice', el: 'ice', fx: 'atk' },
  { key: 'thunder', el: 'thunder', fx: 'atk' },
  { key: 'wind', el: 'wind', fx: 'atk' },
  { key: 'heal', el: null, fx: 'heal' },
] as const).map((t) => {
  const rows = compareRows(t.el, t.fx).filter((r, i, a) => a.findIndex((x) => x.g.id === r.g.id) === i);
  return {
    ...t, E: t.el ? elById[t.el] : null, href: compareUrl(t.el, t.fx), nGames: rows.length,
    rows: rows.slice(0, HERO_ROWS).map(({ g, list }) => ({ g, first: list[0], upper: list.slice(1) })),
  };
});

// 今日の魔法（ビルド日で決まる）と、その系統
export const today = todayMagic();
export const todayLead = leadParts(today);
export const todayChain = chainOfMagic(today).map((m) => ({ m, href: magicUrl(m), cur: m.id === today.id }));

// 読みもの：段階の付け方・魔法の呼び方（既にあるページ）
export const reading = {
  tierTypes: STAGE_DOC.types.length,
  tierGames: REP_GAMES.length,
  namingTerms: NAMING.length,
};

// 探す：属性（収録のあるものだけ）、攻撃以外の用途、先頭の作品
export const findEls = EL.filter((e) => PAGE_MAGICS.some((m) => m.el === e.id && m.fx === 'atk'));
export const findFx = FX.filter((f) => f.id !== 'atk');
export const findGames = REP_GAMES.slice(0, 5);

/** 属性・用途で探す（/element）：属性・用途ごとに、各作品の系統の最初の名前（重複なし） */
const firstsOf = (el: string | null, fx: string) => {
  const rows = compareRows(el, fx);
  return { nGames: new Set(rows.map((r) => r.g.id)).size, names: [...new Set(rows.map((r) => r.list[0]))].filter((m, i, a) => a.findIndex((x) => x.name === m.name) === i) };
};
export const findElRows = EL.map((e) => ({ e, href: compareUrl(e.id, 'atk'), ...firstsOf(e.id, 'atk') }));
export const findFxRows = FX.filter((f) => f.id !== 'atk').map((f) => ({ f, href: compareUrl(null, f.id), ...firstsOf(null, f.id) }));
