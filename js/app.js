function _safeAppPlaceholderCover(b) {
  let idx = 1;
  if (b && b.id != null) {
    const num = parseInt(b.id, 10);
    if (!isNaN(num) && num > 0) {
      idx = ((num - 1) % 25) + 1;
    } else {
      let hash = 0, str = String(b.id);
      for (let i = 0; i < str.length; i++) { hash = ((hash << 5) - hash) + str.charCodeAt(i); hash |= 0; }
      idx = (Math.abs(hash) % 25) + 1;
    }
  }
  return 'browse_images/books/book' + idx + '.jpg';
}

/**
 * ==========================================================================
 * BOOKBRIDGE PREMIUM APPLICATION CONTROLLER
 * Handles all page logic, components, animations, and UI interactions
 * Version 2.0 — Aug 2026
 * ==========================================================================
 */

window.DEFAULT_BOOK_COVER = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 420' width='300' height='420'%3E%3Cdefs%3E%3ClinearGradient id='bg' x1='0%25' y1='0%25' x2='100%25' y2='100%25'%3E%3Cstop offset='0%25' stop-color='%231e3a8a'/%3E%3Cstop offset='100%25' stop-color='%233b82f6'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='300' height='420' rx='12' fill='url(%23bg)'/%3E%3Crect x='15' y='15' width='270' height='390' rx='8' fill='none' stroke='rgba(255,255,255,0.2)' stroke-width='2'/%3E%3Ctext x='150' y='180' font-size='56' text-anchor='middle'%3E📚%3C/text%3E%3Ctext x='150' y='235' font-size='20' font-weight='bold' fill='%23ffffff' font-family='system-ui,sans-serif' text-anchor='middle'%3EBookBridge%3C/text%3E%3Ctext x='150' y='265' font-size='13' fill='rgba(255,255,255,0.8)' font-family='system-ui,sans-serif' text-anchor='middle'%3EAcademic Book%3C/text%3E%3C/svg%3E";

window.escapeHTML = function(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

window.sanitizeUrl = function(url, fallback = window.DEFAULT_BOOK_COVER) {
  if (!url) return fallback;
  const trimmed = String(url).trim();
  if (/^(?:javascript|vbscript):/i.test(trimmed)) {
    return fallback;
  }
  if (trimmed.startsWith('data:')) {
    if (trimmed.startsWith('data:image/svg+xml') || trimmed.startsWith('data:image/png') || trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/webp')) {
      return window.escapeHTML(trimmed);
    }
    return fallback;
  }
  return window.escapeHTML(trimmed);
};

const escapeHTML = window.escapeHTML;
const sanitizeUrl = window.sanitizeUrl;

document.addEventListener('DOMContentLoaded', async () => {
  initGlobalComponents();
  await updateNavUserUI();
  initLanguageSwitcher();
  registerPWA();

  const path = window.location.pathname;
  if (path.includes('admin')) {
    // admin.html invokes initAdminPage() strictly after backend JWT admin verification
  }
  else if (path.includes('browse')) initBrowsePage();
  else if (path.includes('sell')) initSellPage();
  else if (path.includes('exchange')) initExchangePage();
  else if (path.includes('donate')) initDonatePage();
  else if (path.includes('contact')) initContactPage();
  else if (path.includes('login')) initLoginPage();
  else if (path.includes('register')) initRegisterPage();
  else if (path.includes('dashboard')) initDashboardPage();
  else initHomePage();
});

/* 📱 REGISTER PWA SERVICE WORKER */
function registerPWA() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js')
        .then(() => {})
        .catch(() => {});
    });
  }
}

/* 🌐 i18n MULTI-LANGUAGE SWITCHER (EN / GU / HI) */
const I18N_DICTIONARY = {
  en: {
    home: 'Home', browse: 'Browse', buy: 'Buy Books', sell: 'Sell Books', exchange: 'Exchange', donate: 'Donate', about: 'About', contact: 'Contact',
    welcome: 'Bridge Books. Build Minds.', upload: 'Upload Book', login: 'Login', register: 'Get Started',
    verified: 'Verified Student'
  },
  gu: {
    home: 'હોમ', browse: 'બ્રાઉઝ કરો', buy: 'પુસ્તકો ખરીદો', sell: 'પુસ્તકો વેચો', exchange: 'એક્સચેન્જ', donate: 'દાન કરો', about: 'અમારા વિશે', contact: 'સંપર્ક',
    welcome: 'પુસ્તકો જોડો. મન બનાવો.', upload: 'અપલોડ કરો', login: 'લોગિન', register: 'શરૂ કરો',
    verified: 'પ્રમાણિત વિદ્યાર્થી'
  },
  hi: {
    home: 'होम', browse: 'ब्राउज़ करें', buy: 'किताबें खरीदें', sell: 'किताबें बेचें', exchange: 'एक्सचेंज', donate: 'दान करें', about: 'हमारे बारे में', contact: 'संपर्क',
    welcome: 'किताबें जोड़ें। विचार बनाएं।', upload: 'अपलोड करें', login: 'लॉगिन', register: 'शुरू करें',
    verified: 'सत्यापित छात्र'
  }
};

function initLanguageSwitcher() {
  const currentLang = localStorage.getItem('bb_user_lang') || 'en';
  applyLanguageTranslations(currentLang);

  document.querySelectorAll('.lang-select-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextLang = currentLang === 'en' ? 'gu' : currentLang === 'gu' ? 'hi' : 'en';
      localStorage.setItem('bb_user_lang', nextLang);
      applyLanguageTranslations(nextLang);
      showToast(`Language set to ${nextLang.toUpperCase()}`, 'info');
      setTimeout(() => window.location.reload(), 500);
    });
  });
}

function applyLanguageTranslations(lang) {
  const dict = I18N_DICTIONARY[lang] || I18N_DICTIONARY.en;
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.dataset.i18n;
    if (dict[key]) el.textContent = dict[key];
  });
}

/* ==========================================================================
   GLOBAL COMPONENTS
   ========================================================================== */

function initGlobalComponents() {
  setupMobileMenu();
  setupScrollToTop();
  setupNavbarScroll();
  setupScrollAnimations();
  setupAccordions();
  setupModals();
  setupCounterAnimations();
  setupPDFModal();
}

/* 📱 MOBILE MENU */
function setupMobileMenu() {
  const btn = document.getElementById('mobileMenuToggle');
  const drawer = document.getElementById('mobileNavDrawer');
  if (!btn || !drawer) return;

  const svgHamburger = '<svg class="mobile-toggle-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>';
  const svgClose = '<svg class="mobile-toggle-icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>';

  function closeDrawer() {
    drawer.classList.remove('active');
    btn.classList.remove('active');
    btn.innerHTML = svgHamburger;
    btn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
  }

  function openDrawer() {
    drawer.classList.add('active');
    btn.classList.add('active');
    btn.innerHTML = svgClose;
    btn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('drawer-open');
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (drawer.classList.contains('active')) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  drawer.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      closeDrawer();
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('active')) {
      closeDrawer();
    }
  });

  document.addEventListener('click', (e) => {
    if (drawer.classList.contains('active') && !drawer.contains(e.target) && !btn.contains(e.target)) {
      closeDrawer();
    }
  });
}

/* 🔝 SCROLL TO TOP */
function setupScrollToTop() {
  const btn = document.getElementById('scrollTopBtn');
  if (!btn) return;

  window.addEventListener('scroll', () => {
    btn.classList.toggle('visible', window.scrollY > 400);
  }, { passive: true });

  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* 🧊 NAVBAR SCROLL EFFECT */
function setupNavbarScroll() {
  const navbar = document.getElementById('navbar');
  if (!navbar) return;

  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 10);
  }, { passive: true });
}

/* ✨ SCROLL ANIMATIONS */
function setupScrollAnimations() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('animated');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.animate-on-scroll').forEach(el => observer.observe(el));
}

/* 🔢 COUNTER ANIMATIONS */
function setupCounterAnimations() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        animateCounter(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.3 });

  document.querySelectorAll('[data-count]').forEach(el => observer.observe(el));
}

function animateCounter(el) {
  const target = parseInt(el.dataset.count);
  if (!target) return;
  const duration = 1500;
  const start = performance.now();

  function update(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.floor(eased * target);
    el.textContent = current.toLocaleString('en-IN');
    if (progress < 1) requestAnimationFrame(update);
  }

  requestAnimationFrame(update);
}

/* 🎵 ACCORDION */
function setupAccordions() {
  document.querySelectorAll('.accordion-trigger').forEach(trigger => {
    trigger.addEventListener('click', () => {
      const item = trigger.closest('.accordion-item');
      const wasOpen = item.classList.contains('open');

      item.closest('.accordion').querySelectorAll('.accordion-item').forEach(i => i.classList.remove('open'));

      if (!wasOpen) item.classList.add('open');
    });
  });
}

/* 🪟 MODALS */
function setupModals() {
  const bookModal = document.getElementById('bookDetailsModal');
  const closeBookModal = document.getElementById('closeBookDetailsModal');
  if (bookModal && closeBookModal) {
    closeBookModal.addEventListener('click', () => bookModal.classList.remove('active'));
    bookModal.addEventListener('click', (e) => {
      if (e.target === bookModal) bookModal.classList.remove('active');
    });
  }

  const uploadModal = document.getElementById('uploadModal');
  const closeUpload = document.getElementById('closeUploadModal');
  if (uploadModal && closeUpload) {
    closeUpload.addEventListener('click', () => uploadModal.classList.remove('active'));
    uploadModal.addEventListener('click', (e) => {
      if (e.target === uploadModal) uploadModal.classList.remove('active');
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-overlay.active, .pdf-modal-overlay.active').forEach(m => m.classList.remove('active'));
    }
  });
}

/* 📄 PDF MODAL */
function setupPDFModal() {
  const overlay = document.getElementById('pdfModalOverlay');
  if (!overlay) return;
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) overlay.classList.remove('active');
  });
  document.getElementById('closePdfModal')?.addEventListener('click', () => overlay.classList.remove('active'));
}

window.openPDFModal = function(url, title) {
  const overlay = document.getElementById('pdfModalOverlay');
  const iframe = document.getElementById('pdfIframe');
  const titleEl = document.getElementById('pdfModalTitle');
  if (!overlay || !iframe) return;
  const safeUrl = (typeof sanitizeUrl === 'function') ? sanitizeUrl(url, '') : '';
  if (!safeUrl || safeUrl.startsWith('data:')) {
    showToast('Invalid or unsafe PDF link.', 'danger');
    return;
  }
  if (titleEl) titleEl.textContent = title || 'Document Viewer';
  iframe.src = safeUrl;
  overlay.classList.add('active');
};

/* 🔔 TOAST NOTIFICATION SYSTEM */
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const icons = {
    success: 'fa-solid fa-circle-check',
    warning: 'fa-solid fa-triangle-exclamation',
    danger: 'fa-solid fa-circle-xmark',
    info: 'fa-solid fa-circle-info'
  };

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <i class="${icons[type] || icons.info} toast-icon"></i>
    <span class="toast-message">${escapeHTML(message)}</span>
    <button class="toast-close" type="button" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
  `;
  toast.querySelector('.toast-close')?.addEventListener('click', () => toast.remove());

  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 400);
  }, 4000);
}

/* 🔐 PASSWORD VISIBILITY TOGGLE */
window.togglePasswordVisibility = function(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input) return;
  const isPassword = input.type === 'password';
  input.type = isPassword ? 'text' : 'password';
  const icon = btn.querySelector('i');
  if (icon) icon.className = isPassword ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye';
};

/* 👤 NAV USER SESSION */
async function updateNavUserUI() {
  const currentUser = await window.BookAPI.getCurrentUser();
  const navActions = document.querySelector('.nav-actions');
  const mobileActions = document.querySelector('.drawer-actions');
  const adminNavActions = document.getElementById('adminNavActions');

  if (!currentUser) return;

  const isAdmin = currentUser.role === 'admin' || currentUser.role === 'SUPER_ADMIN';
  const role = escapeHTML((currentUser.role || 'student').toUpperCase());
  const safeName = escapeHTML(currentUser.name || currentUser.email || 'User');

  let userHTML = '';
  let mobileHTML = '';

  if (isAdmin) {
    userHTML = `
      <span class="nav-admin-badge" style="font-size: 12px; font-weight: 700; color: #dc2626; background: #fee2e2; border: 1px solid #fecaca; padding: 4px 10px; border-radius: 9999px; display: inline-flex; align-items: center; gap: 5px; vertical-align: middle;">
        <i class="fa-solid fa-shield-halved"></i> ${safeName}
      </span>
      <a href="admin.html" class="btn btn-primary btn-sm btn-admin-portal" style="background: #dc2626; border-color: #dc2626; color: #ffffff;"><i class="fa-solid fa-shield-halved me-1"></i> Admin Portal</a>
      <a href="dashboard.html" class="btn btn-ghost btn-sm"><i class="fa-solid fa-gauge me-1"></i> Dashboard</a>
      <button id="btnNavLogout" class="btn btn-ghost btn-sm" title="Log Out">Logout</button>
    `;
    mobileHTML = `
      <div style="font-size: 14px; font-weight: 700; color: #dc2626; padding: 8px 0; display: flex; align-items: center; gap: 6px;">
        <i class="fa-solid fa-shield-halved"></i> ${safeName} <span style="font-size: 11px; background: #fee2e2; color: #dc2626; padding: 2px 8px; border-radius: 9999px; font-weight: 800;">ADMIN</span>
      </div>
      <a href="admin.html" class="btn btn-primary btn-block btn-admin-portal" style="background: #dc2626; border-color: #dc2626; color: #ffffff; margin-bottom: 8px; text-decoration: none;"><i class="fa-solid fa-shield-halved me-1"></i> Admin Portal</a>
      <a href="dashboard.html" class="btn btn-ghost btn-block" style="margin-bottom: 8px; text-decoration: none;"><i class="fa-solid fa-gauge me-1"></i> Student Dashboard</a>
      <button id="btnMobileLogout" class="btn btn-secondary btn-block">Logout</button>
    `;
  } else {
    userHTML = `
      <span class="nav-user-badge" style="font-size: 13px; font-weight: 600; color: var(--color-primary); max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: inline-flex; align-items: center; gap: 5px; vertical-align: middle;">
        <i class="fa-solid fa-user-circle"></i> ${safeName}
      </span>
      <a href="dashboard.html" class="btn btn-ghost btn-sm"><i class="fa-solid fa-gauge me-1"></i> Dashboard</a>
      <button id="btnNavLogout" class="btn btn-ghost btn-sm" title="Log Out">Logout</button>
    `;
    mobileHTML = `
      <div style="font-size: 14px; font-weight: 600; color: var(--color-primary); padding: 8px 0; display: flex; align-items: center; gap: 6px;">
        <i class="fa-solid fa-user-circle"></i> ${safeName} <span style="font-size: 11px; background: rgba(62, 107, 58, 0.1); color: var(--color-primary); padding: 2px 8px; border-radius: 9999px; font-weight: 700;">STUDENT</span>
      </div>
      <a href="dashboard.html" class="btn btn-ghost btn-block" style="margin-bottom: 8px; text-decoration: none;"><i class="fa-solid fa-gauge me-1"></i> Dashboard</a>
      <button id="btnMobileLogout" class="btn btn-secondary btn-block">Logout</button>
    `;
  }

  if (navActions && !adminNavActions) navActions.innerHTML = userHTML;
  if (mobileActions) mobileActions.innerHTML = mobileHTML;

  const logoutHandler = async () => {
    try {
      if (window.BookAPI && typeof window.BookAPI.logout === 'function') {
        await window.BookAPI.logout();
      }
    } catch (e) {}
    localStorage.removeItem('rcti_gtu_current_user');
    localStorage.removeItem('bb_access_token');
    localStorage.removeItem('bb_refresh_token');
    localStorage.removeItem('admin_mode');
    if (typeof showToast === 'function') {
      showToast('Logged out successfully', 'success');
    }
    setTimeout(() => window.location.reload(), 600);
  };

  document.getElementById('btnNavLogout')?.addEventListener('click', logoutHandler);
  document.getElementById('btnMobileLogout')?.addEventListener('click', logoutHandler);
}

/* ==========================================================================
   BOOK CARD RENDERER (Enhanced with WhatsApp Share + PDF View + Ratings)
   ========================================================================== */

async function renderBooksGrid(container, books, actionLabel = 'View Details') {
  if (!container) return;

  if (!books || books.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📚</div>
        <h3>No Books Found</h3>
        <p>No books match your current filters. Try adjusting your search criteria.</p>
        <a href="browse.html" class="btn btn-secondary btn-sm">Browse All Books</a>
      </div>
    `;
    return;
  }

  const wishlistIds = await window.BookAPI.getWishlistIds();

  container.innerHTML = books.map(b => {
    const isWished = wishlistIds.includes(b.id);
    const ratingVal = Number(b.rating) || 4.7;
    const typeLabel = escapeHTML((b.mode || 'sell').toUpperCase());
    const rawSellerName = b.seller?.name || 'Student';
    const sellerNameEscaped = escapeHTML(rawSellerName);
    const initials = escapeHTML(rawSellerName.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase());
    const isDonation = b.price === 0 || b.mode === 'donate';
    const fallbackCover = _safeAppPlaceholderCover(b);
    const rawCover = b.coverUrl || b.cover || b.image || b.cover_url;
    const coverImg = sanitizeUrl((rawCover && rawCover !== window.DEFAULT_BOOK_COVER && typeof rawCover === 'string' && rawCover.trim()) ? rawCover : fallbackCover, fallbackCover);
    const isDigital = b.category === 'digital' && b.pdfUrl;
    const safePdfUrl = sanitizeUrl(b.pdfUrl || '', '');
    const bookTitleEscaped = escapeHTML(b.title || 'Academic Book');
    const bookAuthorEscaped = escapeHTML(b.author || 'Unknown');
    const bookBranchEscaped = escapeHTML(b.branch || b.genre || 'Academic');
    const bookEditionEscaped = escapeHTML(b.edition || 'Latest');
    const bookLangEscaped = escapeHTML(b.language || 'English');
    const bookCondEscaped = escapeHTML(b.condition || 'Good');
    const bookLocEscaped = escapeHTML((b.location || 'Campus').substring(0, 15));
    const bookStatusEscaped = escapeHTML(b.status || 'Available');
    const safeId = escapeHTML(String(b.id || ''));
    const safeTitleForAttr = bookTitleEscaped;
    const safeActionLabel = escapeHTML(actionLabel);
    const resolvedActionText = actionLabel === 'View Details'
      ? (isDonation ? '<i class="fa-solid fa-gift"></i> Claim Free' : (b.mode === 'exchange' ? '<i class="fa-solid fa-arrows-rotate"></i> Swap' : '<i class="fa-solid fa-cart-shopping"></i> Buy Now'))
      : safeActionLabel;

    return `
      <div class="book-card">
        <div class="book-card-actions">
          <button type="button" class="card-action-btn ${isWished ? 'active' : ''}" data-action="wishlist" data-book-id="${safeId}" title="Wishlist" aria-label="Toggle wishlist">
            <i class="${isWished ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
          </button>
          <button type="button" class="card-action-btn" data-action="share" data-book-id="${safeId}" data-book-title="${safeTitleForAttr}" title="Share" aria-label="Share book">
            <i class="fa-solid fa-share-nodes"></i>
          </button>
        </div>

        <div class="book-cover">
          ${isDonation ? '<span class="donation-badge"><i class="fa-solid fa-gift"></i> FREE</span>' : ''}
          <img src="${coverImg}" alt="${safeTitleForAttr}" loading="lazy" onerror="this.onerror=null; this.src='${fallbackCover}';">
        </div>

        <div class="book-body">
          <div class="book-meta-row">
            <span class="book-category">${bookBranchEscaped}</span>
            <span class="book-type">${typeLabel}</span>
          </div>

          <div class="book-title">${bookTitleEscaped}</div>
          <div class="book-author">by ${bookAuthorEscaped} · ${bookEditionEscaped}</div>

          <div class="book-details">
            <span class="book-detail-tag"><i class="fa-solid fa-language"></i> ${bookLangEscaped}</span>
            <span class="book-detail-tag"><i class="fa-solid fa-tag"></i> ${bookCondEscaped}</span>
            <span class="book-detail-tag"><i class="fa-solid fa-location-dot"></i> ${bookLocEscaped}</span>
          </div>

          <div class="book-rating">
            <i class="fa-solid fa-star"></i> ${ratingVal}
            <span style="color: var(--color-gray-light); margin-left: 4px;">· ${bookStatusEscaped}</span>
          </div>

          <div class="book-seller">
            <span class="book-seller-avatar">${initials}</span>
            <span>${sellerNameEscaped}</span>
          </div>

          <div class="book-footer">
            <div class="${isDonation ? 'book-price-free' : 'book-price'}">
              ${isDonation ? 'FREE' : '&#8377;' + Number(b.price || 0)}
              ${b.original && b.price > 0 ? '<span class="original-price">&#8377;' + Number(b.original) + '</span>' : ''}
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-action="book-action" data-book-id="${safeId}" data-label="${safeActionLabel}">${resolvedActionText}</button>
          </div>

          <div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" title="Live Chat with Seller" data-action="live-chat" data-book-id="${safeId}" style="font-size:12px;color:var(--color-primary);border-color:var(--color-primary);padding:4px 10px;">
              <i class="fa-solid fa-comments"></i> Live Chat
            </button>
            ${isDigital && safePdfUrl ? `<button type="button" class="btn-pdf-view" data-action="open-pdf" data-pdf-url="${escapeHTML(safePdfUrl)}" data-book-title="${safeTitleForAttr}">
              <i class="fa-solid fa-file-pdf"></i> View PDF
            </button>` : ''}
          </div>
        </div>
      </div>
    `;
  }).join('');

  if (!container.dataset.bookGridBound) {
    container.dataset.bookGridBound = 'true';
    container.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-action]');
      if (!btn) return;
      const act = btn.dataset.action;
      const bId = btn.dataset.bookId;
      if (act === 'wishlist') handleToggleWishlist(ev, bId);
      else if (act === 'share') handleShare(btn.dataset.bookTitle || 'Book', bId);
      else if (act === 'book-action') handleBookAction(bId, btn.dataset.label || 'View Details');
      else if (act === 'live-chat') openSellerLiveChat(ev, bId);
      else if (act === 'open-pdf') window.openPDFModal(btn.dataset.pdfUrl, btn.dataset.bookTitle);
    });
  }
}

/* 💬 STUDENT AUTH GATE FOR CHAT */
window.handleWhatsAppClick = function(e) {
  const user = JSON.parse(localStorage.getItem('rcti_gtu_current_user') || 'null');
  const token = localStorage.getItem('bb_access_token');
  if (!user && !token) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    showToast('Please login with your student account to contact sellers', 'warning');
    setTimeout(() => window.location.href = 'login.html?redirect=' + encodeURIComponent(window.location.pathname), 1000);
    return false;
  }
  return true;
};

/* 💬 OPEN SELLER LIVE CHAT */
window.openSellerLiveChat = async function(e, bookId) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  if (window.handleWhatsAppClick && window.handleWhatsAppClick(e) === false) return false;
  try {
    let book = null;
    if (window.BookAPI && typeof window.BookAPI.getBookById === 'function') {
      try { book = await window.BookAPI.getBookById(bookId); } catch (err) {}
    }
    if (!book && window.BookDB && typeof window.BookDB.getBookById === 'function') {
      book = window.BookDB.getBookById(bookId);
    }
    const seller = (book && book.seller) || {};
    const sellerEmail = seller.email || (book && book.sellerEmail) || 'student@rcti.ac.in';
    const modal = document.getElementById('bookDetailsModal');
    if (modal) modal.classList.remove('active');
    if (typeof window.openBookBridgeeChat === 'function') {
      window.openBookBridgeeChat({
        receiverEmail: sellerEmail,
        receiverName: seller.name || (book && book.sellerName) || 'Student',
        receiverId: seller.id || (book && book.sellerId) || undefined,
        bookId: book ? book.id : bookId,
        bookTitle: book ? book.title : '',
        bookPrice: book ? (book.price || 0) : 0,
        mode: (book && book.mode) || 'sell',
        bookImage: book ? (book.coverUrl || book.image || book.cover || '') : ''
      });
      showToast('Live chat connected with student seller.', 'info');
    }
  } catch (err) {
    showToast('Could not open live chat. Please try again.', 'warning');
  }
  return false;
};
window.openSellerWhatsAppChat = window.openSellerLiveChat;

/* ❤️ WISHLIST TOGGLE */
window.handleToggleWishlist = async function(e, bookId) {
  e.stopPropagation();
  const user = JSON.parse(localStorage.getItem('rcti_gtu_current_user') || 'null');
  const token = localStorage.getItem('bb_access_token');
  if (!user && !token) {
    showToast('Please login with your student account to save books to wishlist', 'warning');
    setTimeout(() => window.location.href = 'login.html?redirect=' + encodeURIComponent(window.location.pathname), 1000);
    return;
  }

  const added = await window.BookAPI.toggleWishlist(bookId);
  const btn = e.currentTarget;
  const icon = btn.querySelector('i');

  if (added) {
    btn.classList.add('active');
    icon.className = 'fa-solid fa-heart';
    showToast('Added to wishlist', 'success');
  } else {
    btn.classList.remove('active');
    icon.className = 'fa-regular fa-heart';
    showToast('Removed from wishlist', 'info');
  }
};

/* 📤 SHARE */
window.handleShare = function(title, id) {
  const url = window.location.origin + '/browse.html';
  if (navigator.share) {
    navigator.share({ title: `${title} - BookBridge`, url })
      .catch(() => {});
  } else {
    navigator.clipboard.writeText(url)
      .then(() => showToast('Link copied to clipboard!', 'success'))
      .catch(() => showToast('Could not copy link', 'warning'));
  }
};

/* 📖 BOOK ACTION MODAL — Enhanced with reviews + ratings */
window.handleBookAction = async function(bookId, actionLabel) {
  const book = await window.BookAPI.getBookById(bookId);
  if (!book) return;

  const modal = document.getElementById('bookDetailsModal');
  const titleEl = document.getElementById('modalBookTitle');
  const bodyEl = document.getElementById('modalBookBody');
  const waBtn = document.getElementById('btnModalLiveChat') || document.getElementById('btnModalWhatsapp');
  const confirmBtn = document.getElementById('btnModalActionConfirm');

  if (!modal) return;

  titleEl.textContent = book.title;
  const seller = book.seller || { name: 'Student', email: 'student@rcti.ac.in' };
  const waNumber = ''; // numbers are never exposed in the UI; contact goes through the consent-based chat
  const ratingVal = seller.rating || book.rating || 4.8;

  const stars = Array.from({ length: 5 }, (_, i) =>
    `<i class="fa-${i < Math.round(ratingVal) ? 'solid' : 'regular'} fa-star" style="color: var(--color-warning); font-size: 13px;"></i>`
  ).join('');

  const reviews = window.BookDB ? await window.BookDB.getSellerReviews(seller.email) : [];
  const reviewsHTML = reviews.length > 0
    ? reviews.slice(0, 2).map(r => `
        <div class="review-item">
          <div class="review-item-header">
            <span class="review-item-name">${escapeHTML(r.reviewerName || 'Student')}</span>
            <div class="star-rating-display">
              ${Array.from({length:5},(_,i) => `<i class="fa-${i < Math.round(Number(r.rating) || 5) ? 'solid':'regular'} fa-star"></i>`).join('')}
            </div>
          </div>
          <div class="review-item-text">${escapeHTML(r.comment || '')}</div>
          <div class="review-item-date">${escapeHTML(r.date ? new Date(r.date).toLocaleDateString() : '')}</div>
        </div>
      `).join('')
    : `<p style="color: var(--color-gray); font-size: 13px; margin: 0;">No reviews yet for this seller.</p>`;

  const safePdfUrl = sanitizeUrl(book.pdfUrl || '', '');

  bodyEl.innerHTML = `
    <div style="display: grid; gap: 10px; font-size: 14px; line-height: 1.8;">
      <div class="flex-between"><span style="color: var(--color-gray);">Author</span><strong>${escapeHTML(book.author || 'N/A')}</strong></div>
      <div class="flex-between"><span style="color: var(--color-gray);">Subject</span><strong>${escapeHTML(book.subject || book.genre || 'Academic')}</strong></div>
      <div class="flex-between"><span style="color: var(--color-gray);">Department</span><span class="badge badge-primary">${escapeHTML(book.branch || 'CE')}</span></div>
      <div class="flex-between"><span style="color: var(--color-gray);">Condition</span><strong>${escapeHTML(book.condition || 'Good')}</strong></div>
      <div class="flex-between"><span style="color: var(--color-gray);">Semester</span><strong>${escapeHTML(book.semester ? 'Sem ' + book.semester : 'N/A')}</strong></div>
      <div class="flex-between"><span style="color: var(--color-gray);">Rating</span><strong style="color: var(--color-warning);">&#11088; ${ratingVal}</strong></div>
      <div class="flex-between"><span style="color: var(--color-gray);">Price</span><strong style="color: var(--color-primary);">${book.price > 0 ? '&#8377;' + Number(book.price) : 'FREE'}</strong></div>
      ${book.exchangeFor ? `<div class="flex-between"><span style="color: var(--color-gray);">Exchange For</span><span style="font-size:13px;">${escapeHTML(book.exchangeFor)}</span></div>` : ''}
      <div style="padding: 12px; background: rgba(0,0,0,0.02); border-radius: 8px; margin-top: 4px;">
        <span style="color: var(--color-gray); font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px;">Description</span>
        <p style="margin-top: 4px; color: var(--color-dark);">${escapeHTML(book.description || 'Academic resource listed on BookBridge.')}</p>
      </div>
      <div class="flex-between"><span style="color: var(--color-gray);">Listed by</span><strong>${escapeHTML(seller.name || 'Student')}</strong></div>
      <div class="flex-between">
        <span style="color: var(--color-gray);">Seller Rating</span>
        <div style="display:inline-flex;align-items:center;gap:3px;">${stars}<span style="font-size:13px;color:var(--color-gray);margin-left:4px;">${ratingVal} (${reviews.length})</span></div>
      </div>
    </div>
    <div style="margin-top: 16px; border-top: 1px solid var(--color-border); padding-top: 16px;">
      <h4 style="font-size: 14px; margin-bottom: 10px; font-weight: 600;">Seller Reviews</h4>
      ${reviewsHTML}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
        <button type="button" id="btnModalLeaveReview" class="btn btn-ghost btn-sm" style="font-size:12px;">
          <i class="fa-solid fa-star"></i> Leave a Review
        </button>
        ${safePdfUrl ? `<button type="button" id="btnModalViewPdf" class="btn btn-ghost btn-sm" style="font-size:12px;">
          <i class="fa-solid fa-file-pdf"></i> View PDF
        </button>` : ''}
      </div>
    </div>
  `;

  document.getElementById('btnModalLeaveReview')?.addEventListener('click', () => {
    handleLeaveReview(seller.email || '', seller.name || 'Student', bookId);
  });
  document.getElementById('btnModalViewPdf')?.addEventListener('click', () => {
    openPDFModal(safePdfUrl, book.title || 'Academic Book');
    modal.classList.remove('active');
  });

  if (waBtn) {
    if (waBtn.tagName && waBtn.tagName.toLowerCase() === 'a') {
      waBtn.href = '#';
      waBtn.removeAttribute('target');
    }
    waBtn.onclick = (ev) => window.openSellerLiveChat(ev, bookId);
  }
  const isDonationMode = book.price === 0 || book.mode === 'donate';
  const isExchangeMode = book.mode === 'exchange';
  const resolvedConfirmLabel = isDonationMode ? 'Claim Donated Book' : (isExchangeMode ? 'Propose Book Swap' : 'Message Seller / Buy');
  confirmBtn.innerHTML = `<i class="fa-solid ${isDonationMode ? 'fa-gift' : (isExchangeMode ? 'fa-arrows-rotate' : 'fa-cart-shopping')}"></i> ${resolvedConfirmLabel}`;
  confirmBtn.onclick = async () => {
    const user = await window.BookAPI.getCurrentUser();
    if (!user) {
      showToast('Please login to continue', 'warning');
      setTimeout(() => window.location.href = 'login.html', 1000);
      return;
    }
    if (seller.id && String(seller.id) === String(user.id)) {
      showToast('You cannot request or purchase your own listed book.', 'warning');
      return;
    }

    try {
      if (isDonationMode) {
        const reason = prompt(`Why do you need "${book.title}"? (Optional message for ${seller.name || 'donor'})`, 'Hi! I need this textbook for my semester studies.');
        if (reason === null) return;
        await window.BookAPI.createDonationClaim({ book: book.id, message: reason || 'Requesting this donated book.' });
        showToast('Donation claim submitted! The donor has been notified.', 'success');
        modal.classList.remove('active');
        if (typeof initDonatePage === 'function' && window.location.pathname.includes('donate')) initDonatePage();
      } else if (isExchangeMode) {
        const offerTitle = prompt(`Which textbook are you offering to swap for "${book.title}"?`, '');
        if (!offerTitle || !offerTitle.trim()) return;
        await window.BookAPI.createExchangeProposal({
          target_book: book.id,
          offered_book_title: offerTitle.trim(),
          note: `Swap offer from ${user.name || user.email}`
        });
        showToast('Exchange proposal sent! Track status on the Exchange page.', 'success');
        modal.classList.remove('active');
        if (typeof initExchangePage === 'function' && window.location.pathname.includes('exchange')) initExchangePage();
      } else {
        modal.classList.remove('active');
        window.openSellerLiveChat(null, book.id);
      }
    } catch (err) {
      showToast(err.message || 'Could not submit request.', 'danger');
    }
  };

  modal.classList.add('active');
};

/* ⭐ LEAVE REVIEW */
window.handleLeaveReview = async function(sellerEmail, sellerName, bookId) {
  const user = await window.BookAPI.getCurrentUser();
  if (!user) { showToast('Please login to leave a review', 'warning'); return; }

  const rating = prompt(`Rate ${sellerName} (1-5 stars):`);
  if (!rating || isNaN(rating) || rating < 1 || rating > 5) return;

  const comment = prompt('Write a short review (optional):') || 'Good experience!';
  await window.BookAPI.addReview(sellerEmail, parseInt(rating), comment);
  showToast('Review submitted! Thank you.', 'success');
  handleBookAction(bookId, 'View Details');
};

/* ==========================================================================
   PAGE CONTROLLERS
   ========================================================================== */

/* 🏠 HOME */
async function initHomePage() {
  const grid = document.getElementById('popularBooksGrid');
  if (!grid) return;
  const books = await window.BookAPI.getBooks();
  await renderBooksGrid(grid, books.slice(0, 8), 'View Details');

  const tabsContainer = document.getElementById('homeBookTabs');
  if (tabsContainer) {
    const tabs = tabsContainer.querySelectorAll('.home-tab-pill');
    tabs.forEach(tab => {
      tab.addEventListener('click', async () => {
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');

        const filter = tab.dataset.filter;
        let filtered = [...books];

        if (filter === 'popular') {
          filtered = filtered.filter(b => (b.rating || 0) >= 4.7);
        } else if (filter === 'exchange') {
          filtered = filtered.filter(b => b.mode === 'exchange');
        } else if (filter === 'donate') {
          filtered = filtered.filter(b => b.mode === 'donate' || b.price === 0);
        } else if (filter !== 'all') {
          filtered = filtered.filter(b => (b.branch || '').toUpperCase() === filter.toUpperCase() || (b.genre || '').toLowerCase().includes(filter.toLowerCase()));
        }

        await renderBooksGrid(grid, filtered.slice(0, 8), 'View Details');
      });
    });
  }

  // AI Recommendations for logged-in users
  const aiSection = document.getElementById('aiRecommendationsSection');
  const aiGrid = document.getElementById('aiRecommendationsGrid');
  if (aiSection && aiGrid) {
    try {
      const user = await window.BookAPI.getCurrentUser();
      if (user && typeof window.BookAPI?.getAIRecommendations === 'function') {
        const recs = await window.BookAPI.getAIRecommendations(user.branch || 'CE', user.semester || 5);
        if (recs && recs.length > 0) {
          aiSection.style.display = 'block';
          const branchInfo = document.getElementById('aiRecBranchInfo');
          if (branchInfo) branchInfo.textContent = `Based on your profile: ${user.branch || 'CE'} · Semester ${user.semester || 5}`;
          await renderBooksGrid(aiGrid, recs.slice(0, 4), 'View Details');
        }
      }
    } catch (aiErr) {
      console.warn('[AI Recommendations]', aiErr.message);
    }
  }
}

/* 🔍 BROWSE */
async function initBrowsePage() {
  const grid = document.getElementById('browseBooksGrid');
  const searchInput = document.getElementById('browseSearchInput');
  const searchBtn = document.getElementById('btnBrowseSearch');
  const pills = document.querySelectorAll('#deptPillsBar .filter-pill');
  const subjectSelect = document.getElementById('browseSubjectSelect');
  const conditionSelect = document.getElementById('browseConditionSelect');
  const maxPriceInput = document.getElementById('browseMaxPrice');
  const sortSelect = document.getElementById('browseSortSelect');
  const resultsCount = document.getElementById('browseResultsCount');

  const params = new URLSearchParams(window.location.search);
  if (searchInput && params.get('q')) searchInput.value = params.get('q');

  let currentBranch = params.get('branch') || 'ALL';

  if (currentBranch !== 'ALL') {
    pills.forEach(p => {
      p.classList.remove('active');
      if (p.dataset.dept === currentBranch) p.classList.add('active');
    });
  }

  let debounceTimer;

  async function fetchAndRender() {
    const filters = {};
    const query = searchInput?.value.trim();
    if (query) filters.query = query;
    if (currentBranch !== 'ALL') filters.branch = currentBranch;
    if (subjectSelect?.value && subjectSelect.value !== 'All Subjects') filters.subject = subjectSelect.value;
    if (conditionSelect?.value && conditionSelect.value !== 'Any Condition') filters.condition = conditionSelect.value;
    if (maxPriceInput?.value) filters.maxPrice = maxPriceInput.value;
    if (sortSelect?.value) filters.sort = sortSelect.value;

    const books = await window.BookAPI.getBooks(filters);
    if (resultsCount) resultsCount.textContent = `${books.length} book${books.length !== 1 ? 's' : ''} found`;
    await renderBooksGrid(grid, books, 'View Details');
  }

  function debouncedSearch() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(fetchAndRender, 300);
  }

  pills.forEach(pill => {
    pill.addEventListener('click', () => {
      pills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      currentBranch = pill.dataset.dept || 'ALL';
      fetchAndRender();
    });
  });

  searchBtn?.addEventListener('click', fetchAndRender);
  searchInput?.addEventListener('keypress', (e) => { if (e.key === 'Enter') fetchAndRender(); });
  searchInput?.addEventListener('input', debouncedSearch);
  subjectSelect?.addEventListener('change', fetchAndRender);
  conditionSelect?.addEventListener('change', fetchAndRender);
  maxPriceInput?.addEventListener('input', debouncedSearch);
  sortSelect?.addEventListener('change', fetchAndRender);

  fetchAndRender();
}

/* 🏷️ SELL BOOKS PAGE */
async function initSellPage() {
  const form = document.getElementById('sellPageBookForm');
  if (!form) return;

  const user = await window.BookAPI.getCurrentUser();
  const formCard = form.closest('.modal-card') || form.parentElement;

  // If user is not logged in, render an attention-grabbing authentication notice
  if (!user && formCard && !document.getElementById('sellAuthGateBanner')) {
    const authBanner = document.createElement('div');
    authBanner.id = 'sellAuthGateBanner';
    authBanner.style.cssText = 'background:#fffbeb; border:2px solid #f59e0b; border-radius:14px; padding:18px 20px; margin-bottom:24px; display:flex; align-items:center; gap:16px; flex-wrap:wrap;';
    authBanner.innerHTML = `
      <div style="width:48px; height:48px; border-radius:50%; background:#fef3c7; color:#d97706; display:flex; align-items:center; justify-content:center; font-size:22px; flex-shrink:0;">
        <i class="fa-solid fa-user-lock"></i>
      </div>
      <div style="flex:1; min-width:220px;">
        <h4 style="margin:0 0 4px; font-size:16px; color:#92400e; font-weight:700;">Student Account Required to Sell Books</h4>
        <p style="margin:0; font-size:13px; color:#b45309; line-height:1.5;">You are currently browsing as a guest. To sell textbooks or list exchange items, you must sign in with your college account.</p>
      </div>
      <a href="login.html?redirect=sell.html" class="btn btn-primary" style="padding:10px 20px; font-weight:700; white-space:nowrap;">
        <i class="fa-solid fa-right-to-bracket me-1"></i> Login to Sell
      </a>
    `;
    formCard.insertBefore(authBanner, form);
  }

  // Listing Mode selection tabs
  const modeCards = document.querySelectorAll('.sell-mode-card');
  const priceGroup = document.getElementById('sellPriceGroup');
  const exchangeGroup = document.getElementById('sellExchangeForGroup');
  let currentMode = 'sell';

  modeCards.forEach(card => {
    card.addEventListener('click', () => {
      modeCards.forEach(c => {
        c.style.border = '2px solid var(--color-border)';
        c.style.background = '#fff';
      });
      card.style.border = '2px solid var(--color-primary)';
      card.style.background = 'rgba(62,107,58,0.05)';

      const input = card.querySelector('input[name="sellMode"]');
      if (input) {
        input.checked = true;
        currentMode = input.value;
      }

      if (currentMode === 'donate') {
        if (priceGroup) priceGroup.style.display = 'none';
        if (exchangeGroup) exchangeGroup.style.display = 'none';
      } else if (currentMode === 'exchange') {
        if (priceGroup) priceGroup.style.display = 'none';
        if (exchangeGroup) exchangeGroup.style.display = 'block';
      } else {
        if (priceGroup) priceGroup.style.display = 'block';
        if (exchangeGroup) exchangeGroup.style.display = 'none';
      }
    });
  });

  // Photo handlers
  const fileGallery = document.getElementById('sellCoverFileGallery');
  const fileCamera = document.getElementById('sellCoverFileCamera');
  const btnChoose = document.getElementById('btnSellChooseFile');
  const btnCamera = document.getElementById('btnSellTakePhoto');
  const previewBox = document.getElementById('sellCoverPreviewContainer');
  const previewImg = document.getElementById('sellCoverPreviewImg');
  const fileNameEl = document.getElementById('sellCoverFileName');
  const fileSizeEl = document.getElementById('sellCoverFileSize');
  const btnChange = document.getElementById('btnSellChangePhoto');
  const btnRemove = document.getElementById('btnSellRemovePhoto');
  let selectedCoverBase64 = null;
  let selectedCoverFile = null;

  btnChoose?.addEventListener('click', () => fileGallery?.click());
  btnCamera?.addEventListener('click', () => fileCamera?.click());

  function processCoverFile(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (JPG, PNG, WebP)', 'warning');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('Image size must be under 10MB', 'warning');
      return;
    }
    selectedCoverFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      selectedCoverBase64 = e.target.result;
      if (previewImg) previewImg.src = selectedCoverBase64;
      if (fileNameEl) fileNameEl.textContent = file.name;
      if (fileSizeEl) fileSizeEl.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
      if (previewBox) previewBox.style.display = 'block';
    };
    reader.readAsDataURL(file);
  }

  fileGallery?.addEventListener('change', (e) => { if (e.target.files.length) processCoverFile(e.target.files[0]); });
  fileCamera?.addEventListener('change', (e) => { if (e.target.files.length) processCoverFile(e.target.files[0]); });
  btnChange?.addEventListener('click', () => fileGallery?.click());
  btnRemove?.addEventListener('click', () => {
    selectedCoverBase64 = null;
    selectedCoverFile = null;
    if (previewBox) previewBox.style.display = 'none';
    if (fileGallery) fileGallery.value = '';
    if (fileCamera) fileCamera.value = '';
  });

  // Submit Handler with Strict Auth Gate
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Check student authentication
    const activeUser = await window.BookAPI.getCurrentUser();
    if (!activeUser) {
      showToast('Student login required to publish textbook listings', 'warning');
      setTimeout(() => window.location.href = 'login.html?redirect=sell.html', 1000);
      return;
    }

    const title = document.getElementById('sellTitle')?.value.trim();
    const author = document.getElementById('sellAuthor')?.value.trim();
    const branch = document.getElementById('sellBranch')?.value;
    const semester = parseInt(document.getElementById('sellSemester')?.value) || 1;
    const gtuCode = document.getElementById('sellGtuCode')?.value.trim() || '';
    const condition = document.getElementById('sellCondition')?.value || 'Good';
    const rawPrice = parseFloat(document.getElementById('sellPrice')?.value);
    const priceVal = (currentMode === 'donate' || currentMode === 'exchange') ? 0 : (isNaN(rawPrice) ? 0 : rawPrice);
    const exchangeFor = currentMode === 'exchange' ? (document.getElementById('sellExchangeFor')?.value.trim() || '') : '';
    const location = document.getElementById('sellLocation')?.value || 'Campus Central Library';
    const description = document.getElementById('sellDescription')?.value.trim() || '';

    if (!title || !author || !branch) {
      showToast('Please fill all required fields marked with *', 'warning');
      return;
    }
    if (priceVal < 0) {
      showToast('Book price cannot be negative.', 'warning');
      return;
    }
    if (currentMode === 'sell' && priceVal <= 0) {
      showToast('Books listed for sale must have a price greater than ₹0.', 'warning');
      return;
    }

    const submitBtn = document.getElementById('btnSubmitSellBook');
    const originalText = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Publishing Listing...';
    }

    const bookPayload = {
      title,
      author,
      branch,
      semester,
      gtu_code: gtuCode,
      gtuCode: gtuCode,
      condition,
      price: priceVal,
      mode: currentMode,
      exchange_for: exchangeFor,
      exchangeFor: exchangeFor,
      location,
      description,
      resource_type: 'Textbook',
      genre: branch,
      subject: branch,
      cover_image: selectedCoverFile,
      cover: selectedCoverBase64,
      image: selectedCoverBase64
    };

    try {
      const saved = await window.BookAPI.addBook(bookPayload);
      showToast(`🎉 "${title}" listed successfully on campus!`, 'success');

      // Update local catalog cache
      try {
        const customBooks = JSON.parse(localStorage.getItem('user_uploaded_books') || '[]');
        customBooks.unshift({
          id: saved?.id || Date.now(),
          title,
          author,
          department: branch,
          semester,
          category: 'Textbook',
          condition,
          price: priceVal,
          type: currentMode === 'donate' ? 'Donate' : (currentMode === 'exchange' ? 'Exchange' : 'Sell'),
          image: selectedCoverBase64 || window.DEFAULT_BOOK_COVER,
          seller: {
            name: activeUser.name || 'Verified Student',
            email: activeUser.email || 'student@rcti.ac.in',
            whatsapp: activeUser.whatsapp || ''
          },
          isUserListed: true
        });
        localStorage.setItem('user_uploaded_books', JSON.stringify(customBooks));
      } catch (err) {}

      setTimeout(() => {
        window.location.href = 'browse.html';
      }, 1200);
    } catch (err) {
      showToast(err.message || 'Failed to publish book. Please try again.', 'danger');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalText;
      }
    }
  });
}

/* 🔄 EXCHANGE */
async function initExchangePage() {
  const grid = document.getElementById('exchangeGrid');
  const triggerBtn = document.getElementById('btnUploadBookTrigger');
  const modal = document.getElementById('uploadModal');
  const form = document.getElementById('uploadBookForm');
  const dropZone = document.getElementById('uploadDropZone');
  const fileInput = document.getElementById('uploadFileInput');
  const fileList = document.getElementById('uploadFileList');
  let uploadedFileBase64 = null;
  let uploadedFileObj = null;

  if (dropZone && fileInput) {
    dropZone.addEventListener('click', () => fileInput.click());
    dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
    dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropZone.classList.remove('dragover');
      if (e.dataTransfer.files.length) handleFileSelect(e.dataTransfer.files[0]);
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files.length) handleFileSelect(fileInput.files[0]);
    });
  }

  function handleFileSelect(file) {
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file', 'warning');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('File size must be under 10MB', 'warning');
      return;
    }
    uploadedFileObj = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      uploadedFileBase64 = e.target.result;
      if (dropZone) {
        dropZone.classList.add('has-preview');
        dropZone.querySelector('.upload-preview-img')?.remove();
        const img = document.createElement('img');
        img.className = 'upload-preview-img';
        img.src = uploadedFileBase64;
        img.alt = 'Preview';
        dropZone.appendChild(img);
      }
      if (fileList) {
        fileList.innerHTML = `
          <div class="upload-file-item">
            <i class="fa-solid fa-image" style="color: var(--color-primary);"></i>
            <span class="file-name">${escapeHTML(file.name)}</span>
            <span class="file-size">${(file.size / 1024).toFixed(1)} KB</span>
            <button type="button" onclick="clearUploadPreview()" style="color: var(--color-danger); cursor: pointer;"><i class="fa-solid fa-xmark"></i></button>
          </div>
        `;
      }
    };
    reader.readAsDataURL(file);
  }

  window.clearUploadPreview = function() {
    uploadedFileBase64 = null;
    uploadedFileObj = null;
    if (fileList) fileList.innerHTML = '';
    if (dropZone) {
      dropZone.classList.remove('has-preview');
      dropZone.querySelector('.upload-preview-img')?.remove();
    }
  };

  // Mode selector
  const modeOptions = document.querySelectorAll('.mode-option');
  const exchangeForGroup = document.getElementById('exchangeForGroup');
  const priceGroup = document.getElementById('uploadPriceGroup');
  let selectedMode = 'exchange';

  modeOptions.forEach(opt => {
    opt.addEventListener('click', () => {
      modeOptions.forEach(o => o.classList.remove('active'));
      opt.classList.add('active');
      selectedMode = opt.dataset.mode;
      if (exchangeForGroup) exchangeForGroup.style.display = selectedMode === 'exchange' ? 'block' : 'none';
      if (priceGroup) priceGroup.style.display = selectedMode === 'donate' ? 'none' : 'block';
    });
  });

  // Global upload modal trigger with strict student auth check
  window.openExchangeUploadModal = function() {
    const user = JSON.parse(localStorage.getItem('rcti_gtu_current_user') || 'null');
    const token = localStorage.getItem('bb_access_token');
    if (!user && !token) {
      showToast('Student account required to upload and exchange books', 'warning');
      setTimeout(() => window.location.href = 'login.html?redirect=exchange.html', 1000);
      return;
    }
    modal?.classList.add('active');
  };

  triggerBtn?.addEventListener('click', () => window.openExchangeUploadModal());

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Verify auth
    const activeUser = await window.BookAPI.getCurrentUser();
    if (!activeUser) {
      showToast('Student login required to list exchange items', 'warning');
      setTimeout(() => window.location.href = 'login.html?redirect=exchange.html', 1000);
      return;
    }

    const submitBtn = form.querySelector('[type="submit"]');
    const rawPrice = parseFloat(document.getElementById('uploadPrice')?.value);
    const priceVal = (selectedMode === 'donate' || selectedMode === 'exchange') ? 0 : (isNaN(rawPrice) ? 0 : rawPrice);
    if (priceVal < 0) {
      showToast('Price cannot be negative.', 'warning');
      return;
    }
    if (selectedMode === 'sell' && priceVal <= 0) {
      showToast('Books listed for sale must have a price greater than ₹0.', 'warning');
      return;
    }

    submitBtn?.classList.add('btn-loading');

    const newBook = {
      title: document.getElementById('uploadTitle').value.trim(),
      author: document.getElementById('uploadAuthor').value.trim(),
      branch: document.getElementById('uploadBranch').value,
      semester: parseInt(document.getElementById('uploadSemester')?.value) || 1,
      gtuCode: document.getElementById('uploadGtuCode')?.value.trim() || '',
      condition: document.getElementById('uploadCondition')?.value || 'Good',
      description: document.getElementById('uploadDescription')?.value.trim() || '',
      exchangeFor: selectedMode === 'exchange' ? (document.getElementById('uploadExchangeFor')?.value.trim() || '') : '',
      price: priceVal,
      mode: selectedMode,
      category: 'physical',
      cover_image: uploadedFileObj,
      cover: uploadedFileBase64 || null
    };

    try {
      const saved = await window.BookAPI.addBook(newBook);
      showToast(`"${saved?.title || newBook.title}" listed successfully!`, 'success');
      modal?.classList.remove('active');
      form.reset();
      window.clearUploadPreview();
      uploadedFileBase64 = null;
      uploadedFileObj = null;
      selectedMode = 'exchange';
      modeOptions.forEach((o, i) => o.classList.toggle('active', i === 0));
      if (exchangeForGroup) exchangeForGroup.style.display = 'block';
      if (priceGroup) priceGroup.style.display = 'block';
      fetchAndRender();
    } catch (err) {
      showToast(err.message || 'Could not publish listing. Please check your inputs.', 'danger');
    } finally {
      submitBtn?.classList.remove('btn-loading');
    }
  });

  async function renderUserExchanges() {
    const activeUser = await window.BookAPI.getCurrentUser();
    let trackerWrap = document.getElementById('exchangeProposalsSection');
    if (!activeUser) {
      if (trackerWrap) trackerWrap.remove();
      return;
    }
    if (!trackerWrap && grid?.parentElement) {
      trackerWrap = document.createElement('div');
      trackerWrap.id = 'exchangeProposalsSection';
      trackerWrap.style.marginTop = '40px';
      grid.parentElement.appendChild(trackerWrap);
    }
    if (!trackerWrap) return;

    try {
      const proposals = await window.BookAPI.getExchanges();
      if (!proposals.length) {
        trackerWrap.innerHTML = '';
        return;
      }
      trackerWrap.innerHTML = `
        <h3 style="margin-bottom:16px;">My Exchange Proposals (${proposals.length})</h3>
        <div class="grid-auto">
          ${proposals.map(p => {
            const targetTitle = escapeHTML(p.target_book_details?.title || 'Book');
            const offeredTitle = escapeHTML(p.offered_book_title || p.offered_book_details?.title || 'Proposed Swap');
            const isOwner = p.target_book_details?.seller?.id && String(p.target_book_details.seller.id) === String(activeUser.id);
            const pStatus = escapeHTML(p.status || 'pending');
            const pId = escapeHTML(String(p.id));
            return `
              <div class="card" style="padding:18px;">
                <div class="flex-between" style="margin-bottom:8px;">
                  <strong>${targetTitle}</strong>
                  <span class="book-status-badge ${pStatus}">${pStatus.toUpperCase()}</span>
                </div>
                <div style="font-size:13px;color:var(--color-gray);margin-bottom:12px;">
                  Offered swap: <strong>${offeredTitle}</strong> · By ${escapeHTML(p.proposer_details?.name || 'Student')}
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${isOwner && p.status === 'pending' ? `<button type="button" class="btn btn-primary btn-sm" data-ex-action="accepted" data-ex-id="${pId}">Accept</button>` : ''}
                  ${p.status === 'accepted' ? `<button type="button" class="btn btn-primary btn-sm" data-ex-action="completed" data-ex-id="${pId}">Mark Completed</button>` : ''}
                  ${(p.status === 'pending' || p.status === 'accepted') ? `<button type="button" class="btn btn-ghost btn-sm" data-ex-action="rejected" data-ex-id="${pId}">${isOwner ? 'Reject' : 'Cancel'}</button>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
      if (!trackerWrap.dataset.bound) {
        trackerWrap.dataset.bound = 'true';
        trackerWrap.addEventListener('click', async (ev) => {
          const b = ev.target.closest('[data-ex-action]');
          if (!b) return;
          try {
            await window.BookAPI.updateExchangeStatus(b.dataset.exId, b.dataset.exAction);
            showToast(`Exchange status updated to ${b.dataset.exAction}.`, 'success');
            fetchAndRender();
          } catch (err) {
            showToast(err.message || 'Failed to update exchange status.', 'danger');
          }
        });
      }
    } catch (e) {}
  }

  async function fetchAndRender() {
    const books = await window.BookAPI.getBooks({ mode: 'exchange' });
    await renderBooksGrid(grid, books, 'Propose Swap');
    await renderUserExchanges();
  }

  fetchAndRender();
}

/* 🎁 DONATE */
async function initDonatePage() {
  const grid = document.getElementById('donateBooksGrid');
  const books = await window.BookAPI.getBooks({ mode: 'donate' });
  const donated = books.filter(b => b.price === 0 || b.mode === 'donate');
  await renderBooksGrid(grid, donated, 'Claim Free');

  // Render authenticated user's donation claims (donor approve/complete or claimer cancel)
  const activeUser = await window.BookAPI.getCurrentUser();
  let claimsWrap = document.getElementById('donationClaimsSection');
  if (!activeUser) {
    if (claimsWrap) claimsWrap.remove();
    return;
  }
  if (!claimsWrap && grid?.parentElement) {
    claimsWrap = document.createElement('div');
    claimsWrap.id = 'donationClaimsSection';
    claimsWrap.style.marginTop = '40px';
    grid.parentElement.appendChild(claimsWrap);
  }
  if (!claimsWrap) return;

  try {
    const claims = await window.BookAPI.getDonations();
    if (!claims.length) {
      claimsWrap.innerHTML = '';
      return;
    }
    claimsWrap.innerHTML = `
      <h3 style="margin-bottom:16px;">My Donation Requests (${claims.length})</h3>
      <div class="grid-auto">
        ${claims.map(c => {
          const bTitle = escapeHTML(c.book_details?.title || 'Donated Book');
          const isDonor = c.book_details?.seller?.id && String(c.book_details.seller.id) === String(activeUser.id);
          const cStatus = escapeHTML(c.status || 'pending');
          const cId = escapeHTML(String(c.id));
          return `
            <div class="card" style="padding:18px;">
              <div class="flex-between" style="margin-bottom:8px;">
                <strong>${bTitle}</strong>
                <span class="book-status-badge ${cStatus}">${cStatus.toUpperCase()}</span>
              </div>
              <div style="font-size:13px;color:var(--color-gray);margin-bottom:12px;">
                Requested by ${escapeHTML(c.claimer_details?.name || 'Student')} · "${escapeHTML(c.message || '')}"
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${isDonor && c.status === 'pending' ? `<button type="button" class="btn btn-primary btn-sm" data-don-action="approved" data-don-id="${cId}">Approve</button>` : ''}
                ${c.status === 'approved' ? `<button type="button" class="btn btn-primary btn-sm" data-don-action="completed" data-don-id="${cId}">Mark Handed Over</button>` : ''}
                ${(c.status === 'pending' || c.status === 'approved') ? `<button type="button" class="btn btn-ghost btn-sm" data-don-action="rejected" data-don-id="${cId}">${isDonor ? 'Reject' : 'Cancel'}</button>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
    if (!claimsWrap.dataset.bound) {
      claimsWrap.dataset.bound = 'true';
      claimsWrap.addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-don-action]');
        if (!b) return;
        try {
          await window.BookAPI.updateDonationClaimStatus(b.dataset.donId, b.dataset.donAction);
          showToast(`Donation status updated to ${b.dataset.donAction}.`, 'success');
          initDonatePage();
        } catch (err) {
          showToast(err.message || 'Failed to update donation status.', 'danger');
        }
      });
    }
  } catch (e) {}
}

/* 📬 CONTACT */
async function initContactPage() {
  const form = document.getElementById('contactPageForm');
  if (!form) return;

  // Pre-fill student info and lock user email
  try {
    const user = (await window.BookAPI?.getCurrentUser()) || JSON.parse(localStorage.getItem('rcti_gtu_current_user') || 'null');
    const nameInput = document.getElementById('contactName');
    const emailInput = document.getElementById('contactEmail');
    const recipientInput = document.getElementById('contactRecipientEmail');

    if (recipientInput) {
      recipientInput.value = 'bookbridgee@gmail.com';
      recipientInput.readOnly = true;
    }

    if (user && user.email) {
      if (nameInput && !nameInput.value) nameInput.value = user.name || user.email.split('@')[0];
      if (emailInput) {
        emailInput.value = user.email;
        emailInput.readOnly = true;
        emailInput.style.backgroundColor = '#f1f5f9';
        emailInput.style.cursor = 'not-allowed';
      }
    } else {
      if (emailInput) {
        emailInput.readOnly = false;
        emailInput.style.backgroundColor = '';
        emailInput.style.cursor = '';
        const helpEl = document.getElementById('contactEmailHelp');
        if (helpEl) helpEl.innerHTML = '<i class="fa-solid fa-circle-info"></i> Enter your email address so support can reply back to you.';
      }
    }
  } catch (e) {}

  function getFormData() {
    const name = document.getElementById('contactName')?.value.trim();
    const email = document.getElementById('contactEmail')?.value.trim();
    const subject = document.getElementById('contactSubject')?.value || 'General Inquiry';
    const text = document.getElementById('contactMessage')?.value.trim();
    return { name, email, subject, text };
  }

  function validateFormData({ name, email, text }) {
    if (!name || !email || !text) {
      showToast('Please fill in all required fields.', 'warning');
      return false;
    }
    return true;
  }

  const targetEmail = 'bookbridgee@gmail.com';

  function buildEmailPayload(data) {
    const emailSubject = `[BookBridge ${data.subject}] Inquiry from ${data.name}`;
    const emailBody = `Hello BookBridge Support Team,

I am writing regarding "${data.subject}" on the BookBridge platform.

--------------------------------------------------
Student Name: ${data.name}
Student Email: ${data.email}
Inquiry Category: ${data.subject}
Date & Time: ${new Date().toLocaleString('en-IN')}
--------------------------------------------------

Student Query / Message:
${data.text}

--------------------------------------------------
Platform: BookBridge (https://bookbridge.in)
`;
    const mailtoUrl = `mailto:${targetEmail}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${targetEmail}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;
    return { emailSubject, emailBody, mailtoUrl, gmailUrl };
  }

  async function syncBackendContact(data) {
    try {
      if (window.BookAPI && typeof window.BookAPI.submitContactInquiry === 'function') {
        return await window.BookAPI.submitContactInquiry({
          name: data.name,
          email: data.email,
          subject: data.subject,
          message: data.text
        });
      }
    } catch (err) {
      console.warn('Backend inquiry submission note:', err);
    }
    return null;
  }

  function renderSuccessCard(data, { mailtoUrl, gmailUrl, backendResult, methodUsed }) {
    const successBox = document.getElementById('contactSuccessCard');
    if (!successBox) return;

    const safeName = typeof escapeHTML === 'function' ? escapeHTML(data.name) : data.name;
    const safeSubject = typeof escapeHTML === 'function' ? escapeHTML(data.subject) : data.subject;
    const safeText = typeof escapeHTML === 'function' ? escapeHTML(data.text) : data.text;
    const safeEmail = typeof escapeHTML === 'function' ? escapeHTML(data.email) : data.email;

    const isSmtp = backendResult?.sentViaSMTP;
    const statusHeadline = isSmtp
      ? `Email Sent to ${targetEmail} via Server!`
      : (methodUsed === 'gmail' ? `Connecting with Gmail for ${targetEmail}...` : `Inquiry Prepared for ${targetEmail}`);

    successBox.style.display = 'block';
    successBox.innerHTML = `
      <div style="display: flex; align-items: flex-start; gap: 14px; margin-bottom: 16px;">
        <div style="width: 44px; height: 44px; border-radius: 50%; background: #dcfce7; color: #16a34a; display: flex; align-items: center; justify-content: center; font-size: 22px; flex-shrink: 0;">
          <i class="fa-solid fa-circle-check"></i>
        </div>
        <div>
          <h4 style="margin: 0 0 4px; font-size: 16px; color: #166534; font-weight: 700;">
            ${statusHeadline}
          </h4>
          <p style="margin: 0; font-size: 13.5px; color: #15803d; line-height: 1.5;">
            Thank you <strong>${safeName}</strong>! Your message is connected directly to <strong>${targetEmail}</strong>.
          </p>
        </div>
      </div>

      <div style="background: #ffffff; border: 1px solid #bbf7d0; border-radius: 10px; padding: 14px 16px; margin-bottom: 16px; font-size: 13px; color: #374151; line-height: 1.6;">
        <div><strong>To:</strong> <span style="color: #166534; font-weight: 600;">${targetEmail}</span></div>
        <div><strong>From:</strong> ${safeName} (${safeEmail})</div>
        <div><strong>Subject:</strong> [BookBridge ${safeSubject}] Inquiry from ${safeName}</div>
        <div style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #e5e7eb; color: #4b5563; font-style: italic;">
          "${safeText.substring(0, 180)}${safeText.length > 180 ? '...' : ''}"
        </div>
      </div>

      <div style="display: flex; gap: 10px; flex-wrap: wrap;">
        <a href="${gmailUrl}" target="_blank" class="btn btn-primary btn-sm" style="background: #ea4335; border-color: #ea4335; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; font-weight: 600;">
          <i class="fa-brands fa-google"></i> Open in Gmail Web
        </a>
        <a href="${mailtoUrl}" class="btn btn-secondary btn-sm" style="text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">
          <i class="fa-solid fa-envelope"></i> Open Mail App
        </a>
        <button type="button" id="btnCopyContactEmail" class="btn btn-ghost btn-sm" style="border: 1px solid #86efac; display: inline-flex; align-items: center; gap: 6px;">
          <i class="fa-solid fa-copy"></i> Copy Email
        </button>
      </div>
    `;

    document.getElementById('btnCopyContactEmail')?.addEventListener('click', () => {
      navigator.clipboard.writeText(targetEmail).then(() => {
        showToast(`Copied ${targetEmail} to clipboard!`, 'info');
      }).catch(() => {
        showToast(targetEmail, 'info');
      });
    });

    successBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // 1. Submit via Gmail Web (Main Form Submit or Red Button)
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = getFormData();
    if (!validateFormData(data)) return;

    const submitBtn = document.getElementById('btnSubmitContact');
    const originalText = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Connecting to Gmail...';
    }

    const payload = buildEmailPayload(data);
    const backendResult = await syncBackendContact(data);

    // Open Gmail Web directly in a new tab
    const opened = window.open(payload.gmailUrl, '_blank');
    if (!opened) {
      // Fallback if popup blocker intercepted
      window.location.href = payload.mailtoUrl;
    }

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
    }

    showToast(`Opening Gmail addressed to ${targetEmail}!`, 'success');
    renderSuccessCard(data, { ...payload, backendResult, methodUsed: 'gmail' });
  });

  // 2. Button: Desktop Mail App (Outlook / Windows Mail)
  document.getElementById('btnSubmitMailApp')?.addEventListener('click', async (e) => {
    e.preventDefault();
    const data = getFormData();
    if (!validateFormData(data)) return;

    const payload = buildEmailPayload(data);
    const backendResult = await syncBackendContact(data);

    try {
      window.location.href = payload.mailtoUrl;
    } catch (err) {}

    showToast(`Opened email app addressed to ${targetEmail}`, 'info');
    renderSuccessCard(data, { ...payload, backendResult, methodUsed: 'mailto' });
  });

  // 3. Button: Send Directly Online (Backend Server Record & AuditLog)
  document.getElementById('btnSubmitOnline')?.addEventListener('click', async (e) => {
    e.preventDefault();
    const data = getFormData();
    if (!validateFormData(data)) return;

    const btn = document.getElementById('btnSubmitOnline');
    const orig = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Submitting...';
    }

    const payload = buildEmailPayload(data);
    try {
      const backendResult = await syncBackendContact(data);
      showToast(`Inquiry submitted online and logged for ${targetEmail}!`, 'success');
      renderSuccessCard(data, { ...payload, backendResult, methodUsed: 'online' });
    } catch (err) {
      showToast(err.message || 'Could not submit inquiry online. Please try email or try again.', 'danger');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    }
  });
}

/* 🔑 LOGIN */
function initLoginPage() {
  const form = document.getElementById('dedicatedLoginForm');
  if (!form || form.dataset.bound) return;
  form.dataset.bound = 'true';

  // Check if user is already logged in
  window.BookAPI?.getCurrentUser().then(user => {
    if (user && user.email) {
      const formCard = document.querySelector('.auth-form-card');
      if (formCard && !document.getElementById('alreadyLoggedInAlert')) {
        const alertBox = document.createElement('div');
        alertBox.id = 'alreadyLoggedInAlert';
        alertBox.style.cssText = 'background:#f0fdf4; border:1px solid #86efac; border-radius:10px; padding:12px; margin-bottom:18px; font-size:14px; color:#166534; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;';
        alertBox.innerHTML = `<span><i class="fa-solid fa-circle-check me-1"></i> Logged in as <strong>${escapeHTML(user.name || user.email)}</strong></span> <a href="browse.html" class="btn btn-primary btn-sm" style="height:30px; padding:0 12px; font-size:12px;">Go to Books <i class="fa-solid fa-arrow-right ms-1"></i></a>`;
        formCard.insertBefore(alertBox, form);
      }
    }
  });

  // Attach Quick Demo Logins
  document.querySelectorAll('.btn-quick-demo').forEach(btn => {
    btn.addEventListener('click', () => {
      const email = btn.getAttribute('data-email');
      const pass = btn.getAttribute('data-pass');
      const emailInput = document.getElementById('loginEmail');
      const passInput = document.getElementById('loginPassword');
      if (emailInput) {
        emailInput.value = email;
        emailInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      if (passInput) {
        passInput.value = pass;
        passInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      showToast(`Filled credentials for ${btn.textContent.trim()}`, 'info');
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail')?.value.trim();
    const password = document.getElementById('loginPassword')?.value;
    const submitBtn = document.getElementById('loginSubmitBtn');

    let valid = true;
    if (!email) {
      document.getElementById('loginEmail')?.closest('.input-group, .form-group')?.classList.add('error');
      valid = false;
    }
    if (!password) {
      document.getElementById('loginPassword')?.closest('.input-group, .form-group')?.classList.add('error');
      valid = false;
    }
    if (!valid) return;

    let wakeTimer = null;
    const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.classList.add('btn-loading');
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing In...';
      wakeTimer = setTimeout(() => {
        if (submitBtn && submitBtn.disabled) {
          submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Waking cloud server (~15s)...';
        }
      }, 3500);
    }

    try {
      const user = await window.BookAPI.login(email, password);
      if (user) {
        showToast(`Welcome back, ${user.name || 'Student'}!`, 'success');
        const redirectUrl = new URLSearchParams(window.location.search).get('redirect') || 'browse.html';
        setTimeout(() => window.location.href = redirectUrl, 800);
      } else {
        showToast('Invalid email or password. Please try again.', 'danger');
      }
    } catch (err) {
      const msg = err.data?.error || err.data?.detail || err.message || 'Login failed. Please check your credentials.';
      showToast(msg, 'danger');
    } finally {
      if (wakeTimer) clearTimeout(wakeTimer);
      if (submitBtn) {
        submitBtn.classList.remove('btn-loading');
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalBtnHtml;
      }
    }
  });

  document.querySelectorAll('#dedicatedLoginForm input').forEach(input => {
    input.addEventListener('focus', () => {
      input.closest('.input-group, .form-group')?.classList.remove('error');
    });
  });
}

/* 📝 REGISTER */
function initRegisterPage() {
  const form = document.getElementById('dedicatedRegisterForm');
  const passwordInput = document.getElementById('regPassword');

  if (passwordInput) {
    passwordInput.addEventListener('input', () => {
      const val = passwordInput.value;
      const bars = [document.getElementById('str1'), document.getElementById('str2'), document.getElementById('str3'), document.getElementById('str4')];
      const text = document.getElementById('passwordStrengthText');
      let strength = 0;

      if (val.length >= 4) strength++;
      if (val.length >= 8) strength++;
      if (/[A-Z]/.test(val) && /[0-9]/.test(val)) strength++;
      if (/[^a-zA-Z0-9]/.test(val) && val.length >= 10) strength++;

      const levels = ['', 'weak', 'medium', 'medium', 'strong'];
      const labels = ['', 'Weak password', 'Fair password', 'Good password', 'Strong password'];
      const colors = ['', 'var(--color-danger)', 'var(--color-warning)', 'var(--color-warning)', 'var(--color-success)'];

      bars.forEach((bar, i) => {
        if (!bar) return;
        bar.className = 'strength-bar';
        if (i < strength) bar.classList.add(levels[strength]);
      });
      if (text) {
        text.textContent = labels[strength];
        text.style.color = colors[strength];
      }
    });
  }

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('registerSubmitBtn');

    const waInput = document.getElementById('regWhatsapp');
    const waPrivacyInput = document.getElementById('regWhatsappPrivacy');
    const waConsentInput = document.getElementById('regWhatsappConsent');

    const userData = {
      name: document.getElementById('regName').value.trim(),
      enrollment: document.getElementById('regEnrollment').value.trim(),
      branch: document.getElementById('regBranch').value,
      email: document.getElementById('regEmail').value.trim(),
      password: document.getElementById('regPassword').value.trim(),
      whatsapp: waInput ? waInput.value.trim() : '',
      phone_number: waInput ? waInput.value.trim() : '',
      college_name: 'R. C. Technical Institute (RCTI), Ahmedabad',
      whatsappPrivacy: waPrivacyInput ? waPrivacyInput.value : 'share after I approve',
      whatsappConsent: waConsentInput ? waConsentInput.checked : true
    };

    let valid = true;
    ['regName', 'regEnrollment', 'regEmail', 'regPassword'].forEach(id => {
      const input = document.getElementById(id);
      if (!input.value.trim()) {
        input.closest('.form-group')?.classList.add('error');
        valid = false;
      }
    });

    if (!document.getElementById('regTerms')?.checked) {
      showToast('Please accept the Terms of Service', 'warning');
      return;
    }

    if (!valid) return;

    let wakeTimer = null;
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.classList.add('btn-loading');
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creating Account...';
      wakeTimer = setTimeout(() => {
        if (submitBtn && submitBtn.disabled) {
          submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Waking cloud server (~15s)...';
        }
      }, 3500);
    }

    try {
      const user = await window.BookAPI.register(userData);
      if (user) {
        showToast(`Welcome, ${user.name || 'Student'}! Account created & signed in.`, 'success');
        setTimeout(() => window.location.href = 'dashboard.html', 900);
      } else {
        showToast('Registration failed. Please try again.', 'danger');
      }
    } catch (err) {
      let msg = err.data?.error || err.data?.email?.[0] || err.message || 'Registration failed. Please check details.';
      if (typeof msg === 'string' && msg.toLowerCase().includes('already exists')) {
        msg = 'An account with this email already exists. Please log in or use Forgot Password.';
      }
      showToast(msg, 'danger');
    } finally {
      if (wakeTimer) clearTimeout(wakeTimer);
      if (submitBtn) {
        submitBtn.classList.remove('btn-loading');
        submitBtn.disabled = false;
        submitBtn.innerHTML = origBtnHtml;
      }
    }
  });

  document.querySelectorAll('#dedicatedRegisterForm .form-input').forEach(input => {
    input.addEventListener('focus', () => input.closest('.form-group')?.classList.remove('error'));
  });
}

/* 🛡️ ADMIN */
let _adminBranchChart = null;
let _adminTypeChart = null;

async function initAdminPage() {
  const tbody = document.getElementById('adminBooksTableBody');
  const addBtn = document.getElementById('btnAdminAddBook');
  const adminAddModal = document.getElementById('adminAddBookModal');
  const closeAdminModal = document.getElementById('closeAdminAddBookModal');
  const adminAddForm = document.getElementById('adminAddBookForm');
  const searchInput = document.getElementById('adminBookSearch');

  // Verify backend admin session before rendering
  const currentUser = await window.BookAPI.getCurrentUser();
  if (!currentUser || !window.BookAPI.isAdminRole(currentUser)) {
    return;
  }

  // Admin tab switching (bind once)
  if (!window._adminEventsBound) {
    window._adminEventsBound = true;

    const adminTabBtns = document.querySelectorAll('.admin-tab-btn');
    const adminContentTabs = document.querySelectorAll('.admin-content-tab');

    function switchAdminTab(tab) {
      adminTabBtns.forEach(b => b.classList.toggle('active', b.dataset.adminTab === tab));
      adminContentTabs.forEach(t => t.classList.toggle('active', t.id === `adminTab-${tab}`));
      if (tab === 'users') fetchAdminUsers();
    }

    adminTabBtns.forEach(btn => {
      btn.addEventListener('click', () => switchAdminTab(btn.dataset.adminTab));
    });

    document.querySelectorAll('.sidebar-link[data-admin-section]').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const sec = link.dataset.adminSection;
        document.querySelectorAll('.sidebar-link[data-admin-section]').forEach(l => l.classList.remove('active'));
        link.classList.add('active');
        if (sec === 'users') {
          switchAdminTab('users');
          document.getElementById('adminTab-users')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (sec === 'books') {
          switchAdminTab('books');
          document.getElementById('adminTab-books')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (sec === 'analytics') {
          document.querySelector('.charts-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    document.getElementById('btnExportCsv')?.addEventListener('click', () => exportAdminDataCSV());

    addBtn?.addEventListener('click', () => adminAddModal?.classList.add('active'));
    closeAdminModal?.addEventListener('click', () => adminAddModal?.classList.remove('active'));
    adminAddModal?.addEventListener('click', (e) => { if (e.target === adminAddModal) adminAddModal.classList.remove('active'); });

    adminAddForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = adminAddForm.querySelector('[type="submit"]');
      submitBtn?.classList.add('btn-loading');

      const bookData = {
        title: document.getElementById('adminBookTitle').value.trim(),
        author: document.getElementById('adminBookAuthor').value.trim(),
        branch: document.getElementById('adminBookBranch').value,
        semester: parseInt(document.getElementById('adminBookSemester').value) || 1,
        gtuCode: document.getElementById('adminBookGtuCode').value.trim(),
        condition: document.getElementById('adminBookCondition').value,
        price: parseFloat(document.getElementById('adminBookPrice').value) || 0,
        description: document.getElementById('adminBookDesc').value.trim(),
        mode: document.getElementById('adminBookMode').value,
        category: 'official'
      };

      try {
        await window.BookAPI.addBook(bookData);
        showToast(`"${bookData.title}" added to catalog`, 'success');
        adminAddModal?.classList.remove('active');
        adminAddForm.reset();
        fetchAdmin();
      } catch (err) {
        showToast(err.message || 'Failed to add book.', 'danger');
      } finally {
        submitBtn?.classList.remove('btn-loading');
      }
    });

    searchInput?.addEventListener('input', () => {
      const query = searchInput.value.toLowerCase().trim();
      document.querySelectorAll('#adminBooksTableBody tr').forEach(row => {
        row.style.display = row.textContent.toLowerCase().includes(query) ? '' : 'none';
      });
    });

    tbody?.addEventListener('click', (ev) => {
      const delBtn = ev.target.closest('[data-admin-del-book]');
      if (delBtn) handleDeleteAdminBook(delBtn.dataset.adminDelBook);
    });

    document.getElementById('adminUsersTableBody')?.addEventListener('click', async (ev) => {
      const toggleBtn = ev.target.closest('[data-admin-toggle-user]');
      if (toggleBtn) {
        const uid = toggleBtn.dataset.adminToggleUser;
        const nextActive = toggleBtn.dataset.nextActive === 'true';
        try {
          await window.BookAPI.toggleUserStatus(uid, nextActive);
          showToast(`Account ${nextActive ? 'activated' : 'deactivated'}.`, 'success');
          fetchAdminUsers();
        } catch (err) {
          showToast(err.message || 'Could not update user status.', 'danger');
        }
        return;
      }
      const delBtn = ev.target.closest('[data-admin-del-user]');
      if (delBtn) handleDeleteAdminUser(delBtn.dataset.adminDelUser);
    });
  }

  async function fetchAdmin() {
    try {
      const stats = await window.BookAPI.getAdminStats();
      if (stats) {
        const els = {
          adminStatUsers: stats.totalUsers || 0,
          adminStatBooks: stats.totalListings || 0,
          adminStatSwaps: stats.activeSwaps || 0,
          adminStatDonations: stats.freeDonations || 0
        };
        Object.entries(els).forEach(([id, val]) => {
          const el = document.getElementById(id);
          if (el) { el.dataset.count = val; el.textContent = Number(val).toLocaleString('en-IN'); }
        });
      }
    } catch (err) {
      showToast(err.message || 'Failed to load admin statistics.', 'danger');
    }

    if (!tbody) return;
    const books = await window.BookAPI.getBooks({ all: 'true' });
    initAdminCharts(books);
    tbody.innerHTML = books.map(b => `
      <tr>
        <td><span style="color: var(--color-primary); font-weight: 600;">${escapeHTML(b.gtuCode || String(b.id || '').substring(0, 12) || 'N/A')}</span></td>
        <td><strong>${escapeHTML(b.title || '')}</strong><br><span style="font-size:12px;color:var(--color-gray);">${escapeHTML(b.author || '')}</span></td>
        <td><span class="badge badge-primary">${escapeHTML(b.branch || 'CE')}</span></td>
        <td>${b.price > 0 ? '&#8377;' + Number(b.price) : 'Free'}</td>
        <td><span class="book-status-badge ${(b.status||'available').toLowerCase()}">${escapeHTML(b.status || 'Available')}</span></td>
        <td style="text-align: right;">
          <button type="button" data-admin-del-book="${escapeHTML(String(b.id || ''))}" class="btn btn-danger btn-sm" style="height: 32px; padding: 0 12px; font-size: 12px;">Delete</button>
        </td>
      </tr>
    `).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--color-gray);padding:24px;">No books found.</td></tr>';
  }

  async function fetchAdminUsers() {
    const usersTbody = document.getElementById('adminUsersTableBody');
    const countBadge = document.getElementById('adminUserCount');
    if (!usersTbody) return;
    try {
      const users = await window.BookAPI.getAllUsers();
      if (countBadge) countBadge.textContent = `${users.length} Users`;
      usersTbody.innerHTML = users.map(u => {
        const isActive = u.is_active !== false;
        const isSelf = String(u.id) === String(currentUser.id);
        return `
          <tr>
            <td><strong>${escapeHTML(u.name || '')}</strong></td>
            <td style="font-size:13px;">${escapeHTML(u.email || '')}</td>
            <td><span class="badge badge-primary">${escapeHTML(u.department_name || u.branch || 'CE')}</span></td>
            <td><span class="book-status-badge ${window.BookAPI.isAdminRole(u) ? 'available' : 'exchanged'}">${escapeHTML(u.role || 'STUDENT')}</span></td>
            <td style="font-size:12px;color:var(--color-gray);">${escapeHTML(u.enrollment_number || u.enrollment || 'N/A')}</td>
            <td style="text-align: right; display:flex; gap:6px; justify-content:flex-end;">
              ${!isSelf ? `<button type="button" data-admin-toggle-user="${escapeHTML(String(u.id || ''))}" data-next-active="${!isActive}" class="btn ${isActive ? 'btn-secondary' : 'btn-primary'} btn-sm" style="height:28px;padding:0 10px;font-size:12px;">${isActive ? 'Deactivate' : 'Activate'}</button>` : ''}
              ${!isSelf ? `<button type="button" data-admin-del-user="${escapeHTML(String(u.id || ''))}" class="btn btn-danger btn-sm" style="height:28px;padding:0 10px;font-size:12px;">Remove</button>` : '<span style="font-size:12px;color:var(--color-gray);">Current Admin</span>'}
            </td>
          </tr>
        `;
      }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--color-gray);padding:24px;">No users found.</td></tr>';
    } catch (err) {
      if (countBadge) countBadge.textContent = 'Error';
      showToast(err.message || 'Could not load users.', 'danger');
    }
  }

  window._refreshAdminBooks = fetchAdmin;
  window._refreshAdminUsers = fetchAdminUsers;
  fetchAdmin();
}

window.handleDeleteAdminBook = async function(id) {
  if (confirm('Delete this book listing?')) {
    try {
      await window.BookAPI.deleteBook(id);
      showToast('Listing removed', 'success');
      if (typeof window._refreshAdminBooks === 'function') window._refreshAdminBooks();
    } catch (err) {
      showToast(err.message || 'Could not delete book.', 'danger');
    }
  }
};

window.handleDeleteAdminUser = async function(id) {
  if (confirm('Remove this user? This cannot be undone.')) {
    try {
      await window.BookAPI.deleteUser(id);
      showToast('User removed', 'success');
      if (typeof window._refreshAdminUsers === 'function') window._refreshAdminUsers();
    } catch (err) {
      showToast(err.message || 'Could not delete user.', 'danger');
    }
  }
};

/* 📊 DASHBOARD — Full Implementation */
async function initDashboardPage() {
  const allTabTriggers = document.querySelectorAll('.sidebar-link[data-tab], .dash-tab-pill[data-tab]');
  const tabContents = document.querySelectorAll('.tab-content');

  allTabTriggers.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const tabId = link.dataset.tab;
      allTabTriggers.forEach(l => {
        if (l.dataset.tab === tabId) l.classList.add('active');
        else l.classList.remove('active');
      });
      tabContents.forEach(t => t.classList.remove('active'));
      document.getElementById('tab-' + tabId)?.classList.add('active');
    });
  });

  const user = await window.BookAPI.getCurrentUser();
  const greeting = document.getElementById('dashboardGreeting');
  const profileCard = document.getElementById('profileCard');

  if (!user) {
    if (greeting) greeting.textContent = 'Please login to view your dashboard.';
    const loginHtml = `
      <div class="empty-state">
        <div class="empty-state-icon">🔒</div>
        <h3>Student Login Required</h3>
        <p>Sign in with your student account to manage your listings, messages, and notifications.</p>
        <a href="login.html?redirect=dashboard.html" class="btn btn-primary btn-sm">Sign In Now</a>
      </div>
    `;
    const g = document.getElementById('dashMyBooksGrid');
    const m = document.getElementById('dashboardMessagesContent');
    const n = document.getElementById('dashboardNotificationsContent');
    if (g) g.innerHTML = loginHtml;
    if (m) m.innerHTML = loginHtml;
    if (n) n.innerHTML = loginHtml;
    return;
  }

  if (greeting) greeting.textContent = `Welcome back, ${user.name}! 👋`;
  renderSwapMatchmakerBanner('dashMatchmakerContainer');

  const allBooks = await window.BookAPI.getBooks({ all: 'true' });
  const myBooks = allBooks.filter(b =>
    (b.seller?.id && String(b.seller.id) === String(user.id)) ||
    (b.seller_id && String(b.seller_id) === String(user.id)) ||
    (b.seller?.email && user.email && b.seller.email === user.email)
  );
  const wishBooks = await window.BookAPI.getWishlistBooks();

  // Overview stats
  const overviewEls = {
    dashMyBooks: myBooks.length,
    dashWishlist: wishBooks.length,
    dashExchanges: myBooks.filter(b => b.mode === 'exchange').length,
    dashDonations: myBooks.filter(b => b.mode === 'donate').length
  };
  Object.entries(overviewEls).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  });

  // Profile Tab
  if (profileCard) {
    const safeUserName = escapeHTML(user.name || 'Student');
    const safeUserEmail = escapeHTML(user.email || '');
    const userInitials = escapeHTML(safeUserName.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase());
    profileCard.innerHTML = `
      <div style="text-align: center; margin-bottom: 20px;">
        <div style="width:64px;height:64px;border-radius:50%;background:var(--color-primary);color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:700;margin:0 auto 12px;">
          ${userInitials}
        </div>
        <h3 style="margin:0 0 4px;">${safeUserName}</h3>
        <p style="font-size:14px;color:var(--color-gray);margin:0;">${safeUserEmail}</p>
      </div>
      <div class="profile-stats-row">
        <div class="profile-stat-box">
          <div class="profile-stat-num">${myBooks.length}</div>
          <div class="profile-stat-label">Listed</div>
        </div>
        <div class="profile-stat-box">
          <div class="profile-stat-num">${wishBooks.length}</div>
          <div class="profile-stat-label">Wishlisted</div>
        </div>
        <div class="profile-stat-box">
          <div class="profile-stat-num">${myBooks.filter(b => b.mode === 'donate').length}</div>
          <div class="profile-stat-label">Donated</div>
        </div>
      </div>
      <div style="display:grid;gap:12px;font-size:14px;">
        <div class="flex-between"><span style="color:var(--color-gray);">Enrollment</span><strong>${escapeHTML(user.enrollment || 'N/A')}</strong></div>
        <div class="flex-between"><span style="color:var(--color-gray);">Department</span><span class="badge badge-primary">${escapeHTML(user.branch || 'CE')}</span></div>
        <div class="flex-between"><span style="color:var(--color-gray);">Semester</span><strong>${escapeHTML(user.semester ? 'Sem ' + user.semester : 'N/A')}</strong></div>
        <div class="flex-between"><span style="color:var(--color-gray);">WhatsApp</span><strong style="color:#25D366;">${escapeHTML(user.whatsapp || 'Not linked')}</strong></div>
        <div class="flex-between"><span style="color:var(--color-gray);">WhatsApp Privacy</span><span class="badge badge-success" style="font-size:11px;">${escapeHTML(user.whatsappPrivacy || 'Share after I approve')}</span></div>
        <div class="flex-between"><span style="color:var(--color-gray);">Role</span><strong>${escapeHTML((user.role || 'student').toUpperCase())}</strong></div>
        <div class="flex-between"><span style="color:var(--color-gray);">Member Since</span><strong>${escapeHTML(new Date(user.createdAt || Date.now()).toLocaleDateString('en-IN', {year:'numeric',month:'short',day:'numeric'}))}</strong></div>
      </div>
      <div style="margin-top:16px;border-top:1px solid var(--color-border);padding-top:14px;text-align:center;">
        <button onclick="handleEditWhatsAppSettings()" class="btn btn-outline btn-sm" style="font-size:12px;color:#25D366;border-color:#25D366;">
          <i class="fa-brands fa-whatsapp"></i> Update WhatsApp Settings
        </button>
      </div>
    `;
  }

  // My Books Tab
  const myBooksGrid = document.getElementById('dashMyBooksGrid');
  if (myBooksGrid) {
    if (myBooks.length === 0) {
      myBooksGrid.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon">📖</div>
          <h3>No Books Listed</h3>
          <p>Upload your first book to start exchanging with students.</p>
          <a href="exchange.html" class="btn btn-primary btn-sm"><i class="fa-solid fa-plus"></i> Upload Book</a>
        </div>
      `;
    } else {
      myBooksGrid.innerHTML = myBooks.map(b => {
        const statusClass = escapeHTML((b.status || 'available').toLowerCase());
        const safeTitle = escapeHTML(b.title || 'Academic Book');
        const safeTitleAttr = safeTitle.replace(/'/g, '&#039;');
        const safeAuthor = escapeHTML(b.author || 'Unknown');
        const safeBranch = escapeHTML(b.branch || 'CE');
        const safeMode = escapeHTML((b.mode || 'sell').toUpperCase());
        const safeStatus = escapeHTML(b.status || 'Available');
        const fallbackCover = _safeAppPlaceholderCover(b);
        const rawCover = b.coverUrl || b.cover || b.image || b.cover_url;
        const safeCover = sanitizeUrl((rawCover && rawCover !== window.DEFAULT_BOOK_COVER && typeof rawCover === 'string' && rawCover.trim()) ? rawCover : fallbackCover, fallbackCover);
        const safeId = encodeURIComponent(String(b.id || ''));
        return `
          <div class="book-card">
            <div class="book-cover" style="height:140px;">
              <img src="${safeCover}" alt="${safeTitleAttr}" loading="lazy" onerror="this.onerror=null; this.src='${fallbackCover}';">
            </div>
            <div class="book-body">
              <div class="book-meta-row">
                <span class="book-category">${safeBranch}</span>
                <span class="book-type">${safeMode}</span>
              </div>
              <div class="book-title" style="font-size:14px;">${safeTitle}</div>
              <div class="book-author" style="font-size:12px;">by ${safeAuthor}</div>
              <div class="book-footer" style="margin-top:8px;">
                <span class="book-status-badge ${statusClass}">${safeStatus}</span>
                <span style="font-size:13px;font-weight:600;color:var(--color-primary);">${b.price > 0 ? '&#8377;'+Number(b.price) : 'FREE'}</span>
              </div>
              <div class="my-book-actions">
                <button class="btn-edit-book" onclick="handleEditMyBook('${safeId}')"><i class="fa-solid fa-pen"></i> Edit</button>
                <button class="btn-mark-sold" onclick="handleMarkSold('${safeId}', this)"><i class="fa-solid fa-check"></i> Sold</button>
                <button class="btn-delete-book" onclick="handleDeleteMyBook('${safeId}')"><i class="fa-solid fa-trash"></i></button>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  // Wishlist Tab
  const wishlistGrid = document.getElementById('dashWishlistGrid');
  if (wishlistGrid && wishBooks.length > 0) {
    await renderBooksGrid(wishlistGrid, wishBooks, 'View');
  }

  // Messages Tab
  await renderDashboardMessages(user);

  // Notifications Tab
  await renderDashboardNotifications(user);
}

/* ─── Dashboard: Messages ─── */
async function renderDashboardMessages(user) {
  const msgContainer = document.getElementById('dashboardMessagesContent');
  if (!msgContainer) return;

  const msgsBadge = document.getElementById('msgsBadge');
  let conversations = [];

  if (localStorage.getItem('bb_access_token') && window.BookAPI && typeof window.BookAPI.getConversations === 'function') {
    try {
      const apiConvos = await window.BookAPI.getConversations();
      if (Array.isArray(apiConvos)) {
        conversations = apiConvos.map(c => ({
          id: c.otherUser?.id || c.partnerEmail || c.id,
          email: c.otherUser?.email || c.partnerEmail || '',
          name: c.otherUser?.name || c.partnerName || 'Student',
          bookTitle: c.bookTitle || c.book?.title || '',
          lastText: c.lastMessageText || c.lastMessage || '',
          timestamp: c.lastMessageAt || c.lastTimestamp || new Date().toISOString(),
          unread: Number(c.unreadCount) || 0,
        }));
      }
    } catch (e) {}
  }

  if (conversations.length === 0) {
    const allMsgs = JSON.parse(localStorage.getItem('rcti_gtu_messages') || '[]');
    const myMsgs = allMsgs.filter(m => m.receiverEmail === user.email || m.senderEmail === user.email);
    const threads = {};
    myMsgs.forEach(m => {
      const partner = m.senderEmail === user.email ? m.receiverEmail : m.senderEmail;
      const partnerName = m.senderEmail === user.email ? (m.receiverName || partner) : (m.senderName || partner);
      if (!threads[partner]) threads[partner] = { id: partner, email: partner, name: partnerName, lastText: '', timestamp: m.timestamp, bookTitle: '', unread: 0 };
      threads[partner].lastText = m.text;
      threads[partner].timestamp = m.timestamp;
      if (m.bookTitle) threads[partner].bookTitle = m.bookTitle;
      if (m.receiverEmail === user.email && !m.read) threads[partner].unread++;
    });
    conversations = Object.values(threads);
  }

  const unreadCount = conversations.reduce((sum, t) => sum + (t.unread || 0), 0);

  if (msgsBadge) {
    if (unreadCount > 0) { msgsBadge.textContent = unreadCount; msgsBadge.style.display = 'inline-flex'; }
    else msgsBadge.style.display = 'none';
  }

  if (conversations.length === 0) {
    msgContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">💬</div>
        <h3>No Messages Yet</h3>
        <p>Start a conversation by clicking "Live Chat" on any book listing.</p>
        <a href="browse.html" class="btn btn-primary btn-sm">Browse Books</a>
      </div>
    `;
    return;
  }

  const colorVars = ['primary', 'secondary', 'info', 'success'];
  msgContainer.innerHTML = `
    <div class="message-thread-list">
      ${conversations.map((thread, idx) => {
        const safeName = escapeHTML(thread.name || 'Student');
        const initials = safeName.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();
        const time = thread.timestamp ? escapeHTML(new Date(thread.timestamp).toLocaleTimeString('en-IN', {hour:'2-digit',minute:'2-digit'})) : '';
        const colorVar = colorVars[idx % colorVars.length];
        const safeBookTitle = thread.bookTitle ? escapeHTML(thread.bookTitle) : '';
        const safeText = thread.lastText ? escapeHTML(thread.lastText) : '';
        const safeEmail = escapeHTML(thread.email || '');
        const safeId = escapeHTML(String(thread.id || ''));
        return `
          <div class="msg-thread-item ${thread.unread > 0 ? 'unread' : ''}" style="cursor: pointer;" data-partner-id="${safeId}" data-partner-email="${safeEmail}" data-partner-name="${safeName}">
            <div class="msg-avatar" style="background:var(--color-${colorVar});">${initials}</div>
            <div class="msg-thread-content">
              <div class="msg-thread-name">${safeName}</div>
              <div class="msg-thread-preview">${safeBookTitle ? '📖 ' + safeBookTitle + ': ' : ''}${safeText}</div>
            </div>
            <div class="msg-thread-meta">
              <span class="msg-thread-time">${time}</span>
              ${thread.unread > 0 ? `<span class="badge-dot">${thread.unread}</span>` : ''}
            </div>
          </div>
        `;
      }).join('')}
    </div>
    <div class="msg-compose-bar">
      <input type="text" id="newMsgInput" placeholder="Open BookBridge Live Chat..." readonly style="cursor: pointer;" onclick="window.toggleChatDrawer ? window.toggleChatDrawer(true) : null">
      <button class="btn btn-primary btn-sm" onclick="window.toggleChatDrawer ? window.toggleChatDrawer(true) : null" title="Open Live Chat"><i class="fa-solid fa-comments"></i></button>
    </div>
  `;

  msgContainer.querySelectorAll('.msg-thread-item').forEach(item => {
    item.addEventListener('click', () => {
      const pId = item.dataset.partnerId;
      const pEmail = item.dataset.partnerEmail;
      const pName = item.dataset.partnerName;
      if (typeof window.openBookBridgeeChat === 'function') {
        window.openBookBridgeeChat({ receiverId: pId, receiverEmail: pEmail, receiverName: pName });
      }
    });
  });
}

/* ─── Dashboard: Notifications ─── */
async function renderDashboardNotifications(user) {
  const notifContainer = document.getElementById('dashboardNotificationsContent');
  const notifBadge = document.getElementById('notifBadge');
  if (!notifContainer) return;

  let notifications = [];
  let unreadCount = 0;

  if (localStorage.getItem('bb_access_token') && window.BookAPI && typeof window.BookAPI.getNotifications === 'function') {
    try {
      const res = await window.BookAPI.getNotifications();
      notifications = Array.isArray(res?.notifications) ? res.notifications : [];
      unreadCount = Number(res?.count) || notifications.filter(n => !n.is_read).length;
    } catch (e) {}
  }

  if (notifBadge) {
    if (unreadCount > 0) { notifBadge.textContent = unreadCount; notifBadge.style.display = 'inline-flex'; }
    else notifBadge.style.display = 'none';
  }

  if (notifications.length === 0) {
    notifContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">🔔</div>
        <h3>No Notifications Yet</h3>
        <p>You'll receive alerts here for new messages, exchange proposals, donation claims, and purchases.</p>
      </div>
    `;
    return;
  }

  const iconMap = {
    MESSAGE: { icon: '💬', bg: 'var(--color-info-light)', color: 'var(--color-info)' },
    SWAP_PROPOSAL: { icon: '🔄', bg: 'var(--color-primary-light)', color: 'var(--color-primary)' },
    SWAP_UPDATE: { icon: '✅', bg: 'var(--color-success-light)', color: 'var(--color-success)' },
    DONATION_CLAIM: { icon: '🎁', bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
    DONATION_UPDATE: { icon: '🎁', bg: 'var(--color-success-light)', color: 'var(--color-success)' },
    SYSTEM: { icon: '🔔', bg: 'var(--color-primary-light)', color: 'var(--color-primary)' }
  };

  notifContainer.innerHTML = `
    <div style="display:flex;justify-content:flex-end;margin-bottom:12px;">
      ${unreadCount > 0 ? `<button type="button" id="btnMarkAllNotifRead" class="btn btn-ghost btn-sm"><i class="fa-solid fa-check-double"></i> Mark All Read</button>` : ''}
    </div>
    ${notifications.map(n => {
      const meta = iconMap[n.notification_type] || iconMap.SYSTEM;
      const isUnread = !n.is_read;
      const timeStr = n.created_at ? new Date(n.created_at).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
      return `
        <div class="notification-item ${isUnread ? 'unread' : ''}" data-notif-id="${escapeHTML(String(n.id))}" data-notif-link="${escapeHTML(n.link || '')}" style="cursor:pointer;">
          <div class="notif-icon" style="background:${meta.bg};color:${meta.color};">${meta.icon}</div>
          <div class="notif-content">
            <div class="notif-title">${escapeHTML(n.title || '')}</div>
            <div class="notif-desc">${escapeHTML(n.message || '')}</div>
            <div class="notif-time">${escapeHTML(timeStr)}</div>
          </div>
        </div>
      `;
    }).join('')}
  `;

  document.getElementById('btnMarkAllNotifRead')?.addEventListener('click', async () => {
    try {
      await window.BookAPI.markAllNotificationsRead();
      showToast('All notifications marked as read', 'success');
      renderDashboardNotifications(user);
    } catch (e) {}
  });

  notifContainer.querySelectorAll('.notification-item[data-notif-id]').forEach(el => {
    el.addEventListener('click', async () => {
      const nid = el.dataset.notifId;
      const link = el.dataset.notifLink;
      try {
        if (nid) await window.BookAPI.markNotificationRead(nid);
      } catch (e) {}
      if (link && link.startsWith('/')) {
        window.location.href = link;
      } else {
        renderDashboardNotifications(user);
      }
    });
  });
}

/* ─── My Books Actions ─── */
window.handleEditMyBook = async function(bookId) {
  const book = await window.BookAPI.getBookById(bookId);
  if (!book) return;

  const newPriceStr = prompt(`Edit price for "${book.title.substring(0,30)}" (current: ${book.price == 0 ? 'FREE' : '₹' + book.price}):`, book.price);
  if (newPriceStr === null) return;
  const parsedPrice = parseFloat(newPriceStr);
  if (isNaN(parsedPrice) || parsedPrice < 0) {
    showToast('Please enter a valid non-negative price.', 'warning');
    return;
  }

  const newCondition = prompt(`Condition (Like New, Good, Fair):`, book.condition) || book.condition;

  try {
    await window.BookAPI.updateBook(bookId, {
      price: (book.mode === 'donate' || book.mode === 'exchange') ? 0 : parsedPrice,
      condition: newCondition
    });
    showToast('Book updated successfully!', 'success');
    initDashboardPage();
  } catch (err) {
    showToast(err.message || 'Could not update book listing.', 'danger');
  }
};

window.handleMarkSold = async function(bookId, btn) {
  try {
    await window.BookAPI.updateBookStatus(bookId, 'Sold');
    showToast('Marked as Sold!', 'success');
    if (btn) { btn.textContent = '✅ Sold'; btn.disabled = true; }
    setTimeout(() => initDashboardPage(), 800);
  } catch (err) {
    showToast(err.message || 'Could not update book status.', 'danger');
  }
};

/* ─── Profile WhatsApp Settings ─── */
window.handleEditWhatsAppSettings = async function() {
  const user = JSON.parse(localStorage.getItem('rcti_gtu_current_user') || '{}');
  const currentNum = user.whatsapp ? user.whatsapp.replace('+91', '') : '';
  const newNum = prompt('Enter your 10-digit WhatsApp number (leave empty to unlink):', currentNum);
  if (newNum === null) return;
  const isApproved = confirm('Click OK for "Share after I approve" (Recommended), or Cancel for "Hide" (Never share):');
  const privacy = isApproved ? 'share after I approve' : 'hide';
  try {
    const res = await window.BookAPI.updateProfile({
      whatsapp: newNum.trim(),
      whatsappPrivacy: privacy,
      whatsappConsent: true
    });
    if (res && res.user) {
      localStorage.setItem('rcti_gtu_current_user', JSON.stringify(res.user));
    }
    showToast('WhatsApp settings updated successfully!', 'success');
    setTimeout(() => {
      if (typeof initDashboardPage === 'function') initDashboardPage();
      else location.reload();
    }, 600);
  } catch (err) {
    showToast(err.message || 'Could not update WhatsApp settings', 'danger');
  }
};

window.handleDeleteMyBook = async function(bookId) {
  if (!confirm('Delete this book listing?')) return;
  await window.BookAPI.deleteBook(bookId);
  showToast('Listing deleted.', 'success');
  initDashboardPage();
};


/* 📊 CHART.JS ANALYTICS INITIALIZER */
function initAdminCharts(books) {
  if (typeof Chart === 'undefined') return;

  const branchCtx = document.getElementById('branchChartCanvas')?.getContext('2d');
  const typeCtx = document.getElementById('typeChartCanvas')?.getContext('2d');

  if (branchCtx) {
    if (_adminBranchChart) { _adminBranchChart.destroy(); _adminBranchChart = null; }
    const counts = { CE: 0, IT: 0, EE: 0, ME: 0, Civil: 0, IC: 0 };
    books.forEach(b => {
      const br = b.branch || 'CE';
      if (counts[br] !== undefined) counts[br]++;
      else counts.CE++;
    });

    _adminBranchChart = new Chart(branchCtx, {
      type: 'doughnut',
      data: {
        labels: Object.keys(counts),
        datasets: [{
          data: Object.values(counts),
          backgroundColor: ['#3E6B3A', '#8B5E3C', '#2563EB', '#F59E0B', '#16A34A', '#7c3aed']
        }]
      },
      options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
    });
  }

  if (typeCtx) {
    if (_adminTypeChart) { _adminTypeChart.destroy(); _adminTypeChart = null; }
    const modes = { sell: 0, exchange: 0, donate: 0 };
    books.forEach(b => {
      const m = b.mode || 'sell';
      if (modes[m] !== undefined) modes[m]++;
      else modes.sell++;
    });

    _adminTypeChart = new Chart(typeCtx, {
      type: 'bar',
      data: {
        labels: ['For Sale', 'For Exchange', 'Free Donation'],
        datasets: [{
          label: 'Book Count',
          data: [modes.sell, modes.exchange, modes.donate],
          backgroundColor: ['#3E6B3A', '#2563EB', '#16A34A']
        }]
      },
      options: { responsive: true, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }
    });
  }
}

/* 📥 CSV DATA EXPORTER */
async function exportAdminDataCSV() {
  try {
    let csvText = '';
    if (window.BookAPI && typeof window.BookAPI.downloadAdminReport === 'function') {
      csvText = await window.BookAPI.downloadAdminReport('books');
    }
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bookbridge_books_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Catalog exported to CSV successfully!', 'success');
  } catch (err) {
    showToast(err.message || 'CSV export failed.', 'danger');
  }
}

/* ⚡ SWAP MATCHMAKER BANNER RENDERER */
async function renderSwapMatchmakerBanner(containerId) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const user = await window.BookAPI.getCurrentUser();
  if (!user) return;

  const allBooks = await window.BookAPI.getBooks({ mode: 'exchange' });
  const exchangeBooks = allBooks.filter(b => b.mode === 'exchange' && String(b.seller?.id || '') !== String(user.id || ''));

  if (exchangeBooks.length === 0) return;

  const matchedBook = exchangeBooks[0];
  const sellerName = escapeHTML(matchedBook.seller?.name || 'A Student');
  const safeTitle = escapeHTML(matchedBook.title || 'Academic Book');
  const safeBranch = escapeHTML(matchedBook.branch || 'General');
  const safeSemester = escapeHTML(matchedBook.semester || 5);
  const safeId = escapeHTML(String(matchedBook.id || ''));

  container.innerHTML = `
    <div class="matchmaker-banner animate-on-scroll">
      <div class="matchmaker-info">
        <h3>⚡ Perfect Swap Match Found!</h3>
        <p><strong>${sellerName}</strong> has listed <strong>"${safeTitle}"</strong> (${safeBranch} Sem ${safeSemester}). Tap to propose a trade!</p>
      </div>
      <button type="button" class="matchmaker-btn" data-match-book-id="${safeId}">
        <i class="fa-solid fa-arrows-rotate"></i> Swap Now
      </button>
    </div>
  `;
  container.querySelector('[data-match-book-id]')?.addEventListener('click', (ev) => {
    handleBookAction(ev.currentTarget.dataset.matchBookId, 'Propose Swap');
  });
}


window.toggleProfileWaSettings = function() {
  const wrap = document.getElementById('profileWaEditFormWrap');
  if (wrap) wrap.style.display = wrap.style.display === 'none' ? 'block' : 'none';
};

window.saveProfileWaSettings = async function(btn) {
  const wa = (document.getElementById('profWaInput')?.value || '').trim();
  const privacy = document.getElementById('profWaPrivacySelect')?.value || 'share after I approve';

  if (wa) {
    const clean = wa.replace(/[\s\-\(\)]/g, '').replace(/^\+91/, '').replace(/^91/, '').replace(/^0/, '');
    if (!/^[6-9]\d{9}$/.test(clean)) {
      showToast('Please enter a valid 10-digit Indian WhatsApp number starting with 6-9', 'warning');
      return;
    }
  }

  if (btn) { btn.disabled = true; btn.textContent = 'Saving...'; }
  try {
    await window.BookAPI.updateProfile({ whatsapp: wa, whatsappPrivacy: privacy });
    showToast('WhatsApp privacy settings updated!', 'success');
    const cur = await window.BookAPI.getCurrentUser();
    setTimeout(() => initDashboardPage(), 800);
  } catch (err) {
    showToast(err.message || 'Failed to update settings', 'danger');
    if (btn) { btn.disabled = false; btn.textContent = 'Save WhatsApp Privacy'; }
  }
};
