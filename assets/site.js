const search = document.querySelector('#search');
const category = document.querySelector('#category');
const groups = [...document.querySelectorAll('[data-project-group]')].map(element => ({
  element,
  entries: [...element.querySelectorAll('[data-project]')]
}));
const counter = document.querySelector('[data-count]');
const empty = document.querySelector('[data-empty]');

function filterProjects() {
  const terms = search.value.normalize('NFKC').toLowerCase().trim().split(/\s+/);
  const selected = category.value;
  let count = 0;
  for (const { element, entries } of groups) {
    let visible = 0;
    for (const row of entries) {
      const matches = (!selected || row.dataset.project === selected)
        && terms.every(term => row.textContent.normalize('NFKC').toLowerCase().includes(term));
      row.hidden = !matches;
      visible += Number(matches);
    }
    element.hidden = visible === 0;
    count += visible;
  }
  counter.textContent = counter.dataset.format.replace('{count}', count);
  empty.hidden = count !== 0;
}

function revealLinkedProject() {
  const id = location.hash.slice(1);
  const row = document.getElementById(id);
  if (!row?.matches('[data-project]') || (!row.hidden && !row.closest('[hidden]'))) return;
  search.value = '';
  category.value = '';
  filterProjects();
  row.scrollIntoView();
}

search.addEventListener('input', filterProjects);
category.addEventListener('change', filterProjects);
window.addEventListener('hashchange', revealLinkedProject);
