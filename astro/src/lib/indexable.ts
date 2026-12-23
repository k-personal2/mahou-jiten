/**
 * Google の検索結果に出すページの判定。ここ1か所で決める。
 * - noindex：Base.astro が hiddenFromGoogle() を見て <meta name="googlebot" content="noindex"> を出す（Bing などには出したまま）
 * - サイトマップ：astro.config.mjs が、できあがった HTML に noindex が入っているかどうかで絞る（判定は二重に書かない）
 *
 * 経緯：2026-10-24 に Google の登録が 2,027 → 602 に減り、検索での表示がほぼ0になった。文章の短いページが数千本あると
 * サイト全体の評価が下がるため、Google には中身のあるページ（比較・作品・読みもの）だけを出す。
 */
import { PAGE_MAGICS, compareRows, fxById, groupOf, magicById, type Magic } from './dict';
import { jaPath } from './i18n';
import googleMagic from '../data/google-magic.json';

/** 英語版（/en/ 以下。日本語版の機械翻訳）を Google に出すか */
export const EN_TO_GOOGLE = false;

/** 魔法ページを Google に出すか。true にすると、下の条件をすべて満たすページだけが出る */
export const MAGIC_TO_GOOGLE = false;
/** 条件1：ほかの作品での呼び名（魔法ページの「他作品では？」の行）がこの件数以上。2件以上は全体の95%なので、これだけでは絞れない */
export const MIN_OTHER_NAMES = 2;
/** 条件2：検索で見られた実績のあるページ（google-magic.json） */
const PROVEN = new Set(googleMagic.ids);

/** 他作品の同じ役割の系統（属性×用途。細分類がある用途は同じ細分類）。魔法ページの「他作品では？」と同じ数え方 */
export const othersOf = (m: Magic) =>
  compareRows(m.el, m.fx).filter((r) => (!fxById[m.fx].kinds || r.kind === (m.kind ?? null)) && r.g.id !== groupOf(m.game));

const magicOpen = (m?: Magic) => !!m && MAGIC_TO_GOOGLE && PROVEN.has(m.id) && othersOf(m).length >= MIN_OTHER_NAMES;
/** Google に出す魔法 */
export const googleMagics = () => PAGE_MAGICS.filter(magicOpen);

/** そのページを Google の検索結果から外すか（path は /magic/dq-hyado のようなサイト内のパス） */
export const hiddenFromGoogle = (path?: string): boolean => {
  if (!path) return false;
  const p = jaPath(path);
  if (p !== path && !EN_TO_GOOGLE) return true;
  const id = p.match(/^\/magic\/([^/]+)$/)?.[1];
  if (id) return !magicOpen(magicById[id]);
  // 魔法の索引は、並んでいるページを Google に出していない間は出さない
  return p === '/magic' && !MAGIC_TO_GOOGLE;
};
