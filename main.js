// 大理城市文创志 · 交互逻辑与板块渲染引擎

import {
  NAV_ITEMS,
  SCENERY_DATA,
  CUISINE_DATA,
  HISTORY_DATA,
  CRAFT_DATA,
  ITINERARY_DATA,
} from './data.js';
import { initDaliScene } from './scene3d.js';

// ---------- 1. 初始化 3D 横版大理文庙场景 ----------
const canvas = document.getElementById('dali-canvas');
const daliScene = initDaliScene(canvas);

// ---------- 2. 昼夜晨昏主题切换（联动 CSS 色票与 2.5D 光影） ----------
const htmlEl = document.documentElement;
const themeBtn = document.getElementById('btn-theme-toggle');
let currentTheme = 'day';

function applyTheme(nextTheme) {
  currentTheme = nextTheme;
  htmlEl.setAttribute('data-theme', nextTheme);
  const isNight = nextTheme === 'night';
  themeBtn.setAttribute('aria-pressed', String(isNight));
  themeBtn.setAttribute('title', isNight ? '切换为白昼' : '切换为夜晚');
  daliScene.setTheme(nextTheme);
}

themeBtn.addEventListener('click', () => {
  applyTheme(currentTheme === 'day' ? 'night' : 'day');
});

// ---------- 3. 横向左右切屏引擎 + 顶栏板块索引联动 ----------
const slidesTrack = document.getElementById('slides-track');
const slidePanels = [...document.querySelectorAll('.slide-panel')];
const slidePrevBtn = document.getElementById('slide-prev');
const slideNextBtn = document.getElementById('slide-next');
const slideCounterEl = document.getElementById('slide-counter');
const topbarBrandLink = document.querySelector('.topbar-left');
const indexBarList = document.getElementById('index-bar-list');
const indexCursor = document.getElementById('index-cursor');

const SLIDE_IDS = ['hero', ...NAV_ITEMS.map((item) => item.id), 'epilogue'];
let currentSlideIdx = 0;
let historyAutoTrigger = null;
let itineraryMapInvalidate = null;

indexBarList.innerHTML = NAV_ITEMS.map((item, idx) => {
  const lead = item.zh.slice(0, 1);
  const rest = item.zh.slice(1);
  return `
    <a class="index-item" href="#${item.id}" data-target="${item.id}" data-slide-to="${idx + 1}">
      <div class="index-item-top">
        <span class="index-zh"><span class="index-zh-lead">${lead}</span><span class="index-zh-rest">${rest}</span></span>
      </div>
    </a>
  `;
}).join('');

const indexLinks = [...indexBarList.querySelectorAll('.index-item')];

function moveIndexCursor(el) {
  if (!indexCursor) return;
  if (!el) {
    indexCursor.style.width = '0px';
    return;
  }
  const bar = indexBarList.parentElement;
  const barRect = bar.getBoundingClientRect();
  const rect = el.getBoundingClientRect();
  indexCursor.style.width = `${rect.width}px`;
  indexCursor.style.transform = `translateX(${rect.left - barRect.left + bar.scrollLeft}px)`;
}

let prevSlideIdx = -1;

function goToSlide(nextIdx) {
  const target = Math.max(0, Math.min(slidePanels.length - 1, nextIdx));
  const dir = prevSlideIdx === -1 ? 1 : target >= prevSlideIdx ? 1 : -1;
  const changed = target !== prevSlideIdx;
  prevSlideIdx = target;
  currentSlideIdx = target;

  if (slidesTrack) {
    slidesTrack.style.transform = `translate3d(-${target * 100}vw, 0, 0)`;
  }

  // 触发两段式切屏入场动画：背景先滑过来，再由当前屏各组件按方向依次错峰滑入
  if (changed) {
    slidePanels.forEach((panel, idx) => {
      panel.classList.remove('is-slide-entered');
      if (idx === target) {
        panel.style.setProperty('--slide-dir', String(dir));
        void panel.offsetWidth; // 强制回流以重新触发关键帧动画
        panel.classList.add('is-slide-entered');
      }
    });
  }

  // 透明顶栏根据当前屏底色自动切换深浅文字对比（首页、景屏与苍山压暗结尾页统一白字高对比）
  document.body.classList.toggle('header-on-dark', target === 0 || target === 1 || target === 6);

  // 同步顶栏激活态与朱砂游标（结尾页不占顶栏入口，游标轻隐）
  indexLinks.forEach((l, i) => {
    l.classList.toggle('is-active', i + 1 === target);
  });
  const activeLink = target > 0 && target <= indexLinks.length ? indexLinks[target - 1] : null;
  moveIndexCursor(activeLink);

  // 更新右下角翻页器状态
  if (slidePrevBtn) slidePrevBtn.classList.toggle('is-hidden', target === 0);
  if (slideNextBtn) slideNextBtn.classList.toggle('is-hidden', target === slidePanels.length - 1);
  if (slideCounterEl) {
    slideCounterEl.textContent = `${String(target + 1).padStart(2, '0')} / ${String(slidePanels.length).padStart(2, '0')}`;
  }

  // 滑入「史 · 南诏至大理」时自动触发墨道推进
  if (target === 3 && typeof historyAutoTrigger === 'function') {
    historyAutoTrigger();
  }

  // 滑入「游 · 五日慢行手帖」时刷新真实导航地图尺寸并聚焦当日路线
  if (target === 5 && typeof itineraryMapInvalidate === 'function') {
    itineraryMapInvalidate();
  }
}

indexLinks.forEach((link) => {
  link.addEventListener('mouseenter', () => moveIndexCursor(link));
  link.addEventListener('click', (e) => {
    e.preventDefault();
    goToSlide(Number(link.dataset.slideTo));
  });
});

if (topbarBrandLink) {
  topbarBrandLink.addEventListener('click', (e) => {
    e.preventDefault();
    goToSlide(0);
  });
}

document.querySelectorAll('.js-slide-link').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    goToSlide(Number(link.dataset.slideTo || 0));
  });
});

if (slidePrevBtn) slidePrevBtn.addEventListener('click', () => goToSlide(currentSlideIdx - 1));
if (slideNextBtn) slideNextBtn.addEventListener('click', () => goToSlide(currentSlideIdx + 1));

// 键盘左右方向键切屏
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'ArrowRight') goToSlide(currentSlideIdx + 1);
  if (e.key === 'ArrowLeft') goToSlide(currentSlideIdx - 1);
});

// 滚轮切屏（若当前屏内部未滚到底/顶，优先内部滚动；到边界后顺滑左右翻屏）
let wheelLocked = false;
window.addEventListener(
  'wheel',
  (e) => {
    if (wheelLocked) return;
    const panel = slidePanels[currentSlideIdx];
    const absX = Math.abs(e.deltaX);
    const absY = Math.abs(e.deltaY);

    // 横向触摸板滑动直接切屏
    if (absX > absY && absX > 24) {
      wheelLocked = true;
      goToSlide(currentSlideIdx + (e.deltaX > 0 ? 1 : -1));
      setTimeout(() => (wheelLocked = false), 720);
      return;
    }

    // 纵向滚轮：仅当当前屏内部已滚到顶或底时，触发左右切屏
    if (absY > 28 && panel) {
      const canScrollDown = panel.scrollTop + panel.clientHeight < panel.scrollHeight - 4;
      const canScrollUp = panel.scrollTop > 4;
      if (e.deltaY > 0 && !canScrollDown && currentSlideIdx < slidePanels.length - 1) {
        wheelLocked = true;
        goToSlide(currentSlideIdx + 1);
        setTimeout(() => (wheelLocked = false), 720);
      } else if (e.deltaY < 0 && !canScrollUp && currentSlideIdx > 0) {
        wheelLocked = true;
        goToSlide(currentSlideIdx - 1);
        setTimeout(() => (wheelLocked = false), 720);
      }
    }
  },
  { passive: true }
);

indexBarList.addEventListener('mouseleave', () => {
  const active = currentSlideIdx > 0 && currentSlideIdx <= indexLinks.length ? indexLinks[currentSlideIdx - 1] : null;
  moveIndexCursor(active);
});

window.addEventListener('resize', () => {
  const active = currentSlideIdx > 0 && currentSlideIdx <= indexLinks.length ? indexLinks[currentSlideIdx - 1] : null;
  moveIndexCursor(active);
});

// 支持通过 URL hash 定位初始屏
const initialHash = window.location.hash.replace('#', '');
const initialIdx = SLIDE_IDS.indexOf(initialHash);
requestAnimationFrame(() => goToSlide(initialIdx >= 0 ? initialIdx : 0));

// ---------- 4. 01 景 · 屏风折页展陈（含极简建筑线稿 SVG） ----------
function getLandmarkSvg(id, palette) {
  const [c1, c2, c3] = palette;
  const shapes = {
    santa: `
      <rect x="0" y="0" width="400" height="300" fill="${c2}" fill-opacity="0.16"/>
      <path d="M0 245 Q110 218 200 232 T400 238 L400 300 L0 300 Z" fill="${c1}" fill-opacity="0.22"/>
      <g stroke="${c1}" fill="none" stroke-width="1.6">
        <path d="M188 232 L195 66 L205 66 L212 232"/>
        ${Array.from({ length: 11 }, (_, i) => `<line x1="${184 + i * 0.7}" y1="${216 - i * 13}" x2="${216 - i * 0.7}" y2="${216 - i * 13}"/>`).join('')}
        <path d="M126 232 L132 130 L138 130 L144 232"/>
        <path d="M256 232 L262 130 L268 130 L274 232"/>
      </g>
      <circle cx="318" cy="76" r="22" stroke="${c3}" fill="none" stroke-width="1.2"/>
    `,
    erhai: `
      <rect x="0" y="0" width="400" height="300" fill="${c2}" fill-opacity="0.14"/>
      <path d="M0 175 Q95 130 190 156 T400 148 L400 185 L0 185 Z" fill="${c1}" fill-opacity="0.18"/>
      ${Array.from({ length: 7 }, (_, i) => `<path d="M28 ${196 + i * 14} Q140 ${190 + i * 14} 240 ${198 + i * 14} T372 ${194 + i * 14}" stroke="${c1}" stroke-opacity="${0.55 - i * 0.06}" fill="none" stroke-width="1.2"/>`).join('')}
      <circle cx="290" cy="86" r="28" fill="${c3}" fill-opacity="0.26"/>
    `,
    xizhou: `
      <rect x="0" y="0" width="400" height="300" fill="${c2}" fill-opacity="0.2"/>
      <g stroke="${c3}" fill="none" stroke-width="1.5">
        <path d="M70 218 L70 132 L200 94 L330 132 L330 218 Z"/>
        <path d="M52 138 Q200 72 348 138"/>
        <rect x="172" y="156" width="56" height="62"/>
        <line x1="200" y1="156" x2="200" y2="218"/>
      </g>
      <path d="M0 240 Q120 225 240 242 T400 236 L400 300 L0 300 Z" fill="${c1}" fill-opacity="0.28"/>
    `,
    cangshan: `
      <rect x="0" y="0" width="400" height="300" fill="${c2}" fill-opacity="0.16"/>
      <path d="M0 228 L68 128 L124 166 L194 74 L268 158 L328 112 L400 205 L400 300 L0 300 Z" fill="${c1}" fill-opacity="0.24"/>
      <path d="M168 108 L194 74 L220 108 L206 102 L194 114 L182 102 Z" fill="${c3}" fill-opacity="0.88"/>
      <line x1="24" y1="168" x2="376" y2="168" stroke="${c3}" stroke-width="3" stroke-opacity="0.72"/>
    `,
  };
  return `<svg class="fold-svg-art" viewBox="0 0 400 300" aria-hidden="true">${shapes[id] || shapes.cangshan}</svg>`;
}

const sceneryContainer = document.getElementById('scenery-accordion');
const sceneryBgA = document.getElementById('scenery-bg-a');
const sceneryBgB = document.getElementById('scenery-bg-b');
let activeSceneryIdx = 0;
let sceneryBgSlot = 0;

function updateSceneryBackdrop(imageUrl, immediate = false) {
  if (!sceneryBgA || !sceneryBgB || !imageUrl) return;
  if (immediate) {
    sceneryBgA.style.backgroundImage = `url("${imageUrl}")`;
    sceneryBgA.classList.add('is-active');
    sceneryBgB.classList.remove('is-active');
    sceneryBgSlot = 0;
    return;
  }
  const incoming = sceneryBgSlot === 0 ? sceneryBgB : sceneryBgA;
  const outgoing = sceneryBgSlot === 0 ? sceneryBgA : sceneryBgB;
  sceneryBgSlot = sceneryBgSlot === 0 ? 1 : 0;
  incoming.style.backgroundImage = `url("${imageUrl}")`;
  requestAnimationFrame(() => {
    incoming.classList.add('is-active');
    outgoing.classList.remove('is-active');
  });
}

function initScenery() {
  sceneryContainer.innerHTML = SCENERY_DATA.map((item, idx) => {
    const isOpen = idx === activeSceneryIdx;
    const visual = item.image
      ? `<img src="${item.image}" alt="${item.name}" loading="lazy" />`
      : getLandmarkSvg(item.id, item.palette);
    return `
      <article class="fold-panel ${isOpen ? 'is-open' : ''}" data-idx="${idx}" role="tab" aria-selected="${isOpen}" tabindex="0">
        <!-- 收拢态：独立青白玉简竖排条 -->
        <div class="fold-strip" aria-hidden="${isOpen}">
          <span class="fold-strip-title">${item.name}</span>
          <span class="jade-carve-mark" aria-hidden="true"></span>
        </div>

        <!-- 展开态：左玉简文 35% + 右实景图 65% 满高大画幅 -->
        <div class="fold-expanded" aria-hidden="${!isOpen}">
          <div class="fold-text-col">
            <div class="fold-text-top">
              <span class="fold-era">${item.era}</span>
              <h3 class="fold-title">${item.name}</h3>
              <p class="fold-desc">${item.desc}</p>
            </div>
            <div class="fold-text-foot">
              <p class="fold-arch-note">${item.architecturalNote}</p>
              <div class="fold-foot-meta">
                <span class="fold-vertical-tag">${item.vertical}</span>
              </div>
            </div>
          </div>
          <div class="fold-plate">${visual}</div>
        </div>
      </article>
    `;
  }).join('');

  updateSceneryBackdrop(SCENERY_DATA[activeSceneryIdx]?.image, true);

  const panels = [...sceneryContainer.querySelectorAll('.fold-panel')];

  function activatePanel(idx) {
    if (idx === activeSceneryIdx) return;
    activeSceneryIdx = idx;
    panels.forEach((p, i) => {
      const open = i === idx;
      p.classList.toggle('is-open', open);
      p.setAttribute('aria-selected', String(open));
      const strip = p.querySelector('.fold-strip');
      const expanded = p.querySelector('.fold-expanded');
      if (strip) strip.setAttribute('aria-hidden', String(open));
      if (expanded) expanded.setAttribute('aria-hidden', String(!open));
    });
    updateSceneryBackdrop(SCENERY_DATA[idx]?.image, false);
  }

  panels.forEach((panel) => {
    const idx = Number(panel.dataset.idx);
    panel.addEventListener('click', () => activatePanel(idx));
    panel.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        activatePanel(idx);
      }
    });
  });
}
initScenery();

// ---------- 5. 02 食 · 五味竖版交错拼接画卷 ----------
const cuisineCollageEl = document.getElementById('cuisine-collage');

// 中式盘长回纹 + 三线圆点延伸 SVG 角花（左上 + 右下对角呼应）
function createGuofengCornersMarkup() {
  const svg = `
    <svg viewBox="0 0 112 112" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <g class="fret-lines" stroke="currentColor" stroke-width="1.55" stroke-linecap="square" stroke-linejoin="miter">
        <!-- 顶部小回环 -->
        <path d="M22 14 V6 H38 V22" />
        <!-- 左侧小回环 -->
        <path d="M14 22 H6 V38 H22" />
        <!-- 内角小回格 -->
        <path d="M30 38 H38 V30" />
        <!-- 横向三条错落延伸线 -->
        <path d="M14 14 H72" />
        <path d="M6 22 H102" />
        <path d="M14 30 H72" />
        <!-- 纵向三条错落延伸线 -->
        <path d="M14 14 V72" />
        <path d="M22 6 V102" />
        <path d="M30 14 V72" />
      </g>
      <g class="fret-dots">
        <circle cx="72" cy="14" r="2.7" />
        <circle cx="102" cy="22" r="2.8" />
        <circle cx="72" cy="30" r="2.7" />
        <circle cx="14" cy="72" r="2.7" />
        <circle cx="22" cy="102" r="2.8" />
        <circle cx="30" cy="72" r="2.7" />
      </g>
    </svg>
  `;
  return `
    <span class="guofeng-corner corner-tl" aria-hidden="true">${svg}</span>
    <span class="guofeng-corner corner-br" aria-hidden="true">${svg}</span>
  `;
}

// 为静态国风外框（如五日慢行手帖）挂载对角盘长角花
document.querySelectorAll('.guofeng-frame').forEach((frame) => {
  frame.insertAdjacentHTML('afterbegin', createGuofengCornersMarkup());
});

function renderCuisineCollage() {
  if (!cuisineCollageEl) return;
  cuisineCollageEl.innerHTML = CUISINE_DATA.map((item, idx) => {
    const staggerClass = idx % 2 === 0 ? 'is-up' : 'is-down';
    return `
      <article class="cuisine-strip ${staggerClass}" tabindex="0">
        <div class="cuisine-strip-media">
          <img src="${item.image}" alt="${item.name}" loading="lazy" />
          <div class="cuisine-strip-scrim" aria-hidden="true"></div>
        </div>
        <span class="cuisine-strip-season">${item.season}</span>
        <div class="cuisine-strip-info">
          <span class="cuisine-strip-origin">${item.origin}</span>
          <h3 class="cuisine-strip-title">${item.name}</h3>
          <p class="cuisine-strip-taste">${item.taste}</p>
          <div class="cuisine-strip-detail">
            <p class="cuisine-strip-desc">${item.desc}</p>
            <p class="cuisine-strip-tip">${item.tip}</p>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

renderCuisineCollage();

// ---------- 6. 03 史 · 残破古董宣纸 × 横向曲折粗细不均水墨路线（无滚动条、一上一下交替落字） ----------
function initHistoryJourney() {
  const container = document.getElementById('history-timeline');
  const replayBtn = document.getElementById('btn-replay-history');
  if (!container) return;

  const MAP_W = 1200;
  const MAP_H = 580;

  // 上排标注（0,2,4）挂在波峰上方向上展开，下排标注（1,3,5）挂在波谷下方向下展开，彻底避开墨道与邻栏
  const anchors = [
    { x: 144, y: 248, pos: 'top', noteShift: '-34%', stemX: '34%' },
    { x: 300, y: 332, pos: 'bottom', noteShift: '-64%', stemX: '64%' },
    { x: 540, y: 242, pos: 'top', noteShift: '-44%', stemX: '44%' },
    { x: 684, y: 336, pos: 'bottom', noteShift: '-60%', stemX: '60%' },
    { x: 936, y: 246, pos: 'top', noteShift: '-50%', stemX: '50%' },
    { x: 1068, y: 330, pos: 'bottom', noteShift: '-68%', stemX: '68%' },
  ];

  const startPt = { x: 42, y: 304 };
  const endPt = { x: 1164, y: 274 };
  const allPts = [startPt, ...anchors, endPt];

  let centerD = `M ${allPts[0].x} ${allPts[0].y}`;
  for (let i = 0; i < allPts.length - 1; i++) {
    const p0 = allPts[i];
    const p1 = allPts[i + 1];
    const dx = p1.x - p0.x;
    const c1x = p0.x + dx * 0.5;
    const c1y = p0.y;
    const c2x = p1.x - dx * 0.5;
    const c2y = p1.y;
    centerD += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p1.x} ${p1.y}`;
  }

  container.innerHTML = `
    <img class="journey-paper-bg" src="./assets/ancient-xuan-map.png" alt="" aria-hidden="true" />

    <svg class="journey-svg" viewBox="0 0 ${MAP_W} ${MAP_H}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="history-ink-grad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="var(--ink)" stop-opacity="0.88" />
          <stop offset="55%" stop-color="var(--accent)" stop-opacity="0.92" />
          <stop offset="100%" stop-color="var(--seal)" stop-opacity="0.92" />
        </linearGradient>
        <filter id="ink-edge-filter" x="-4%" y="-14%" width="108%" height="128%">
          <feTurbulence type="fractalNoise" baseFrequency="0.032" numOctaves="3" seed="11" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="5" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <mask id="history-progress-mask">
          <path id="history-mask-stroke" d="${centerD}" fill="none" stroke="white" stroke-width="76" stroke-linecap="round" />
        </mask>
      </defs>

      <path id="history-center-ref" d="${centerD}" fill="none" stroke="none" />
      <path id="history-brush-base" class="journey-brush-base" filter="url(#ink-edge-filter)" />
      <path id="history-brush-lit" class="journey-brush-lit" filter="url(#ink-edge-filter)" mask="url(#history-progress-mask)" />

      <circle id="history-tip-ring" class="journey-tip-ring" cx="${startPt.x}" cy="${startPt.y}" r="12" />
      <circle id="history-tip-glow" class="journey-tip-glow" cx="${startPt.x}" cy="${startPt.y}" r="5.5" />
    </svg>

    ${HISTORY_DATA.map((h, i) => {
      const a = anchors[i] || anchors[anchors.length - 1];
      return `
        <article
          class="journey-milestone pos-${a.pos}"
          data-idx="${i}"
          style="--nx:${((a.x / MAP_W) * 100).toFixed(2)}%;--ny:${((a.y / MAP_H) * 100).toFixed(2)}%;--note-shift:${a.noteShift};--stem-x:${a.stemX};"
        >
          <button class="journey-dot-btn" type="button" aria-label="点亮 ${h.year} 年：${h.title}">
            <span class="journey-dot-core" aria-hidden="true"></span>
          </button>
          <div class="journey-note">
            <div class="journey-note-head">
              <span class="timeline-year mono">${h.year}</span>
              <span class="timeline-dynasty mono">${h.dynasty}</span>
            </div>
            <h3 class="timeline-title">${h.title}</h3>
            <p class="timeline-summary">${h.summary}</p>
          </div>
        </article>
      `;
    }).join('')}
  `;

  const centerRef = container.querySelector('#history-center-ref');
  const maskStroke = container.querySelector('#history-mask-stroke');
  const baseBrush = container.querySelector('#history-brush-base');
  const litBrush = container.querySelector('#history-brush-lit');
  const tipGlow = container.querySelector('#history-tip-glow');
  const tipRing = container.querySelector('#history-tip-ring');
  const milestones = [...container.querySelectorAll('.journey-milestone')];

  const totalLen = centerRef.getTotalLength();

  // 采样中心线，构造粗一点且宽窄不均匀的书法墨道
  const samples = 240;
  const topEdge = [];
  const botEdge = [];

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const len = t * totalLen;
    const pt = centerRef.getPointAtLength(len);
    const pPrev = centerRef.getPointAtLength(Math.max(0, len - 2));
    const pNext = centerRef.getPointAtLength(Math.min(totalLen, len + 2));
    const dx = pNext.x - pPrev.x;
    const dy = pNext.y - pPrev.y;
    const mag = Math.hypot(dx, dy) || 1;
    const nx = -dy / mag;
    const ny = dx / mag;

    const taper =
      Math.sin(Math.min(1, t * 10) * (Math.PI / 2)) *
      Math.sin(Math.min(1, (1 - t) * 10) * (Math.PI / 2));
    const swell =
      10.5 +
      5.2 * Math.sin(t * Math.PI * 7.2 + 0.5) +
      2.8 * Math.cos(t * Math.PI * 14.5 - 0.3) +
      1.7 * Math.sin(t * Math.PI * 23.0);
    const halfW = Math.max(3.2, swell * (0.42 + 0.58 * taper));

    topEdge.push(`${(pt.x + nx * halfW).toFixed(1)} ${(pt.y + ny * halfW).toFixed(1)}`);
    botEdge.push(`${(pt.x - nx * halfW).toFixed(1)} ${(pt.y - ny * halfW).toFixed(1)}`);
  }

  const brushD = `M ${topEdge.join(' L ')} L ${botEdge.reverse().join(' L ')} Z`;
  baseBrush.setAttribute('d', brushD);
  litBrush.setAttribute('d', brushD);

  const nodeFractions = anchors.map((a) => {
    let bestLen = 0;
    let bestDist = Infinity;
    for (let s = 0; s <= 320; s++) {
      const l = (s / 320) * totalLen;
      const p = centerRef.getPointAtLength(l);
      const d = Math.hypot(p.x - a.x, p.y - a.y);
      if (d < bestDist) {
        bestDist = d;
        bestLen = l;
      }
    }
    return bestLen / totalLen;
  });

  maskStroke.style.strokeDasharray = `${totalLen}`;
  maskStroke.style.strokeDashoffset = `${totalLen}`;

  let rafId = null;
  let hasStarted = false;
  const DURATION_MS = 12000; // 缓慢推进约 12 秒

  function setProgress(p) {
    const clamped = Math.max(0, Math.min(1, p));
    maskStroke.style.strokeDashoffset = `${totalLen * (1 - clamped)}`;

    const tipPt = centerRef.getPointAtLength(clamped * totalLen);
    tipGlow.setAttribute('cx', tipPt.x.toFixed(1));
    tipGlow.setAttribute('cy', tipPt.y.toFixed(1));
    tipRing.setAttribute('cx', tipPt.x.toFixed(1));
    tipRing.setAttribute('cy', tipPt.y.toFixed(1));

    const moving = clamped > 0.005 && clamped < 0.995;
    tipGlow.classList.toggle('is-active', moving);
    tipRing.classList.toggle('is-active', moving);

    milestones.forEach((el, idx) => {
      if (clamped >= nodeFractions[idx] - 0.006) {
        el.classList.add('is-lit');
      } else {
        el.classList.remove('is-lit');
      }
    });
  }

  function startJourney(fromProgress = 0) {
    if (rafId) cancelAnimationFrame(rafId);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setProgress(1);
      return;
    }

    const startTime = performance.now() - fromProgress * DURATION_MS;
    function tick(now) {
      const p = Math.min(1, (now - startTime) / DURATION_MS);
      setProgress(p);
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }
    rafId = requestAnimationFrame(tick);
  }

  milestones.forEach((el, idx) => {
    const btn = el.querySelector('.journey-dot-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        hasStarted = true;
        startJourney(Math.min(0.99, nodeFractions[idx] + 0.005));
      });
    }
  });

  if (replayBtn) {
    replayBtn.addEventListener('click', () => {
      hasStarted = true;
      setProgress(0);
      requestAnimationFrame(() => startJourney(0));
    });
  }

  // 暴露给横向切屏回调：滑入「史」屏时自动开始缓慢前行
  historyAutoTrigger = () => {
    if (!hasStarted) {
      hasStarted = true;
      startJourney(0);
    }
  };
  if (currentSlideIdx === 3) {
    historyAutoTrigger();
  }
}

initHistoryJourney();

// ---------- 7. 04 人 · 匠心屏内 01–04 独立剪纸切页展台（左图右字，零下滑切换） ----------
const craftStageEl = document.getElementById('craft-stage');
const craftSwitcherEl = document.getElementById('craft-switcher');
let activeCraftIdx = 0;

function renderCraftStage(idx) {
  const c = CRAFT_DATA[idx];
  if (!craftStageEl || !c) return;
  craftStageEl.innerHTML = `
    <article class="craft-entry craft-cut-${idx + 1}">
      <div class="craft-media-stage">
        <div class="craft-paper-backing" aria-hidden="true"></div>
        <div class="craft-cut-frame">
          ${
            c.image
              ? `<img src="${c.image}" alt="${c.title}" loading="lazy" />`
              : `
                <div class="craft-placeholder" style="--ph-accent:${c.accent}">
                  <span class="craft-ph-num mono">${c.num}</span>
                  <span class="craft-ph-title">${c.title}</span>
                  <span class="craft-ph-hint">待置入实景画幅</span>
                </div>
              `
          }
        </div>
      </div>

      <div class="craft-copy">
        <div class="craft-meta-row">
          <span class="craft-num mono">${c.num}</span>
          <span class="craft-meta-line" aria-hidden="true"></span>
          <span class="craft-subtitle">${c.subtitle}</span>
        </div>
        <h3 class="craft-title">${c.title}</h3>
        <p class="craft-detail">${c.detail}</p>
      </div>
    </article>
  `;
}

if (craftSwitcherEl) {
  craftSwitcherEl.innerHTML = CRAFT_DATA.map(
    (c, idx) => `
      <button class="craft-switch-btn ${idx === 0 ? 'is-active' : ''}" data-idx="${idx}" role="tab" aria-selected="${idx === 0}" type="button">
        <span class="craft-switch-num mono">${c.num}</span>
        <span class="craft-switch-name">${c.title}</span>
      </button>
    `
  ).join('');

  craftSwitcherEl.querySelectorAll('.craft-switch-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.idx);
      if (idx === activeCraftIdx) return;
      activeCraftIdx = idx;
      craftSwitcherEl.querySelectorAll('.craft-switch-btn').forEach((b, i) => {
        b.classList.toggle('is-active', i === idx);
        b.setAttribute('aria-selected', String(i === idx));
      });
      renderCraftStage(idx);
    });
  });
}

renderCraftStage(0);

// ---------- 7.5 05 游 · 五日慢行手帖（左真实导航地图 × 右单日行程翻页） ----------
const itineraryDetailEl = document.getElementById('itinerary-detail');
const itineraryMapEl = document.getElementById('itinerary-map');
const itineraryMapBadgeEl = document.getElementById('itinerary-map-badge');
const itineraryPrevBtn = document.getElementById('itinerary-prev-day');
const itineraryNextBtn = document.getElementById('itinerary-next-day');
const itineraryProgressEl = document.getElementById('itinerary-day-progress');
let activeDayIdx = 0;
let itineraryMap = null;
let itineraryRouteLayer = null;
let currentStopMarkers = [];

function initItineraryMap() {
  if (!itineraryMapEl || typeof window.L === 'undefined') return;

  // 防止在地图内缩放滚轮触发整页横向切屏
  itineraryMapEl.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

  itineraryMap = window.L.map(itineraryMapEl, {
    center: [25.694, 100.162],
    zoom: 15,
    zoomControl: true,
    attributionControl: false,
  });

  // 高德真实中文导航矢量底图（清晰标注大理古城、苍山、洱海、喜洲、双廊道路与地标）
  window.L.tileLayer('https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}', {
    subdomains: ['1', '2', '3', '4'],
    maxZoom: 18,
    minZoom: 10,
  }).addTo(itineraryMap);

  itineraryRouteLayer = window.L.layerGroup().addTo(itineraryMap);

  itineraryMapInvalidate = () => {
    if (!itineraryMap) return;
    setTimeout(() => {
      itineraryMap.invalidateSize(true);
      drawDayOnMap(activeDayIdx, false);
    }, 360);
  };

  window.addEventListener('resize', () => {
    if (itineraryMap && currentSlideIdx === 5) {
      itineraryMap.invalidateSize(true);
    }
  });
}

function drawDayOnMap(idx, fly = true) {
  if (!itineraryMap || !itineraryRouteLayer) return;
  const d = ITINERARY_DATA[idx];
  const stops = d.stops || [];

  itineraryRouteLayer.clearLayers();
  currentStopMarkers = [];

  if (itineraryMapBadgeEl) {
    itineraryMapBadgeEl.textContent = `${d.day} · ${d.theme}（${stops.length} 站）`;
  }

  if (!stops.length) return;
  const latLngs = stops.map((s) => s.coords);

  // 路线底描白边 + 朱砂红实线，保证在真实街道底图上清晰醒目
  window.L.polyline(latLngs, {
    color: '#ffffff',
    weight: 7,
    opacity: 0.88,
    lineJoin: 'round',
  }).addTo(itineraryRouteLayer);

  window.L.polyline(latLngs, {
    color: '#a83328',
    weight: 4,
    opacity: 0.95,
    dashArray: '10 6',
    lineJoin: 'round',
  }).addTo(itineraryRouteLayer);

  stops.forEach((stop, sIdx) => {
    const icon = window.L.divIcon({
      className: 'map-stop-pin',
      html: `<span class="map-stop-num">${sIdx + 1}</span>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });
    const marker = window.L.marker(stop.coords, { icon })
      .bindTooltip(`${sIdx + 1}. ${stop.name}`, {
        permanent: true,
        direction: sIdx % 2 === 0 ? 'top' : 'bottom',
        offset: sIdx % 2 === 0 ? [0, -14] : [0, 14],
        className: 'map-stop-tooltip',
      })
      .addTo(itineraryRouteLayer);
    currentStopMarkers.push(marker);
  });

  const bounds = window.L.latLngBounds(latLngs);
  const fitOpts = { padding: [52, 52], maxZoom: 15 };
  if (fly) {
    itineraryMap.flyToBounds(bounds, { ...fitOpts, duration: 0.85 });
  } else {
    itineraryMap.fitBounds(bounds, fitOpts);
  }
}

function renderItineraryDay(idx, animate = true) {
  activeDayIdx = Math.max(0, Math.min(ITINERARY_DATA.length - 1, idx));
  const d = ITINERARY_DATA[activeDayIdx];
  const stops = d.stops || [];

  if (itineraryDetailEl) {
    itineraryDetailEl.innerHTML = `
      <div class="itinerary-card ${animate ? 'specimen-inner' : ''}">
        <div class="itinerary-head-row">
          <span class="itinerary-day-badge">${d.day}</span>
          <span class="itinerary-stop-count mono">${stops.length} 个途经点</span>
        </div>
        <h3 class="itinerary-theme">${d.theme}</h3>
        <ol class="itinerary-stops-list">
          ${stops
            .map(
              (s, i) => `
              <li>
                <button class="itinerary-stop-chip" type="button" data-stop-idx="${i}">
                  <span class="stop-chip-num">${i + 1}</span>
                  <span>${s.name}</span>
                </button>
              </li>
            `
            )
            .join('')}
        </ol>
        <p class="itinerary-schedule">${d.schedule}</p>
        <div class="itinerary-meta">
          <div class="itinerary-meta-block">
            <span class="meta-label">今日风味</span>
            <p class="meta-val">${d.flavor}</p>
          </div>
          <div class="itinerary-meta-block">
            <span class="meta-label">行前锦囊</span>
            <p class="meta-val">${d.tip}</p>
          </div>
        </div>
      </div>
    `;

    // 点击右侧任意站点，左侧真实地图平滑定位到该地点
    itineraryDetailEl.querySelectorAll('.itinerary-stop-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sIdx = Number(btn.dataset.stopIdx);
        const stop = stops[sIdx];
        if (itineraryMap && stop) {
          itineraryMap.flyTo(stop.coords, Math.max(itineraryMap.getZoom(), 15), { duration: 0.65 });
        }
      });
    });
  }

  if (itineraryProgressEl) {
    itineraryProgressEl.textContent = `${String(activeDayIdx + 1).padStart(2, '0')} / ${String(ITINERARY_DATA.length).padStart(2, '0')}`;
  }
  if (itineraryPrevBtn) {
    itineraryPrevBtn.disabled = activeDayIdx === 0;
  }
  if (itineraryNextBtn) {
    itineraryNextBtn.disabled = activeDayIdx === ITINERARY_DATA.length - 1;
    itineraryNextBtn.textContent =
      activeDayIdx < ITINERARY_DATA.length - 1
        ? `下一日 · ${ITINERARY_DATA[activeDayIdx + 1].day} →`
        : '已是最终日';
  }

  drawDayOnMap(activeDayIdx, animate);
}

if (itineraryPrevBtn) {
  itineraryPrevBtn.addEventListener('click', () => {
    if (activeDayIdx > 0) renderItineraryDay(activeDayIdx - 1, true);
  });
}

if (itineraryNextBtn) {
  itineraryNextBtn.addEventListener('click', () => {
    if (activeDayIdx < ITINERARY_DATA.length - 1) renderItineraryDay(activeDayIdx + 1, true);
  });
}

initItineraryMap();
renderItineraryDay(0, false);

// ---------- 7.5 06 卷尾 · 单行横卷大小错落逐笔书写引擎 ----------
function initEpiloguePoem() {
  const scrollEl = document.getElementById('epilogue-poem-scroll');
  if (!scrollEl) return;

  // 书家章法：单行横卷大小错落、基线微有起伏、轻度执笔倾角
  const chars = [
    { ch: '苍', scale: 1.28, dy: -5, rot: -2.0 },
    { ch: '山', scale: 0.90, dy: 6, rot: 1.4 },
    { ch: '不', scale: 0.86, dy: -2, rot: -1.0 },
    { ch: '墨', scale: 1.16, dy: 4, rot: 1.2 },
    { ch: '千', scale: 0.94, dy: -5, rot: -1.6 },
    { ch: '秋', scale: 1.06, dy: 4, rot: 1.8 },
    { ch: '画', scale: 1.32, dy: -3, rot: -1.2 },
    { ch: '，', scale: 0.72, dy: 14, rot: 0, punct: true },
    { ch: '洱', scale: 1.24, dy: -4, rot: 1.5 },
    { ch: '海', scale: 1.04, dy: 5, rot: -1.4 },
    { ch: '无', scale: 0.88, dy: -3, rot: 1.0 },
    { ch: '弦', scale: 1.08, dy: 5, rot: -1.2 },
    { ch: '万', scale: 0.94, dy: -4, rot: 1.6 },
    { ch: '古', scale: 1.02, dy: 4, rot: -1.0 },
    { ch: '琴', scale: 1.34, dy: -3, rot: 1.4 },
    { ch: '。', scale: 0.70, dy: 14, rot: 0, punct: true },
  ];

  // 四笔行书运笔遮罩轨迹（起笔横 → 左撇竖 → 中右行笔 → 底部收笔），合集完整覆盖字框
  const charStrokes = [
    'M 4 24 Q 50 18 96 24',
    'M 28 12 Q 24 56 14 98',
    'M 58 14 Q 68 56 88 94',
    'M 10 80 Q 52 86 96 80',
  ];
  const punctStrokes = ['M 36 42 Q 52 68 48 96'];

  let cursorDelay = 0.36; // 等待背景先滑入后再起笔挥毫

  scrollEl.innerHTML = chars
    .map((item, idx) => {
      const strokes = item.punct ? punctStrokes : charStrokes;
      const strokeStep = item.punct ? 0.08 : 0.055;
      const strokeDur = item.punct ? 0.14 : 0.19;
      const maskId = `epilogue-brush-mask-${idx}`;

      const pathsMarkup = strokes
        .map((d, sIdx) => {
          const delay = (cursorDelay + sIdx * strokeStep).toFixed(3);
          return `<path class="brush-stroke" d="${d}" pathLength="100" style="--stroke-delay: ${delay}s; --stroke-dur: ${strokeDur}s" />`;
        })
        .join('');

      cursorDelay += item.punct ? 0.12 : 0.17;

      return `
        <span
          class="epilogue-char-wrap ${item.punct ? 'is-punct' : ''}"
          style="--char-scale: ${item.scale}; --char-dy: ${item.dy}px; --char-rot: ${item.rot}deg;"
        >
          <svg class="epilogue-char-svg" viewBox="0 0 100 115" aria-hidden="true">
            <defs>
              <mask id="${maskId}">
                ${pathsMarkup}
              </mask>
            </defs>
            <text
              class="epilogue-char-text"
              x="50"
              y="88"
              text-anchor="middle"
              mask="url(#${maskId})"
            >${item.ch}</text>
          </svg>
        </span>
      `;
    })
    .join('');
}

initEpiloguePoem();

// ---------- 8. 滚动入场与索引条联动 ----------
const revealObserver = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
      }
    });
  },
  { threshold: 0.14 }
);

document.querySelectorAll('.reveal-section').forEach((sec) => revealObserver.observe(sec));

// ---------- 9. 两侧描金螺钿流云暗纹随滚动克制视差 ----------
const luodianLeft = document.getElementById('luodian-float-left');
const luodianRight = document.getElementById('luodian-float-right');
if (luodianLeft && luodianRight && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let scrollTicking = false;
  window.addEventListener(
    'scroll',
    () => {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY;
        luodianLeft.style.transform = `translate3d(0, ${((y * -0.06) % 180).toFixed(1)}px, 0)`;
        luodianRight.style.transform = `translate3d(0, ${((y * 0.05) % 180).toFixed(1)}px, 0)`;
        scrollTicking = false;
      });
    },
    { passive: true }
  );
}
