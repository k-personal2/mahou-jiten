import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';

const DIST = new URL('./dist/', import.meta.url);
/** ページの URL から、できあがった HTML を読む（/foo → dist/foo.html、/ → dist/index.html） */
const htmlOf = (url) => readFileSync(new URL(`.${new URL(url).pathname.replace(/\/$/, '/index')}.html`, DIST), 'utf8');

/**
 * サイトマップには、noindex の入っていないページだけを載せる。どのページを検索に出すかは src/lib/indexable.ts の1か所で決まり、
 * ここではその結果（HTML の meta）を見るだけにして、判定を二重に書かない
 */
const inSitemap = (url) => !/<meta name="(?:robots|googlebot)" content="noindex"/.test(htmlOf(url));
/** 更新日のあるページ（Base の updated）には lastmod を付ける */
const withLastmod = (item) => {
  const d = htmlOf(item.url).match(/<meta property="article:modified_time" content="([\d-]+)"/)?.[1];
  return d ? { ...item, lastmod: d } : item;
};

/**
 * /sitemap.xml（URL を直接並べた1ファイル）も出力する。先に Search Console へ送った URL なので残している。
 * 中身は @astrojs/sitemap の sitemap-0.xml と同じ（URL の一覧は sitemap integration の1か所から出す）。
 * 5万件を超えて sitemap-1.xml に分かれたら1ファイルでは足りないため、ビルドを止めて知らせる
 */
const plainSitemap = () => ({
  name: 'plain-sitemap',
  hooks: {
    'astro:build:done': ({ dir }) => {
      if (existsSync(new URL('sitemap-1.xml', dir))) throw new Error('サイトマップが複数ファイルに分かれました。/sitemap.xml の出し方を見直してください');
      copyFileSync(new URL('sitemap-0.xml', dir), new URL('sitemap.xml', dir));
    },
  },
});

export default defineConfig({
  site: 'https://rpgspellbook.com', // 独自ドメイン。canonical・sitemap・OGP の URL はここから作る
  trailingSlash: 'never',
  // Cloudflare Pages は /foo/index.html を /foo/ にリダイレクトするため、
  // /foo.html で出力して /foo のまま配信させる（canonical とリンクを一致させる）
  build: { format: 'file' },
  // sitemap-index.xml を出力（robots.txt に書くのはこちら）。plainSitemap はその後に動かす
  integrations: [sitemap({ filter: inSitemap, serialize: withLastmod }), plainSitemap()],
});
