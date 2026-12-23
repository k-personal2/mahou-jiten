// src/data の整合性チェック（build の前に実行）。エラーがあれば終了コード1
import { readFileSync } from 'node:fs';

const load = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), 'utf8'));
const [games, magics, systems, elements, effects, catalog] = ['games', 'magics', 'systems', 'elements', 'effects', 'catalog'].map(load);

const errors = [], warns = [];
const gameIds = new Set(games.map((g) => g.id)), elIds = new Set(elements.map((e) => e.id));
const fxById = Object.fromEntries(effects.map((f) => [f.id, f]));
const SCOPES = new Set(['単体', 'グループ', '全体', '自分']);

const dup = (list, key, label) => {
  const seen = new Set();
  list.forEach((x) => { if (seen.has(x[key])) errors.push(`${label} の ${key} が重複: ${x[key]}`); seen.add(x[key]); });
};
dup(games, 'id', 'games'); dup(games, 'slug', 'games'); dup(magics, 'id', 'magics');

games.forEach((g) => { if (!systems[g.id]) errors.push(`systems に ${g.id} がない`); });
// シリーズの各作品は、代表作品（group を持たない作品）を指す
games.forEach((g) => {
  if (!g.group) return;
  const r = games.find((x) => x.id === g.group);
  if (!r) errors.push(`games.${g.id}: group ${g.group} が存在しない`);
  else if (r.group) errors.push(`games.${g.id}: group の先 ${g.group} も各作品になっている（代表を指す）`);
});
Object.keys(systems).forEach((k) => { if (!gameIds.has(k)) errors.push(`systems.${k} に対応する作品がない`); });

const srcOk = (src, where) => {
  if (!src?.length) return false;
  src.forEach((s) => { if (!s.title || !/^https?:\/\//.test(s.url ?? '')) errors.push(`${where} の出典が不正: ${JSON.stringify(s)}`); });
  return true;
};

let noSrc = 0;
magics.forEach((m) => {
  const w = `magic ${m.id}`;
  if (!/^[a-z0-9-]+$/.test(m.id)) errors.push(`${w}: id は小文字英数とハイフンのみ`);
  if (!gameIds.has(m.game)) errors.push(`${w}: 未定義の作品 ${m.game}`);
  if (!fxById[m.fx]) errors.push(`${w}: 未定義の用途 ${m.fx}`);
  if (m.fx === 'atk' && !elIds.has(m.el)) errors.push(`${w}: 攻撃魔法には属性が必要（${m.el}）`);
  if (m.fx !== 'atk' && m.el !== null) errors.push(`${w}: 攻撃以外の用途は el を null にする（横断比較に出なくなるため）`);
  if (m.kind && fxById[m.fx]?.kinds && !fxById[m.fx].kinds[m.kind]) errors.push(`${w}: ${m.fx} に未定義の kind ${m.kind}`);
  if (m.scope != null && !SCOPES.has(m.scope)) errors.push(`${w}: scope は ${[...SCOPES].join('/')} のいずれか（${m.scope}）`);
  if (!Number.isInteger(m.tier) || m.tier < 1) errors.push(`${w}: tier は1以上の整数`);
  if (m.cost != null && (typeof m.cost !== 'string' || !m.cost.trim())) errors.push(`${w}: cost は空でない文字列`);
  if (m.users != null && (!Array.isArray(m.users) || m.users.some((u) => typeof u !== 'string' || !u.trim()))) errors.push(`${w}: users は文字列の配列`);
  if (!srcOk(m.src, w)) noSrc++;
});

// 系統内の段階が 1,2,3… と欠けずに並んでいるか
const chains = new Map();
magics.forEach((m) => {
  const k = [m.game, m.el, m.fx, m.kind ?? '', m.series ?? '', m.line ?? 'base'].join('|');
  chains.set(k, [...(chains.get(k) ?? []), m]);
});
chains.forEach((list, k) => {
  const tiers = list.map((m) => m.tier).sort((a, b) => a - b);
  if (tiers.some((t, i) => t !== i + 1)) errors.push(`系統 ${k} の段階が連番でない: ${list.map((m) => `${m.name}=${m.tier}`).join(', ')}`);
});

Object.entries(systems).forEach(([k, s]) => {
  if (!s.overview || !Array.isArray(s.rules)) errors.push(`systems.${k}: overview と rules は必須`);
  if (s.src) srcOk(s.src, `systems.${k}`);
  else warns.push(`systems.${k}: 出典なし`);
  Object.keys(s.elementNames ?? {}).forEach((e) => { if (!elIds.has(e)) errors.push(`systems.${k}.elementNames: 未定義の属性 ${e}`); });
});

catalog.forEach((c) => c.items.forEach((it) => { if (it.game && !gameIds.has(it.game)) errors.push(`catalog: 未定義の作品 ${it.game}`); }));
games.forEach((g) => { if (!g.group && !catalog.some((c) => c.items.some((it) => it.game === g.id))) warns.push(`catalog に ${g.id} がない（作品一覧に出ない）`); });

// 作品ページの Amazon リンク（asin か検索語 q のどちらか一方）
games.forEach((g) => (g.shop ?? []).forEach((x, i) => {
  const w = `games.${g.id}.shop[${i}]`;
  if (!x.label?.trim()) errors.push(`${w}: label がない`);
  if (!x.asin === !x.q) errors.push(`${w}: asin と q はどちらか一方だけ`);
  if (x.asin && !/^[A-Z0-9]{10}$/.test(x.asin)) errors.push(`${w}: asin は英大文字と数字の10桁（${x.asin}）`);
}));

// 最初の発売日と機種（tools/research/RELEASE-SPEC.md。機種名はここの表記にそろえる）
const PLATFORMS = new Set([
  'Apple II', 'ファミリーコンピュータ', 'スーパーファミコン', 'ゲームボーイ', 'ゲームボーイアドバンス', 'PCエンジン SUPER CD-ROM²', 'メガドライブ', 'メガCD',
  'セガサターン', 'プレイステーション', 'プレイステーション2', 'プレイステーション3', 'PlayStation 4', 'PlayStation 5', 'ニンテンドー64',
  'ニンテンドーDS', 'ニンテンドー3DS', 'Wii', 'Nintendo Switch', 'Windows', 'Xbox Series X|S',
]);
games.forEach((g) => {
  const r = g.release, w = `games.${g.id}.release`;
  if (!r) return errors.push(`${w} がない`);
  const [y, mo, d] = (r.date ?? '').split('-').map(Number);
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(r.date ?? '') || y < 1975 || y > new Date().getFullYear() || (mo && (mo < 1 || mo > 12)) || (d && new Date(y, mo - 1, d).getDate() !== d))
    errors.push(`${w}.date は YYYY-MM-DD・YYYY-MM・YYYY のいずれか（${r.date}）`);
  if (!r.platforms?.length) errors.push(`${w}.platforms がない`);
  r.platforms?.forEach((p) => { if (!PLATFORMS.has(p)) errors.push(`${w}: 未定義の機種 ${p}（validate-data.mjs の PLATFORMS に足す）`); });
  if (!srcOk(r.src, w)) errors.push(`${w}: 出典がない`);
});

// 魔法世界の設計図：段階の付け方（stages.json は tools/merge-stages.mjs で作る）
const [stages, stageDoc] = ['stages', 'stage-types'].map(load);
const stTypes = new Set(stageDoc.types.map((t) => t.id)), scTypes = new Set(stageDoc.scopeTypes.map((t) => t.id));
const hasName = (gid, n) => magics.some((m) => m.game === gid && m.name === n);
const namesOk = (gid, names, where) => names.forEach((n) => { if (!hasName(gid, n)) errors.push(`${where}: ${gid} に「${n}」がない`); });
games.forEach((g) => { if (!stages[g.id]) errors.push(`stages に ${g.id} がない`); });
Object.entries(stages).forEach(([k, s]) => {
  if (!gameIds.has(k)) errors.push(`stages.${k} に対応する作品がない`);
  if (!stTypes.has(s.primary)) errors.push(`stages.${k}: 未定義の型 ${s.primary}`);
  s.secondary.forEach((t) => { if (!stTypes.has(t)) errors.push(`stages.${k}: 未定義の型 ${t}`); });
  if (!scTypes.has(s.scope.type)) errors.push(`stages.${k}: 未定義の範囲の型 ${s.scope.type}`);
  s.examples.forEach((e) => namesOk(k, e.names, `stages.${k} の例`));
  s.scope.examples.forEach((e) => namesOk(k, e, `stages.${k} の範囲の例`));
});
stageDoc.types.forEach((t) => { if (t.sample && !stages[t.sample]?.examples.length) errors.push(`stage-types.${t.id}: sample ${t.sample} に例がない`); });
stageDoc.notes.forEach((n) => n.refs.forEach((r) => { if (!gameIds.has(r.game)) errors.push(`stage-types の読みどころ: 未定義の作品 ${r.game}`); else namesOk(r.game, r.names, `読みどころ「${n.title}」`); }));

// 比較ページの解説（compare-notes）と、Google に出す魔法の候補（google-magic）
const notes = load('compare-notes'), magicIds = new Set(magics.map((m) => m.id));
const linkIds = new Set([...elIds, ...Object.keys(fxById), 'naming', 'same-name', 'series', 'tier']);
if (!/^\d{4}-\d{2}-\d{2}$/.test(notes.updated)) errors.push(`compare-notes: updated は YYYY-MM-DD（${notes.updated}）`);
Object.entries(notes.pages).forEach(([id, p]) => {
  const w = `compare-notes.${id}`, isEl = elIds.has(id), kinds = fxById[id]?.kinds ?? {};
  if (!isEl && !fxById[id]) errors.push(`${w}: 未定義の属性・用途`);
  const pool = magics.filter((m) => (isEl ? m.fx === 'atk' && m.el === id : m.fx === id));
  const texts = [p.scope, p.tip, ...p.reads.flatMap((r) => [r.t, r.b]), ...(p.families ?? []).map((f) => f.b), ...Object.values(p.kinds ?? {}).filter((v) => typeof v === 'string')].filter(Boolean);
  texts.forEach((x) => {
    [...x.matchAll(/\{([a-z0-9]+):([^}]+)\}/g)].forEach(([, g, n]) => { if (!hasName(g, n)) errors.push(`${w}: ${g} に「${n}」がない`); });
    [...x.matchAll(/\[\[([^\]]+)\]\]/g)].forEach(([, k]) => { if (!linkIds.has(k)) errors.push(`${w}: リンク先 ${k} がない`); });
  });
  (p.families ?? []).forEach((f) => { const rx = new RegExp(f.re); if (!pool.some((m) => rx.test(m.name))) errors.push(`${w}: 型「${f.t}」に合う名前がない`); });
  Object.keys(p.kinds ?? {}).forEach((k) => { if (!kinds[k]) errors.push(`${w}: 未定義の kind ${k}`); });
});
load('google-magic').ids.forEach((id) => { if (!magicIds.has(id)) errors.push(`google-magic: ${id} がない`); });

if (noSrc) warns.push(`出典のない魔法 ${noSrc} 件`);
warns.forEach((w) => console.warn('⚠ ' + w));
if (errors.length) {
  errors.forEach((e) => console.error('✗ ' + e));
  console.error(`\n${errors.length} 件のエラー`);
  process.exit(1);
}
console.log(`✓ data ok: ${games.length}作品 / ${magics.length}魔法`);
