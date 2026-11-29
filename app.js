const STORAGE_KEY = 'weekend-go-favorites-v1';

const CATEGORIES = [
  { name: '演出', icon: 'music' },
  { name: '展览', icon: 'palette' },
  { name: '市集', icon: 'store' },
  { name: '运动户外', icon: 'mountain' },
  { name: '亲子', icon: 'balloon' },
  { name: '美食', icon: 'coffee' },
  { name: '脱口秀', icon: 'mic' },
  { name: '免费活动', icon: 'gift' }
];

const BUDGET_OPTIONS = ['不限', '免费', '100 元内', '300 元内'];
const DISTANCE_OPTIONS = ['不限', '10 km 内', '20 km 内'];
const SCENE_OPTIONS = ['不限', '室内', '室外'];
const DEMO_STEPS = ['筛选活动', '帮我抽卡', '收藏安排', '查看清单', '周末出发'];
const DEMO_CAPTIONS = [
  '先选类别，再按预算、距离和室内外筛一筛，选择一下就少了。',
  '还是纠结？点一下“开始抽”，符合条件的活动随机翻牌。',
  '看中了就加入清单，日期、时间和地点一起记好，不怕忘。',
  '去“我的清单”看看，所有收藏会按时间排好，周末安排一目了然。',
  '这个周末，就这么定了。打开“周末去哪儿”，挑一个喜欢的去处吧。'
];

const app = document.getElementById('app');
const toastRegion = document.getElementById('toast-region');
let toastTimer;
let drawTimer;
let drawToken = 0;

const state = {
  view: 'discover',
  detailId: null,
  detailReturnView: 'discover',
  category: '全部',
  filters: { budget: '不限', distance: '不限', scene: '不限' },
  pick: { budget: '不限', distance: '不限', scene: '不限' },
  pickPhase: 'idle',
  pickedId: null,
  favorites: loadFavorites(),
  confirmClear: false,
  demo: { open: false, step: 0, playing: false, timer: null }
};

function icon(name, extraClass = '') {
  return `<svg class="icon ${extraClass}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(saved)) return [];
    const validIds = new Set(ACTIVITIES.map(activity => activity.id));
    return [...new Set(saved)].filter(id => validIds.has(id));
  } catch {
    return [];
  }
}

function saveFavorites() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.favorites));
    return true;
  } catch {
    showToast('浏览器暂时无法保存，请检查存储权限');
    return false;
  }
}

function isSaved(id) {
  return state.favorites.includes(id);
}

function getActivity(id) {
  return ACTIVITIES.find(activity => activity.id === id);
}

function toneClass(activity) {
  const index = CATEGORIES.findIndex(category => category.name === activity.category);
  return `tone-${Math.max(0, index)}`;
}

function formatDate(date) {
  const parsed = new Date(`${date}T00:00:00`);
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  return `${parsed.getMonth() + 1}月${parsed.getDate()}日 周${weekdays[parsed.getDay()]}`;
}

function fullDateTime(activity) {
  return `${activity.date.slice(0, 4)}年${formatDate(activity.date)} ${activity.time}`;
}

function priceText(price) {
  return price === 0 ? '免费' : `¥${price} 起`;
}

function distanceText(distance) {
  return `距下沙 ${distance} km`;
}

function matchesFilters(activity, filters) {
  const budgetMatch =
    filters.budget === '不限' ||
    (filters.budget === '免费' && activity.price === 0) ||
    (filters.budget === '100 元内' && activity.price <= 100) ||
    (filters.budget === '300 元内' && activity.price <= 300);
  const distanceMatch =
    filters.distance === '不限' ||
    (filters.distance === '10 km 内' && activity.distance <= 10) ||
    (filters.distance === '20 km 内' && activity.distance <= 20);
  const sceneMatch =
    filters.scene === '不限' ||
    (filters.scene === '室内' && activity.indoor) ||
    (filters.scene === '室外' && !activity.indoor);
  return budgetMatch && distanceMatch && sceneMatch;
}

function filteredActivities() {
  return ACTIVITIES
    .filter(activity => state.category === '全部' || activity.category === state.category)
    .filter(activity => matchesFilters(activity, state.filters))
    .sort((a, b) => Number(Boolean(a.archive)) - Number(Boolean(b.archive)) || `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

function pickPool() {
  return ACTIVITIES
    .filter(activity => !activity.archive && matchesFilters(activity, state.pick))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

function favoriteActivities() {
  return state.favorites
    .map(getActivity)
    .filter(Boolean)
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

function showToast(message) {
  clearTimeout(toastTimer);
  toastRegion.innerHTML = `<div class="toast">${icon('check')}<span>${message}</span></div>`;
  toastTimer = setTimeout(() => {
    toastRegion.innerHTML = '';
  }, 2400);
}

function toggleFavorite(id) {
  const activity = getActivity(id);
  if (!activity) return;
  if (activity.archive && !isSaved(id)) {
    showToast('活动已结束，不能加入清单');
    return;
  }
  if (isSaved(id)) {
    state.favorites = state.favorites.filter(savedId => savedId !== id);
    saveFavorites();
    showToast('已从清单移除');
  } else {
    state.favorites.push(id);
    saveFavorites();
    showToast(`已收藏「${activity.name}」`);
  }
  render();
}

function navigate(view) {
  const nextHash = `#/${view}`;
  if (window.location.hash === nextHash) {
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  window.location.hash = nextHash;
}

function openDetail(id) {
  if (!getActivity(id)) return;
  if (state.view !== 'detail') state.detailReturnView = state.view;
  window.location.hash = `#/activity/${encodeURIComponent(id)}`;
}

function resetFilters(scope) {
  if (scope === 'pick') {
    state.pick = { budget: '不限', distance: '不限', scene: '不限' };
    state.pickPhase = 'idle';
    state.pickedId = null;
    drawToken++;
    clearTimeout(drawTimer);
  } else {
    state.category = '全部';
    state.filters = { budget: '不限', distance: '不限', scene: '不限' };
  }
  render();
}

function routeFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [route, id] = raw.split('/');
  if (route === 'activity' && id && getActivity(decodeURIComponent(id))) {
    state.view = 'detail';
    state.detailId = decodeURIComponent(id);
    state.confirmClear = false;
  } else if (['discover', 'pick', 'list'].includes(route)) {
    state.view = route;
    state.detailId = null;
    state.confirmClear = false;
    if (route !== 'pick') {
      drawToken++;
      clearTimeout(drawTimer);
      if (state.pickPhase === 'drawing') state.pickPhase = 'idle';
    }
  } else {
    state.view = 'discover';
    state.detailId = null;
    history.replaceState(null, '', '#/discover');
  }
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function renderHeader() {
  return `
    <header class="topbar">
      <button class="brand" data-action="nav" data-view="discover" aria-label="周末去哪儿首页">
        <span class="brand-mark">${icon('sun')}</span>
        <span class="brand-name">周末去哪儿</span>
      </button>
      <nav class="desktop-nav" aria-label="桌面主导航">
        <button data-action="nav" data-view="discover" ${state.view === 'discover' ? 'aria-current="page"' : ''}>发现活动</button>
        <button data-action="nav" data-view="pick" ${state.view === 'pick' ? 'aria-current="page"' : ''}>帮我选</button>
        <button data-action="nav" data-view="list" ${state.view === 'list' ? 'aria-current="page"' : ''}>我的清单${state.favorites.length ? ` <span>${state.favorites.length}</span>` : ''}</button>
      </nav>
      <button class="demo-button" data-action="demo-open">${icon('play')}演示</button>
    </header>
  `;
}

function renderCategoryChips() {
  const chips = [{ name: '全部', icon: 'compass' }, ...CATEGORIES];
  return chips.map(category => `
    <button class="chip ${state.category === category.name ? 'is-active' : ''}"
      data-action="category" data-value="${category.name}"
      aria-pressed="${state.category === category.name}">
      ${icon(category.icon)}${category.name}
    </button>
  `).join('');
}

function renderFilterRow(label, iconName, field, options, current, scope) {
  return `
    <div class="filter-row">
      <div class="filter-label">${icon(iconName)}${label}</div>
      <div class="filter-options" role="group" aria-label="${label}筛选">
        ${options.map(option => `
          <button class="filter-chip ${current[field] === option ? 'is-active' : ''}"
            data-action="filter" data-scope="${scope}" data-field="${field}" data-value="${option}"
            aria-pressed="${current[field] === option}">${option}</button>
        `).join('')}
      </div>
    </div>
  `;
}

function renderFilters(scope = 'discover') {
  const current = scope === 'pick' ? state.pick : state.filters;
  return `
    <div class="filters ${scope === 'pick' ? 'pick-filters' : ''}" aria-label="活动筛选">
      ${renderFilterRow('预算', 'wallet', 'budget', BUDGET_OPTIONS, current, scope)}
      ${renderFilterRow('距离', 'route', 'distance', DISTANCE_OPTIONS, current, scope)}
      ${renderFilterRow('场景', 'home', 'scene', SCENE_OPTIONS, current, scope)}
    </div>
  `;
}

function renderActivityCard(activity) {
  const saved = isSaved(activity.id);
  return `
    <article class="activity-card">
      ${activity.archive && !saved ? '' : `<button class="favorite-button ${saved ? 'is-saved' : ''}"
        data-action="favorite" data-id="${activity.id}"
        aria-label="${saved ? '取消收藏' : '收藏'}${activity.name}"
        aria-pressed="${saved}">${icon('heart')}</button>`}
      <button class="card-open" data-action="detail" data-id="${activity.id}" aria-label="查看${activity.name}详情">
        <div class="card-cover ${toneClass(activity)}">
          <img class="activity-image" src="${activity.image}" alt="${activity.name} · ${activity.imageCredit}" loading="lazy">
          <span class="cover-category">${activity.archive ? '已结束 · 往期记录' : activity.category}</span>
          ${activity.imageCredit.includes('场地') ? '<span class="cover-source-note">场地实景</span>' : ''}
          <span class="cover-date"><strong>${activity.date.slice(8)}</strong><small>${activity.date.slice(5, 7)}月</small></span>
        </div>
        <div class="card-content">
          <div class="card-kicker">${activity.category} <span>·</span> ${activity.indoor ? '室内' : '室外'}</div>
          <h3 class="card-title">${activity.name}</h3>
          <div class="card-meta">${icon('calendar')}<span>${formatDate(activity.date)} ${activity.time}</span></div>
          <div class="card-meta">${icon('pin')}<span>${activity.venue}</span></div>
          <div class="card-bottom">
            <span class="price ${activity.price === 0 ? 'is-free' : ''}">${priceText(activity.price)}</span>
            <span class="distance">${distanceText(activity.distance)}</span>
          </div>
        </div>
      </button>
    </article>
  `;
}

function renderEmpty(title, description, actionLabel, action, view = '') {
  return `
    <div class="empty-state">
      <div class="empty-illustration">${icon('compass')}</div>
      <h3>${title}</h3>
      <p>${description}</p>
      <button class="primary-button" data-action="${action}" ${view ? `data-view="${view}"` : ''}>${actionLabel}${icon('arrow-right')}</button>
    </div>
  `;
}

function renderDiscover() {
  const activities = filteredActivities();
  return `
    <main class="page" id="main-content">
      ${renderHeader()}
      <section class="hero">
        <div class="hero-copy">
          <p class="hero-kicker">HANGZHOU / CITY WEEKEND JOURNAL</p>
          <h1>给周末<br><span>一点新鲜感。</span></h1>
          <p class="hero-subtitle">演出、展览、市集与城市漫游。挑一件喜欢的事，出门看看杭州。</p>
          <div class="hero-stats"><span><strong>${ACTIVITIES.length}</strong> 个活动</span><span class="hero-stats-rule"></span><span><strong>${CATEGORIES.length}</strong> 类灵感</span></div>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="hero-photo hero-photo--large"><img src="images/crybaby-exhibition.png" alt=""></div>
          <div class="hero-photo hero-photo--top"><img src="images/wangsu-long-hangzhou.jpg" alt=""></div>
          <div class="hero-photo hero-photo--bottom"><img src="images/cafeex-hangzhou.png" alt=""></div>
          <span class="hero-art-label">杭州 · 周末活动图鉴</span>
        </div>
      </section>
      <button class="pick-callout" data-action="nav" data-view="pick">
        <span class="pick-callout-icon">${icon('dice')}</span>
        <span class="pick-callout-copy">
          <strong>纠结？让我帮你选</strong>
          <span>说下预算和距离，随机翻一个靠谱安排</span>
        </span>
        ${icon('arrow-right')}
      </button>
      <section aria-labelledby="category-title">
        <div class="section-heading">
          <div><p class="section-kicker">EXPLORE BY INTEREST</p><h2 id="category-title">从兴趣出发</h2></div>
          <span class="result-count">找到你的周末节奏</span>
        </div>
        <div class="category-scroller">${renderCategoryChips()}</div>
      </section>
      ${renderFilters()}
      <section aria-labelledby="results-title">
        <div class="section-heading">
          <div><p class="section-kicker">THE CITY EDIT</p><h2 id="results-title">杭州活动精选</h2></div>
          <span class="result-count">找到 <strong>${activities.length}</strong> 个活动</span>
        </div>
        ${activities.length
          ? `<div class="activity-grid">${activities.map(renderActivityCard).join('')}</div>`
          : renderEmpty('这组条件有点严格', '试试放宽预算或距离，好活动就在旁边。', '重置筛选', 'reset-filters')}
      </section>
      <p class="data-note">图片来源见活动详情。时间、价格与开放安排请以主办方公告为准。</p>
    </main>
  `;
}

function renderListItem(activity) {
  return `
    <article class="list-item">
      <div class="list-art ${toneClass(activity)}"><img src="${activity.image}" alt="" loading="lazy"></div>
      <button class="list-main" data-action="detail" data-id="${activity.id}" aria-label="查看${activity.name}详情">
        <h3>${activity.name}</h3>
        <div class="list-date">${formatDate(activity.date)} ${activity.time} · ${priceText(activity.price)}</div>
        <div class="list-venue">${activity.venue}</div>
      </button>
      <button class="remove-button" data-action="remove" data-id="${activity.id}" aria-label="移除${activity.name}">${icon('trash')}</button>
    </article>
  `;
}

function renderList() {
  const activities = favoriteActivities();
  return `
    <main class="page" id="main-content">
      ${renderHeader()}
      <div class="page-title-row">
        <h1>我的清单</h1>
        ${activities.length ? '<button class="text-button text-button--danger" data-action="ask-clear">清空</button>' : ''}
      </div>
      <p class="page-lead">想去的地方先记下，周末再慢慢挑。</p>
      <div class="list-summary">${icon('heart')}<span>已经记下 <strong>${activities.length}</strong> 个周末安排</span></div>
      ${activities.length
        ? `<div class="list-stack">${activities.map(renderListItem).join('')}</div>`
        : renderEmpty('清单还空着呢', '看到喜欢的活动，点一下爱心就会出现在这里。', '去发现好活动', 'nav', 'discover')}
    </main>
  `;
}

function renderPickResult(activity) {
  const saved = isSaved(activity.id);
  return `
    <div class="draw-result">
      <div class="result-kicker">${icon('sparkles')}就是它了</div>
      <div class="pick-result-card">
        <div class="pick-cover ${toneClass(activity)}">
          <img class="activity-image" src="${activity.image}" alt="${activity.name} · ${activity.imageCredit}">
          <span class="cover-category">${activity.category}</span>
        </div>
        <div class="pick-result-content">
          <h2>${activity.name}</h2>
          <div class="result-meta">
            <div>${icon('calendar')}<span>${formatDate(activity.date)} ${activity.time}</span></div>
            <div>${icon('pin')}<span>${activity.venue}</span></div>
            <div>${icon('route')}<span>${distanceText(activity.distance)} · ${activity.indoor ? '室内' : '室外'}</span></div>
          </div>
          <div class="result-price">
            <span class="price ${activity.price === 0 ? 'is-free' : ''}">${priceText(activity.price)}</span>
            <button class="text-button" data-action="detail" data-id="${activity.id}">看详情${icon('chevron-right')}</button>
          </div>
        </div>
      </div>
      <div class="result-actions">
        ${saved
          ? `<button class="secondary-button" data-action="nav" data-view="list">${icon('check')}已在清单中</button>`
          : `<button class="primary-button" data-action="pick-save" data-id="${activity.id}">${icon('heart')}就它了</button>`}
        <button class="secondary-button" data-action="start-pick">${icon('restart')}再抽一次</button>
      </div>
    </div>
  `;
}

function renderDrawStage() {
  const pool = pickPool();
  if (state.pickPhase === 'drawing') {
    return `
      <div class="draw-stage draw-loading" aria-live="polite">
        <div>
          <div class="draw-dice">${icon('dice')}</div>
          <h2>正在翻牌…</h2>
          <p>从 ${pool.length} 个符合条件活动里挑一个</p>
        </div>
      </div>
    `;
  }
  if (state.pickPhase === 'result' && state.pickedId) {
    const activity = getActivity(state.pickedId);
    if (activity) return `<div class="draw-stage">${renderPickResult(activity)}</div>`;
  }
  if (!pool.length) {
    return `
      <div class="draw-stage">
        <div class="draw-placeholder">
          <div class="draw-dice">${icon('compass')}</div>
          <h2>还没摇出合适活动</h2>
          <p>把预算或距离放宽一点，选择会更多。</p>
        </div>
      </div>
    `;
  }
  return `
    <div class="draw-stage">
      <div class="draw-placeholder">
        <div class="draw-dice">${icon('dice')}</div>
        <h2>把选择交给运气</h2>
        <p>当前有 ${pool.length} 个活动符合条件，抽中哪个就去哪个。</p>
      </div>
    </div>
  `;
}

function renderPick() {
  const pool = pickPool();
  const idle = state.pickPhase === 'idle' || state.pickPhase === 'result';
  return `
    <main class="page" id="main-content">
      ${renderHeader()}
      <section class="pick-intro">
        ${icon('dice')}
        <h1>帮我选一个</h1>
        <p>不纠结，符合条件的随机安排才惊喜。</p>
      </section>
      ${renderFilters('pick')}
      ${renderDrawStage()}
      ${idle ? `
        <div style="display:grid;justify-items:center">
          <button class="primary-button draw-button" data-action="${pool.length ? 'start-pick' : 'reset-pick'}">
            ${icon(pool.length ? 'dice' : 'restart')}${pool.length ? '开始抽' : '放宽条件再试试'}
          </button>
        </div>
      ` : ''}
      <p class="data-note">每次只推荐一个，减少选择，周末更容易出发</p>
    </main>
  `;
}

function renderDetail() {
  const activity = getActivity(state.detailId);
  const saved = isSaved(activity.id);
  return `
    <main class="page page--detail" id="main-content">
      <div class="detail-topbar">
        <button class="back-button" data-action="detail-back">${icon('chevron-left')}返回</button>
        ${activity.archive && !saved ? '' : `<button class="favorite-button ${saved ? 'is-saved' : ''}" style="position:static;box-shadow:none"
          data-action="favorite" data-id="${activity.id}" aria-label="${saved ? '取消收藏' : '收藏'}" aria-pressed="${saved}">${icon('heart')}</button>`}
      </div>
      <div class="detail-cover ${toneClass(activity)}">
        <img class="activity-image" src="${activity.image}" alt="${activity.name} · ${activity.imageCredit}">
        <span class="cover-category">${activity.category}</span>
      </div>
      <p class="image-credit">图片：<a href="${activity.imageSource}" target="_blank" rel="noopener noreferrer">${activity.imageCredit} · 查看来源</a></p>
      <article class="detail-card">
        <h1 class="detail-title">${activity.name}</h1>
        ${activity.archive ? '<p class="archive-notice">该活动已结束，以下为往期活动资料。</p>' : ''}
        <div class="detail-meta">
          <div class="detail-meta-row">
            <span class="detail-meta-icon">${icon('calendar')}</span>
            <div><span class="detail-meta-label">日期时间</span><span class="detail-meta-value">${fullDateTime(activity)}</span></div>
          </div>
          <div class="detail-meta-row">
            <span class="detail-meta-icon">${icon('pin')}</span>
            <div><span class="detail-meta-label">活动地点</span><span class="detail-meta-value">${activity.venue}</span></div>
          </div>
          <div class="detail-meta-row">
            <span class="detail-meta-icon">${icon('wallet')}</span>
            <div><span class="detail-meta-label">票价</span><span class="detail-meta-value is-price">${priceText(activity.price)}</span></div>
          </div>
          <div class="detail-meta-row">
            <span class="detail-meta-icon">${icon('route')}</span>
            <div><span class="detail-meta-label">距离与场景</span><span class="detail-meta-value">${distanceText(activity.distance)} · ${activity.indoor ? '室内' : '室外'}</span></div>
          </div>
        </div>
        <section class="detail-section">
          <h2>活动介绍</h2>
          <p>${activity.intro}</p>
        </section>
        <div class="audience-box">${icon('users')}<div><span>适合人群</span><strong>${activity.audience}</strong></div></div>
      </article>
      <p class="data-note">活动信息为内置数据，出发前请以官方渠道公告为准</p>
    </main>
    <div class="detail-action-bar">
      <div class="detail-action-inner">
        <div class="detail-action-price"><span>票价起</span><strong>${priceText(activity.price)}</strong></div>
        ${activity.archive && !saved
          ? '<span class="archived-action">活动已结束</span>'
          : `<button class="primary-button ${saved ? 'is-saved' : ''}" data-action="favorite" data-id="${activity.id}" aria-pressed="${saved}">
            ${icon(saved ? 'check' : 'heart')}${saved ? '已在清单中' : '加入我的清单'}
          </button>`}
      </div>
    </div>
  `;
}

function renderBottomNav() {
  const items = [
    { view: 'discover', label: '发现', icon: 'compass' },
    { view: 'pick', label: '帮我选', icon: 'dice', pick: true },
    { view: 'list', label: '我的清单', icon: 'list' }
  ];
  return `
    <nav class="bottom-nav" aria-label="主导航">
      <div class="bottom-nav-inner">
        ${items.map(item => `
          <button class="nav-item ${item.pick ? 'nav-item--pick' : ''} ${state.view === item.view ? 'is-active' : ''}"
            data-action="nav" data-view="${item.view}" ${state.view === item.view ? 'aria-current="page"' : ''}>
            ${item.pick ? `<span class="nav-pick-icon">${icon(item.icon)}</span>` : icon(item.icon)}
            <span>${item.label}</span>
            ${item.view === 'list' && state.favorites.length ? `<span class="nav-badge">${state.favorites.length}</span>` : ''}
          </button>
        `).join('')}
      </div>
    </nav>
  `;
}

function renderConfirmClear() {
  if (!state.confirmClear) return '';
  return `
    <div class="modal-backdrop" data-action="cancel-clear" role="presentation">
      <section class="confirm-sheet" role="dialog" aria-modal="true" aria-labelledby="confirm-title" data-modal-content>
        <h2 id="confirm-title">确定清空清单？</h2>
        <p>清单里的 ${state.favorites.length} 个活动都会被移除，这个操作无法撤销。</p>
        <div class="confirm-actions">
          <button class="secondary-button" data-action="cancel-clear">先不清空</button>
          <button class="danger-button" data-action="confirm-clear">${icon('trash')}确认清空</button>
        </div>
      </section>
    </div>
  `;
}

function demoMiniCard(activity) {
  return `
    <div class="demo-mini-card">
      <div class="demo-mini-art">
        <img src="${activity.image}" alt="" loading="lazy">
      </div>
      <strong>${activity.name}</strong>
      <span>${priceText(activity.price)}</span>
    </div>
  `;
}

function renderDemoVisual() {
  const step = state.demo.step;
  if (step === 0) {
    const first = getActivity('songguo-comedy');
    const second = getActivity('xiaohai-xiangsheng');
    return `
      <div class="demo-stage-card">
        <h2 class="demo-mini-title">先缩小范围，再挑喜欢的</h2>
        <div class="demo-mini-weather">${icon('compass')}按喜欢的类型，发现杭州好去处</div>
        <div class="demo-mini-chips">
          <span class="demo-mini-chip is-active">演出</span>
          <span class="demo-mini-chip">展览</span>
          <span class="demo-mini-chip">市集</span>
          <span class="demo-mini-chip">免费活动</span>
        </div>
        <div class="demo-mini-filters">
          <span class="demo-mini-chip is-active">预算：100 元内</span>
          <span class="demo-mini-chip is-active">距离：20 km 内</span>
          <span class="demo-mini-chip">场景：室内</span>
        </div>
        <div class="demo-mini-list">${demoMiniCard(first)}${demoMiniCard(second)}</div>
      </div>
    `;
  }
  if (step === 1) {
    return `
      <div class="demo-stage-card demo-pick-stage">
        <div>
          <div class="draw-dice">${icon('dice')}</div>
          <h2>正在帮你翻牌…</h2>
          <p>预算、距离、场景都已考虑</p>
        </div>
      </div>
    `;
  }
  if (step === 2) {
    const activity = getActivity('songguo-comedy');
    return `
      <div class="demo-stage-card">
        <div class="demo-heart-burst">${icon('heart')}</div>
        <h2 class="demo-mini-title">${activity.name}</h2>
        <div class="result-meta">
          <div>${icon('calendar')}<span>${formatDate(activity.date)} ${activity.time}</span></div>
          <div>${icon('pin')}<span>${activity.venue}</span></div>
        </div>
        <button class="primary-button" style="width:100%;margin-top:18px" data-action="demo-next">${icon('check')}已加入我的清单</button>
      </div>
    `;
  }
  if (step === 3) {
    const activity = getActivity('songguo-comedy');
    return `
      <div class="demo-stage-card">
        <h2 class="demo-mini-title">我的清单 · 1 个安排</h2>
        <div class="demo-list-row">
          <div class="demo-list-art"><img src="${activity.image}" alt="" loading="lazy"></div>
          <div><strong>${activity.name}</strong><span>${formatDate(activity.date)} ${activity.time} · ${priceText(activity.price)}</span></div>
        </div>
        <p style="margin:16px 0 0;color:var(--site-muted);font-size:13px">按日期时间排好，周末安排一眼就懂。</p>
      </div>
    `;
  }
  return `
    <div class="demo-stage-card demo-end">
      <div class="demo-end-mark">${icon('sun')}</div>
      <h2>这个周末，就这么定了</h2>
      <p>从发现到决定，只要一分钟。<br>现在去挑一个你喜欢的活动吧。</p>
      <button class="primary-button" data-action="demo-finish">开始探索${icon('arrow-right')}</button>
    </div>
  `;
}

function renderDemo() {
  if (!state.demo.open) return '';
  const { step, playing } = state.demo;
  return `
    <section class="demo-overlay" role="dialog" aria-modal="true" aria-label="周末去哪儿功能演示">
      <div class="demo-top">
        <div class="demo-label">${icon('play')}功能演示</div>
        <div class="demo-step-count">第 ${step + 1} / 5 步 · ${DEMO_STEPS[step]}</div>
      </div>
      <div class="demo-progress" aria-hidden="true">
        ${DEMO_STEPS.map((_, index) => `<span class="${index <= step ? 'is-done' : ''}"></span>`).join('')}
      </div>
      <div class="demo-body">
        <div class="demo-slide" key="${step}">${renderDemoVisual()}</div>
      </div>
      <div class="demo-caption-area">
        <p class="demo-caption" aria-live="polite">${DEMO_CAPTIONS[step]}</p>
        <div class="demo-controls">
          <button class="demo-control demo-control--primary" data-action="demo-toggle">
            ${icon(step === 4 ? 'restart' : playing ? 'pause' : 'play')}
            <span>${step === 4 ? '重新开始' : playing ? '暂停' : '继续'}</span>
          </button>
          <button class="demo-control" data-action="demo-prev" ${step === 0 ? 'disabled' : ''} aria-label="上一步">${icon('chevron-left')}<span>上一步</span></button>
          <button class="demo-control" data-action="demo-next" ${step === 4 ? 'disabled' : ''} aria-label="下一步">${icon('chevron-right')}<span>下一步</span></button>
          <button class="demo-control" data-action="demo-restart" aria-label="重新开始演示">${icon('restart')}<span>重播</span></button>
          <button class="demo-control" data-action="demo-exit" aria-label="退出演示">${icon('close')}<span>退出</span></button>
        </div>
      </div>
    </section>
  `;
}

function render() {
  let content;
  if (state.view === 'detail') {
    content = renderDetail();
  } else if (state.view === 'pick') {
    content = renderPick();
  } else if (state.view === 'list') {
    content = renderList();
  } else {
    content = renderDiscover();
  }
  app.innerHTML = content + (state.view === 'detail' ? '' : renderBottomNav()) + renderConfirmClear() + renderDemo();
  document.body.classList.toggle('overlay-open', state.demo.open || state.confirmClear);
}

function scheduleDemo() {
  clearTimeout(state.demo.timer);
  if (!state.demo.open || !state.demo.playing || state.demo.step >= DEMO_STEPS.length - 1) return;
  state.demo.timer = setTimeout(() => {
    if (!state.demo.open || !state.demo.playing) return;
    state.demo.step += 1;
    if (state.demo.step === DEMO_STEPS.length - 1) state.demo.playing = false;
    render();
    scheduleDemo();
  }, 3000);
}

function openDemo() {
  clearTimeout(state.demo.timer);
  state.confirmClear = false;
  state.demo = { open: true, step: 0, playing: true, timer: null };
  render();
  scheduleDemo();
}

function closeDemo(goDiscover = false) {
  clearTimeout(state.demo.timer);
  state.demo = { open: false, step: 0, playing: false, timer: null };
  render();
  if (goDiscover) navigate('discover');
}

function setDemoStep(step, autoplay = true) {
  const next = Math.max(0, Math.min(DEMO_STEPS.length - 1, step));
  state.demo.step = next;
  state.demo.playing = autoplay && next < DEMO_STEPS.length - 1;
  render();
  scheduleDemo();
}

function startPick() {
  const pool = pickPool();
  if (!pool.length) return;
  drawToken++;
  const token = drawToken;
  const previousId = state.pickedId;
  state.pickPhase = 'drawing';
  state.pickedId = null;
  render();
  clearTimeout(drawTimer);
  drawTimer = setTimeout(() => {
    if (token !== drawToken || state.view !== 'pick') return;
    const choices = pool.filter(activity => activity.id !== previousId);
    const picked = choices[Math.floor(Math.random() * choices.length)] || pool[0];
    state.pickedId = picked.id;
    state.pickPhase = 'result';
    render();
  }, 1050);
}

function handleAction(action, element) {
  const id = element.dataset.id;
  const view = element.dataset.view;
  switch (action) {
    case 'nav':
      navigate(view);
      break;
    case 'category':
      state.category = element.dataset.value;
      render();
      break;
    case 'filter': {
      const scope = element.dataset.scope;
      const field = element.dataset.field;
      const target = scope === 'pick' ? state.pick : state.filters;
      target[field] = element.dataset.value;
      if (scope === 'pick') {
        state.pickPhase = 'idle';
        state.pickedId = null;
        drawToken++;
        clearTimeout(drawTimer);
      }
      render();
      break;
    }
    case 'reset-filters':
      resetFilters('discover');
      break;
    case 'reset-pick':
      resetFilters('pick');
      break;
    case 'detail':
      openDetail(id);
      break;
    case 'detail-back':
      navigate(state.detailReturnView || 'discover');
      break;
    case 'favorite':
      toggleFavorite(id);
      break;
    case 'remove':
      toggleFavorite(id);
      break;
    case 'start-pick':
      startPick();
      break;
    case 'pick-save':
      if (!isSaved(id)) {
        state.favorites.push(id);
        saveFavorites();
        showToast('就它了！已加入我的清单');
        render();
      } else {
        showToast('这个活动已经在清单里了');
      }
      break;
    case 'ask-clear':
      state.confirmClear = true;
      render();
      break;
    case 'cancel-clear':
      state.confirmClear = false;
      render();
      break;
    case 'confirm-clear':
      state.favorites = [];
      saveFavorites();
      state.confirmClear = false;
      render();
      showToast('清单已清空');
      break;
    case 'demo-open':
      openDemo();
      break;
    case 'demo-toggle':
      if (state.demo.step === DEMO_STEPS.length - 1) {
        setDemoStep(0, true);
      } else {
        state.demo.playing = !state.demo.playing;
        render();
        scheduleDemo();
      }
      break;
    case 'demo-prev':
      setDemoStep(state.demo.step - 1, true);
      break;
    case 'demo-next':
      setDemoStep(state.demo.step + 1, true);
      break;
    case 'demo-restart':
      setDemoStep(0, true);
      break;
    case 'demo-exit':
      closeDemo(false);
      break;
    case 'demo-finish':
      closeDemo(true);
      break;
  }
}

document.addEventListener('click', event => {
  const actionButton = event.target.closest('button[data-action]');
  const target = actionButton || event.target.closest('[data-action]');
  if (!target || target.disabled) return;
  if (target.closest('[data-modal-content]') && !actionButton) return;
  handleAction(target.dataset.action, target);
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (state.confirmClear) {
      state.confirmClear = false;
      render();
    } else if (state.demo.open) {
      closeDemo(false);
    }
  }
});

window.addEventListener('hashchange', routeFromHash);
routeFromHash();
