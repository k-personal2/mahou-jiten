/** 比較ページの解説文（data/compare-notes.json）。書き方は lib/names.ts の rich / fillStats、名前の確認は scripts/validate-data.mjs */
import data from '../data/compare-notes.json';
export type PageNote = {
  /** この一覧に何を入れて、何を別のページに分けたか */
  scope: string;
  /** 名付け方の型。re に合う名前を例に出す */
  families?: { t: string; re: string; b: string }[];
  reads: { t: string; b: string }[];
  /** 自分で名付けるときのヒント */
  tip: string;
  /** 細分類（眠らせる・毒にする…）ごとの説明 */
  kinds?: Record<string, string>;
};
const D = data as unknown as { updated: string; pages: Record<string, PageNote> };
export const NOTES_UPDATED = D.updated;
export const noteOf = (el: string | null, fx: string): PageNote | undefined => D.pages[fx === 'atk' ? el ?? '' : fx];
