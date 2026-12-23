/**
 * 魔法の「名前」そのものを数える：文字の種類・長さ・濁音・最初の音・作品をまたぐ同じ名前。
 * 比較ページ（CompareView）・作品ページ・魔法ページ・読みもの（/blueprint/naming、/blueprint/same-name）で使う。
 * ページに出す数字は文章に書き込まず、必ずここから出す（データが増えても食い違わない）
 *
 * 数え方：1作品1名前で1つ（同じ作品に同じ名前の魔法が複数あっても1回）。読みは kana、なければ名前がかなだけのもの。
 */
import {
  MAGICS, REP_GAMES, gameById, elById, fxById, groupOf, seriesGames, canonicalOf, chainsOf, chainOfMagic, compareRows, magicUrl, compareUrl, searchTitleOf,
  type Game, type Magic,
} from './dict';

const REP = new Set(REP_GAMES.map((g) => g.id));
const uniq = <T,>(xs: T[], key: (x: T) => string) => [...new Map(xs.map((x) => [key(x), x])).values()];
/** 1作品1名前にそろえる */
export const namesOf = (ms: Magic[]) => uniq(ms, (m) => `${m.game}|${m.name}`);
/** 代表作品の魔法の名前（全体の平均と比べるときの母数） */
export const REP_NAMES = namesOf(MAGICS.filter((m) => REP.has(m.game)));

// ---------- 読みと音
const hira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
/** ひらがなの読み。漢字や記号が残る（読みの分からない）ものは null */
export const kanaOf = (m: Pick<Magic, 'name' | 'kana'>) => {
  const r = hira((m.kana ?? m.name).replace(/[・=＝\s！？!?～〜&＆、。「」]/g, ''));
  return /^[ぁ-ゔー]+$/.test(r) ? r : null;
};
/** 音の数（拍）。小さい「ゃゅょぁぃぅぇぉ」は前の字と合わせて1つ、「っ」「ん」「ー」は1つと数える */
export const moraOf = (r: string) => [...r].filter((c) => !/[ぁぃぅぇぉゃゅょゎ]/.test(c)).length;
const VOICED = /[がぎぐげござじずぜぞだぢづでどばびぶべぼゔ]/;
/** 濁点の付く音の数 */
export const voicedOf = (r: string) => [...r].filter((c) => VOICED.test(c)).length;

const ROWS: [string, string][] = [
  ['ア', 'ぁあぃいぅうゔぇえぉお'], ['カ', 'かがきぎくぐけげこご'], ['サ', 'さざしじすずせぜそぞ'], ['タ', 'ただちぢっつづてでとど'], ['ナ', 'なにぬねの'],
  ['ハ', 'はばぱひびぴふぶぷへべぺほぼぽ'], ['マ', 'まみむめも'], ['ヤ', 'ゃやゅゆょよ'], ['ラ', 'らりるれろ'], ['ワ', 'ゎわをん'],
];
export const rowOf = (r: string) => ROWS.find(([, cs]) => cs.includes(r[0]))?.[0] ?? null;
/** 最初の音の行ごとの割合 */
const rowShares = (ms: Magic[]) => {
  const rs = namesOf(ms).map(kanaOf).filter((r): r is string => !!r), m = new Map<string, number>();
  rs.forEach((r) => { const k = rowOf(r); if (k) m.set(k, (m.get(k) ?? 0) + 1); });
  return new Map([...m].map(([k, n]) => [k, n / (rs.length || 1)]));
};

// ---------- 集計
export type NameStats = { n: number; read: number; voiced: number; head: number; mora: number; kanji: number; row: { name: string; share: number } | null };
/** 名前の集まりの特徴。voiced：濁音を含む割合、head：濁音で始まる割合、mora：平均の長さ、kanji：漢字を含む割合、row：いちばん多い最初の音の行 */
export const statsOf = (ms: Magic[]): NameStats => {
  const xs = namesOf(ms), rs = xs.map(kanaOf).filter((r): r is string => !!r), n = rs.length || 1;
  const top = [...rowShares(ms)].sort((a, b) => b[1] - a[1])[0];
  return {
    n: xs.length, read: rs.length,
    voiced: rs.filter((r) => VOICED.test(r)).length / n,
    head: rs.filter((r) => VOICED.test(r[0])).length / n,
    mora: rs.reduce((a, r) => a + moraOf(r), 0) / n,
    kanji: xs.filter((m) => /[一-龠々]/.test(m.name)).length / (xs.length || 1),
    row: top ? { name: top[0], share: top[1] } : null,
  };
};
/** 収録している代表作品すべての平均（比べる基準） */
export const BASE_STATS = statsOf(REP_NAMES);
const BASE_ROWS = rowShares(REP_NAMES);
export const pct = (x: number) => `${Math.round(x * 100)}%`;
/** 全体で、その行（ア・カ…）から始まる名前の割合 */
export const baseRowShare = (row: string) => BASE_ROWS.get(row) ?? 0;

// ---------- 作品をまたぐ同じ名前
export type SharedName = { name: string; games: Game[]; magic: Magic };
/** 2つ以上の作品にある名前（作品の多い順） */
export const sharedNames = (ms: Magic[]): SharedName[] => {
  const m = new Map<string, SharedName>();
  ms.forEach((x) => {
    const s = m.get(x.name) ?? { name: x.name, games: [], magic: x };
    const g = gameById[x.game];
    if (!s.games.includes(g)) s.games.push(g);
    m.set(x.name, s);
  });
  return [...m.values()].filter((s) => s.games.length > 1).sort((a, b) => b.games.length - a.games.length);
};
const byName = new Map<string, Magic[]>();
REP_NAMES.forEach((m) => byName.set(m.name, [...(byName.get(m.name) ?? []), m]));
/** ほかの代表作品（同じシリーズを除く）にある、同じ名前の魔法 */
export const sameNameOf = (m: Magic) => (byName.get(m.name) ?? []).filter((x) => x.game !== groupOf(m.game));
/** 代表作品すべてで、2作品以上にある名前 */
export const SHARED = sharedNames(REP_NAMES);

/** 役割（属性×用途）。「炎の攻撃」「回復」のように短く言う */
export const roleKey = (m: Magic) => (m.fx === 'atk' ? `atk:${m.el}` : m.fx);
export const roleName = (m: Magic) => {
  if (m.fx !== 'atk') return m.fx === 'misc' ? fxById.misc.kinds?.[m.kind ?? ''] ?? 'その他' : fxById[m.fx].name;
  return m.el === 'none' ? '無属性の攻撃' : `${elById[m.el!].name}の攻撃`;
};
/** 同じ名前なのに、作品によって役割が違う魔法（作品の多い順。「その他」どうしの違いは数えない） */
export const TWISTED = SHARED.map((s) => {
  const uses = byName.get(s.name)!;
  const roles = [...new Set(uses.map(roleKey))].map((k) => ({ key: k, uses: uses.filter((m) => roleKey(m) === k) })).sort((a, b) => b.uses.length - a.uses.length);
  return { ...s, uses, roles };
}).filter((s) => s.roles.length > 1);

// ---------- 段階が上がると、名前はどう変わるか（代表作品の、読みの分かる2段以上の系統）
const chains = (() => {
  const seen = new Set<string>(), out: { m: Magic; r: string }[][] = [];
  MAGICS.filter((m) => REP.has(m.game)).forEach((m) => {
    const c = chainOfMagic(m);
    if (c.length < 2 || seen.has(c[0].id)) return;
    seen.add(c[0].id);
    const rs = c.map((x) => ({ m: x, r: kanaOf(x) }));
    if (rs.every((x) => x.r)) out.push(rs as { m: Magic; r: string }[]);
  });
  return out;
})();
export const TIER_NAMES = (() => {
  const cmp = (f: (r: string) => number) => {
    const d = chains.map((c) => f(c[c.length - 1].r) - f(c[0].r));
    return { up: d.filter((x) => x > 0).length, same: d.filter((x) => x === 0).length, down: d.filter((x) => x < 0).length };
  };
  const three = chains.filter((c) => c.length >= 3), avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return {
    n: chains.length, length: cmp(moraOf), voiced: cmp(voicedOf),
    /** 3段以上ある系統の、1〜3段目の平均 */
    three: { n: three.length, mora: [0, 1, 2].map((i) => avg(three.map((c) => moraOf(c[i].r)))), voiced: [0, 1, 2].map((i) => avg(three.map((c) => voicedOf(c[i].r)))) },
  };
})();

// ---------- 比較ページの一覧（作品ごと）
/** 1作品ぶん。chains：段階のある系統（基本）/ singles：1種だけの魔法 / all：全体版の系統 / more：シリーズのほかの作品だけにある名前 */
export type ListGame = { g: Game; chains: Magic[][]; singles: Magic[]; all: Magic[][]; more: Magic[]; inRep: boolean };
/** 属性×用途（細分類）の魔法を、代表作品ごとにまとめる。kind：undefined はすべて、null は細分類なし */
export const listOf = (el: string | null, fx: string, kind?: string | null): ListGame[] => REP_GAMES.map((g) => {
  const pick = (line: string) => chainsOf(g.id, el, fx, line).filter((c) => kind === undefined || c.kind === kind).map((c) => c.list);
  const base = pick('base'), all = pick('all');
  const vars = seriesGames(g.id).filter((x) => x.group).map((x) => x.id);
  const more = MAGICS.filter((m) => vars.includes(m.game) && m.el === el && m.fx === fx && (kind === undefined || (m.kind ?? null) === kind) && canonicalOf(m) === m);
  return { g, chains: base.filter((l) => l.length > 1), singles: base.filter((l) => l.length === 1).flat(), all, more, inRep: base.length + all.length > 0 };
}).filter((x) => x.inRep || x.more.length);
/** 一覧に出る代表作品の魔法（単体・全体） */
export const listMagics = (list: ListGame[]) => list.flatMap((x) => [...x.chains.flat(), ...x.singles, ...x.all.flat()]);
/** 細分類（眠らせる・毒にする…）ごとの一覧。作品の少ない細分類は minor にまとめる。細分類のない用途は null */
export const kindLists = (el: string | null, fx: string, min = 3) => {
  const kinds = Object.keys(fxById[fx].kinds ?? {});
  if (!kinds.length) return null;
  const all = [...kinds, null].map((kind) => ({ kind, list: listOf(el, fx, kind) })).filter((x) => x.list.some((y) => y.inRep))
    .map((x) => ({ ...x, n: x.list.filter((y) => y.inRep).length }));
  const kinded = all.reduce((a, x) => a + (x.kind ? x.n : 0), 0) > all.reduce((a, x) => a + x.n, 0) / 2;
  // 細分類が主の用途（状態異常など）では、細分類なしは「そのほか」へ。そうでなければ（攻撃力アップなど）基本形として先頭へ
  const main = all.filter((x) => (x.kind ? x.n >= min : !kinded));
  return { main: main.sort((a, b) => Number(!!a.kind) - Number(!!b.kind)), minor: all.filter((x) => !main.includes(x)) };
};

export type IndexItem = { name: string; magic: Magic; games: number };
/** 同じ名前を1つにまとめ、使っている作品（シリーズは1つ）を数える */
const group = (ms: Magic[]): IndexItem[] => {
  const m = new Map<string, { magic: Magic; gs: Set<string> }>();
  ms.forEach((x) => { const it = m.get(x.name) ?? { magic: x, gs: new Set<string>() }; it.gs.add(groupOf(x.game)); m.set(x.name, it); });
  return [...m].map(([name, it]) => ({ name, magic: it.magic, games: it.gs.size }));
};
const collator = new Intl.Collator('ja');
/** 索引で引くときの読み。記号・括弧を外し、先頭の1文字で行を決める（レベル5デス・ライフアップα のように後ろに記号があってもよい） */
const sortKey = (m: Magic) => hira((m.kana ?? m.name).normalize('NFKC').replace(/^[^ぁ-ゔァ-ヶ一-龠々A-Za-z0-9]+/, ''));
/** 五十音順の索引。A〜Z・数字・記号で始まる名前と、読みを確かめられていない漢字の名前は最後に分ける */
export const kanaIndex = (ms: Magic[]): { row: string; items: IndexItem[] }[] => {
  const rowName = (m: Magic) => { const k = sortKey(m), r = k ? rowOf(k) : null; return r ? `${r}行` : /^[一-龠々]/.test(k) ? '漢字' : 'A〜Z・記号'; };
  const items = group(ms).map((it) => ({ ...it, key: sortKey(it.magic), row: rowName(it.magic) }))
    .sort((a, b) => collator.compare(a.key, b.key) || collator.compare(a.name, b.name));
  return [...ROWS.map(([r]) => `${r}行`), 'A〜Z・記号', '漢字'].map((row) => ({ row, items: items.filter((it) => it.row === row) })).filter((x) => x.items.length);
};

/** 魔法の索引ページ（/magic）：1つずつ五十音順に並べ、行で区切る */
export const magicsByKana = (ms: Magic[]) => {
  const rowName = (k: string) => { const r = k ? rowOf(k) : null; return r ? `${r}行` : /^[一-龠々]/.test(k) ? '漢字（読みの資料なし）' : 'A〜Z・数字・記号'; };
  const items = ms.map((m) => ({ m, key: sortKey(m) })).sort((a, b) => collator.compare(a.key, b.key) || collator.compare(a.m.name, b.m.name));
  const rows = new Map<string, Magic[]>([...ROWS.map(([r]) => `${r}行`), 'A〜Z・数字・記号', '漢字（読みの資料なし）'].map((r) => [r, []]));
  items.forEach(({ m, key }) => rows.get(rowName(key))!.push(m));
  return [...rows].filter(([, l]) => l.length).map(([row, list]) => ({ row, list }));
};

/** 正規表現に合う名前（作品の多い順）と、使っている作品の数 */
export const familyOf = (ms: Magic[], re: string) => {
  const rx = new RegExp(re), hit = ms.filter((m) => rx.test(m.name));
  return { games: new Set(hit.map((m) => m.game)).size, items: group(hit).sort((a, b) => b.games - a.games) };
};

// ---------- 解説文（compare-notes.json と読みもの）
export type Seg = { text: string; href?: string; spell?: boolean };
/** 読みものへのリンク（解説文では [[naming]] のように書く） */
export const ARTICLES: Record<string, { title: string; href: string }> = {
  naming: { title: '魔法の名前に多い音と長さ', href: '/blueprint/naming' },
  'same-name': { title: '同じ名前なのに違う魔法', href: '/blueprint/same-name' },
  series: { title: 'シリーズ別・魔法の対応表', href: '/blueprint/series' },
  tier: { title: '魔法の段階の付け方', href: '/blueprint/tier' },
};
/**
 * 解説文を、リンク付きの部分に分ける。
 * {作品id:魔法名} → 魔法ページへのリンク / [[属性か用途のid・読みもの]] → 比較ページか読みものへのリンク。
 * 書いた名前がデータにあるかは scripts/validate-data.mjs が確かめる
 */
export const rich = (text: string): Seg[] => text.split(/(\{[a-z0-9]+:[^}]+\}|\[\[[a-z-]+\]\])/).filter(Boolean).map((s) => {
  const sp = s.match(/^\{([a-z0-9]+):([^}]+)\}$/);
  if (sp) { const m = MAGICS.find((x) => x.game === sp[1] && x.name === sp[2]); return { text: sp[2], href: m && magicUrl(m), spell: true }; }
  const pg = s.match(/^\[\[([a-z-]+)\]\]$/)?.[1];
  if (!pg) return { text: s };
  if (ARTICLES[pg]) return { text: ARTICLES[pg].title, href: ARTICLES[pg].href };
  const el = elById[pg] ? pg : null, fx = el ? 'atk' : pg;
  return { text: searchTitleOf(el, fx), href: compareUrl(el, fx) };
});
/** 比較ページの作品数（代表作品） */
export const gamesOfPage = (id: string) => new Set((elById[id] ? compareRows(id, 'atk') : compareRows(null, id)).map((r) => r.g.id)).size;
/**
 * 解説文の %…% を、いまのデータで数えた値に置き換える。
 * %voiced% 濁音を含む割合 / %head% 濁音で始まる割合 / %mora% 平均の長さ / %row% いちばん多い最初の音 / %rowShare% その割合（all… は魔法全体の値）/ %n:fire% そのページの作品数
 */
export const fillStats = (text: string, st: NameStats) => text.replace(/%([a-zA-Z]+)(?::([a-z]+))?%/g, (_, k: string, id?: string) => {
  const r = st.row ?? { name: '', share: 0 };
  const v: Record<string, string> = {
    voiced: pct(st.voiced), allVoiced: pct(BASE_STATS.voiced), head: pct(st.head), allHead: pct(BASE_STATS.head),
    mora: st.mora.toFixed(1), allMora: BASE_STATS.mora.toFixed(1), row: `${r.name}行`, rowShare: pct(r.share), allRowShare: pct(baseRowShare(r.name)),
  };
  if (k === 'n' && id) return `${gamesOfPage(id)}作品`;
  if (!v[k]) throw new Error(`解説文の %${k}% が分かりません`);
  return v[k];
});
