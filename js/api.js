/**
 * ==========================================================================
 * BOOKBRIDGE UNIFIED API LAYER
 * Connects to the Django + DRF + Channels backend with JWT auto-refresh
 * ==========================================================================
 */

const API_BASE = '/api';
let _refreshPromise = null;

// ── Token helpers ──────────────────────────────────────────────────────────

function _isTokenExpired(token, bufferSec = 0) {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!payload.exp) return false;
    return Date.now() >= (payload.exp - bufferSec) * 1000;
  } catch (e) {
    return true;
  }
}

function _getRawToken() {
  return localStorage.getItem('bb_access_token');
}

function _getRefreshToken() {
  return localStorage.getItem('bb_refresh_token');
}

function _getToken() {
  const token = _getRawToken();
  if (!token) return null;
  if (_isTokenExpired(token)) {
    localStorage.removeItem('bb_access_token');
    return null;
  }
  return token;
}

function _setTokens(access, refresh) {
  if (access) localStorage.setItem('bb_access_token', access);
  if (refresh) localStorage.setItem('bb_refresh_token', refresh);
}

function _clearTokens() {
  localStorage.removeItem('bb_access_token');
  localStorage.removeItem('bb_refresh_token');
  localStorage.removeItem('rcti_gtu_current_user');
  localStorage.removeItem('admin_mode');
}

function _handleUnauthorized() {
  _clearTokens();
  try {
    const currentPath = (window.location.pathname || '').toLowerCase();
    const isProtectedPage = currentPath.includes('dashboard') || currentPath.includes('sell') || currentPath.includes('admin');
    if (isProtectedPage && !currentPath.includes('login') && !window._redirectingToLogin) {
      window._redirectingToLogin = true;
      window.location.href = `login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    }
  } catch (e) {}
}

function _authHeaders(extra = {}, isMultipart = false) {
  const token = _getToken();
  const base = {};
  if (!isMultipart) {
    base['Content-Type'] = 'application/json';
  }
  if (token) {
    base['Authorization'] = `Bearer ${token}`;
  }
  return { ...base, ...extra };
}

const REQUEST_TIMEOUT_MS = 90000; // 90 seconds to allow Render free tier cold-start wakeups

async function _fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    return response;
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      const timeoutErr = new Error('The server is taking longer than usual to wake up. Please wait a moment and try again.');
      timeoutErr.name = 'TimeoutError';
      timeoutErr.status = 408;
      throw timeoutErr;
    }
    throw err;
  }
}

async function _refreshAccessToken() {
  if (_refreshPromise) return _refreshPromise;

  const refresh = _getRefreshToken();
  if (!refresh || _isTokenExpired(refresh)) {
    _clearTokens();
    return null;
  }

  _refreshPromise = (async () => {
    try {
      const res = await _fetchWithTimeout(`${API_BASE}/token/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      });
      if (!res.ok) {
        _clearTokens();
        return null;
      }
      const data = await res.json();
      if (data && data.access) {
        _setTokens(data.access, data.refresh || refresh);
        return data.access;
      }
      _clearTokens();
      return null;
    } catch (e) {
      return null;
    } finally {
      _refreshPromise = null;
    }
  })();

  return _refreshPromise;
}

function _extractErrorMessage(err, status) {
  if (!err || typeof err !== 'object') {
    if (status === 401) return 'Session expired or invalid credentials. Please sign in again.';
    if (status === 403) return 'You do not have permission to perform this action.';
    if (status === 404) return 'Requested account or resource not found.';
    if (status === 408) return 'Request timed out while waiting for server startup.';
    return `Request failed with status ${status}`;
  }
  if (err.error && typeof err.error === 'string') return err.error;
  if (err.detail && typeof err.detail === 'string') return err.detail;
  if (err.message && typeof err.message === 'string') return err.message;

  const firstKey = Object.keys(err)[0];
  if (firstKey) {
    const val = err[firstKey];
    if (Array.isArray(val) && val.length > 0) return `${firstKey}: ${val[0]}`;
    if (typeof val === 'string') return val;
  }
  return status >= 500 ? 'Server error occurred. Please try again.' : `Request failed (${status})`;
}

// ── Generic fetch helpers with automatic JWT refresh ───────────────────────

async function _request(method, path, body = null, { isMultipart = false, skipAuthRetry = false } = {}) {
  // Proactively refresh if access token is near expiry and refresh token is available
  const rawAccess = _getRawToken();
  if ((!rawAccess || _isTokenExpired(rawAccess, 15)) && _getRefreshToken() && !skipAuthRetry) {
    await _refreshAccessToken();
  }

  const url = `${API_BASE}${path}`;
  const fetchOptions = {
    method,
    headers: _authHeaders({}, isMultipart),
  };
  if (body !== null && method !== 'GET' && method !== 'HEAD') {
    fetchOptions.body = isMultipart ? body : JSON.stringify(body);
  }

  let res = await _fetchWithTimeout(url, fetchOptions);

  if (res.status === 401 && !skipAuthRetry && _getRefreshToken()) {
    const newAccess = await _refreshAccessToken();
    if (newAccess) {
      fetchOptions.headers = _authHeaders({}, isMultipart);
      res = await _fetchWithTimeout(url, fetchOptions);
    } else {
      _handleUnauthorized();
    }
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const message = _extractErrorMessage(err, res.status);
    throw Object.assign(new Error(message), { data: err, status: res.status });
  }
  if (res.status === 204) return null;
  return res.json().catch(() => null);
}

async function _get(path, params = {}) {
  const cleanParams = {};
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') cleanParams[k] = v;
  });
  const qs = new URLSearchParams(cleanParams).toString();
  return _request('GET', `${path}${qs ? '?' + qs : ''}`);
}

async function _post(path, body = {}, isMultipart = false) {
  return _request('POST', path, body, { isMultipart });
}

async function _put(path, body = {}, isMultipart = false) {
  return _request('PUT', path, body, { isMultipart });
}

async function _patch(path, body = {}, isMultipart = false) {
  return _request('PATCH', path, body, { isMultipart });
}

async function _delete(path) {
  return _request('DELETE', path);
}

// ── Normalise helper ───────────────────────────────────────────────────────

function _normaliseBook(b) {
  if (!b) return b;
  return {
    ...b,
    cover: b.cover || b.cover_image_url || b.cover_url || b.coverUrl || b.image || null,
    image: b.image || b.cover_image_url || b.cover_url || b.coverUrl || b.cover || null,
    original: b.original !== undefined ? b.original : b.original_price,
    gtuCode: b.gtu_code || b.gtuCode || '',
    pdfUrl: b.pdfUrl || b.pdf_url || b.pdf_file || null,
    seller: b.seller ? { ...b.seller, name: b.seller.name || b.seller.full_name } : null,
  };
}

function _normaliseUser(u) {
  if (!u) return u;
  return {
    ...u,
    name: u.name || u.full_name || u.email,
  };
}

function _isAdminRole(user) {
  if (!user) return false;
  const r = String(user.role || '').toUpperCase();
  return ['ADMIN', 'SUPER_ADMIN', 'COLLEGE_ADMIN', 'DEPT_ADMIN'].includes(r) || !!user.is_staff || !!user.is_superuser;
}

function _toBookPayload(bookData) {
  if (bookData instanceof FormData) return { body: bookData, isMultipart: true };

  // Check if caller attached an actual File object for cover_image or pdf_file
  const hasFiles = bookData && (bookData.coverFile instanceof File || bookData.cover_image instanceof File || bookData.pdfFile instanceof File || bookData.pdf_file instanceof File);
  if (hasFiles) {
    const fd = new FormData();
    const mapping = {
      title: bookData.title,
      author: bookData.author,
      isbn: bookData.isbn,
      gtu_code: bookData.gtu_code || bookData.gtuCode,
      branch: bookData.branch,
      semester: bookData.semester,
      edition: bookData.edition,
      resource_type: bookData.resource_type || bookData.resourceType,
      genre: bookData.genre,
      subject: bookData.subject,
      condition: bookData.condition,
      language: bookData.language,
      mode: bookData.mode,
      price: bookData.price,
      original_price: bookData.original_price ?? bookData.original,
      exchange_for: bookData.exchange_for || bookData.exchangeFor,
      description: bookData.description,
      location: bookData.location,
      status: bookData.status,
      cover_url: bookData.cover_url || bookData.coverUrl,
    };
    Object.entries(mapping).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') fd.append(k, String(v));
    });
    const coverImg = bookData.cover_image instanceof File ? bookData.cover_image : bookData.coverFile;
    if (coverImg instanceof File) fd.append('cover_image', coverImg);
    const pdfDoc = bookData.pdf_file instanceof File ? bookData.pdf_file : bookData.pdfFile;
    if (pdfDoc instanceof File) fd.append('pdf_file', pdfDoc);
    return { body: fd, isMultipart: true };
  }

  const clean = { ...bookData };
  if (clean.original !== undefined && clean.original_price === undefined) {
    clean.original_price = clean.original;
  }
  if (clean.gtuCode !== undefined && clean.gtu_code === undefined) {
    clean.gtu_code = clean.gtuCode;
  }
  if (clean.exchangeFor !== undefined && clean.exchange_for === undefined) {
    clean.exchange_for = clean.exchangeFor;
  }
  // Never pass massive base64 strings as cover_url (URLField max 200 chars)
  if (typeof clean.cover === 'string' && !clean.cover.startsWith('data:') && !clean.cover_url) {
    clean.cover_url = clean.cover;
  }
  return { body: clean, isMultipart: false };
}

// ── BookBridge API Surface ─────────────────────────────────────────────────

window.BookAPI = {

  isAdminRole: _isAdminRole,

  // ── BOOKS ──────────────────────────────────────────────────────────────

  async getBooks(filters = {}) {
    try {
      const data = await _get('/books', filters);
      const list = Array.isArray(data) ? data : (data?.results || []);
      return list.map(_normaliseBook);
    } catch (e) {
      if (e.status) throw e;
      console.warn('[BookAPI] Backend unreachable → local demo fallback', e.message);
      return window.BookDB ? window.BookDB.getBooks(filters) : [];
    }
  },

  async getBooksPaginated(filters = {}) {
    const data = await _get('/books', filters);
    if (Array.isArray(data)) {
      return { count: data.length, next: null, previous: null, results: data.map(_normaliseBook) };
    }
    return {
      count: data?.count || 0,
      next: data?.next || null,
      previous: data?.previous || null,
      results: (data?.results || []).map(_normaliseBook),
    };
  },

  async getBookById(id) {
    try {
      const book = await _get(`/books/${id}`);
      return _normaliseBook(book);
    } catch (e) {
      if (e.status) return null;
      if (window.BookDB) {
        const local = await window.BookDB.getBookById(id);
        if (local) return _normaliseBook(local);
      }
      return null;
    }
  },

  async addBook(bookData) {
    try {
      const { body, isMultipart } = _toBookPayload(bookData);
      const saved = await _post('/books', body, isMultipart);
      return _normaliseBook(saved);
    } catch (e) {
      if (e.status) throw e;
      console.warn('[BookAPI] Network error → local demo mode', e.message);
      return window.BookDB ? window.BookDB.addBook(bookData) : null;
    }
  },

  async updateBook(id, bookData) {
    const { body, isMultipart } = _toBookPayload(bookData);
    const updated = await _patch(`/books/${id}/`, body, isMultipart);
    return _normaliseBook(updated);
  },

  async updateBookStatus(id, status) {
    const updated = await _patch(`/books/${id}/`, { status });
    return _normaliseBook(updated);
  },

  async deleteBook(id) {
    return await _delete(`/books/${id}/`);
  },

  // ── AUTH ───────────────────────────────────────────────────────────────

  async register(userData) {
    try {
      const data = await _post('/register', {
        name: userData.name || userData.full_name,
        full_name: userData.full_name || userData.name,
        email: userData.email,
        password: userData.password,
        enrollment: userData.enrollment || '',
        college_name: userData.college_name || userData.college || 'R. C. Technical Institute (RCTI), Ahmedabad',
        branch: userData.branch || 'CE',
        semester: userData.semester || 1,
        phone_number: userData.phone_number || userData.whatsapp || '',
      });

      const access = data.access || data.token;
      if (access) _setTokens(access, data.refresh || null);
      const serverUser = _normaliseUser(data.user);
      if (serverUser) localStorage.setItem('rcti_gtu_current_user', JSON.stringify(serverUser));
      return serverUser;
    } catch (e) {
      if (e.status) throw e;
      throw new Error('Unable to reach registration server. Please check your connection.');
    }
  },

  async login(email, password) {
    try {
      const data = await _post('/login', { email, password });
      if (data && data.user) {
        const access = data.access || data.token;
        if (access) _setTokens(access, data.refresh || null);
        const user = _normaliseUser(data.user);
        if (user) {
          localStorage.setItem('rcti_gtu_current_user', JSON.stringify(user));
          if (_isAdminRole(user)) {
            localStorage.setItem('admin_mode', 'true');
          }
        }
        return user;
      }
    } catch (e) {
      if (e.status) throw e;
      throw new Error('Could not connect to authentication server. Please check your network.');
    }
  },

  async getCurrentUser() {
    let token = _getToken();
    if (!token && _getRefreshToken()) {
      token = await _refreshAccessToken();
    }
    if (!token) {
      return null;
    }
    try {
      const user = await _get('/auth/me');
      if (user) {
        const normalized = _normaliseUser(user);
        localStorage.setItem('rcti_gtu_current_user', JSON.stringify(normalized));
        return normalized;
      }
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        _clearTokens();
        return null;
      }
      const stored = localStorage.getItem('rcti_gtu_current_user');
      if (stored) {
        try { return JSON.parse(stored); } catch (err) {}
      }
    }
    return null;
  },

  async getAIRecommendations(branch = 'CE', semester = 5) {
    try {
      const books = await this.getBooks({ branch, semester });
      if (Array.isArray(books) && books.length > 0) return books.slice(0, 4);
      const fallback = await this.getBooks({ branch });
      if (Array.isArray(fallback) && fallback.length > 0) return fallback.slice(0, 4);
      const allBooks = await this.getBooks();
      return Array.isArray(allBooks) ? allBooks.slice(0, 4) : [];
    } catch (e) {
      console.warn('[AI Recs] Could not load recommendations:', e.message);
      return [];
    }
  },

  async updateProfile(profileData) {
    const payload = { ...profileData };
    if (payload.whatsapp !== undefined && payload.phone_number === undefined) {
      payload.phone_number = payload.whatsapp;
      delete payload.whatsapp;
    }
    const res = await _patch('/users/profile', payload);
    const updatedUser = res && res.user ? res.user : res;
    if (updatedUser && updatedUser.email) {
      localStorage.setItem('rcti_gtu_current_user', JSON.stringify(_normaliseUser(updatedUser)));
    }
    return { ...(typeof res === 'object' ? res : {}), user: _normaliseUser(updatedUser) };
  },

  async forgotPassword(email) {
    const payload = { email: (email || '').trim().toLowerCase() };
    return await _post('/forgot-password', payload);
  },

  async verifyResetToken(token, uid = '', email = '') {
    try {
      const params = new URLSearchParams();
      if (uid) params.set('uid', uid);
      if (email) params.set('email', email);
      const qs = params.toString();
      return await _get(`/auth/verify-reset-token/${encodeURIComponent(token)}${qs ? '?' + qs : ''}`);
    } catch (e) {
      return { valid: false, error: e.message || 'Invalid or expired reset token.' };
    }
  },

  async resetPassword(token, newPassword, confirmPassword, uid = '', email = '') {
    const payload = {
      token,
      reset_token: token,
      new_password: newPassword,
      password: newPassword,
      confirmPassword,
      uid,
      reset_uid: uid,
      email
    };
    return await _post('/reset-password', payload);
  },

  async logout() {
    const refresh = _getRefreshToken();
    try {
      if (refresh) {
        await _fetchWithTimeout(`${API_BASE}/logout`, {
          method: 'POST',
          headers: _authHeaders(),
          body: JSON.stringify({ refresh }),
        }, 5000);
      }
    } catch (e) {}
    _clearTokens();
    if (window.BookDB) await window.BookDB.logoutUser();
  },

  // ── PUBLIC STATS ───────────────────────────────────────────────────────

  async getPublicStats() {
    try {
      const data = await _get('/statistics');
      return {
        students: data.active_students || data.students || 0,
        books: data.books_listed || data.books || 0,
        exchanges: data.successful_exchanges || data.exchanges || 0,
        donated: data.books_donated || data.donated || 0,
        completed_donations: data.completed_donations || 0,
        saved: data.saved || 0,
      };
    } catch (e) {
      return null;
    }
  },

  // ── EXCHANGES & DONATIONS ──────────────────────────────────────────────

  async getExchanges() {
    const data = await _get('/exchanges');
    return Array.isArray(data) ? data : (data?.results || []);
  },

  async createExchangeProposal(payload) {
    return await _post('/exchanges', payload);
  },

  async updateExchangeStatus(id, status) {
    return await _patch(`/exchanges/${id}/`, { status });
  },

  async getDonations() {
    const data = await _get('/donations');
    return Array.isArray(data) ? data : (data?.results || []);
  },

  async createDonationClaim(payload) {
    return await _post('/donations', payload);
  },

  async updateDonationClaimStatus(id, status) {
    return await _patch(`/donations/${id}/`, { status });
  },

  // ── NOTIFICATIONS ──────────────────────────────────────────────────────

  async getNotifications() {
    const data = await _get('/notifications');
    if (Array.isArray(data)) return { count: data.filter(n => !n.is_read).length, total: data.length, notifications: data };
    return {
      count: data?.count || 0,
      total: data?.total || (data?.notifications?.length || 0),
      notifications: data?.notifications || data?.results || [],
    };
  },

  async markNotificationRead(id) {
    return await _post(`/notifications/${id}/read/`, {});
  },

  async markAllNotificationsRead() {
    return await _post('/notifications/read', {});
  },

  // ── ADMIN CONTROLS (Strictly Backend Authorized) ───────────────────────

  async getAdminStats() {
    return await _get('/admin/stats');
  },

  async getAdminOverview() {
    return await _get('/admin/overview');
  },

  async getAdminSystemHealth() {
    return await _get('/admin/system-health');
  },

  async getAllUsers(params = {}) {
    const data = await _get('/admin/users', params);
    const list = Array.isArray(data) ? data : (data?.results || []);
    return list.map(_normaliseUser);
  },

  async updateUserRole(userId, role) {
    return await _put(`/admin/users/${userId}/role`, { role });
  },

  async toggleUserStatus(userId, isActive) {
    return await _put(`/admin/users/${userId}/status`, { isActive });
  },

  async deleteUser(userId) {
    return await _delete(`/admin/users/${userId}/`);
  },

  async downloadAdminReport(reportType = 'users') {
    const token = _getToken();
    const res = await _fetchWithTimeout(`${API_BASE}/admin/export?type=${encodeURIComponent(reportType)}`, {
      headers: token ? { 'Authorization': `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error(`Export failed (${res.status})`);
    return await res.text();
  },

  // ── REAL-TIME CHAT & MESSAGES ──────────────────────────────────────────

  async getConversations() {
    const data = await _get('/conversations');
    return Array.isArray(data) ? data : (data?.results || []);
  },

  async getOrCreateConversation(recipientId, recipientEmail, bookId) {
    return await _post('/conversations', { recipientId, recipientEmail, bookId });
  },

  async getConversationMessages(conversationId) {
    const data = await _get(`/conversations/${encodeURIComponent(conversationId)}/messages`);
    return Array.isArray(data) ? data : (data?.results || []);
  },

  async sendConversationMessage(conversationId, text, bookTitle = '') {
    return await _post(`/conversations/${encodeURIComponent(conversationId)}/messages`, { text, bookTitle });
  },

  async sendMessage(receiverEmail, text, bookTitle = '', extra = {}) {
    return await _post('/messages', {
      receiver_email: receiverEmail,
      text,
      book_title: bookTitle,
      ...extra
    });
  },

  async getMessages(targetEmail) {
    const msgs = await _get('/messages', targetEmail ? { with: targetEmail } : {});
    return Array.isArray(msgs) ? msgs : (msgs?.results || []);
  },

  async getConversationWhatsApp(conversationId) {
    return await _get(`/conversations/${encodeURIComponent(conversationId)}/whatsapp`);
  },

  async approveConversationWhatsApp(conversationId) {
    return await _post(`/conversations/${encodeURIComponent(conversationId)}/whatsapp/approve`);
  },

  async reportUser(conversationId, reason = '', details = '') {
    return await _post(`/conversations/${encodeURIComponent(conversationId)}/report`, { reason, details });
  },

  async blockUser(conversationId) {
    return await _post(`/conversations/${encodeURIComponent(conversationId)}/block`);
  },

  // ── WISHLIST ───────────────────────────────────────────────────────────

  async toggleWishlist(bookId) {
    if (_getToken()) {
      const res = await _post('/wishlist/toggle', { book_id: bookId });
      return Boolean(res && res.added);
    }
    return window.BookDB ? window.BookDB.toggleWishlist(bookId) : false;
  },

  async getWishlistIds() {
    if (_getToken()) {
      try {
        const books = await this.getWishlistBooks();
        return books.map(b => b.id);
      } catch (e) {
        return [];
      }
    }
    return window.BookDB ? window.BookDB.getWishlistIds() : [];
  },

  async getWishlistBooks() {
    if (_getToken()) {
      const data = await _get('/wishlist');
      const items = Array.isArray(data) ? data : (data?.results || []);
      return items.map(item => _normaliseBook(item.book_details || item.book || item));
    }
    return window.BookDB ? window.BookDB.getWishlistBooks() : [];
  },

  // ── CONTACT ────────────────────────────────────────────────────────────

  async submitContactInquiry(payload) {
    return await _post('/contact', payload);
  },

  // ── ORDERS / PAYMENTS ──────────────────────────────────────────────────

  async getMyOrders() {
    return await _get('/payments/my-orders');
  },

  async getMySales() {
    return await _get('/payments/my-sales');
  },

  async addReview(sellerEmail, rating, comment) {
    return window.BookDB ? window.BookDB.addReview(sellerEmail, rating, comment) : null;
  },
};
