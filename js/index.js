/*********************************************************
 * ✅ Index Page（最終完整整合版：含多欄位相容照片同步、個人資料與證照等級自助維護）
 * 用途：首頁主控制腳本，負責登入驗證、儀表板統計、
 *       本週班表與提醒、個人數據分析、個人資料與照片維護、
 *       課程與系統公告顯示／管理。
 *********************************************************/

let session = null;
let _pendingProfilePhoto = null; // { base64, mimeType, fileName }

const DEFAULT_PROFILE_PHOTO_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140">' +
      '<rect width="100%" height="100%" fill="#e2e8f0"/>' +
      '<text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" fill="#64748b" font-size="14" font-family="sans-serif">尚未上傳照片</text>' +
    '</svg>'
  );

document.addEventListener('DOMContentLoaded', () => {
  if (typeof API_BASE === 'undefined') {
    alert('系統錯誤：API設定未載入');
    return;
  }

  session = initAuth();
  if (!session) return;

  if (window.initHeader) {
    initHeader();
  }

  renderWelcome();
  renderHomeProfilePhoto_(extractPhotoFromAny_(session));
  syncHomeProfileOnLoad_();
  bindButtons();
  loadDashboard();
  loadWeeklyReminder();
  loadHomeUserAnalysis();
  loadPersonalCourseStats_();
  loadHomeCourses();
  loadHomeAnnouncements();
});

/*********************************************************
 * 👤 個人資料自助維護模組（支援多欄位相容、照片上傳至 Drive BBT_img、母隊與證照等級修改）
 *********************************************************/
function extractPhotoFromAny_(obj) {
  if (!obj || typeof obj !== 'object') return '';
  const candidates = [
    obj.photo_url,
    obj.photoUrl,
    obj.photo,
    obj.avatar_url,
    obj.avatarUrl,
    obj.avatar,
    obj.img_url,
    obj.imgUrl,
    obj.image,
    obj.picture,
    obj.user?.photo_url,
    obj.user?.photo,
    obj.user?.avatar_url,
    obj.user?.avatar,
    obj.data?.photo_url,
    obj.data?.photo,
    obj.data?.avatar_url,
    obj.data?.avatar,
    obj.profile?.photo_url,
    obj.profile?.photo
  ];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return '';
}

function extractUserPayloadFromResponse_(res) {
  if (!res || typeof res !== 'object') return null;
  if (res.user && typeof res.user === 'object') return res.user;
  if (res.profile && typeof res.profile === 'object') return res.profile;
  if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
    return res.data.user && typeof res.data.user === 'object' ? res.data.user : res.data;
  }
  return res;
}

function updateStoredSessionKeys_(patchObj) {
  const possibleKeys = ['session_user', 'user', 'bbt_session', 'auth_user', 'currentUser', 'loginUser'];
  possibleKeys.forEach(k => {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (parsed.user && typeof parsed.user === 'object') {
          Object.assign(parsed.user, patchObj);
        }
        Object.assign(parsed, patchObj);
        localStorage.setItem(k, JSON.stringify(parsed));
      }
    } catch (_) {}
  });
}

function persistSessionPhotoAndProfile_(userObj) {
  if (!userObj || !session) return;
  const latestPhoto = extractPhotoFromAny_(userObj);

  if (userObj.name) session.name = userObj.name;
  if (userObj.phone !== undefined) session.phone = userObj.phone;
  if (userObj.level) session.level = userObj.level;
  if (userObj.email !== undefined) session.email = userObj.email;
  if (userObj.note !== undefined) session.note = userObj.note;
  if (userObj.team !== undefined) session.team = userObj.team;
  if (latestPhoto) {
    session.photo_url = latestPhoto;
    session.photo = latestPhoto;
  }

  const patch = {
    ...(userObj.name ? { name: userObj.name } : {}),
    ...(userObj.phone !== undefined ? { phone: userObj.phone } : {}),
    ...(userObj.level ? { level: userObj.level } : {}),
    ...(userObj.email !== undefined ? { email: userObj.email } : {}),
    ...(userObj.note !== undefined ? { note: userObj.note } : {}),
    ...(userObj.team !== undefined ? { team: userObj.team } : {}),
    ...(latestPhoto ? { photo_url: latestPhoto, photo: latestPhoto } : {})
  };

  updateStoredSessionKeys_(patch);
  renderWelcome();
  renderHomeProfilePhoto_(latestPhoto || extractPhotoFromAny_(session));
}

function syncHomeProfileOnLoad_() {
  if (!session || !session.user_id) return;
  callApi({
    action: 'getUserProfile',
    user_id: session.user_id
  }, res => {
    if (!res) return;
    const u = extractUserPayloadFromResponse_(res);
    const photo = extractPhotoFromAny_(res) || extractPhotoFromAny_(u);
    if (u || photo) {
      persistSessionPhotoAndProfile_(Object.assign({}, u || {}, photo ? { photo_url: photo } : {}));
    }
  });
}

function parseCertLevels_(rawLevel) {
  const parts = String(rawLevel || 'N,N').split(/[\/／,，]/);
  const validSet = new Set(['A', 'B', 'C', 'N']);
  const jRaw = parts[0] ? parts[0].trim().toUpperCase() : 'N';
  const rRaw = parts[1] ? parts[1].trim().toUpperCase() : 'N';
  return {
    judge: validSet.has(jRaw) ? jRaw : 'N',
    record: validSet.has(rRaw) ? rRaw : 'N'
  };
}

function formatRoleDisplayText_(rawRole) {
  const map = {
    admin: '管理員',
    chief_judge: '裁判長',
    record_chief: '紀錄長',
    judge: '裁判員',
    record: '紀錄員'
  };
  return String(rawRole || '')
    .split(',')
    .map(r => map[r.trim()] || r.trim())
    .filter(Boolean)
    .join('、') || '-';
}

function extractDriveFileId_(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^[-\w]{20,}$/.test(s)) return s;
  const idParam = s.match(/[?&]id=([-\w]{20,})/);
  if (idParam) return idParam[1];
  const pathMatch = s.match(/\/d\/([-\w]{20,})/);
  if (pathMatch) return pathMatch[1];
  const anyId = s.match(/[-\w]{25,}/);
  return anyId ? anyId[0] : '';
}

function resolveDrivePhotoUrl_(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return DEFAULT_PROFILE_PHOTO_SVG;
  if (s.startsWith('data:image/')) return s;
  const fileId = extractDriveFileId_(s);
  if (fileId && s.includes('drive.google.com')) {
    return `https://drive.google.com/thumbnail?id=${fileId}&sz=w400`;
  }
  return s;
}

function renderHomeProfilePhoto_(rawUrl) {
  const imgEl = document.getElementById('home-user-photo');
  if (!imgEl) return;
  const finalSrc = resolveDrivePhotoUrl_(rawUrl);
  imgEl.onerror = () => {
    imgEl.onerror = null;
    imgEl.src = DEFAULT_PROFILE_PHOTO_SVG;
  };
  imgEl.src = finalSrc;
}

function setProfilePhotoPreview_(rawUrl) {
  const imgEl = document.getElementById('pf-photo-preview');
  if (!imgEl) return;
  imgEl.onerror = () => {
    imgEl.onerror = null;
    imgEl.src = DEFAULT_PROFILE_PHOTO_SVG;
  };
  imgEl.src = resolveDrivePhotoUrl_(rawUrl);
}

function handleProfilePhotoChange(event) {
  const file = event?.target?.files?.[0];
  if (!file) {
    _pendingProfilePhoto = null;
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    const img = new Image();
    img.onload = function () {
      const maxSize = 640;
      let width = img.width;
      let height = img.height;

      if (width > height && width > maxSize) {
        height = Math.round((height * maxSize) / width);
        width = maxSize;
      } else if (height >= width && height > maxSize) {
        width = Math.round((width * maxSize) / height);
        height = maxSize;
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      const mimeType = 'image/jpeg';
      const dataUrl = canvas.toDataURL(mimeType, 0.84);
      const base64 = dataUrl.split(',')[1] || '';

      const baseName = String(file.name || 'user_photo')
        .replace(/\.[^.]+$/, '')
        .replace(/[^\w\u4e00-\u9fa5-]/g, '_');

      _pendingProfilePhoto = {
        base64: base64,
        mimeType: mimeType,
        fileName: `user_${session?.user_id || 'member'}_${baseName}.jpg`
      };

      setProfilePhotoPreview_(dataUrl);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// 開啟個人資料設定彈窗並載入最新資料
function openProfileModal() {
  const overlay = document.getElementById('profile-overlay');
  const loadingEl = document.getElementById('profile-loading');
  const formEl = document.getElementById('profile-form');
  const msgEl = document.getElementById('pf-msg');

  if (!overlay || !session) return;

  _pendingProfilePhoto = null;
  const fileEl = document.getElementById('pf-photo-file');
  if (fileEl) fileEl.value = '';

  overlay.style.display = 'flex';
  if (loadingEl) loadingEl.style.display = 'block';
  if (formEl) formEl.style.display = 'none';
  if (msgEl) {
    msgEl.style.display = 'none';
    msgEl.textContent = '';
  }

  callApi({
    action: 'getUserProfile',
    user_id: session.user_id
  }, res => {
    if (loadingEl) loadingEl.style.display = 'none';
    if (formEl) formEl.style.display = 'block';

    const extracted = extractUserPayloadFromResponse_(res);
    const u = (res && res.result === 'ok' && extracted) ? extracted : (extracted || session);
    const activePhoto = extractPhotoFromAny_(res) || extractPhotoFromAny_(u) || extractPhotoFromAny_(session);

    document.getElementById('pf-username-display').textContent = u.username || session.username || session.user_id || '-';
    document.getElementById('pf-role-display').textContent = formatRoleDisplayText_(u.role || session.role);

    document.getElementById('pf-name').value = u.name || '';
    document.getElementById('pf-phone').value = u.phone || '';
    document.getElementById('pf-email').value = u.email || '';
    document.getElementById('pf-note').value = u.note || '';
    document.getElementById('pf-team').value = u.team || '';
    document.getElementById('pf-password').value = '';
    document.getElementById('pf-password-confirm').value = '';

    const certs = parseCertLevels_(u.level || session.level);
    document.getElementById('pf-judge-level').value = certs.judge;
    document.getElementById('pf-record-level').value = certs.record;

    persistSessionPhotoAndProfile_(Object.assign({}, u, activePhoto ? { photo_url: activePhoto } : {}));
    setProfilePhotoPreview_(activePhoto);

    const teamListEl = document.getElementById('pf-team-options');
    if (teamListEl && Array.isArray(res?.teams)) {
      teamListEl.innerHTML = res.teams
        .filter(Boolean)
        .map(t => `<option value="${String(t).replace(/"/g, '&quot;')}"></option>`)
        .join('');
    }
  });
}

// 透過隱藏 iframe + form 提交 POST，避免跨網域 CORS 預檢攔截與 URL 過長
function postProfileViaHiddenForm_(payload, onDone) {
  const iframeName = 'pf_post_iframe_' + Date.now();
  const callbackName = 'pfPostCb_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
  let settled = false;

  const cleanup = () => {
    try { delete window[callbackName]; } catch (_) {}
    const iframe = document.getElementById(iframeName);
    if (iframe && iframe.parentNode) iframe.parentNode.removeChild(iframe);
  };

  window[callbackName] = function (data) {
    if (settled) return;
    settled = true;
    cleanup();
    onDone(data);
  };

  const iframe = document.createElement('iframe');
  iframe.id = iframeName;
  iframe.name = iframeName;
  iframe.style.display = 'none';
  document.body.appendChild(iframe);

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = API_BASE;
  form.target = iframeName;
  form.style.display = 'none';

  const fullData = Object.assign({}, payload, { callback: callbackName });
  Object.keys(fullData).forEach(key => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = fullData[key] !== undefined && fullData[key] !== null ? String(fullData[key]) : '';
    form.appendChild(input);
  });

  document.body.appendChild(form);
  form.submit();
  document.body.removeChild(form);

  setTimeout(() => {
    if (settled) return;
    settled = true;
    cleanup();
    callApi({
      action: 'getUserProfile',
      user_id: payload.user_id
    }, latest => {
      const u = extractUserPayloadFromResponse_(latest);
      const photo = extractPhotoFromAny_(latest) || extractPhotoFromAny_(u);
      if (u || photo) {
        onDone({ result: 'ok', user: u, photo_url: photo });
      } else {
        onDone({ result: 'error', message: '上傳逾時或網路異常，請重新整理確認' });
      }
    });
  }, 15000);
}

// 送出個人資料更新（含照片上傳至 Drive BBT_img）
function submitProfileForm(event) {
  event.preventDefault();
  if (!session) return;

  const msgEl = document.getElementById('pf-msg');
  const saveBtn = document.getElementById('pf-save-btn');

  const showPfMsg = (text, isErr = false) => {
    if (!msgEl) return;
    msgEl.style.display = 'block';
    msgEl.style.color = isErr ? '#dc2626' : '#16a34a';
    msgEl.textContent = text;
  };

  const name = document.getElementById('pf-name').value.trim();
  const phone = document.getElementById('pf-phone').value.trim();
  const judgeLevel = document.getElementById('pf-judge-level').value || 'N';
  const recordLevel = document.getElementById('pf-record-level').value || 'N';
  const combinedLevel = `${judgeLevel},${recordLevel}`;
  const email = document.getElementById('pf-email').value.trim();
  const note = document.getElementById('pf-note').value.trim();
  const team = document.getElementById('pf-team').value.trim();
  const password = document.getElementById('pf-password').value;
  const passwordConfirm = document.getElementById('pf-password-confirm').value;

  if (!name) {
    showPfMsg('⚠️ 中文姓名為必填欄位', true);
    return;
  }

  if (password || passwordConfirm) {
    if (password.length < 4) {
      showPfMsg('⚠️ 新密碼長度至少需 4 個字元', true);
      return;
    }
    if (password !== passwordConfirm) {
      showPfMsg('⚠️ 兩次輸入的新密碼不一致', true);
      return;
    }
  }

  saveBtn.disabled = true;
  saveBtn.textContent = _pendingProfilePhoto ? '照片上傳與儲存中...' : '儲存中...';
  msgEl.style.display = 'none';

  const payload = {
    action: 'updateUserProfile',
    user_id: session.user_id,
    name: name,
    phone: phone,
    level: combinedLevel,
    email: email,
    note: note,
    team: team,
    password: password
  };

  if (_pendingProfilePhoto && _pendingProfilePhoto.base64) {
    payload.photo_base64 = _pendingProfilePhoto.base64;
    payload.photo_mime = _pendingProfilePhoto.mimeType;
    payload.photo_name = _pendingProfilePhoto.fileName;
  }

  const handleSaveResponse = res => {
    saveBtn.disabled = false;
    saveBtn.textContent = '💾 儲存個人資料';

    if (!res || res.result !== 'ok') {
      showPfMsg('❌ 儲存失敗：' + (res?.message || '請稍後再試'), true);
      return;
    }

    const updatedPhotoUrl =
      extractPhotoFromAny_(res) ||
      extractPhotoFromAny_(session) ||
      '';

    persistSessionPhotoAndProfile_({
      name,
      phone,
      level: combinedLevel,
      email,
      note,
      team,
      ...(updatedPhotoUrl ? { photo_url: updatedPhotoUrl } : {})
    });

    const headerNameEl = document.getElementById('header-username');
    if (headerNameEl) headerNameEl.textContent = name;

    if (Array.isArray(window._yearData)) {
      const uid = String(session.user_id || '').trim();
      const target = window._yearData.find(x => String(x.user_id ?? x.id ?? '').trim() === uid);
      if (target) {
        target.name = name;
        target.level = combinedLevel;
        if (updatedPhotoUrl) target.photo_url = updatedPhotoUrl;
      }
    }

    if (updatedPhotoUrl) {
      setProfilePhotoPreview_(updatedPhotoUrl);
    }

    const fileEl = document.getElementById('pf-photo-file');
    if (fileEl) fileEl.value = '';
    _pendingProfilePhoto = null;

    document.getElementById('pf-password').value = '';
    document.getElementById('pf-password-confirm').value = '';
    showPfMsg('✅ 個人資料與照片已更新完成！', false);
  };

  if (payload.photo_base64) {
    postProfileViaHiddenForm_(payload, handleSaveResponse);
  } else {
    callApi(payload, handleSaveResponse);
  }
}

/*********************************************************
 * ✅ 首頁載入聯盟開課資訊（僅顯示報名中，排除已截止）
 *********************************************************/
function loadHomeCourses() {
  const container = document.getElementById('home-course-container');
  if (!container) return;

  callApi({ action: 'getCourses' }, res => {
    const courseList = res?.courses || res?.data || (Array.isArray(res) ? res : []);

    const cleanDate = (raw) => {
      if (!raw) return '';
      let str = String(raw).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
      if (str.includes('T')) return str.split('T')[0];
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        if (y > 2020) return `${y}-${m}-${day}`;
      }
      return str.split(' ')[0] || '';
    };

    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const activeCourses = courseList.filter(c => {
      const signupEnd = cleanDate(c.signup_end || c.signupEnd || c.end_date);
      const isExpired = signupEnd && todayStr > signupEnd;
      const statusText = String(c.course_status_text || c.status || '').trim();
      const isClosedText = statusText.includes('截止') || statusText.toLowerCase() === 'closed';
      return !isExpired && !isClosedText;
    });

    if (!res || (res.result !== 'ok' && !Array.isArray(res)) || activeCourses.length === 0) {
      container.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; color: #64748b; font-size: 13px; padding: 8px;">
          目前尚無進行中的聯盟開課資訊，請至 <a href="course.html" style="color: #2563eb; font-weight: 700;">課程專區</a> 查看更多。
        </div>
      `;
      return;
    }

    const recentCourses = activeCourses.slice(0, 2);

    container.innerHTML = recentCourses.map(c => {
      const courseDate = cleanDate(c.date || c.time);
      const statusText = c.course_status_text || c.status || '報名中';

      return `
        <div class="home-course-card" onclick="location.href='course.html'" style="cursor: pointer;">
          <div class="home-course-title">🎓 ${c.course_name || c.title || c.name || '聯盟培訓課程'}</div>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 6px; font-size: 12px;">
            <span style="color: #475569; font-weight: 700;">🕒 上課：${courseDate || '另行公佈'}</span>
            <span style="font-weight: 800; color: #166534;">狀態：${statusText}</span>
          </div>
        </div>
      `;
    }).join('');
  });
}

/*********************************************************
 * ✅ Welcome
 *********************************************************/
function renderWelcome() {
  const roleMap = {
    admin: '系統管理員',
    chief_judge: '裁判長',
    record_chief: '紀錄長',
    judge: '裁判員',
    record: '紀錄員'
  };

  const nameEl1 = document.getElementById('welcome-name-1');
  const nameEl2 = document.getElementById('welcome-name-2');
  const roleEl = document.getElementById('welcome-role');
  const displayName = session.name || '使用者';

  if (nameEl1) {
    nameEl1.textContent = `${displayName} 您好，歡迎使用出勤管理系統`;
  }

  if (nameEl2) {
    nameEl2.textContent = `${displayName} 您好，感謝您協助維護聯盟賽事公平與品質`;
  }

  if (roleEl) {
    roleEl.textContent = (session.role || '')
      .split(',')
      .map(r => roleMap[r.trim()])
      .filter(Boolean)
      .join('／') || '裁判員／紀錄員';
  }
}

/*********************************************************
 * ✅ 綁按鈕
 *********************************************************/
function bindButtons() {
  document.getElementById('open-schedule')?.addEventListener('click', openMySchedule);
  document.getElementById('open-weekly')?.addEventListener('click', openWeeklySchedule);

  document.getElementById('open-league')?.addEventListener('click', () => {
    document.getElementById('league-overlay').style.display = 'flex';
  });

  document.getElementById('open-rules')?.addEventListener('click', () => {
    document.getElementById('rules-overlay').style.display = 'flex';
  });

  document.getElementById('open-record-rules')?.addEventListener('click', () => {
    document.getElementById('record-rules-overlay').style.display = 'flex';
  });

  document.getElementById('open-system-guide')?.addEventListener('click', () => {
    document.getElementById('system-guide-overlay').style.display = 'flex';
  });

  document.getElementById('open-system-history')?.addEventListener('click', () => {
    document.getElementById('system-history-overlay').style.display = 'flex';
  });

  document.getElementById('open-analysis-guide')?.addEventListener('click', () => {
    document.getElementById('analysis-guide-overlay').style.display = 'flex';
  });

  document.getElementById('open-user-guide')?.addEventListener('click', () => {
    document.getElementById('user-guide-overlay').style.display = 'flex';
  });
}

/*********************************************************
 * ✅ 首頁歡迎及出勤提示
 *********************************************************/
function loadWeeklyReminder() {
  const el = document.getElementById('welcome-alert');
  if (!el || !session) return;

  callApi({
    action: 'getSignableGames',
    user_id: session.user_id
  }, res => {
    if (!res || res.result !== 'ok') return;

    const games = (res.games || []).map(safeMerge);

    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const day = now.getDay() === 0 ? 7 : now.getDay();

    const monday = new Date(now);
    monday.setDate(now.getDate() - (day - 1));
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    const weekGames = games.filter(g => {
      const hasWork =
        g.my_position ||
        Object.values(g.judges || {}).includes(session.name) ||
        Object.values(g.records || {}).includes(session.name);

      if (!hasWork) return false;

      const d = parseDate(g.date);
      const inWeek = d >= monday && d <= sunday;
      const isFuture = d >= now;

      return inWeek && isFuture;
    });

    if (weekGames.length) {
      el.innerHTML = `
        <div class="week-alert" onclick="openMySchedule()">
          <div class="icon">🔔</div>
          <div class="text">
            本週有 ${weekGames.length} 場出勤（點擊查看）
          </div>
          <div class="arrow">›</div>
        </div>
      `;
    } else {
      el.innerHTML = '';
    }
  });
}

/*********************************************************
 * ✅ Dashboard 統計數據
 *********************************************************/
function loadDashboard() {
  callApi({ action: 'getAssignments' }, resAssign => {
    if (!resAssign || resAssign.result !== 'ok') return;

    callApi({
      action: 'getSignableGames',
      user_id: session.user_id
    }, resSignup => {
      const uid = String(session.user_id || '').trim();
      const year = new Date().getFullYear();
      const now = new Date();
      now.setHours(0, 0, 0, 0);

      let judgeDone = 0;
      let judgeCareer = 0;
      let judgeFuture = 0;
      let recordDone = 0;
      let recordCareer = 0;
      let recordFuture = 0;

      const assignedGameSet = new Set();
      const countedAssignedGame = new Set();

      (resAssign.data || []).forEach(g => {
        const d = parseDate(g.date);
        if (!d) return;

        const isFuture = d >= now;
        const isThisYear = d.getFullYear() === year;

        let hasJudgeFuture = false;
        let hasRecordFuture = false;
        let hasJudgeDone = false;
        let hasRecordDone = false;
        let hasJudgeCareer = false;
        let hasRecordCareer = false;
        let isMyGame = false;

        Object.values(g.judges || {}).forEach(slot => {
          if (!slot) return;
          const uidMatch = typeof slot === 'object'
            ? String(slot.user_id || '').trim() === uid
            : slot === session.name;
          if (!uidMatch) return;
          isMyGame = true;
          if (isFuture && isThisYear) hasJudgeFuture = true;
        });

        Object.values(g.records || {}).forEach(slot => {
          if (!slot) return;
          const uidMatch = typeof slot === 'object'
            ? String(slot.user_id || '').trim() === uid
            : slot === session.name;
          if (!uidMatch) return;
          isMyGame = true;
          if (isFuture && isThisYear) hasRecordFuture = true;
        });

        (g.list || []).forEach(item => {
          if (String(item.user_id || '').trim() !== uid) return;
          const isRecord = String(item.role || '').toUpperCase().includes('REC');
          isMyGame = true;
          const st = normalizeDutyStatus_(item.status);
          if (st === 'completed' || st === 'late') {
            if (isRecord) hasRecordCareer = true;
            else hasJudgeCareer = true;
            if (isThisYear) {
              if (isRecord) hasRecordDone = true;
              else hasJudgeDone = true;
            }
          }
        });

        if (!isMyGame) return;
        assignedGameSet.add(g.game_id);

        if (hasJudgeCareer || hasRecordCareer) {
          if (hasJudgeCareer) judgeCareer++;
          else if (hasRecordCareer) recordCareer++;
        }
        if (hasJudgeDone || hasRecordDone) {
          if (hasJudgeDone) judgeDone++;
          else if (hasRecordDone) recordDone++;
        }

        if ((hasJudgeFuture || hasRecordFuture) && !countedAssignedGame.has(g.game_id)) {
          countedAssignedGame.add(g.game_id);
          if (hasJudgeFuture) judgeFuture++;
          else if (hasRecordFuture) recordFuture++;
        }
      });

      const games = (resSignup?.games || []).map(safeMerge);
      const uniqueGamesMap = new Map();
      games.forEach(g => {
        if (!uniqueGamesMap.has(g.game_id)) uniqueGamesMap.set(g.game_id, g);
      });
      const uniqueGames = Array.from(uniqueGamesMap.values());
      const countedGame = new Set();

      uniqueGames.forEach(g => {
        if (assignedGameSet.has(g.game_id)) return;
        const d = parseDate(g.date);
        if (!d || d < now) return;
        if (countedGame.has(g.game_id)) return;

        let hasJudge = false;
        let hasRecord = false;

        Object.values(g.judges || {}).forEach(name => {
          if (name === session.name) hasJudge = true;
        });

        Object.values(g.records || {}).forEach(slot => {
          const n = safeName(slot);
          if (n === session.name) hasRecord = true;
        });

        if (!hasJudge && !hasRecord) return;
        countedGame.add(g.game_id);

        if (hasJudge) judgeFuture++;
        else if (hasRecord) recordFuture++;
      });

      const el1 = document.getElementById('stat-judge');
      const el1c = document.getElementById('stat-judge-career');
      const el2 = document.getElementById('stat-record');
      const el2c = document.getElementById('stat-record-career');
      const el3 = document.getElementById('stat-total');
      const sub1 = document.getElementById('stat-judge-sub');
      const sub2 = document.getElementById('stat-record-sub');
      const sub3 = document.getElementById('stat-total-sub');

      if (el1) el1.textContent = judgeDone;
      if (el1c) el1c.textContent = judgeCareer;
      if (el2) el2.textContent = recordDone;
      if (el2c) el2c.textContent = recordCareer;
      if (el3) el3.textContent = judgeDone + recordDone;

      if (sub1) sub1.textContent = `生 ${judgeCareer} 預 ${judgeFuture}`;
      if (sub2) sub2.textContent = `生 ${recordCareer} 預 ${recordFuture}`;
      if (sub3) sub3.textContent = `生 ${judgeCareer + recordCareer} 預 ${judgeFuture + recordFuture}`;
    });
  });
}

/*********************************************************
 * ✅ 時間格式與工具
 *********************************************************/
function parseDate(str) {
  if (!str) return null;
  const s = String(str).replace(/-/g, '/');
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

function getTime(g) {
  if (!g) return '';
  if (typeof g.time === 'string') {
    if (g.time.includes(':')) return g.time;
  }
  if (g.time_range) {
    return String(g.time_range).substring(0, 5);
  }
  return '';
}

function formatDateTW(dateStr) {
  if (!dateStr) return '';
  const d = new Date(String(dateStr).replace(/\//g, '-'));
  if (isNaN(d.getTime())) return String(dateStr);
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const w = ['日', '一', '二', '三', '四', '五', '六'][d.getDay()];
  return `${m}/${day}(${w})`;
}

/*********************************************************
 * ✅ 我的班表
 *********************************************************/
function getMyRoleText(role) {
  const map = {
    PU: '主審',
    U1: '一壘審',
    U2: '二壘審',
    U3: '三壘審',
    REC_MAIN: '紀錄',
    REC_TRAINEE: '見習',
    REC_VIDEO: '影像'
  };
  return map[role] || role || '-';
}

function openMySchedule() {
  const overlay = document.getElementById('schedule-overlay');
  const list = document.getElementById('my-schedule-list');

  if (overlay) overlay.style.display = 'flex';
  if (!list) return;

  renderLoading(list);

  callApi({
    action: 'getSignableGames',
    user_id: session.user_id
  }, res => {
    if (!res || res.result !== 'ok') {
      list.innerHTML = '載入失敗';
      return;
    }

    const games = (res.games || []).map(safeMerge);
    const s = getSession ? getSession() : session;

    games.forEach(g => {
      g.my_position = '';
      if (g.judges) {
        for (const [role, val] of Object.entries(g.judges)) {
          if (isMySlot(val, s)) g.my_position = role;
        }
      }
      if (g.records) {
        for (const [role, val] of Object.entries(g.records)) {
          if (isMySlot(val, s)) g.my_position = role;
        }
      }
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const myGames = games.filter(g => {
      if (!g.my_position) return false;
      const d = parseDate(g.date);
      return d && d >= today;
    });

    if (!myGames.length) {
      list.innerHTML = `<div class="row-warning">目前沒有未來班表</div>`;
      return;
    }

    myGames.sort((a, b) => {
      const da = new Date(`${a.date} ${getTime(a)}`);
      const db = new Date(`${b.date} ${getTime(b)}`);
      return da - db;
    });

    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const day = now.getDay() === 0 ? 7 : now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day - 1));
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    list.innerHTML = myGames.map(g => {
      const d = parseDate(g.date);
      const isThisWeek = d && d >= monday && d <= sunday;

      return `
        <div class="my-duty-row ${isThisWeek ? 'this-week' : ''}">
          <div class="my-duty-line1">
            ${isThisWeek ? `<span class="week-badge">本週</span>` : ''}
            ${formatDateTW(g.date)} ｜${getTime(g)} ｜${g.field || '-'}
            <span class="my-duty-role">${getMyRoleText(g.my_position)}</span>
          </div>
          <div class="my-duty-line2">
            <span class="tournament">${g.tournament || '-'}${g.category ? `-${g.category}` : ''}</span> ｜
            <span class="matchup">${g.away_team || ''}<span class="vs">VS</span>${g.home_team || ''}</span>
          </div>
        </div>
      `;
    }).join('');

    setGameCache(myGames);
  });
}

/*********************************************************
 * ✅ 本週聯盟班表
 *********************************************************/
function openWeeklySchedule() {
  const overlay = document.getElementById('weekly-overlay');
  const content = document.getElementById('weeklyContent');

  if (overlay) overlay.style.display = 'flex';
  if (!content) return;

  renderLoading(content);

  callApi({
    action: 'getSignableGames',
    user_id: session.user_id
  }, res => {
    if (!res || res.result !== 'ok') {
      content.innerHTML = '載入失敗';
      return;
    }

    const games = (res.games || []).map(safeMerge);
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const day = now.getDay() === 0 ? 7 : now.getDay();
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day - 1));
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    const weekGames = games.filter(g => {
      if (Number(g.status || 0) === 3) return false;
      const d = parseDate(g.date);
      if (!(d && d >= monday && d <= sunday)) return false;

      if (typeof WEEKLY_SCHEDULE_CONFIG !== 'undefined' && WEEKLY_SCHEDULE_CONFIG.mode === 'LIMIT') {
        const tournament = String(g.tournament || '').trim();
        if (!WEEKLY_SCHEDULE_CONFIG.tournaments.includes(tournament)) return false;
      }
      return true;
    });

    if (!weekGames.length) {
      content.innerHTML = '本週沒有賽事';
      return;
    }

    const dateGroups = {};
    weekGames.forEach(g => {
      if (!dateGroups[g.date]) dateGroups[g.date] = {};
      const field = g.field || '未知場地';
      if (!dateGroups[g.date][field]) dateGroups[g.date][field] = [];
      dateGroups[g.date][field].push(g);
    });

    let html = '';
    Object.keys(dateGroups)
      .sort((a, b) => new Date(a) - new Date(b))
      .forEach(date => {
        html += `<div style="font-size:18px; font-weight:800; margin:12px 0 6px; color:#1a237e;">${date}</div>`;
        const fieldGroups = dateGroups[date];

        Object.keys(fieldGroups)
          .sort()
          .forEach(field => {
            const list = fieldGroups[field];
            list.sort((a, b) => new Date(a.date + ' ' + a.time) - new Date(b.date + ' ' + b.time));

            html += `<div class="league-field-header">📍 ${field}（${list.length}場）</div>`;
            html += renderWeeklyTable(list);
          });
      });

    content.innerHTML = html;
    setGameCache(weekGames);
  });
}

function renderWeeklyTable(list) {
  return list.map(g => {
    const judgeRoles = getJudgeRoles(g);
    const judgeHtml = judgeRoles.length
      ? judgeRoles.map(role => `
          <div>${roleMap(role)}：<span class="league-duty-name">${safeName(g.judges?.[role]) || '－'}</span></div>
        `).join('')
      : `<div>無需裁判</div>`;

    return `
      <div class="league-row">
        <div class="league-head">
          <div class="league-time-row">
            <span class="league-time">${getTime(g)}</span>
            <span class="league-code">${g.game_code || '-'}</span>
          </div>
          <div class="league-match">${g.away_team || ''}<span class="vs">VS</span>${g.home_team || ''}</div>
        </div>
        <div class="league-duty">
          <div class="league-duty-left">${judgeHtml}</div>
          <div class="league-duty-right">
            <div>紀錄：<span class="league-duty-name">${safeName(g.records?.REC_MAIN) || '－'}</span></div>
            <div>見習：<span class="league-duty-name">${safeName(g.records?.REC_TRAINEE) || '－'}</span></div>
            <div>影像：<span class="league-duty-name">${safeName(g.records?.REC_VIDEO) || '－'}</span></div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

/*********************************************************
 * ✅ 安全合併與快取
 *********************************************************/
function safeMerge(g) {
  const hasJudgeData = g.judges && Object.values(g.judges).some(v => !!v);
  const hasRecordData = g.records && Object.values(g.records).some(v => {
    if (!v) return false;
    if (typeof v === 'string') return v.trim() !== '';
    return !!(v.name || v.user_id);
  });

  if (hasJudgeData || hasRecordData) return g;

  g.judges = {};
  g.records = {};

  ['PU', 'U1', 'U2', 'U3'].forEach(r => {
    g.judges[r] = g.assignment_judges?.[r] || g.signup_judges?.[r] || '';
  });
  ['REC_MAIN', 'REC_TRAINEE', 'REC_VIDEO'].forEach(r => {
    g.records[r] = g.assignment_records?.[r] || g.signup_records?.[r] || '';
  });

  return g;
}

function setGameCache(list) {
  __GAME_CACHE = list;
}

function renderLoading(target) {
  target.innerHTML = `<div style="text-align:center; padding:20px; color:#6b7280; font-size:14px;">⏳ 載入中...</div>`;
}

/*********************************************************
 * ✅ 個人數據分析模組
 *********************************************************/
function createFallbackPersonalStats_(targetUid) {
  return {
    user_id: targetUid,
    name: session?.name || '',
    level: session?.level || 'N,N',
    league_level: session?.league_level || 'N',
    attendance: 0,
    completed: 0,
    late: 0,
    no_show: 0,
    career_completed: 0,
    career_late: 0,
    career_no_show: 0,
    score_total: 0,
    final_score: 0,
    quality: 100,
    role_count: {},
    training_hours_year: 0,
    training_hours_total: 0,
    course_count_year: 0,
    course_count_total: 0,
    latest_course: '-'
  };
}

function findPersonalRecord_(sourceList, targetUid, targetName, debugUser) {
  const cleanUid = String(targetUid || '').trim();
  const cleanName = String(targetName || '').trim();
  const arr = Array.isArray(sourceList) ? sourceList : [];

  return (
    arr.find(x => cleanUid && (String(x.user_id ?? x.id ?? '').trim() === cleanUid)) ||
    arr.find(x => cleanName && String(x.name || '').trim() === cleanName) ||
    debugUser ||
    null
  );
}

function loadHomeUserAnalysis() {
  const targetYear = new Date().getFullYear();
  const targetUid = String(session?.user_id || '').trim();
  const targetName = String(session?.name || '').trim();

  callApi({
    action: 'getYearlyExperience',
    year: targetYear,
    user_id: targetUid
  }, res => {
    const raw = res?.data ?? res;
    const all = Array.isArray(raw)
      ? raw
      : (Array.isArray(raw?.all)
          ? raw.all
          : [...(raw?.judge || []), ...(raw?.record || [])]);

    let me = findPersonalRecord_(all, targetUid, targetName, res?.debugUser);

    if (!me) {
      me = createFallbackPersonalStats_(targetUid);
    }

    const photoFromStats = extractPhotoFromAny_(me) || extractPhotoFromAny_(res?.debugUser) || extractPhotoFromAny_(session);
    if (photoFromStats) {
      persistSessionPhotoAndProfile_({ photo_url: photoFromStats });
    }

    window._yearData = all.length ? all : [me];
    renderHomeUserAnalysis(me);
  });
}

function renderHomeUserAnalysis(p) {
  const completed = Number(p.completed ?? p.completed_games ?? 0);
  const late = Number(p.late ?? 0);
  const no_show = Number(p.no_show ?? 0);

  let total = Number(p.attendance ?? p.total_games ?? 0);
  if (total === 0) {
    total = completed + late + no_show;
  }

  const rate = total > 0 ? Math.round((completed / total) * 100) : 0;

  const rateEl = document.getElementById('stat-rate');
  if (rateEl) rateEl.textContent = `${rate}%`;

  const fillRate = document.getElementById('fill-rate');
  if (fillRate) fillRate.style.width = `${rate}%`;

  const analysisEl = document.getElementById('home-user-analysis');
  if (analysisEl) {
    analysisEl.innerHTML = `
      <div style="display:flex; justify-content:flex-end;">
        <button
          class="pill pill-blue"
          onclick="openFullAnalysis('${p.user_id || session.user_id}')">
          查看完整分析 →
        </button>
      </div>
    `;
  }
}

function openFullAnalysis(userId) {
  openUserDetail(userId);
}

function normalizeDutyStatus_(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (['completed', 'done', 'finish', 'finished', 'attended', 'present', '完成', '已完成', '已出席', '出席'].includes(s)) {
    return 'completed';
  }
  if (['late', 'tardy', '遲到'].includes(s)) {
    return 'late';
  }
  if (['no_show', 'noshow', 'absent', '缺席', '未到'].includes(s)) {
    return 'no_show';
  }
  if (['scheduled', 'assigned', 'pending', '已排班', '待執勤'].includes(s)) {
    return 'scheduled';
  }
  return s;
}


/*********************************************************
 * 🎓 個人課程統計模組（同步 course.html 完訓判定，供首頁 KPI 與個人數據分析共用）
 *********************************************************/
function cleanCourseDateStr_(raw) {
  if (!raw) return '';
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  if (str.includes('T')) return str.split('T')[0];
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    if (y > 2020) return `${y}-${m}-${day}`;
  }
  return str.split(' ')[0] || '';
}

function isCourseCompleted_(item) {
  if (!item || item.status === 'cancelled' || item.status === 'waitlist') return false;
  const rawIn = String(item.checkin_time || item.checkinTime || item.check_in || '').trim();
  const rawOut = String(item.checkout_time || item.checkoutTime || item.check_out || '').trim();
  const hasIn = rawIn !== '' && rawIn !== '-' && rawIn !== 'undefined' && rawIn !== 'null';
  const hasOut = rawOut !== '' && rawOut !== '-' && rawOut !== 'undefined' && rawOut !== 'null';
  if (hasIn && hasOut) return true;

  const certVerified = String(
    item.certificate_verified || item.verify_status || item.verification_status || item.completion_status || ''
  ).trim().toLowerCase();
  if (
    certVerified === 'verified' ||
    certVerified === 'completed' ||
    certVerified === 'passed' ||
    certVerified.includes('已完成') ||
    certVerified.includes('已完訓')
  ) {
    return true;
  }

  const statusText = String(item.status || item.attendance_status || '').trim().toLowerCase();
  return statusText === 'completed' || statusText === 'done' || statusText.includes('完訓') || statusText.includes('完成');
}

function renderHomeCourseKpi_(stats) {
  const s = stats || { course_count_year: 0, course_count_total: 0, training_hours_year: 0, training_hours_total: 0 };
  const cYearEl = document.getElementById('stat-course');
  const cYearHrEl = document.getElementById('stat-course-hr');
  const cCarEl = document.getElementById('stat-course-career');
  const cCarHrEl = document.getElementById('stat-course-career-hr');
  if (cYearEl) cYearEl.textContent = s.course_count_year;
  if (cYearHrEl) cYearHrEl.textContent = `${fmt(s.training_hours_year)} hr`;
  if (cCarEl) cCarEl.textContent = s.course_count_total;
  if (cCarHrEl) cCarHrEl.textContent = `${fmt(s.training_hours_total)} hr`;
}

function loadPersonalCourseStats_(callback) {
  const userId = String(session?.user_id || session?.id || '').trim();
  const userName = String(session?.name || '').trim();
  if (!userId && !userName) {
    window._courseStats = {
      course_count_year: 0,
      course_count_total: 0,
      training_hours_year: 0,
      training_hours_total: 0,
      latest_course: '-'
    };
    renderHomeCourseKpi_(window._courseStats);
    if (typeof callback === 'function') callback(window._courseStats);
    return;
  }

  callApi({ action: 'getMyEnrollments', user_id: userId, name: userName }, resReg => {
    const regs = (resReg && resReg.result === 'ok' && Array.isArray(resReg.data)) ? resReg.data : [];
    callApi({ action: 'getCourses' }, resCourses => {
      const courses = resCourses?.courses || resCourses?.data || (Array.isArray(resCourses) ? resCourses : []);
      const currentYearStr = String(new Date().getFullYear());

      let yearCount = 0;
      let totalCount = 0;
      let yearHours = 0;
      let totalHours = 0;
      const completedList = [];

      regs.forEach(item => {
        const cInfo = courses.find(c => String(c.course_id) === String(item.course_id)) || {};
        const merged = Object.assign({}, item, {
          course_name: item.course_name || cInfo.course_name || '未命名課程',
          date: item.date || cInfo.date || '',
          training_hours: Number(item.training_hours || cInfo.training_hours || 0)
        });
        if (!isCourseCompleted_(merged)) return;

        const dStr = cleanCourseDateStr_(merged.date) || cleanCourseDateStr_(merged.created_at);
        totalCount += 1;
        totalHours += merged.training_hours;
        if (dStr && dStr.startsWith(currentYearStr)) {
          yearCount += 1;
          yearHours += merged.training_hours;
        }
        completedList.push({ name: merged.course_name, date: dStr || '' });
      });

      completedList.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      const latest = completedList.length
        ? `${completedList[0].name}${completedList[0].date ? ` (${completedList[0].date})` : ''}`
        : '-';

      window._courseStats = {
        course_count_year: yearCount,
        course_count_total: totalCount,
        training_hours_year: yearHours,
        training_hours_total: totalHours,
        latest_course: latest
      };

      renderHomeCourseKpi_(window._courseStats);
      if (typeof callback === 'function') callback(window._courseStats);
    });
  });
}

function openUserDetail(userId) {
  const cleanUid = String(userId || session?.user_id || '').trim();
  const cleanName = String(session?.name || '').trim();
  const all = window._yearData || [];
  const p = findPersonalRecord_(all, cleanUid, cleanName, null) || createFallbackPersonalStats_(cleanUid);

  const modal = document.getElementById('userModal');
  if (!modal) return;

  modal.style.display = 'flex';

  const currentYear = new Date().getFullYear();
  const currentYearStr = String(currentYear);

  const completed = Number(p.completed ?? p.completed_games ?? 0);
  const late = Number(p.late ?? 0);
  const no_show = Number(p.no_show ?? 0);

  let total = Number(p.attendance ?? p.total_games ?? 0);
  if (total === 0) {
    total = completed + late + no_show;
  }

  const career_completed = Number(p.career_completed ?? completed);
  const career_late = Number(p.career_late ?? late);
  const career_no_show = Number(p.career_no_show ?? no_show);

  const roleMap = {};
  if (p.role_count && typeof p.role_count === 'object') {
    Object.entries(p.role_count).forEach(([k, v]) => {
      const count = Number(v || 0);
      if (count <= 0) return;
      const mapped = mapRole(k);
      roleMap[mapped] = (roleMap[mapped] || 0) + count;
    });
  }

  const cs = window._courseStats || {};
  const courseCountYear = Number(cs.course_count_year ?? p.course_count_year ?? 0);
  const courseCountTotal = Number(cs.course_count_total ?? p.course_count_total ?? 0);
  const hoursYear = Number(
    cs.training_hours_year ?? p.training_hours_year ?? p.course_hours_year ?? p.hours_year ?? 0
  );
  const hoursTotal = Number(
    cs.training_hours_total ?? p.training_hours_total ?? p.course_hours_total ?? p.hours_total ?? 0
  );
  const latestCourse = (cs.latest_course && cs.latest_course !== '-') ? cs.latest_course : (p.latest_course || '-');

  const experienceValue = Number(
    p.score_total ??
    p.experience ??
    (completed * 10 + late * 5)
  );
  const finalScore = Number(p.final_score ?? p.score_total ?? 0);
  const quality = Number(p.quality ?? 100);

  const dbLevel = session.level || p.level || p.user_level || 'N,N';
  const parts = String(dbLevel).split(/[\/／,，]/);
  const judgeLv = parts[0] ? parts[0].trim().toUpperCase() : 'N';
  const recordLv = parts[1] ? parts[1].trim().toUpperCase() : 'N';

  const validCerts = [];
  if (judgeLv && judgeLv !== 'N' && judgeLv !== 'NONE' && judgeLv !== '無') {
    validCerts.push(`${judgeLv}級裁判`);
  }
  if (recordLv && recordLv !== 'N' && recordLv !== 'NONE' && recordLv !== '無') {
    validCerts.push(`${recordLv}級紀錄`);
  }

  let licenseHtml = '';
  if (validCerts.length) {
    licenseHtml = `
      <div style="text-align:right;">
        <span style="
          background:#eff6ff;
          color:#1e40af;
          border:1px solid #bfdbfe;
          font-size:11px;
          font-weight:800;
          padding:5px 10px;
          border-radius:6px;
          display:inline-block;
        ">
          📜 證照資格：${validCerts.join(' ')}
        </span>
      </div>
    `;
  }

  const scoreCardStyle = `
    background:#f8fafc;
    border:1px solid #e2e8f0;
    border-radius:10px;
    padding:10px 8px;
    text-align:center;
  `;

  document.getElementById('userContent').innerHTML = `
    <div style="padding:12px; display:flex; flex-direction:column; gap:14px;">
      <div style="
        display:flex;
        justify-content:space-between;
        align-items:flex-start;
        gap:10px;
        padding-bottom:10px;
        border-bottom:1px solid #e2e8f0;
      ">
        <div>
          <div style="font-size:22px; font-weight:900; color:#0f172a; line-height:1.2;">
            ${p.name || session.name}
          </div>
          <div style="color:#64748b; font-size:13px; margin-top:4px; font-weight:600;">
            聯盟等級：${renderLevel(p.league_level || session.league_level || 'N')}
          </div>
        </div>
        ${licenseHtml}
      </div>

      <div style="
        display:grid;
        grid-template-columns:repeat(3, 1fr);
        gap:8px;
      ">
        <div class="user-kpi" style="${scoreCardStyle}">
          <div style="font-size:12px; color:#64748b; font-weight:700;">經驗值</div>
          <div style="font-size:18px; font-weight:900; color:#1e3a8a; margin-top:3px;">
            ${fmt(experienceValue)}
          </div>
        </div>
        <div class="user-kpi" style="${scoreCardStyle}">
          <div style="font-size:12px; color:#64748b; font-weight:700;">出勤品質</div>
          <div style="font-size:18px; font-weight:900; color:#16a34a; margin-top:3px;">
            ${fmt(quality)}
          </div>
        </div>
        <div class="user-kpi" style="${scoreCardStyle}">
          <div style="font-size:12px; color:#64748b; font-weight:700;">排位分數</div>
          <div style="font-size:18px; font-weight:900; color:#9333ea; margin-top:3px;">
            ${fmt(finalScore)}
          </div>
        </div>
      </div>

      <div style="
        background:#f8fafc;
        border:1px solid #e2e8f0;
        border-radius:10px;
        padding:12px;
        display:flex;
        flex-direction:column;
        gap:12px;
      ">
        <div style="
          display:flex;
          justify-content:space-between;
          align-items:center;
          gap:8px;
        ">
          <div style="font-weight:800; font-size:14px; color:#1e293b;">
            ⚾ 賽事出勤總覽
          </div>
          <div style="
            background:#eff6ff;
            color:#1d4ed8;
            border:1px solid #bfdbfe;
            border-radius:999px;
            padding:3px 10px;
            font-size:12px;
            font-weight:800;
          ">
            參與度：${fmt(total)} 場
          </div>
        </div>

        <div style="
          background:#ffffff;
          border:1px solid #e2e8f0;
          border-radius:8px;
          padding:6px 8px;
        ">
          <table class="table-compact" style="width:100%; margin:0;">
            <tr>
              <th>年度</th>
              <th>完成</th>
              <th>遲到</th>
              <th>缺席</th>
            </tr>
            <tr>
              <td>${currentYearStr}</td>
              <td>${completed}</td>
              <td>${late}</td>
              <td>${no_show}</td>
            </tr>
            <tr style="font-weight:700;">
              <td>生涯</td>
              <td>${career_completed}</td>
              <td>${career_late}</td>
              <td>${career_no_show}</td>
            </tr>
          </table>
        </div>

        <div style="
          display:flex;
          align-items:center;
          gap:18px;
          flex-wrap:wrap;
          justify-content:center;
          background:#ffffff;
          border:1px solid #e2e8f0;
          border-radius:8px;
          padding:12px;
        ">
          <canvas id="roleChart" width="170" height="170"></canvas>
          <div
            id="roleChartLegend"
            style="
              display:flex;
              flex-direction:column;
              gap:6px;
              font-size:12px;
              flex:1;
              min-width:140px;
            "
          ></div>
        </div>
      </div>

      <div style="
        background:#f8fafc;
        border:1px solid #e2e8f0;
        border-radius:10px;
        padding:12px;
        display:flex;
        flex-direction:column;
        gap:10px;
      ">
        <div style="font-weight:800; font-size:14px; color:#1e293b;">
          📚 課程培訓統計
        </div>
        <div style="
          display:grid;
          grid-template-columns:1fr 1fr;
          gap:10px;
        ">
          ${cardMini('年度課程', `${courseCountYear} 門`, `時數：${fmt(hoursYear)} 小時`)}
          ${cardMini('生涯課程', `${courseCountTotal} 門`, `時數：${fmt(hoursTotal)} 小時`)}
        </div>
        <div style="
          padding:10px 12px;
          border-radius:8px;
          border:1px solid #e2e8f0;
          background:#ffffff;
        ">
          <div style="color:#64748b; font-size:12px; font-weight:600;">最近完成課程</div>
          <div style="margin-top:3px; font-weight:800; color:#0f172a; font-size:13.5px;">
            ${latestCourse}
          </div>
        </div>
      </div>
    </div>
  `;

  if (typeof drawRoleChart === 'function') {
    drawRoleChart(roleMap);
  }
}

function cardMini(label, value, subText = '') {
  return `
    <div class="card-mini" style="
      background:#ffffff;
      border:1px solid #e2e8f0;
      border-radius:8px;
      padding:10px 12px;
      text-align:center;
    ">
      <div class="mini-title" style="font-size:12px; color:#64748b; font-weight:700;">${label}</div>
      <div class="mini-value" style="font-size:17px; font-weight:900; color:#0f172a; margin-top:3px;">${value}</div>
      ${subText ? `<div style="margin-top:4px; font-size:12px; font-weight:700; color:#2563eb;">${subText}</div>` : ''}
    </div>
  `;
}

function renderLevel(lv) {
  const map = {
    S: { c: '#9333ea', t: 'S' },
    A: { c: '#2563eb', t: 'A' },
    B: { c: '#16a34a', t: 'B' },
    C: { c: '#d97706', t: 'C' },
    N: { c: '#6b7280', t: 'N' }
  };
  const m = map[lv] || map.N;
  return `<span style="color:${m.c};font-weight:700">${m.t}</span>`;
}

function closeUserModal() {
  const modal = document.getElementById('userModal');
  if (modal) modal.style.display = 'none';
}

function mapRole(role) {
  const m = {
    PU: '主審',
    U1: '一壘審',
    U2: '二壘審',
    U3: '三壘審',
    REC_MAIN: '紀錄員',
    REC_VIDEO: '影像紀錄員',
    REC_TRAINEE: '實習紀錄員'
  };
  return m[role] || role;
}

function drawRoleChart(data) {
  const canvas = document.getElementById('roleChart');
  const legend = document.getElementById('roleChartLegend');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  const labels = Object.keys(data || {});
  const values = Object.values(data || {});
  const total = values.reduce((a, b) => a + b, 0);

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (!total) {
    ctx.fillStyle = '#64748b';
    ctx.font = '14px sans-serif';
    ctx.fillText('目前尚無執勤紀錄', 30, 95);

    if (legend) {
      legend.innerHTML = '<div>尚無執勤資料</div>';
    }
    return;
  }

  const colors = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#dc2626', '#0891b2'];

  let start = 0;
  values.forEach((v, i) => {
    const slice = (v / total) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(90, 90);
    ctx.arc(90, 90, 70, start, start + slice);
    ctx.closePath();
    ctx.fillStyle = colors[i % colors.length];
    ctx.fill();
    start += slice;
  });

  ctx.beginPath();
  ctx.arc(90, 90, 38, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(total + '場', 90, 95);

  if (legend) {
    legend.innerHTML = labels.map((label, i) => `
      <div style="display:flex; justify-content:space-between; gap:10px;">
        <span>${label}</span>
        <span>${values[i]}</span>
      </div>
    `).join('');
  }
}

function fmt(n) {
  const num = Number(n ?? 0);
  return Number.isInteger(num) ? num : num.toFixed(2);
}

function hideOverlay(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
}

function isMySlot(slot, session) {
  if (!slot || !session) return false;
  if (typeof slot === 'object') {
    if (slot.user_id) return String(slot.user_id).trim() === String(session.user_id || '').trim();
    if (slot.name) return slot.name === session.name;
  }
  if (typeof slot === 'string') {
    return slot === session.name;
  }
  return false;
}

function safeName(slot) {
  if (!slot) return '';
  if (typeof slot === 'string') return slot;
  return slot.name || '';
}

function getJudgeRoles(g) {
  const count = Number(g.umpire_count) || Number(g.need_count) || 0;
  if (count === 0) return [];
  if (count === 1) return ['PU'];
  if (count === 2) return ['PU', 'U1'];
  if (count === 3) return ['PU', 'U1', 'U3'];
  return ['PU', 'U1', 'U2', 'U3'];
}

function roleMap(r) {
  return { PU: '主審', U1: '一壘', U2: '二壘', U3: '三壘' }[r] || r;
}

/*********************************************************
 * ✅ 系統公告模組
 *********************************************************/
function checkAdminPermission() {
  if (!session || !session.role) return false;
  const roles = session.role.split(',').map(r => r.trim());
  return roles.includes('admin');
}

function loadHomeAnnouncements() {
  const container = document.getElementById('home-notice-list');
  const adminBtn = document.getElementById('open-cms-btn');

  if (adminBtn) {
    adminBtn.style.display = checkAdminPermission() ? 'inline-block' : 'none';
  }

  if (!container) return;
  container.innerHTML = `<div style="color: #64748b; font-size: 13px; padding: 8px;">⏳ 公告資料載入中...</div>`;

  try {
    callApi({ action: 'getAnnouncements' }, res => {
      if (!res) {
        container.innerHTML = `<div style="color: #dc2626; font-size: 13px; padding: 8px;">⚠️ 錯誤：後端回傳空白 (null)</div>`;
        return;
      }
      if (res.result !== 'ok') {
        container.innerHTML = `<div style="color: #dc2626; font-size: 13px; padding: 8px;">⚠️ 後端回傳錯誤：${res.message || '未知錯誤'}</div>`;
        return;
      }

      const list = res.announcements || [];
      if (list.length === 0) {
        container.innerHTML = `<div style="color: #64748b; font-size: 13px; padding: 8px;">目前尚無最新公告。</div>`;
        return;
      }

      container.innerHTML = list.map(item => {
        const pinBadge = Number(item.priority) === 99
          ? `<span style="background:#fee2e2; color:#dc2626; font-size:11px; font-weight:800; padding:2px 7px; border-radius:4px;">置頂</span>`
          : '';
        const titleText = item.title ? item.title : '';

        const headerRow = (pinBadge || titleText) ? `
          <div style="display: flex; align-items: center; gap: 6px; margin-bottom: 5px;">
            ${pinBadge}
            ${titleText ? `<span style="font-weight: 900; color: #1e3a8a; font-size: 13.5px;">📢 ${titleText}</span>` : ''}
          </div>
        ` : '';

        return `
          <div class="notice-item">
            ${headerRow}
            <div style="color: #334155; font-size: 13px; line-height: 1.6; word-break: break-word;">
              ${item.content_html}
            </div>
          </div>
        `;
      }).join('');
    });
  } catch (err) {
    container.innerHTML = `<div style="color: #dc2626; font-size: 13px; padding: 8px;">⚠️ 程式例外：${err.message}</div>`;
  }
}

function openAnnouncementAdmin() {
  if (!checkAdminPermission()) {
    alert('權限不足：只有系統管理員（admin）才能管理系統公告！');
    return;
  }

  const overlay = document.getElementById('cms-announcement-overlay');
  if (overlay) overlay.style.display = 'flex';
  resetCmsForm();
  loadAdminAnnouncementList();
}

function loadAdminAnnouncementList() {
  if (!checkAdminPermission()) return;

  const listEl = document.getElementById('cms-admin-list');
  if (!listEl) return;
  listEl.innerHTML = `<div style="color:#64748b; font-size:13px; text-align:center; padding:12px;">⏳ 讀取公告資料中...</div>`;

  callApi({ action: 'getAllAnnouncementsAdmin' }, res => {
    const list = res?.announcements || [];
    window._adminAnnouncements = list;

    if (!res || res.result !== 'ok' || list.length === 0) {
      listEl.innerHTML = `<div style="color:#64748b; font-size:13px; text-align:center; padding:12px;">目前沒有任何公告資料</div>`;
      return;
    }

    listEl.innerHTML = list.map(item => {
      const isActive = item.status === 'Y' || item.status === 'ACTIVE';
      const statusBadge = isActive
        ? `<span style="background:#dcfce7; color:#166534; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:800;">顯示中 (Y)</span>`
        : `<span style="background:#f1f5f9; color:#64748b; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:800;">已隱藏 (N)</span>`;

      const dateRange = (item.start_date || item.end_date)
        ? `📅 期間：${item.start_date || '即刻起'} ~ ${item.end_date || '永久'}`
        : `📅 期間：永久顯示`;

      return `
        <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:8px; padding:10px 12px; display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
          <div style="flex:1; min-width:0;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:4px;">
              <span style="background:#1e3a8a; color:#fff; font-size:11px; font-weight:800; padding:1px 6px; border-radius:4px;">ID #${item.announcement_id}</span>
              <span style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-size:11px; font-weight:800; padding:1px 6px; border-radius:4px;">優先權: ${item.priority}</span>
              ${statusBadge}
              <span style="font-size:11px; color:#64748b;">${dateRange}</span>
            </div>
            <div style="font-size:13px; color:#0f172a; line-height:1.4; word-break:break-word;">
              ${item.title ? `<strong>[${item.title}]</strong> ` : ''}${item.content_html}
            </div>
          </div>
          <div style="display:flex; flex-direction:column; gap:4px; flex-shrink:0;">
            <button onclick="editAnnouncementItem(${item.announcement_id})" style="padding:4px 10px; font-size:12px; font-weight:700; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; border-radius:5px; cursor:pointer;">✏️ 編輯</button>
            <button onclick="removeAnnouncementItem(${item.announcement_id})" style="padding:4px 10px; font-size:12px; font-weight:700; background:#fef2f2; color:#dc2626; border:1px solid #fecaca; border-radius:5px; cursor:pointer;">🗑️ 刪除</button>
          </div>
        </div>
      `;
    }).join('');
  });
}

function editAnnouncementItem(id) {
  if (!checkAdminPermission()) return;
  const item = (window._adminAnnouncements || []).find(x => Number(x.announcement_id) === Number(id));
  if (!item) return;

  document.getElementById('cms-form-title').textContent = `✏️ 編輯公告 (ID #${item.announcement_id})`;
  document.getElementById('cms-id').value = item.announcement_id;
  document.getElementById('cms-title').value = item.title || '';
  document.getElementById('cms-priority').value = item.priority ?? 1;
  document.getElementById('cms-status').value = (item.status === 'Y' || item.status === 'ACTIVE') ? 'Y' : 'N';
  document.getElementById('cms-start').value = item.start_date || '';
  document.getElementById('cms-end').value = item.end_date || '';
  document.getElementById('cms-content').value = item.content_html || '';
}

function resetCmsForm() {
  document.getElementById('cms-form-title').textContent = '➕ 新增公告';
  document.getElementById('cms-id').value = '';
  document.getElementById('cms-title').value = '';
  document.getElementById('cms-priority').value = '1';
  document.getElementById('cms-status').value = 'Y';
  document.getElementById('cms-start').value = '';
  document.getElementById('cms-end').value = '';
  document.getElementById('cms-content').value = '';
}

function submitAnnouncementForm() {
  if (!checkAdminPermission()) {
    alert('權限不足！');
    return;
  }

  const content = document.getElementById('cms-content').value.trim();
  if (!content) {
    alert('請輸入公告內文！');
    return;
  }

  const btn = document.getElementById('cms-submit-btn');
  btn.disabled = true;
  btn.textContent = '儲存中...';

  const payload = {
    action: 'saveAnnouncement',
    announcement_id: document.getElementById('cms-id').value,
    title: document.getElementById('cms-title').value.trim(),
    priority: document.getElementById('cms-priority').value || 1,
    status: document.getElementById('cms-status').value,
    start_date: document.getElementById('cms-start').value,
    end_date: document.getElementById('cms-end').value,
    content_html: content
  };

  callApi(payload, res => {
    btn.disabled = false;
    btn.textContent = '💾 儲存公告';

    if (!res || res.result !== 'ok') {
      alert('儲存失敗：' + (res?.message || '未知錯誤'));
      return;
    }

    resetCmsForm();
    loadAdminAnnouncementList();
    loadHomeAnnouncements();
  });
}

function removeAnnouncementItem(id) {
  if (!checkAdminPermission()) return;
  if (!confirm(`確定要刪除公告 ID #${id} 嗎？刪除後無法復原。`)) return;

  callApi({ action: 'deleteAnnouncement', announcement_id: id }, res => {
    if (!res || res.result !== 'ok') {
      alert('刪除失敗：' + (res?.message || '未知錯誤'));
      return;
    }
    loadAdminAnnouncementList();
    loadHomeAnnouncements();
  });
}

function formatText(tag) {
  const textarea = document.getElementById('cms-content');
  if (!textarea) return;

  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const text = textarea.value;
  const selectedText = text.substring(start, end);

  let replacement = '';
  if (tag === 'strong') {
    replacement = `<strong>${selectedText || '粗體文字'}</strong>`;
  } else if (tag === 'em') {
    replacement = `<em>${selectedText || '斜體文字'}</em>`;
  } else if (tag === 'u') {
    replacement = `<u>${selectedText || '底線文字'}</u>`;
  } else if (tag === 'a') {
    const url = prompt('請輸入連結網址 (URL):', 'https://');
    if (!url) return;
    replacement = `<a href="${url}" target="_blank">${selectedText || '連結文字'}</a>`;
  } else if (tag === 'br') {
    replacement = '<br>';
  }

  textarea.value = text.substring(0, start) + replacement + text.substring(end);
  textarea.focus();

  const newCursorPos = start + replacement.length;
  textarea.setSelectionRange(newCursorPos, newCursorPos);
}
