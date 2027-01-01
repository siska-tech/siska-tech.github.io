import { readFile, writeFile, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const write = (path, content) => writeFile(new URL(path, root), content);
const [site, projects, metadata] = await Promise.all([
  read('data/site.json'),
  read('data/projects.json'),
  read('data/github-metadata.json').catch(error => {
    if (error.code === 'ENOENT') return {};
    throw error;
  })
]);
for (const project of projects) {
  project.stars = metadata[project.id]?.stars;
  project.updated = metadata[project.id]?.updated;
}
const projectById = new Map(projects.map(project => [project.id, project]));
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const link = (url, label, attributes = '') => `<a href="${escape(url)}"${attributes}>${escape(label)}</a>`;
const diagrams = {
  hd: ['RP2040', 'SPI / QSPI', 'FPGA', 'HDMI'],
  koto: ['Koto', 'Bytecode', 'Koto VM', 'PicoCalc'],
  ime: ['Romaji', 'Kana', 'Dictionary', 'Kanji'],
  ocr: ['Image', 'Detection', 'Recognition', 'Text'],
  xlsx: ['XLSX', 'Rust / WASM', 'Markdown'],
  '6502': ['W65C02S', 'FPGA', 'PSRAM']
};
const categoryIcons = { systems: 'computing', edge: 'ai', tools: 'tools', interface: 'interface', retro: 'retro' };

function render(language, index) {
  const local = index === 1;
  const route = local ? '/ja/' : '/';
  const prefix = local ? '../' : './';
  const t = key => site.labels[key][index];
  const tr = pair => pair[index];
  const internal = path => prefix + path.slice(1);
  const nav = ['projects', 'technology', 'playground', 'about'];
  const repoName = id => projectById.get(id).name;
  const projectLink = id => link(`#project-${id}`, repoName(id));
  const media = project => project.image === 'kagura'
    ? `<figure class="capture"><img src="${prefix}assets/kagura-demo.png" alt="${local ? '星空と惑星を背景に飛ぶ機体' : 'Ships flying past a planet in a starfield'}" width="1280" height="720" loading="lazy"><figcaption>${local ? 'KAGURA-9 RTL シミュレーション' : 'KAGURA-9 RTL simulation'}</figcaption></figure>`
    : `<ol class="diagram" aria-label="${escape(project.name)}">${diagrams[project.image].map(node => `<li>${escape(node)}</li>`).join('')}</ol>`;
  const actions = project => [
    link(project.repo, 'GitHub ↗', ` aria-label="${escape(project.name)} GitHub"`),
    project.docs && link(project.docs, t('docs') + ' ↗'),
    project.release && link(project.repo + '/releases/tag/' + encodeURIComponent(project.release), t('release') + ' ↗'),
    project.demo && link(internal(project.demo), t('demo') + ' ↗'),
    project.video && link(project.video, t('video') + ' ↗')
  ].filter(Boolean).join('');
  const status = project => project.status ? `<span class="status">${tr(site.statuses[project.status])}</span>` : '';
  const tags = project => `<ul class="tags">${project.tags.map(tag => `<li>${escape(tag)}</li>`).join('')}</ul>`;
  const featured = projects.filter(project => project.featured).map(project => `<article class="feature">
    <div class="feature-art">${media(project)}</div>
    <div class="feature-body">${status(project)}<h3>${escape(project.name)}</h3>
      <p>${escape(tr([project.description.en, project.description.ja]))}</p>${tags(project)}
      <div class="actions">${actions(project)}</div>
    </div>
  </article>`).join('\n');
  const catalog = Object.entries(site.categories).map(([category, title]) => `<section class="catalog-group" data-project-group>
    <h3><img src="${prefix}assets/icon-${categoryIcons[category]}.svg" alt="" width="30" height="30" loading="lazy">${tr(title)}</h3><ul class="project-list">
      ${projects.filter(project => project.category === category).map(project => `<li data-project="${category}" id="project-${project.id}">
        <div><h4>${link(project.repo, project.name + ' ↗')}</h4><p>${escape(project.description[language])}</p>${tags(project)}</div>
        <div class="project-meta">${status(project)}
          ${project.license ? `<span>${escape(project.license)}</span>` : ''}
          ${Number.isInteger(project.stars) ? `<span>${t('stars')} ${project.stars}</span>` : ''}
          ${project.updated ? `<span>${t('pushed')} <time datetime="${escape(project.updated)}">${escape(project.updated)}</time></span>` : ''}
          ${project.docs ? link(project.docs, t('docs') + ' ↗') : ''}
        </div></li>`).join('\n')}
    </ul></section>`).join('\n');
  const localeLinks = `<span class="languages"><a href="${prefix}" lang="en"${local ? '' : ' aria-current="page"'}>EN</a><a href="${prefix}ja/" lang="ja"${local ? ' aria-current="page"' : ''}>日本語</a></span>`;
  const sectionTitle = (id, title, intro) => `<div class="section-head"><h2 id="${id}">${t(title)}</h2>${intro ? `<p>${t(intro)}</p>` : ''}</div>`;
  const logo = `<a class="brand" href="${local ? './' : prefix}"><img src="${prefix}assets/logo-dark.svg" alt="SISKA TECH — Independent Computing Lab" width="210" height="40"></a>`;
  const title = local ? 'SISKA TECH | 小さな計算機を探る独立系ラボ' : 'SISKA TECH | Independent Computing Lab';

  return `<!doctype html>
<!-- Generated by node scripts/build.mjs. Edit data/ and scripts/build.mjs. -->
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#0b111b">
  <title>${title}</title>
  <meta name="description" content="${escape(t('description'))}">
  <link rel="canonical" href="${site.origin + route}">
  <link rel="alternate" hreflang="en" href="${site.origin}/">
  <link rel="alternate" hreflang="ja" href="${site.origin}/ja/">
  <link rel="alternate" hreflang="x-default" href="${site.origin}/">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="SISKA TECH">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${escape(t('description'))}">
  <meta property="og:url" content="${site.origin + route}">
  <meta property="og:locale" content="${local ? 'ja_JP' : 'en_US'}">
  <meta property="og:locale:alternate" content="${local ? 'en_US' : 'ja_JP'}">
  <meta property="og:image" content="${site.origin}/assets/social.png">
  <meta property="og:image:alt" content="SISKA TECH — Independent Computing Lab">
  <link rel="icon" href="${prefix}assets/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="${prefix}assets/favicon-32.png" type="image/png" sizes="32x32">
  <link rel="apple-touch-icon" href="${prefix}assets/favicon-180.png" sizes="180x180">
  <link rel="stylesheet" href="${prefix}assets/site.css">
  <noscript><style>.filters{display:none}</style></noscript>
  <script src="${prefix}assets/site.js" defer></script>
</head>
<body>
  <a class="skip" href="#main">${t('skip')}</a>
  <header class="site-header"><div class="wrap header-inner">${logo}
    <nav aria-label="${local ? '主なナビゲーション' : 'Main navigation'}">${nav.map(key => link('#' + key, t(key))).join('')}${link(site.github, 'GitHub ↗')}</nav>
    ${localeLinks}
  </div></header>
  <main id="main" tabindex="-1">
    <section class="hero"><div class="wrap hero-inner">
      <div class="hero-copy"><h1>${t('titleLines').map(line => `<span>${line}</span>`).join('')}</h1>
      <p class="lead">${t('description')}</p>
      <div class="hero-actions">${link('#projects', t('explore') + ' ↓', ' class="button primary"')}${link(site.github, t('view') + ' ↗', ' class="button secondary"')}</div></div>
      <figure class="hero-figure"><img class="hero-art" src="${prefix}assets/hero-concept.webp" alt="${local ? '基板の上に重なるソフトウェアのレイヤー' : 'Software layers floating above a circuit board'}" width="382" height="221" fetchpriority="high"><figcaption>${local ? '小型コンピューティングのコンセプトイラスト' : 'Small computing systems · Concept illustration'}</figcaption></figure>
    </div></section>
    <section class="wrap newyear-wrap" aria-label="${local ? '新春特別企画 デバッグ神社初詣' : 'New Year Special: LittleShrine'}">
      <div class="newyear-shrine">
        <div class="newyear-copy">
          <span class="newyear-badge">${local ? '謹賀新年 2027 · 新春デバッグ初詣' : 'HAPPY NEW YEAR 2027 · DEBUG HATSUMŌDE'}</span>
          <h2>${local ? 'LittleShrine — デバッグ神社シミュレーター' : 'LittleShrine — Debug Shrine Simulator'}</h2>
          <p>${local
            ? '今年一年のビルド成功・ゼロ警告・実機一発起動を祈願しませんか？黒い導電性スポンジ製のデバッグ神社に参拝し、108種の供物・108種の御神籤・全23言語対応の Pure Rust（PicoCalc RP2350）実アプリをそのままブラウザで遊べます。'
            : 'Start the New Year with zero warnings and clean builds. Visit the handmade black conductive-sponge Debug Shrine right in your browser — 108 collectible offerings, 108 engineering fortunes, and 23 languages powered by the exact PicoCalc RP2350 Pure Rust engine via WebAssembly.'
          }</p>
          <div class="newyear-actions">
            <a class="button newyear-btn" href="${internal('/littleshrine/')}">${local ? 'デバッグ神社へ初詣する（ブラウザで遊ぶ） ↗' : 'Visit Debug Shrine (Play in Browser) ↗'}</a>
            <span class="newyear-meta">${local ? 'WebAssembly · 音あり · 全23言語' : 'WebAssembly · Audio · 23 Languages'}</span>
          </div>
        </div>
        <a class="newyear-thumb" href="${internal('/littleshrine/')}" aria-label="${local ? 'LittleShrine を開く' : 'Open LittleShrine'}">
          <img src="${prefix}littleshrine/preview.png" alt="${local ? 'LittleShrine デバッグ神社 320x320 ドット絵画面' : 'LittleShrine Debug Shrine 320x320 pixel-art scene'}" width="320" height="320" loading="lazy">
        </a>
      </div>
    </section>
    <section class="band wrap" id="projects" aria-labelledby="featured-heading">
      ${sectionTitle('featured-heading', 'featured', 'featuredIntro')}<div class="feature-grid">${featured}</div>
      <p class="more">${link('#all-projects', t('all') + ' ↓')}</p>
    </section>
    <section class="band panel" id="technology" aria-labelledby="tech-heading"><div class="wrap technology">
      <div>${sectionTitle('tech-heading', 'techTitle', 'techIntro')}</div>
      <div class="layer-list">${site.layers.map(layer => `<details>
        <summary><svg class="layer-node" viewBox="0 0 22 44" width="22" height="44" aria-hidden="true"><path d="M8 0v44M8 22h14" fill="none" stroke="currentColor"/><circle cx="8" cy="22" r="4" stroke="currentColor"/></svg><span class="layer-title">${tr(layer.title)}</span><span class="layer-example">${escape(layer.examples)}</span></summary>
        <div class="layer-body"><p class="eyebrow">${tr(layer.kind)}</p><p>${tr(layer.text)}</p><div class="actions">${layer.projects.map(projectLink).join('')}</div></div>
      </details>`).join('\n')}</div>
    </div></section>
    <section class="band wrap" id="all-projects" aria-labelledby="catalog-heading">
      ${sectionTitle('catalog-heading', 'all', 'allIntro')}
      <div class="filters">
        <label>${t('search')}<input type="search" id="search" autocomplete="off"></label>
        <label>${t('category')}<select id="category"><option value="">${t('any')}</option>
          ${Object.entries(site.categories).map(([id, title]) => `<option value="${id}">${tr(title)}</option>`).join('')}
        </select></label>
        <p role="status" data-count data-format="${t('matches')}">${t('matches').replace('{count}', projects.length)}</p>
      </div>
      <p data-empty hidden>${t('empty')}</p>
      ${catalog}
    </section>
    <section class="band panel" id="playground" aria-labelledby="play-heading"><div class="wrap">
      ${sectionTitle('play-heading', 'playground', 'demoIntro')}
      <ul class="demo-list">${site.demos.map(demo => `<li><a href="${internal(demo.url)}"><div><strong>${escape(demo.name)}</strong><p>${tr(demo.text)}</p></div><span class="demo-type">${escape(demo.type)}</span><span aria-hidden="true">↗</span></a></li>`).join('')}</ul>
      <details class="demo-archive"><summary>${t('ocrArchive')}</summary><ul>
        ${site.ocrArchive.map(item => `<li>${link(internal(item.url), item.name)}</li>`).join('')}
      </ul></details>
    </div></section>
    <section class="band wrap" id="features" aria-labelledby="research-heading">
      ${sectionTitle('research-heading', 'research')}
      <div class="research-layout">
        <figure class="research-figure"><img src="${prefix}assets/research-concept.webp" alt="${local ? '基板とオシロスコープが並ぶ作業台' : 'A workbench with circuit boards and an oscilloscope'}" width="317" height="123" loading="lazy"><figcaption>${local ? '実験環境のコンセプトイラスト' : 'Electronics workbench · Concept illustration'}</figcaption></figure>
        <div class="research-grid">${site.research.map(topic => `<article><h3>${tr(topic.title)}</h3><p>${tr(topic.text)}</p>${projectLink(topic.project)}</article>`).join('')}</div>
      </div>
    </section>
    <section class="band panel" id="about" aria-labelledby="about-heading"><div class="wrap about">
      <div id="profile">${sectionTitle('about-heading', 'aboutTitle')}</div><div><p>${t('aboutBody')}</p><div class="actions">${link(site.github, 'GitHub ↗')}${link('https://note.com/siskatech', 'note ↗')}${link('https://note.com/siskatech/n/na4370e14f31d', local ? '紹介記事 ↗' : 'Profile article (Japanese) ↗')}</div></div>
    </div></section>
  </main>
  <footer class="wrap footer">${logo}<div class="actions">${link(site.github, 'GitHub ↗')}${link(site.github + '/siska-tech.github.io', t('source') + ' ↗')}${link('#licenses', t('license'))}</div>
    <div id="licenses"><p>${t('licenseBody')} ${link(site.assetSource, t('credits') + ' ↗')} · ${link(prefix + 'assets/kagura-license.txt', 'Apache-2.0')}</p><small>© SISKA TECH</small></div>
  </footer>
</body>
</html>
`.replace(/[ \t]+$/gm, '');
}

await mkdir(new URL('ja/', root), { recursive: true });
const pages = ['/', '/ja/', ...new Set(site.demos.map(demo => demo.url))];
await Promise.all([
  write('index.html', render('en', 0)),
  write('ja/index.html', render('ja', 1)),
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.origin}/sitemap.xml\n`),
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(path => `  <url><loc>${escape(site.origin + path)}</loc></url>`).join('\n')}\n</urlset>\n`)
]);
