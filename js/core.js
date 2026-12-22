/************************************************
 ✅ 本週聯盟班表顯示設定
************************************************/

const WEEKLY_SCHEDULE_CONFIG = {

  mode:'LIMIT',

  tournaments:[
    '2026-BBT聯盟',
    '2026-BBT聯盟-育成組'
  ]

};

/*********************************************************
 ✅ 賽事選項顯示設定
*********************************************************/
/*
  MODE:
  ALL => 全部賽事開放
  LIMIT => 僅指定賽事開放
*/

// ===== 裁判 =====
const JUDGE_TOURNAMENT_CONFIG = {
  mode:'LIMIT',
  tournaments:[
    '2026-BBT聯盟',
    '2026-BBT聯盟-育成組'
  ]
};

// ===== 紀錄 =====
const RECORD_TOURNAMENT_CONFIG = {
  mode:'LIMIT',
  tournaments:[
    '2026-BBT聯盟'
  ]
};

/*********************************************************
 ✅ 報名開放設定
*********************************************************/

// ===== 裁判 =====
const JUDGE_SIGNUP_CONFIG = {
  mode: 'LIMIT',

  tournaments: [
    //'新北市議長盃',
    '2026-BBT聯盟',
    '2026-BBT聯盟-育成組'
  ]
};

// ===== 紀錄 =====
const RECORD_SIGNUP_CONFIG = {
  mode: 'LIMIT',

  tournaments: [
    //'新北市議長盃',
    '2026-BBT聯盟'
  ]
};


function getTournamentConfig(){

  const isRecordPage =
    document.body.classList.contains('page-record');

  return isRecordPage
    ? RECORD_TOURNAMENT_CONFIG
    : JUDGE_TOURNAMENT_CONFIG;
}


/*********************************************************
 ✅ tournament_type 中文對照（自 core_T_2.js 補入）
*********************************************************/
const TOURNAMENT_TYPE_MAP = {
  warmup: '熱身賽',
  friendly: '友誼賽',
  regular: '例行賽',
  knockout: '淘汰賽',
  quarterfinal: '八強賽',
  semifinal: '四強賽',
  final: '冠軍賽',
  grand_final: '總冠軍賽',
  third_place: '季軍賽',
  exhibition: '表演賽'
};

function formatTournamentTypeLabel(raw){
  if (!raw) return '';
  const s = String(raw).trim();
  const key = s.toLowerCase();
  if (TOURNAMENT_TYPE_MAP[key]) return TOURNAMENT_TYPE_MAP[key];
  return s;
}


/*********************************************************
 ✅ category 顏色系統（5色制）
*********************************************************/

// ✅ 固定三組
const CATEGORY_COLOR_MAP = {
  '大聯盟': 'card-mlb',
  '小聯盟': 'card-minor',
  '週六育成': 'card-training'
};

// ✅ 備用兩組
const CATEGORY_FALLBACK = [
  'card-extra-1',
  'card-extra-2'
];
 
// ✅ 動態分配
function getCategoryClass(category){

  if (!category) return '';

  // ✅ 固定命中（改這裡）
  for (let key in CATEGORY_COLOR_MAP){
    if (category.indexOf(key) === 0){
      return CATEGORY_COLOR_MAP[key];
    }
  }

  // ✅ fallback pool
  if (!window.__catPool){
    window.__catPool = {};
  }

  if (!window.__catPool[category]){

    const keys = Object.keys(window.__catPool);
    const idx = keys.length;

    window.__catPool[category] =
      CATEGORY_FALLBACK[idx % CATEGORY_FALLBACK.length];
  }

  return window.__catPool[category];
}

/*********************************************************
 ✅ 共用資訊
*********************************************************/
function buildCardMeta(g){

  const judgeRoles = getJudgeRoles(g);

  const assigned =
    judgeRoles.filter(r => g.judges?.[r]).length;

  const required =
    judgeRoles.length;

  const missing =
    judgeRoles.filter(r => !g.judges?.[r]);

  return {
    assigned,
    required,
    missingCount: missing.length,
    missingRoles: missing
  };

}

/*********************************************************
 ✅ 狀態引擎
*********************************************************/
function buildCardStatus(g){

  const session =
    getSession
      ? getSession()
      : JSON.parse(
          localStorage.getItem('session_user')||'{}'
        );

  const conflictInfo =
    checkConflictFront(
      g,
      __GAME_CACHE,
      session
    );

  const otherGame =
    getOtherGameSameDay(g);

  if (otherGame){
    return {
      type:'warning',
      icon:'⚠️',
      text:'本日已有其他勤務'
    };
  }

  if (conflictInfo?.conflict){
    return {
      type:'danger',
      icon:'⛔',
      text:'時間衝突'
    };
  }

  if (g.status === 1){
    return {
      type:'warning',
      icon:'📆',
      text:'延賽'
    };
  }

  if (g.status === 2){
    return {
      type:'danger',
      icon:'🛑',
      text:'停賽'
    };
  }

  if (g.status === 4){
    return {
      type:'lock',
      icon:'🔒',
      text:'已完賽'
    };
  }

  return {
    type:'success',
    icon:'✅',
    text:'可報名'
  };
}

/*********************************************************
 ✅ 人員清單
*********************************************************/
function buildDutyList(g, type){

  let html = '';

  const session =
    (typeof getSession === 'function')
      ? getSession()
      : JSON.parse(localStorage.getItem('session_user') || '{}');

  const isPast = isPastGame(g.date);
  const s = Number(g.status || 0);

  // =========================
  // 紀錄組
  // =========================
  if (type === 'record'){

    const roles = [
      ['REC_MAIN','紀錄'],
      ['REC_TRAINEE','見習'],
      ['REC_VIDEO','影像']
    ];

    roles.forEach(([role,label]) => {

      const slot = g.records?.[role];
      const name = safeName(slot);

      // 已有人
      if (name){

        const isMe = isMySlot(slot, session);

        html += `
          <span class="duty-badge ${isMe ? 'me' : ''}">
            ${label}：${name}

            ${
              isMe && !isPast && ![1,2,4].includes(s)
                ? `
                  <span class="duty-cancel"
                        onclick="event.stopPropagation();handleSlotClick('${g.game_id}','${role}')">
                    ✕
                  </span>
                `
                : ''
            }

          </span>
        `;

        return;
      }

      // 已有其它職務
      if (g.my_position){

        html += `
          <span class="duty-badge waiting">
            ${label}：待位
          </span>
        `;

        return;
      }

      // 可報名
      html += `
        <span class="duty-badge signup"
              onclick="handleSlotClick('${g.game_id}','${role}')">
          ${label}：
          <span class="duty-signup">
            ＋
          </span>
        </span>
      `;
    });

    return html;
  }

  // =========================
  // 裁判
  // =========================
  const roles = getJudgeRoles(g);

  roles.forEach(role => {

    const slot = g.judges?.[role];
    const name = safeName(slot);

    // 已有人
    if (name){

      const isMe = isMySlot(slot, session);

      html += `
        <span class="duty-badge ${isMe ? 'me' : ''}">
          ${roleMap(role)}：${name}

          ${
            isMe && !isPast && ![1,2,4].includes(s)
              ? `
                <span class="duty-cancel"
                      onclick="event.stopPropagation();handleSlotClick('${g.game_id}','${role}')">
                  ✕
                </span>
              `
              : ''
          }

        </span>
      `;

      return;
    }

    // 已有其它職務
    if (g.my_position){

      html += `
        <span class="duty-badge waiting">
          ${roleMap(role)}：待位
        </span>
      `;

      return;
    }

    // 可報名
    html += `
      <span class="duty-badge signup"
            onclick="handleSlotClick('${g.game_id}','${role}')">
        ${roleMap(role)}
      </span>
    `;
  });

  return html;
}

/*********************************************************
 ✅ 班表主卡片（唯一UI）
*********************************************************/
function renderGameCard(g, opt={}){

  const s = Number(g.status || 0);
  
  // ✅ 暫存 → 不顯示
  if (s === 3){
    return '';
  }

  // ✅ ✅ ✅ 已完賽
 
  const session =
    opt.session
    || (typeof getSession === 'function'
        ? getSession()
        : JSON.parse(localStorage.getItem('session_user')||'{}'));
 
  const isViewMode = opt.mode === 'view';

  // ✅ ✅ ✅ 自動判斷頁面（核心封裝）
  let type = opt.type;

  if (!type){
    if (document.body.classList.contains('page-record')){
      type = 'record';
    } else {
      type = 'judge';
    }
  }


  const isRecordPage = (type === 'record');

  const tournament =
   String(g.tournament || '').trim();
 
  const allowJudgeSignup =
    JUDGE_SIGNUP_CONFIG.mode === 'ALL'
      ? true
      : JUDGE_SIGNUP_CONFIG.tournaments.includes(
          tournament
        );
  
  const allowRecordSignup =
    RECORD_SIGNUP_CONFIG.mode === 'ALL'
      ? true
      : RECORD_SIGNUP_CONFIG.tournaments.includes(
          tournament
        );

  const isPast = isPastGame(g.date);
  const judgeRoles = getJudgeRoles(g);


  const recordRoles = [
    ['REC_MAIN','紀錄'],
    ['REC_TRAINEE','見習'],
    ['REC_VIDEO','影像']
  ];

  const conflictInfo = checkConflictFront(g, __GAME_CACHE, session);
  const conflict = conflictInfo.conflict;
  const myRole = g.my_position;
  const teamConflict = isMyTeamConflict(g, session);  // 母隊衝突判斷定義
 
  function getReason(targetRole, isRecordSlot){

    // ✅ ✅ ✅ 改用新的衝突判斷（含 buffer + 場地）
    if (conflict){
  
      if (conflictInfo){
        return conflictInfo.isSameField
          ? '⏱️'
          : '🚗';
      }
  
      return '時間衝突';
    }
  
    if (!myRole) return '';
  
    const myIsRecord = myRole.startsWith('REC');
  
    // ✅ ✅ ✅ 裁判 VS 裁判（維持）
    if (!myIsRecord && !isRecordSlot){
      if (myRole !== targetRole){
        return '待位';
      }
    }
  
    // ✅ ✅ ✅ 紀錄 VS 紀錄（放開）
    if (myIsRecord && isRecordSlot){
      return '';
    }
  
    // ✅ ✅ ✅ 裁判 vs 紀錄（互斥）
    if (myIsRecord && !isRecordSlot){
      return '紀錄';
    }
  
    if (!myIsRecord && isRecordSlot){
      return '裁判';
    }
  
    return '';
  }

    const catClass = getCategoryClass(g.category);
    const meta = buildCardMeta(g);
    const dutyList = buildDutyList(g,type);
    const tourTypeLabel = formatTournamentTypeLabel(g.tournament_type || g.tournamentType || '');
    const isSpecialTourType = /(冠軍|季軍|四強|八強|淘汰|表演|熱身|友誼)/.test(tourTypeLabel);

    /* =====================================================
      統一賽程資訊，取代裁判／紀錄頁的 render 內程式
      手機版：tournament_type 放在組別與場地中間
    ===================================================== */
    
    const headerHtml = `
      <div class="game-header">
      
        <div class="game-header-top">
      
          <div class="game-tags">
      
            <span class="tag-category">
              ${g.category || ''}
            </span>

            ${
              tourTypeLabel
                ? `<span class="tag-tournament-type ${isSpecialTourType ? 'is-special' : ''}">${tourTypeLabel}</span>`
                : ''
            }
      
            <span class="tag-location">
              📍 ${g.field || ''} ｜ ${g.game_code}
            </span>
      
          </div>

      
        </div>
      
      </div>

    `;
 
    let statusBanner = '';
    
    if (s === 1){
      statusBanner = '<div class="row-warning">延賽</div>';
    }
    if (s === 2){
      statusBanner = '<div class="row-warning">停賽</div>';
    }
    if (s === 4){
      statusBanner = '<div class="status-badge completed">已完賽</div>';
    }
 
  return `

      <div class="game-card 
        ${catClass}
        ${isPast?'expired-card':''} 
        ${s === 1 ? 'postponed' : ''} 
        ${s === 2 ? 'stopped' : ''}
        ${s === 4 || teamConflict ? 'locked' : ''} 
      "
       id="game-${g.game_id}"
       data-type="${type}">

    ${teamConflict ? `<div class="row-warning">⚠️ 不可報名自己母隊的比賽</div>` : ''}

  ${headerHtml}
  
  <div class="card-match">
    
      <div class="match-team away">
        ${g.away_team}
      </div>
    
      <div class="match-center">
        
        <div class="match-time">
          ${getTime(g)}
        </div>
    
      </div>
    
      <div class="match-team home">
        ${g.home_team}
      </div>
    
    </div>

    <!-- 警告同場訊息 renderGameCard WARNING -->
    ${(() => {
    
      const otherGame =
        getOtherGameSameDay(g);
    
      if (otherGame){
    
        return `
          <div class="row-warning">
            ⚠️ 本日已有其他勤務
            <div class="sub">
              ${otherGame.game.game_code}
              ${getTime(otherGame.game)}
              ｜${otherGame.game.field}
              ｜${roleTextMap(otherGame.role)}
            </div>
          </div>
        `;
      }
    
      if (conflict && !isPast){
    
        const ref = conflictInfo.ref;
    
        return `
          <div class="row-warning">
            ⚠️ 時間衝突（本日已有其他場次）
            <div class="sub">
              ${ref.game_code}
              ${getTime(ref)}
              ｜${ref.field}
              ${conflictInfo.isSameField
                ? '（同場地 +10mins）'
                : '（跨場地 +60mins）'}
            </div>
          </div>
        `;
      }
    
      return '';
    
    })()}
    
    ${statusBanner}

    <div class="card-duty-section">
    
      <div class="card-duty-list">
        ${dutyList}
      </div>
    
    </div>
    
    ${(() => {
    
      const remain =
        isRecordPage
          ? recordRoles.filter(([role]) => !safeName(g.records?.[role])).length
          : judgeRoles.filter(role => !safeName(g.judges?.[role])).length;
    
      return `
        <div class="slot-status">
          ${
            conflict
            ? '⚠️ 您已安排其它場次'
            : teamConflict
              ? '⚠️ 不可報名自己母隊'
              : g.my_position
                ? '✅ 已報名'
                : remain === 0
                  ? '✅ 已額滿'
                  : `🟢 還缺 ${remain} 人`
          }
        </div>
      `;
    
    })()}
    
  </div>
  `;
}

/* =========================
 ✅ 不同場提醒
========================= */
function getSameDayOtherFieldGames(g){

  const s = getSession ? getSession() : JSON.parse(localStorage.getItem('session_user')||'{}');
  if (!g || !g.date || !s?.user_id) return [];

  return __GAME_CACHE.filter(x => {

    if (x.game_id === g.game_id) return false;
    if (x.date !== g.date) return false;

    const judgeHit = Object.values(x.judges || {}).some(j =>
      isMySlot(j, s)
    );

    const recordHit = Object.values(x.records || {}).some(r =>
      isMySlot(r, s)
    );

    if (!judgeHit && !recordHit) return false;

    const t1 = new Date(x.date + ' ' + getTime(x)).getTime();
    const t2 = new Date(g.date + ' ' + getTime(g)).getTime();

    const overlap =
      Math.abs(t1 - t2) < ((g.duration || 120) * 60000);

    if (overlap) return false;

    return x.field !== g.field;
  });
}


/* =========================
 ✅ 同時間另一場（提示用）
========================= */
function toMinutes(t){
  if (!t) return 0;
  const [h,m] = t.split(':').map(Number);
  return h * 60 + m;
}

function getOtherGameSameDay(g){

  const s = getSession ? getSession() : JSON.parse(localStorage.getItem('session_user')||'{}');
  if (!g || !g.date || !s?.user_id) return null;

  const t = toMinutes(getTime(g));

  for (let x of __GAME_CACHE){

    if (x.game_id === g.game_id) continue;
    if (x.date !== g.date) continue;

    let role = null;

    // ✅ 裁判
    for (let [r,j] of Object.entries(x.judges || {})){
      if (isMySlot(j, s)){
        role = r;
        break;
      }
    }

    // ✅ 紀錄
    if (!role){
      for (let [r,v] of Object.entries(x.records || {})){
        if (isMySlot(v, s)){
          role = r;
          break;
        }
      }
    }

    if (!role) continue;

    // ✅ ✅ ✅ 用分鐘比（重要）
    const t2 = toMinutes(getTime(x));

    if (Math.abs(t2 - t) > 5) continue; // 允許5分鐘誤差

    return {
      game: x,
      role: role
    };
  }

  return null;
}


/* =========================
 ✅ 班表：裁判 slot（統一版）
========================= */
function renderJudgeSlots(g, isPast, session, opt = {}){
  const isViewMode = Boolean(opt.isViewMode);

  const roles = ['PU','U1','U2','U3'];

  return `
    <div class="mobile-pos-labels">
      <div>主審</div>
      <div>一壘</div>
      <div>二壘</div>
      <div>三壘</div>
    </div>

    <div class="mobile-pos-grid">
      ${roles.map(role=>{

        //const name = g.judges?.[role];
       
        const slot = g.judges?.[role];
        const name = safeName(slot);


        // ✅ 有人
        if (name){
          const slot = g.judges?.[role];
          const isMe = isMySlot(slot, session);

          const s = Number(g.status || 0);
          
          if ([1,2,4].includes(s)){
            return `
              <div class="mobile-pos">
                <span>${s === 1 ? '延賽' : s === 2 ? '停賽' : '已完賽'}</span>
              </div>
            `;
          }
          
          return `
            <div class="mobile-pos">
              <span class="${isMe?'mobile-judge-me':''}">
                ${name}
              </span>

             ${
               isMe && !isPast && !isViewMode
               ? `<div class="mobile-cancel"
                    onclick="event.stopPropagation(); handleSlotClick('${g.game_id}','${role}')">
                    取消</div>`
               : ''
             }

            </div>
          `;

        }

        // ✅ ✅ ✅ 過期：完全不能操作
        if (isPast){
          return `<div class="mobile-pos">—</div>`;
        }

        // ✅ ✅ ✅ 已有其它站位
        if (g.my_position && g.my_position !== role){
          return `
            <div class="slot waiting">
              <div class="label">${roleMap(role)}</div>
              <div class="name">待位</div>
            </div>`;
        }

        // ✅ ✅ ✅ 可報名
           const s = Number(g.status || 0);
           
           if ([1,2,4].includes(s)){
             return `
               <div class="mobile-pos">
                 <span>${s === 1 ? '延賽' : s === 2 ? '停賽' : '已完賽'}</span>
               </div>
             `;
           }
           
           return `
             <div class="mobile-pos">
               <div class="mobile-pos-btn"
                 onclick="handleSlotClick('${g.game_id}','${role}')">
                 報名
               </div>
             </div>
           `;
      }).join('')}
    </div>
  `;
}


/* =========================
 ✅ 班表：紀錄 slot（統一版）
========================= */
function renderRecordSlots(g, isPast, session, opt = {}){
  const isViewMode = Boolean(opt.isViewMode);
  const s = Number(g.status || 0);
  if (s === 3) return '';

  const teamConflict = isMyTeamConflict(g, session);
 
  const roles = [
    ['REC_MAIN','紀錄'],
    ['REC_TRAINEE','見習'],
    ['REC_VIDEO','影像']
  ];
 
  const conflictInfo =
    checkConflictFront(
      g,
      __GAME_CACHE,
      session
    );

  const conflict =
    conflictInfo.conflict;

  return `
    <div class="record-roles">
      ${roles.map(([role,label]) => {

        const slot = g.records?.[role];

        // ✅ 有人
        if (slot){
          
          const isMe = isMySlot(slot, session);

          return `
            <div class="record-role ${isMe?'me':'other'}">
              ${label}<br>${slot.name}
              ${
               isMe && !isPast && !isViewMode && ![1,2,4].includes(s)
                ? `<div class="cancel-btn"
                     onclick="event.stopPropagation(); handleSlotClick('${g.game_id}','${role}')">
                     取消
                   </div>`
                : ''
              }
            </div>
          `;
        }

      // ✅ ✅ ✅ 同場已有角色 / 時間衝突 / 母隊衝突
      if (
        teamConflict ||
        (g.my_position && g.my_position !== role) ||
        conflict
      ){
      
        let msg = '待位';
      
        // 母隊
        if (teamConflict){
          msg = '不可報名';
        }
      
        // 同場已有其它職務
        else if (g.my_position && g.my_position !== role){
          msg = roleTextMap(g.my_position);
        }
      
        // 時間衝突
        else if (conflict){
          msg = conflictInfo.isSameField
            ? '⏱️'
            : '🚗';
        }
      
        return `
          <div class="record-role other waiting">
            ${label}<br>
            ${msg}
          </div>
        `;
      }
      
      // ✅ 過期不可操作
      if (!canSignup(g)){
        return `<div class="record-role other">${label}<br>—</div>`;
      }
      
      // ✅ ✅ ✅ 加這段（重點🔥）
      if ([1,2,4].includes(s)){
        return `
          <div class="record-role other">
            ${label}<br>
            ${s === 1 ? '延賽' : s === 2 ? '停賽' : '已完賽'}
          </div>
        `;
      }
      
      // ✅ ✅ ✅ 正常可報名
      if (teamConflict){
        return `
          <div class="record-role other">
            ${label}<br>不可報名
          </div>
        `;
      }
      
      return `
        <div class="record-role action"
          onclick="handleSlotClick('${g.game_id}','${role}')">
          ＋${label}
        </div>
      `;
      
      }).join('')}
    </div>
  `;
}

/* =========================
 ✅ 班表：手機 render（裁判）
========================= */
function renderMobileJudge(list, session){

  const root = document.getElementById('mobileView');
  root.innerHTML = '';

  list.forEach(g => {
    root.innerHTML += renderGameCard(g, {
      type:'judge',
      session
    });
  });
}


/* =========================
 ✅ 班表：手機 render（紀錄）
========================= */
function renderMobileRecord(list, session){

  const root = document.getElementById('mobileView');
  root.innerHTML = '';

  list.forEach(g => {
    root.innerHTML += renderGameCard(g, {
      type:'record',
      session
    });
  });
}



/*********************************************************
 * ✅ ✅ ✅ 班表名字高亮
*********************************************************/
function highlight(name, session){

  if (!name) return '';

  if (session && name === session.name){
    return `
      <span style="
        background:#dbeafe;
        color:#1d4ed8;
        padding:3px 6px;
        border-radius:6px;">
        ${name}
      </span>
    `;
  }

  return `<span style="white-space:nowrap;">${name}</span>`;
}

/*********************************************************
 * ✅ 報名系統完整版本 - slot 點擊判斷（核心）
*********************************************************/
function handleSlotClick(gid, role){
 
  const gidNum = Number(gid);
  const g = __GAME_CACHE.find(x => Number(x.game_id) === gidNum);

  if (!g) return;

  const s = getSession ? getSession() : JSON.parse(localStorage.getItem('session_user')||'{}');
  if (!s || !s.user_id) return;

  const isRecord = role.startsWith('REC');

  // ✅ 取得 slot
  const slot = isRecord
    ? g.records?.[role]
    : g.judges?.[role];

  const isMe = isMySlot(slot, s);

  // ✅ ✅ ✅ 如果是自己 → 取消
  if (isMe){
    if (isRecord){
      cancelRecord(g, role);
    } else {
      cancelJudge(g, role);
    }
    return;
  }

  // ✅ ✅ ✅ 驗證是否可報名
 const err = validateSignup(g, role);
 
  if (err){
    showToast(err,'error');
    return;
  }

  // ✅ ✅ ✅ 報名
  if (isRecord){
    signupRecord(g, role);
  } else {
    signupJudge(g, role);
  }
}




/*********************************************************
 * ✅ 報名系統完整版本 - 報名功能
*********************************************************/

// ✅ 報名（裁判）
function signupJudge(g, role){

  const s = JSON.parse(
    localStorage.getItem('session_user') || '{}'
  );

  const el =
    document.getElementById(`game-${g.game_id}`);

  if (el){
    el.classList.add('loading');
  }

  showToast('📨 報名送出中...');

  callApi({

    action:'judgeSignupByGames',
    user_id:s.user_id,
    games_with_position:`${g.game_id}:${role}`

  }, res => {
   
    if (el){
      el.classList.remove('loading');
    }

    if (!res || res.result === 'timeout'){
    
      showToast(
        '⏳ 系統忙碌中，正在確認報名結果...',
        'error'
      );
    
      setTimeout(() => {
        loadGames();
      }, 3000);
    
      return;
    }
    
    if (res.result === 'busy'){
    
      showToast(
        '⏳ 目前有其他人正在報名此位置',
        'error'
      );
    
      setTimeout(() => {
        loadGames();
      }, 1000);
    
      return;
    }

    if (res.result === 'occupied'){

      showToast(
        res.message,
        'error'
      );

      setTimeout(() => {
        loadGames();
      }, 3000);

      return;
    }

    if (res.result !== 'ok'){

      showToast(
        res.message || '報名失敗',
        'error'
      );

      return;
    }

    g.judges ||= {};

    g.judges[role] = {
      user_id:s.user_id,
      name:s.name
    };

    g.my_position = role;

    updateAffectedCards(g);

    showToast(
      `✅ 已成功報名 ${roleMap(role)}`,
      'success'
    );

    setTimeout(() => {
      loadGames();
    }, 2500);

  });

}

// ✅ 報名（紀錄）
function signupRecord(g, role){

  const s = JSON.parse(
    localStorage.getItem('session_user') || '{}'
  );

  const el =
    document.getElementById(`game-${g.game_id}`);

  if (el){
    el.classList.add('loading');
  }

  showToast('📨 報名送出中...');

  callApi({

    action:'recordSignup',
    game_id:g.game_id,
    user_id:s.user_id,
    record_role:role

  }, res => {

    if (el){
      el.classList.remove('loading');
    }

    if (!res || res.result === 'timeout'){
    
      showToast(
        '⏳ 系統忙碌中，正在確認報名結果...',
        'error'
      );
    
      setTimeout(() => {
        loadGames();
      }, 3000);
    
      return;
    }
    
    if (res.result === 'busy'){
    
      showToast(
        '⏳ 目前有其他人正在報名此位置',
        'error'
      );
    
      setTimeout(() => {
        loadGames();
      }, 1000);
    
      return;
    }

    if (res.result === 'occupied'){

      showToast(
        res.message,
        'error'
      );

      setTimeout(() => {
        loadGames();
      }, 3000);

      return;
    }

    if (res.result !== 'ok'){

      showToast(
        res.message || '報名失敗',
        'error'
      );

      return;
    }

    g.records ||= {};

    g.records[role] = {
      user_id:s.user_id,
      name:s.name
    };

    g.my_position = role;

    updateAffectedCards(g);

    showToast(
      `✅ 已成功報名 ${roleTextMap(role)}`,
      'success'
    );

    setTimeout(() => {
      loadGames();
    }, 2500);

  });

}

// ✅ 取消（裁判）完整最終版
function cancelJudge(g, role){

  const s = JSON.parse(localStorage.getItem('session_user') || '{}');

  const el = document.getElementById(`game-${g.game_id}`);
  if (el) el.classList.add('loading');

  showToast('取消中...');

  callApi({
    action: 'cancelJudgeSignup', 
    user_id: s.user_id,
    game_id: g.game_id,
    role: role
  }, function(res){

    if (el) el.classList.remove('loading');

    if (res && res.result === 'ok'){

      // ✅ 清資料
      if (g.judges) g.judges[role] = null;

      g.my_position = '';
      g.my_signup_id = '';

      updateAffectedCards(g);

      showToast('✅ 已取消','success');

    } else {
      showToast(res?.message || '取消失敗','error');
    }

  });
}




//✅ 取消（紀錄）
function cancelRecord(g, role){

  const s = JSON.parse(localStorage.getItem('session_user') || '{}');

  const el = document.getElementById(`game-${g.game_id}`);
  if (el) el.classList.add('loading');

  showToast('取消中...');

  callApi({
    action:'cancelRecordSignup',
    game_id: g.game_id,
    user_id: s.user_id,
    record_role: role
  }, res => {

    if (el) el.classList.remove('loading');

    if (res.result === 'ok'){

      if (g.records) g.records[role] = null;   // ✅ ✅ ✅ 關鍵

      g.my_position = '';

      //updateGameCard(g);

      //reloadCurrentView();
      updateAffectedCards(g)

      showToast('✅ 已取消','success');

    } else {
      showToast('取消失敗','error');
    }

  });
}


//✅ 共用刷新
function reloadGames(){

  // 👉 直接重叫你現有方法（不用改）
  if (typeof openMySchedule === 'function'){
    openMySchedule();
  }

  if (typeof openWeeklySchedule === 'function'){
    openWeeklySchedule();
  }

  if (typeof loadDashboard === 'function'){
    loadDashboard();
  }
}

// ✅ 👉 重畫畫面
function renderFromCache(){

  const session = getSession();

  const list = document.getElementById('my-schedule-list');
  if (list){
    list.innerHTML = __GAME_CACHE
      .filter(g=>g.my_position)
      .map(g=>renderGameCard(g,{session}))
      .join('');
  }

  const weekly = document.getElementById('weeklyContent');
  if (weekly){
    weekly.innerHTML = __GAME_CACHE
      .map(g=>renderGameCard(g,{session}))
      .join('');
  }
}

/*********************************************************
 * ✅ 設定資料（由 index.js 呼叫）
 *********************************************************/
let __GAME_CACHE = [];

function setGameCache(list){
  __GAME_CACHE = list;
}

/*********************************************************
 * ✅ 報名系統 - 時間衝堂判斷（核心）
 *********************************************************/

function isTimeConflict(targetGame){

  const tStart = new Date(targetGame.date + ' ' + getTime(targetGame)).getTime();
  const tEnd   = tStart + (targetGame.duration || 120)*60000;

  return __GAME_CACHE.some(g=>{
    if (!g.my_position) return false;
    if (g.game_id === targetGame.game_id) return false;

    const gStart = new Date(g.date + ' ' + getTime(g)).getTime();
    const gEnd   = gStart + (g.duration || 120)*60000;

    return (tStart < gEnd && tEnd > gStart);
  });
}

/*********************************************************
 ✅ 母隊衝突判斷
*********************************************************/
function isMyTeamConflict(game, session){

  if (!game || !session) return false;

  const userTeam =
    (game.user_team || session.team || '').trim();

  if (!userTeam) return false;

  const home = (game.home_team || '').trim();
  const away = (game.away_team || '').trim();

  return (userTeam === home || userTeam === away);
}


/*********************************************************
 * ✅ 聯盟級報名規則引擎（唯一核心）
 *********************************************************/
function validateSignup(targetGame, role){
 
  // ✅ ✅ ✅ 母隊限制（最高優先）
  if (isMyTeamConflict(targetGame, getSession())){
    return '❌ 不可報名自己母隊的比賽';
  }
 
  const isRecord = role.startsWith('REC');

  /************* ✅ 同場限制 *************/
  if (targetGame.my_position){

    // ✅ ✅ ✅ 重點：如果是「同一個位置」（取消流程）→放行
    if (targetGame.my_position === role){
      return '';
    }

    // ✅ 已是裁判
    if (!targetGame.my_position.startsWith('REC')){
      return '❌ 同一場裁判只能一個角色，且不能兼紀錄';
    }

    // ✅ 已是紀錄
    if (!isRecord){
      return '❌ 已報名紀錄，不可再擔任裁判';
    }
  }

  /************* ✅ 欄位是否已滿（修正版） *************/
  const occupied =
    (targetGame.judges && targetGame.judges[role]) ||
    (targetGame.records && targetGame.records[role]);

  if (occupied && targetGame.my_position !== role){
    return '❌ 該位置已有人';
  }

  /************* ✅ 跨場時間衝堂 *************/
  const tStart = new Date(targetGame.date + ' ' + getTime(targetGame)).getTime();
  const tEnd   = tStart + (targetGame.duration || 120) * 60000;

  for (let g of __GAME_CACHE){
  
      if (!g.my_position) continue;
      if (g.game_id === targetGame.game_id) continue;
  
      if (g.date !== targetGame.date) continue;
  
      const t1 = toMinutes(getTime(targetGame));
      const t2 = toMinutes(getTime(g));
  
      const diff = Math.abs(t1 - t2);
  
      // 只擋完全重疊或接近的
      if (diff < 5){
          return '❌ 同時間已有其他場次';
      }
  }

  return '';
}

/*********************************************************
 * ✅ Toast 系統（取代 alert）
 *********************************************************/
let __toastTimer = null;

function showToast(msg,type='normal'){

  let el =
    document.getElementById('_toast');

  if(!el){

    el =
      document.createElement('div');

    el.id = '_toast';

    document.body.appendChild(el);
  }

  if(__toastTimer){
    clearTimeout(__toastTimer);
  }

  let bg = '#374151';

  if(type==='error'){
    bg='#dc2626';
  }

  if(type==='success'){
    bg='#16a34a';
  }

  el.innerHTML = msg;

  el.style.cssText = `
    position:fixed;
    top:20px;
    left:50%;
    transform:translateX(-50%);
    background:${bg};
    color:#fff;
    padding:14px 22px;
    border-radius:10px;
    font-size:15px;
    font-weight:700;
    z-index:99999;
    opacity:1;
    transition:.25s;
    max-width:90%;
    box-shadow:0 4px 20px rgba(0,0,0,.25);
  `;

  __toastTimer = setTimeout(()=>{

    el.style.opacity = 0;

  }, type==='error' ? 8000 : 3000);

}


/*********************************************************
 ✅ 時間統一
*********************************************************/
function getTime(g){

  if (!g) return '';

  // ✅ 已是字串（正常）
  if (typeof g.time === 'string'){
    if (g.time.includes(':')) return g.time;
  }

  // ✅ 避免 1899 bug
  if (g.time_range){
    return String(g.time_range).substring(0,5);
  }

  // ✅ fallback
  return '';
}

/*********************************************************
 ✅ 過期判斷
*********************************************************/
function isPastGame(dateStr){
  const today = new Date();
  today.setHours(0,0,0,0);

  const d = new Date((dateStr||'').replace(/\//g,'-'));
  d.setHours(0,0,0,0);

  return d < today;
}

/*********************************************************
 ✅ 日期格式：改成 月／日（星期），例：5/31(日)
*********************************************************/
function formatDateTW(dateStr){

  if (!dateStr) return '';

  const d = new Date(dateStr.replace(/\//g,'-'));
  const m = d.getMonth() + 1;
  const day = d.getDate();

  const w = ['日','一','二','三','四','五','六'][d.getDay()];

  return `${m}/${day}(${w})`;
}

/* =========================
 ✅ 可報名判斷（統一規則）
========================= */
function canSignup(g){
  if (!g) return false;

  // ✅ 過期一律不能報
  if (isPastGame(g.date)) return false;

  return true;
}


/*********************************************************
 ✅ 裁判站位
*********************************************************/
function getJudgeRoles(g){

  const count =
    Number(g.umpire_count)
    || Number(g.need_count)
    || 0;

  if (count === 0) return [];
  if (count === 1) return ['PU'];
  if (count === 2) return ['PU','U1'];
  if (count === 3) return ['PU','U1','U3'];
  return ['PU','U1','U2','U3'];
}

function roleMap(r){
  return {
    PU:'主審',
    U1:'一壘',
    U2:'二壘',
    U3:'三壘'
  }[r] || r;
}


/* =========================
 ✅ 統一 reload（裁判/紀錄共用）
========================= */
// 整頁重整
function reloadCurrentView(){

  const now = new Date();

  // 👉 記得用 window（避免 scope 問題）
  if (window.currentMonth !== null){

    if (typeof loadJudgeGamesByMonth === 'function'){
      loadJudgeGamesByMonth(
        window.currentYear || now.getFullYear(),
        window.currentMonth
      );
    }

    if (typeof loadRecordGamesByMonth === 'function'){
      loadRecordGamesByMonth(
        window.currentYear || now.getFullYear(),
        window.currentMonth
      );
    }

  } else {

    if (typeof loadGames === 'function'){
      loadGames();
    }
  }
}

//局部重整
function updateAffectedCards(targetGame){

  const session = getSession ? getSession() : JSON.parse(localStorage.getItem('session_user')||'{}');
  if (!targetGame) return;

  const t1 = toMinutes(getTime(targetGame));

  __GAME_CACHE.forEach(g => {

    // ✅ 同一天
    if (g.date !== targetGame.date) return;

    const t2 = toMinutes(getTime(g));

    // ✅ 同時間（±5分鐘）
    if (Math.abs(t1 - t2) > 5) return;

    // ✅ 更新這些卡片
    updateGameCard(g);

  });
}

/* =========================
 ✅ UI 安全顯示
========================= */
function safeName(slot){
  if (!slot) return '';
  if (typeof slot === 'string') return slot;
  return slot.name || '';
}

/* =========================
 ✅ 局部更新函式
========================= */
function updateGameCard(g){

  const el = document.getElementById(`game-${g.game_id}`);
  if (!el) return;

  const type = el.dataset.type || 'record';

  // ✅ ✅ ✅ 用統一來源
  const session = getSession ? getSession() : JSON.parse(localStorage.getItem('session_user')||'{}');

  // el.classList.add('loading');

  el.insertAdjacentHTML('afterend',
    renderGameCard(g,{ type, session })
  );
  el.remove();

}


/* =========================
 ✅ 統一 slot 判斷
========================= */
function isMySlot(slot, session){

  if (!slot || !session) return false;

  // ✅ object
  if (typeof slot === 'object'){

    // ✅ user_id 比對（轉字串避免型別問題）
    if (slot.user_id){
      return String(slot.user_id) === String(session.user_id);
    }

    // ✅ 補強：用 name 比（fallback）
    if (slot.name){
      return slot.name === session.name;
    }
  }

  // ✅ string
  if (typeof slot === 'string'){
    return slot === session.name;
  }

  return false;
}

/* =========================
 ✅ 中文名稱
========================= */
function roleTextMap(role){

  const map = {
    PU:'主審',
    U1:'一壘審',
    U2:'二壘審',
    U3:'三壘審',
    REC_MAIN:'紀錄員',
    REC_TRAINEE:'見習紀錄員',
    REC_VIDEO:'影像紀錄員'
  };

  return map[role] || role;
}

/* =========================
 ✅ 同一時間 → 只能在一個場地報名
========================= */
function isSameTimeOtherFieldLocked(g){

  const s = getSession ? getSession() : JSON.parse(localStorage.getItem('session_user')||'{}');
  if (!g || !s?.user_id) return false;

  const t = getTime(g);

  return __GAME_CACHE.some(x => {

    if (x.game_id === g.game_id) return false;
    if (x.date !== g.date) return false;

    // ✅ 同時間
    const t1 = toMinutes(getTime(g));
    const t2 = toMinutes(getTime(x));
    
    if (Math.abs(t1 - t2) > 5) return false;


    // ✅ 不同場地
    if ((x.field||'') === (g.field||'')) return false;

    // ✅ 有報名（裁判 or 紀錄）
    const judgeHit = Object.values(x.judges || {}).some(j =>
      isMySlot(j, s)
    );

    const recordHit = Object.values(x.records || {}).some(r =>
      isMySlot(r, s)
    );

    return judgeHit || recordHit;
  });
}

/* =========================
 ✅ 只顯示本週之後
========================= */
function isBeforeThisWeek(dateStr){

  const now = new Date();
  const day = now.getDay(); // 0(日)-6

  const monday = new Date(now);
  monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
  monday.setHours(0,0,0,0);

  const d = new Date(dateStr.replace(/\//g,'-'));
  d.setHours(0,0,0,0);

  return d < monday; // 在本週以前
}

/* ============================
 ✅ 班表報名共用衝突檢查（裁判/紀錄共用）
 ✅ 同場地 +10 分鐘
 ✅ 跨場地 +60 分鐘
 ✅ 裁判 / 紀錄 共用
============================ */
function checkConflictFront(game, allGames, session){

  if (!game || !allGames || !session){
    return {
      conflict:false
    };
  }

  const t1 = toMinutes(getTime(game));

  for (const g of allGames){

    if (g.game_id === game.game_id) continue;

    if (g.date !== game.date) continue;

    let hasMyDuty = false;

    /* -------------------------
       ✅ 裁判
    ------------------------- */
    Object.values(g.judges || {}).forEach(j => {

      if (isMySlot(j, session)){
        hasMyDuty = true;
      }

    });

    /* -------------------------
       ✅ 紀錄
    ------------------------- */
    Object.values(g.records || {}).forEach(r => {

      if (isMySlot(r, session)){
        hasMyDuty = true;
      }

    });

    if (!hasMyDuty){
      continue;
    }

    const t2 = toMinutes(getTime(g));

    const diff = Math.abs(t1 - t2);

    const sameField =
      String(g.field || '') ===
      String(game.field || '');

    const buffer =
      sameField ? 10 : 60;

    if (diff <= buffer){

      return {

        conflict:true,

        ref:g,

        isSameField:sameField

      };
    }

  }

  return {
    conflict:false
  };

}

/* 裁判及紀錄共用 function */
function buildTournamentSelector(){

  const area =
    document.getElementById('tournamentFilterArea');

  if (!area) return;

  const pageTitle =
    document.body.classList.contains('page-record')
      ? '📝 紀錄員班表'
      : '⚾ 裁判班表';

  const cfg = getTournamentConfig();

  let tournaments = [
    ...new Set(
      allGames
        .map(g =>
          String(g.tournament || '').trim()
        )
        .filter(Boolean)
    )
  ].sort();

  // 顯示賽事控制
  if (
    cfg.mode === 'LIMIT' &&
    cfg.tournaments &&
    cfg.tournaments.length
  ){
    tournaments = tournaments.filter(t =>
      cfg.tournaments.includes(t)
    );
  }

  const savedTournament =
    localStorage.getItem('currentTournament') || '';

  // 無開放賽事
  if (tournaments.length === 0){

    currentTournament = '';

    area.innerHTML = `
      <div class="toolbar-card">
        <div class="toolbar-title">
          ${pageTitle}
        </div>

        <div class="toolbar-empty">
          目前無開放賽事
        </div>
      </div>
    `;

    return;
  }

  // 只有一個賽事
  if (tournaments.length === 1){

    currentTournament = tournaments[0];

    localStorage.setItem(
      'currentTournament',
      currentTournament
    );

    area.innerHTML = `
      <div class="toolbar-card">

        <div class="toolbar-title">
          ${pageTitle}
        </div>

        <div class="toolbar-single-tournament">
          🏆 ${currentTournament}
        </div>

      </div>
    `;

    return;
  }

  // 多賽事
  if (
    savedTournament &&
    tournaments.includes(savedTournament)
  ){
    currentTournament = savedTournament;
  } else {
    currentTournament = '';
  }

  area.innerHTML = `
    <div class="toolbar-card">

      <div class="toolbar-title">
        ${pageTitle}
      </div>

      <select
        id="tournamentFilter"
        class="toolbar-select"
        onchange="
          currentTournament=this.value;

          localStorage.setItem(
            'currentTournament',
            currentTournament
          );

          render();
        "
      >

        <option value="">
          請選擇賽事
        </option>

        ${tournaments.map(t => `
          <option
            value="${t}"
            ${t === currentTournament ? 'selected' : ''}
          >
            ${t}
          </option>
        `).join('')}

      </select>

    </div>
  `;
}


/*********************************************************
 ✅ 共用月份列
*********************************************************/
window.currentMonth = null;
window.isFullYear = true;

function initMonthTabsCommon(options = {}) {

  const {
    containerId = 'month-tabs',
    games = []
  } = options;

  const container =
    document.getElementById(containerId);

  if (!container) return;

  container.innerHTML = '';

  // =========================
  // 全年班表
  // =========================
  const allBtn = document.createElement('div');

  allBtn.className = 'month-tab active';
  allBtn.textContent = '📊 全年';

  allBtn.onclick = () => {

    window.currentMonth = null;
    window.isFullYear = true;

    setActiveTab(allBtn);

    render();
  };

  container.appendChild(allBtn);

  // =========================
  // 有賽程月份
  // =========================
  const months = [

    ...new Set(

      games
        .filter(g => g.date)
        .map(g => {

          const d =
            new Date(
              String(g.date).replace(/\//g,'-')
            );

          return d.getMonth() + 1;

        })

    )

  ].sort((a,b) => a - b);

  months.forEach(month => {

    const btn =
      document.createElement('div');

    btn.className = 'month-tab';

    btn.textContent = `${month}月`;

    btn.onclick = () => {

      window.currentMonth = month;
      window.isFullYear = false;

      setActiveTab(btn);

      render();
    };

    container.appendChild(btn);

  });

}

/*********************************************************
 ✅ 共用載入賽事
*********************************************************/
function loadGamesCommon(options = {}) {

  const {
    action,
    isRecordPage = false
  } = options;

  const s =
    JSON.parse(
      localStorage.getItem('session_user') || '{}'
    );

  showToast('載入賽事資料中...');

  callApi(
    {
      action,
      user_id: s.user_id || ''
    },
    res => {

      if (!res || res.result !== 'ok') {

        showToast(
          res?.message || '無法取得賽事資料'
        );

        return;
      }

      allGames =
        (res.games || []).map(safeMerge);

      games = allGames;

      buildTournamentSelector();

      // -------------------------
      // 建立 my_position
      // -------------------------

      allGames.forEach(g => {

        g.my_position = '';

        // 裁判
        if (g.judges){

          for (const [role, slot] of Object.entries(g.judges)){

            if (isMySlot(slot, s)){

              g.my_position = role;
              break;
            }
          }
        }

        // 紀錄
        if (g.records){

          for (const [role, slot] of Object.entries(g.records)){

            const slotUserId =
              String(slot?.user_id || '').trim();

            if (
              slotUserId &&
              slotUserId === String(s.user_id || '').trim()
            ){

              g.my_position = role;
              break;
            }

            if (isMySlot(slot, s)){

              g.my_position = role;
              break;
            }
          }
        }

      });

      if (typeof setGameCache === 'function'){
        setGameCache(allGames);
      }

      // 月份
      if (typeof initMonthTabsCommon === 'function'){
        initMonthTabsCommon({
          games: allGames
        });
      }

      render();

    }
  );
}
