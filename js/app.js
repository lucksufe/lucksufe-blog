(function() {
  const tagListEl = document.getElementById('tag-list');
  const postListEl = document.getElementById('post-list');
  const searchInput = document.getElementById('search-input');
  const pagePrev = document.getElementById('page-prev');
  const pageNext = document.getElementById('page-next');
  const pageInfo = document.getElementById('page-info');

  const PER_PAGE = 10;
  const VISIBILITY_KEY = 'tag_visibility';
  let allPosts = [];
  let activeTag = null;
  let searchQuery = '';
  let currentPage = 0;
  // Tags hidden by default (from config.json) and per-visitor overrides
  // stored in localStorage: { tag: true } means the visitor chose to show it,
  // { tag: false } means they chose to hide it.
  let defaultHiddenTags = [];
  let visibilityOverrides = {};

  async function init() {
    const [posts, cfg] = await Promise.all([loadPosts(), loadConfig()]);
    if (!posts) {
      postListEl.innerHTML = `<div class="empty-state"><p>${t('status.loadingFailed')}</p></div>`;
      return;
    }
    allPosts = posts;
    defaultHiddenTags = Array.isArray(cfg.hiddenTags) ? cfg.hiddenTags : [];
    try { visibilityOverrides = JSON.parse(localStorage.getItem(VISIBILITY_KEY)) || {}; } catch { visibilityOverrides = {}; }
    renderTags();
    renderPosts();
  }

  async function loadPosts() {
    try {
      const res = await fetch('posts/manifest.json');
      return (await res.json()).filter(p => !p.draft);
    } catch {
      return null;
    }
  }

  async function loadConfig() {
    try {
      const res = await fetch('config.json');
      return await res.json();
    } catch {
      return {};
    }
  }

  function isTagHidden(tag) {
    if (Object.prototype.hasOwnProperty.call(visibilityOverrides, tag)) return !visibilityOverrides[tag];
    return defaultHiddenTags.includes(tag);
  }

  function setTagHidden(tag, hidden) {
    visibilityOverrides[tag] = !hidden;
    try { localStorage.setItem(VISIBILITY_KEY, JSON.stringify(visibilityOverrides)); } catch {}
  }

  function getHiddenTagSet() {
    const allTags = [...new Set(allPosts.flatMap(p => p.tags))];
    return new Set(allTags.filter(isTagHidden));
  }

  function getFiltered() {
    let posts = allPosts;
    const hiddenSet = getHiddenTagSet();

    if (hiddenSet.size > 0) {
      posts = posts.filter(p => !p.tags.some(tag => hiddenSet.has(tag)));
    }

    if (activeTag) {
      posts = posts.filter(p => p.tags.includes(activeTag));
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      posts = posts.filter(p =>
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.tags.some(t => t.toLowerCase().includes(q))
      );
    }

    return posts;
  }

  function renderTags() {
    const allTags = [...new Set(allPosts.flatMap(p => p.tags))].sort();
    tagListEl.innerHTML = '';

    const allPill = document.createElement('span');
    allPill.className = 'tag-pill' + (activeTag === null ? ' active' : '');
    allPill.textContent = t('tag.all');
    allPill.addEventListener('click', () => { activeTag = null; currentPage = 0; renderTags(); renderPosts(); });
    tagListEl.appendChild(allPill);

    allTags.filter(tag => !isTagHidden(tag)).forEach(tag => {
      tagListEl.appendChild(makeVisiblePill(tag));
    });

    const hiddenTags = allTags.filter(isTagHidden);
    if (hiddenTags.length > 0) {
      const group = document.createElement('div');
      group.className = 'tag-group';

      const label = document.createElement('div');
      label.className = 'tag-group-label';
      label.textContent = t('tag.hidden');
      group.appendChild(label);

      const list = document.createElement('div');
      list.className = 'tag-list';
      hiddenTags.forEach(tag => list.appendChild(makeHiddenPill(tag)));
      group.appendChild(list);

      tagListEl.appendChild(group);
    }
  }

  function makeVisiblePill(tag) {
    const pill = document.createElement('span');
    pill.className = 'tag-pill' + (activeTag === tag ? ' active' : '');
    pill.appendChild(document.createTextNode(tag));

    const hideBtn = document.createElement('button');
    hideBtn.className = 'tag-hide';
    hideBtn.type = 'button';
    hideBtn.title = t('tag.hide');
    hideBtn.setAttribute('aria-label', t('tag.hide'));
    hideBtn.textContent = '×';
    hideBtn.addEventListener('click', e => {
      e.stopPropagation();
      setTagHidden(tag, true);
      if (activeTag === tag) activeTag = null;
      currentPage = 0;
      renderTags();
      renderPosts();
    });
    pill.appendChild(hideBtn);

    pill.addEventListener('click', () => { activeTag = activeTag === tag ? null : tag; currentPage = 0; renderTags(); renderPosts(); });
    return pill;
  }

  function makeHiddenPill(tag) {
    const pill = document.createElement('span');
    pill.className = 'tag-pill tag-pill-hidden';
    pill.title = t('tag.show');
    const mark = document.createElement('span');
    mark.className = 'tag-hide-mark';
    mark.textContent = '⊘';
    pill.appendChild(mark);
    pill.appendChild(document.createTextNode(tag));
    pill.addEventListener('click', () => {
      setTagHidden(tag, false);
      activeTag = tag;
      currentPage = 0;
      renderTags();
      renderPosts();
    });
    return pill;
  }

  function renderPosts() {
    const filtered = getFiltered();
    const totalPages = Math.ceil(filtered.length / PER_PAGE);
    const page = filtered.slice(currentPage * PER_PAGE, (currentPage + 1) * PER_PAGE);

    if (filtered.length === 0) {
      postListEl.innerHTML = `<div class="empty-state"><p>${t('empty.noResults')}</p></div>`;
    } else {
      postListEl.innerHTML = page.map(post => `
        <a href="post.html?id=${encodeURIComponent(post.id)}" class="post-card">
          <div class="post-date">${post.date}</div>
          <h2>${post.title}</h2>
          <div class="post-summary">${post.summary}</div>
          <div class="post-tags">
            ${post.tags.map(t => `<span class="tag-pill">${t}</span>`).join('')}
          </div>
        </a>
      `).join('');
    }

    // Pagination
    if (totalPages <= 1) {
      pagePrev.style.display = 'none';
      pageNext.style.display = 'none';
      pageInfo.textContent = '';
    } else {
      pagePrev.style.display = '';
      pageNext.style.display = '';
      pagePrev.disabled = currentPage === 0;
      pageNext.disabled = currentPage >= totalPages - 1;
      pageInfo.textContent = `${currentPage + 1} / ${totalPages}`;
    }
  }

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value.trim();
    currentPage = 0;
    renderPosts();
  });

  pagePrev.addEventListener('click', () => { if (currentPage > 0) { currentPage--; renderPosts(); } });
  pageNext.addEventListener('click', () => { currentPage++; renderPosts(); });

  init();
})();
