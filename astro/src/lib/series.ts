/** シリーズどうしの魔法の対応（/blueprint/series の表と、作品ページの「ほかの作品では？」で使う） */
import { MAGICS, chainOfMagic, compareUrl, elById, fxById, gameById, groupOf, type Magic } from './dict';
import { listOf } from './names';

export type Role = { t: string; el: string | null; fx: string; kind?: string };
export type Cell = { ms: Magic[]; sep: '→' | '／'; from?: string };
export const SERIES: [string, string][] = [['dq', 'ドラゴンクエスト'], ['ff', 'FINAL FANTASY'], ['smt', '真・女神転生'], ['persona', 'ペルソナ'], ['mother', 'MOTHER'], ['pokemon', 'ポケモン']];
const fxRole = (fx: string): Role => ({ t: fxById[fx].name, el: null, fx });
export const ROLES: Role[] = [
  ...['fire', 'ice', 'thunder', 'wind', 'water', 'earth', 'light', 'dark'].map((el) => ({ t: `${elById[el].name}の攻撃`, el, fx: 'atk' })),
  ...['heal', 'revive'].map(fxRole), { t: '毒を治す', el: null, fx: 'cure', kind: 'poison' },
  ...['atkup', 'defup', 'spdup', 'atkdown', 'defdown', 'spddown'].map(fxRole),
  { t: '眠らせる', el: null, fx: 'ailment', kind: 'sleep' }, { t: '混乱させる', el: null, fx: 'ailment', kind: 'confuse' }, { t: '魔法を封じる', el: null, fx: 'ailment', kind: 'silence' }, fxRole('death'),
  { t: '魔法を跳ね返す', el: null, fx: 'barrier', kind: 'reflect' }, { t: '町へ移動する', el: null, fx: 'field', kind: 'warp' }, { t: 'ダンジョンから出る', el: null, fx: 'field', kind: 'escape' },
];
export const roleUrl = (r: Role) => compareUrl(r.el, r.fx);

/** 機械的に選ぶと代表的でない名前になるところだけ、名前を決めておく（シリーズ:属性か用途） */
const PICK: Record<string, string[]> = {
  'ff:water': ['ウォータ', 'ウォタラ', 'ウォタガ'], 'pokemon:fire': ['ひのこ', 'かえんほうしゃ', 'だいもんじ'], 'pokemon:ice': ['れいとうビーム', 'ふぶき'],
  'pokemon:thunder': ['でんきショック', '10まんボルト', 'かみなり'], 'pokemon:water': ['みずでっぽう', 'なみのり', 'ハイドロポンプ'],
  'smt:death': ['ムド', 'ムドオン', 'ハマ', 'ハマオン'], 'persona:death': ['ムド', 'ムドオン', 'ハマ', 'ハマオン'],
};
/** そのシリーズの代表的な系統。代表作品になければ、シリーズのほかの作品から（作品名を添える） */
const compute = (id: string, r: Role): Cell | null => {
  const x = listOf(r.el, r.fx, r.kind).find((y) => y.g.id === id);
  if (!x) return null;
  const names = PICK[`${id}:${r.el ?? r.fx}`];
  if (names) {
    const pool = [...x.chains.flat(), ...x.singles, ...x.more], ms = names.map((n) => pool.find((m) => m.name === n)).filter((m): m is Magic => !!m);
    const from = [...new Set(ms.map((m) => m.game))].filter((g) => g !== id).map((g) => gameById[g].short).join('・');
    if (ms.length) return { ms, sep: '／', from: from || undefined };
  }
  if (!x.inRep) { const g = x.more[0].game; return { ms: x.more.filter((m) => m.game === g).slice(0, 3), sep: '／', from: gameById[g].short }; }
  if (x.chains[0]) return { ms: x.chains[0], sep: '→' };
  return x.singles.length ? { ms: x.singles.slice(0, 2), sep: '／' } : { ms: x.all[0], sep: '→' };
};
const cache = new Map<string, Cell | null>();
export const seriesCell = (id: string, r: Role) => {
  const k = [id, r.el, r.fx, r.kind].join('|');
  if (!cache.has(k)) cache.set(k, compute(id, r));
  return cache.get(k)!;
};

/** 作品ページ用：その作品にある働きごとに、ほかのシリーズでの呼び名を並べる */
export const rolesOfGame = (gid: string) => {
  const own = MAGICS.filter((m) => m.game === gid), cols = SERIES.filter(([id]) => id !== groupOf(gid)).slice(0, 4);
  const rows = ROLES.flatMap((r) => {
    const hit = own.filter((m) => m.el === r.el && m.fx === r.fx && (!r.kind || m.kind === r.kind));
    if (!hit.length) return [];
    const first = hit.find((m) => m.tier === 1 && (m.line ?? 'base') === 'base') ?? hit[0];
    return [{ r, ms: chainOfMagic(first), cells: cols.map(([id]) => seriesCell(id, r)) }];
  });
  return { cols, rows };
};
