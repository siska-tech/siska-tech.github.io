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
const icon = `<svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true"><path d="M5 8h22v16H5zM10 13h5l-4 6m7 0h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M10 5v3m6-3v3m6-3v3M10 24v3m6-3v3m6-3v3" stroke="currentColor" stroke-width="2"/></svg>`;

const heroArt = `<svg viewBox="0 0 600 445" aria-hidden="true" class="hero-art">
  <defs><pattern id="grid" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" fill="none" stroke="#25343d" stroke-width="1"/></pattern></defs>
  <rect width="600" height="445" fill="url(#grid)"/>
  <g class="board">
    <path d="M76 48H526L558 80V367L528 397H76L44 365V80Z" fill="#14252a" stroke="#507a75"/>
    <path d="M92 62H512L542 91V351L514 381H91L60 354V91Z" fill="url(#grid)" stroke="#293f43"/>
    <g fill="#101a20" stroke="#76a397"><circle cx="81" cy="85" r="7"/><circle cx="521" cy="85" r="7"/><circle cx="81" cy="360" r="7"/><circle cx="521" cy="360" r="7"/></g>
    <g fill="none" stroke="#6db79f" stroke-width="1.6">
      <path d="M150 125h60l32 32h36M150 137h54l32 32h42M150 149h47l32 32h49M150 161h40l32 32h56M150 173h33l32 32h63"/>
      <path d="M150 289h59l37-37h32M150 301h65l37-37h26M150 313h72l37-37h19"/>
      <path d="M354 158h37l31-31h57M354 170h43l31-31h51M354 182h50l31-31h44M354 194h56l31-31h38"/>
      <path d="M354 234h44l35 35h46M354 246h38l35 35h52M354 258h31l35 35h59M354 270h25l35 35h65"/>
    </g>
    <g fill="#e9bd7c"><path d="M291 139v-18h3v18zm12 0v-18h3v18zm12 0v-18h3v18zm12 0v-18h3v18zm12 0v-18h3v18zM291 290v18h3v-18zm12 0v18h3v-18zm12 0v18h3v-18zm12 0v18h3v-18zm12 0v18h3v-18z"/></g>
    <rect x="271" y="139" width="88" height="151" rx="3" fill="#101920" stroke="#8de0c0"/>
    <path d="M288 164h54v101h-54zM299 194h32v42h-32z" fill="none" stroke="#385e58"/>
    <path d="M304 216h7l4-11 5 21 4-10h6" fill="none" stroke="#8de0c0" stroke-width="2"/>
    <g fill="#1b3036" stroke="#6c9189"><rect x="109" y="112" width="41" height="73"/><rect x="109" y="275" width="41" height="52"/><rect x="479" y="112" width="32" height="61"/><rect x="479" y="257" width="32" height="59"/></g>
    <g fill="#9cbdba" font-family="monospace" font-size="11" letter-spacing="1.4"><text x="109" y="101">INPUT</text><text x="109" y="346">MEMORY</text><text x="473" y="101">VIDEO</text><text x="473" y="337">AUDIO</text><text x="287" y="329">COMPUTE</text></g>
    <path d="M219 73h145m-145 299h145" stroke="#375451" stroke-dasharray="3 6" />
  </g>
</svg>`;

const diagrams = {
  hd: ['RP2040', 'SPI / QSPI', 'FPGA', 'HDMI'],
  koto: ['Koto', 'Bytecode', 'Koto VM', 'PicoCalc'],
  ocr: ['Image', 'Detection', 'Recognition', 'Text'],
  xlsx: ['XLSX', 'Rust / WASM', 'Markdown'],
  '6502': ['W65C02S', 'FPGA', 'PSRAM']
};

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
    <h3>${tr(title)}</h3><ul class="project-list">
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
  const logo = `<a class="brand" href="${local ? './' : prefix}">${icon}<span>SISKA TECH</span></a>`;
  const title = local ? 'SISKA TECH | 小さな計算機を探る独立系ラボ' : 'SISKA TECH | Independent Computing Lab';

  return `<!doctype html>
<!-- Generated by node scripts/build.mjs. Edit data/ and scripts/build.mjs. -->
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#10151b">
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
      <div class="hero-copy"><p class="eyebrow" lang="en">Independent Computing Lab</p>
      <h1>${t('titleLines').map(line => `<span>${line}</span>`).join('')}</h1>
      <p class="lead">${t('description')}</p>
      <div class="hero-actions">${link('#projects', t('explore') + ' ↓', ' class="button primary"')}${link(site.github, t('view') + ' ↗', ' class="button secondary"')}</div></div>
      <figure class="hero-figure">${heroArt}<figcaption>${local ? '小型システムの構成図' : 'Anatomy of a small system'}</figcaption></figure>
    </div></section>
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
      ${sectionTitle('research-heading', 'research')}<div class="research-grid">${site.research.map(topic => `<article><h3>${tr(topic.title)}</h3><p>${tr(topic.text)}</p>${projectLink(topic.project)}</article>`).join('')}</div>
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
