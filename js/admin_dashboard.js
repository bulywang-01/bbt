/*********************************************************
 * Admin Dashboard
 *
 * 負責：
 * 1. Dashboard 初始化
 * 2. Header 載入
 * 3. Alert 區塊
 * 4. KPI 區塊
 * 5. 缺額賽事清單
 * 6. Sidebar
 * 7. Modal
 * 8. Toast
 * 9. 開啟快速指派
 *********************************************************/
/*********************************************************
 * 共用工具
 *********************************************************/

/* 全域變數定義 */
let quickAssignContext = null;

/* 賽事類型顯示標籤 */
function formatTournamentTypeBadge(type, isDark = false){
  const map = {
    warmup:       { label: '熱身賽', light: 'bg-slate-100 text-slate-600 border-slate-200', dark: 'bg-slate-700/80 text-slate-200' },
    friendly:     { label: '友誼賽', light: 'bg-sky-50 text-sky-700 border-sky-200', dark: 'bg-sky-900/70 text-sky-200' },
    regular:      { label: '例行賽', light: 'bg-blue-50 text-blue-700 border-blue-200', dark: 'bg-blue-900/70 text-blue-200' },
    knockout:     { label: '淘汰賽', light: 'bg-amber-50 text-amber-700 border-amber-200', dark: 'bg-amber-500/20 text-amber-200' },
    quarterfinal: { label: '八強賽', light: 'bg-orange-50 text-orange-700 border-orange-200', dark: 'bg-orange-500/20 text-orange-200' },
    semifinal:    { label: '四強賽', light: 'bg-rose-50 text-rose-700 border-rose-200', dark: 'bg-rose-500/20 text-rose-200' },
    final:        { label: '決賽',   light: 'bg-purple-50 text-purple-700 border-purple-200', dark: 'bg-purple-500/30 text-purple-100' },
    third_place:  { label: '季軍賽', light: 'bg-emerald-50 text-emerald-700 border-emerald-200', dark: 'bg-emerald-500/20 text-emerald-200' },
    exhibition:   { label: '表演賽', light: 'bg-pink-50 text-pink-700 border-pink-200', dark: 'bg-pink-500/20 text-pink-200' }
  };

  const key = String(type || 'regular').toLowerCase().trim();
  const cfg = map[key] || {
    label: type || '例行賽',
    light: 'bg-slate-100 text-slate-600 border-slate-200',
    dark: 'bg-slate-700 text-slate-200'
  };

  if (isDark) {
    return `<span class="tournament-type-badge inline-block mt-1 px-2 py-0.5 rounded text-[11px] font-bold leading-[1.2] whitespace-nowrap ${cfg.dark}">${cfg.label}</span>`;
  }
  return `<span class="tournament-type-badge inline-block px-2 py-0.5 rounded border text-[11px] font-bold leading-[1.2] align-middle whitespace-nowrap ${cfg.light}">${cfg.label}</span>`;
}

/* 班表預覽 / PNG 匯出專用純文字（不加框框，避免 html2canvas 偏移） */
function formatRosterTypeText(type){
  const map = {
    warmup:       '熱身賽',
    friendly:     '友誼賽',
    regular:      '例行賽',
    knockout:     '淘汰賽',
    quarterfinal: '八強賽',
    semifinal:    '四強賽',
    final:        '決賽',
    third_place:  '季軍賽',
    exhibition:   '表演賽'
  };

  const key = String(type || 'regular').toLowerCase().trim();
  return map[key] || type || '例行賽';
}

/* 格式化時間 */
function formatGameTime(time){

  if (!time) return '';

  if (
    typeof time === 'string' &&
    time.includes('T')
  ){

    const d = new Date(time);

    return d.toLocaleTimeString(
      'zh-TW',
      {
        hour:'2-digit',
        minute:'2-digit',
        hour12:false
      }
    );

  }
  return String(time).substring(0,5);
}

/* 管理頁登入驗證 */

function guardAdminPage(){

  const session = JSON.parse(localStorage.getItem('session_user') || '{}');
  
  if (!session.user_id){

    alert('尚未登入');

    location.replace(
      'login.html'
    );

    return false;

  }

  return true;

}

/*********************************************************
 * 初始化
 *********************************************************/
document.addEventListener('DOMContentLoaded', () => {

  guardAdminPage();

  const session =
    JSON.parse(
      localStorage.getItem('session_user') || '{}'
    );

  const userName =
    document.getElementById('sidebarUserName');

  const userRole =
    document.getElementById('sidebarUserRole');

  const avatar =
    document.getElementById('sidebarAvatar');

  const displayName =
    session.name ||
    session.user_name ||
    '未登入';

  if(userName){
    userName.textContent = displayName;
  }

  if(userRole){
    userRole.textContent =
      session.role || '-';
  }

  if(avatar){
    avatar.textContent =
      displayName.trim().charAt(0);
  }

  loadHeader();
  loadDashboard();

});

/*********************************************************
 * Header
 *********************************************************/
function loadHeader(){

  fetch('header.html')
    .then(res => res.text())
    .then(html => {

      const container =
        document.getElementById(
          'header-container'
        );

      if(container){
        container.innerHTML = html;
      }

      const session =
        typeof getSession === 'function'
          ? getSession()
          : null;

      document.body.classList.remove(
        'role-admin',
        'role-judge',
        'role-record'
      );

      if (
        session &&
        session.role
      ){

        const roles =
          session.role
            .split(',')
            .map(r => r.trim());

        if (
          roles.includes('admin')
        ){
          document.body.classList.add(
            'role-admin'
          );
        }

        if (
          roles.includes('judge') ||
          roles.includes('chief_judge')
        ){
          document.body.classList.add(
            'role-judge'
          );
        }

        if (
          roles.includes('record') ||
          roles.includes('record_chief')
        ){
          document.body.classList.add(
            'role-record'
          );
        }

      }

      if(window.lucide){
        lucide.createIcons();
      }

    })
    .catch(err => {
      console.error(
        'Header 載入失敗',
        err
      );
    });

}


/*********************************************************
 * Dashboard 主入口
 *********************************************************/
function loadDashboard(){

  callApi({
    action:'getAdminDashboardData'
  }, renderDashboard);

}

/*********************************************************
 * Dashboard Render
 *********************************************************/
function renderDashboard(data){

console.log(
  'GAME SAMPLE',
  data.games?.[0]
);
  
  if(
    !data ||
    data.result !== 'ok'
  ){

    console.error(
      'Dashboard API Error',
      data
    );

    showToast(
      'Dashboard 載入失敗'
    );

    return;

  }

  // ✅ 保存 Dashboard 資料
  window._dashboardData = data;
  // ✅ Alert
  renderAlerts(data);
  // ✅ 賽事 KPI
  renderMatchStats(data);
  // ✅ 人員 KPI
  renderPeopleStats(data);
  renderStaffStats(data);  // 個別 KPI
  // ✅ 缺額賽事
  renderVacancyGames(data);
  // ✅ Sidebar
  renderSidebar(data);
  renderWeeklyDutyBoard(data);  // 本週班表狀態清單

  // ✅ Lucide Icons 重新渲染
  if(window.lucide){
    lucide.createIcons();
  }

}


/*********************************************************
 * Alert 區塊
 *********************************************************/
function renderAlerts(data){

  const alerts =
    data.alerts || {};

  const judgeCount =
    alerts.judgeShortageGames || 0;

  const recordCount =
    alerts.recordShortageGames || 0;

  const pendingCount =
    alerts.noSignupCount || 0;

  setText(
    'alertJudgeCount',
    judgeCount
  );

  setText(
    'alertRecordCount',
    recordCount
  );

  setText(
    'alertPendingCount',
    pendingCount
  );

  const tag =
    document.getElementById(
      'recordStatusTag'
    );
  
  const text =
    document.getElementById(
      'recordStatusText'
    );
  
  const badge =
    document.getElementById(
      'recordStatusBadge'
    );
  
  if(
    !tag ||
    !text ||
    !badge
  ){
    return;
  }

}

/*********************************************************
 * Sidebar
 *********************************************************/
function renderSidebar(data){

  const alerts =
    data.alerts || {};

  const people =
    data.peopleStats || {};

  setText(
    'sidebarJudgeShortage',
    alerts.judgeShortageGames > 0
      ? `${alerts.judgeShortageGames} 缺額`
      : ''
  );

  setText(
    'sidebarRecordShortage',
    alerts.recordShortageGames > 0
      ? `${alerts.recordShortageGames} 缺額`
      : '額滿'
  );

  setText(
    'sidebarnoSignupCount',
    alerts.noSignupCount > 0
      ? `${alerts.noSignupCount} 待簽`
      : ''
  );

  setText(
    'sidebarUserCount',
    `${people.totalUsers || 0}帳號`
  );

}

/*********************************************************
 * 賽事 KPI
 *********************************************************/
function renderMatchStats(data){

  const stats =
    data.matchStats || {};

  const total =
    Number(stats.totalGames || 0);

  const completed =
    Number(stats.completedGames || 0);

  const pending =
    Number(stats.pendingGames || 0);

  const week =
    Number(stats.weekGames || 0);

  setText('totalGames', total);
  setText('completedGames', completed);
  setText('pendingGames', pending);
  setText('weekGames', week);

  const progress =
    total > 0
      ? Math.round(
          completed / total * 100
        )
      : 0;

  setText(
    'completedRate',
    `${progress}% 執行率`
  );

  setText(
    'seasonProgressText',
    `賽季進度：${progress}%`
  );

  const completedBar =
    document.getElementById('completedBar');

  const pendingBar =
    document.getElementById('pendingBar');

  const weekBar =
    document.getElementById('weekBar');

  if(completedBar){
    completedBar.style.width =
      `${progress}%`;
  }

  if(pendingBar){
    pendingBar.style.width =
      `${100 - progress}%`;
  }

  if(weekBar){

    const weekPercent =
      total
        ? Math.round(
            (week / total) * 100
          )
        : 0;

    weekBar.style.width =
      `${weekPercent}%`;
  }

}

/*********************************************************
 * 人員 KPI
 *********************************************************/
function renderPeopleStats(data){

  const stats =
    data.peopleStats || {};

  setText(
    'totalUsers',
    stats.totalUsers || 0
  );

  setText(
    'totalJudges',
    stats.totalJudges || 0
  );

  setText(
    'totalRecords',
    stats.totalRecords || 0
  );

  setText(
    'totalAdmins',
    stats.totalAdmins || 0
  );

}


/*********************************************************
 * 缺額賽事表格
 *********************************************************/
function renderVacancyGames(data){

  const games =
    data.vacancyGames || [];

  if(window.innerWidth < 768){

    renderVacancyCards(games);

  }else{

    renderVacancyTable(games);

  }

}

/*********************************************************
 * 缺額賽事表格 — 桌機版
 *********************************************************/
function renderVacancyTable(games){

  const tbody =
    document.getElementById(
      'vacancy-table-body'
    );

  const footer =
    document.getElementById(
      'vacancy-table-footer'
    );

  const countBox =
    document.getElementById(
      'vacancyGameCount'
    );

  if(!tbody){
    return;
  }

  if(!games.length){

    tbody.innerHTML = `
      <tr>
        <td colspan="5"
            class="text-center py-10 text-slate-400">
          ✅ 本週無缺額賽事
        </td>
      </tr>
    `;

    if(footer){
      footer.textContent =
        '本週無缺額賽事';
    }

    if(countBox){
      countBox.textContent =
        '共 0 場需補派';
    }

    return;
  }

  if(countBox){
    countBox.textContent =
      `共 ${games.length} 場待完成派遣`;
  }

  if(footer){
    footer.textContent =
      `顯示 ${games.length} 筆缺額賽事`;
  }

  tbody.innerHTML = games.map(g => {

  const judgeBadges =
    (g.missingJudge || [])
      .map(x => {
  
        const count = x.signupCount || 0;
  
        let colorClass =
          'border-rose-200 bg-rose-100 text-rose-700';
  
        if (count > 0 && count < 3) {
  
          colorClass =
            'border-amber-200 bg-amber-100 text-amber-700';
  
        } else if (count >= 3) {
  
          colorClass =
            'border-emerald-200 bg-emerald-100 text-emerald-700';
  
        }
  
        return `
          <button
            onclick="openJudgeAssignment('${g.game_id}','${x.code}')"
            class="inline-flex items-center rounded-lg border ${colorClass} hover:opacity-80 px-2 py-1 text-[11px] font-bold mr-1 mb-1 transition">
  
            ${x.name}(${count})
  
          </button>
        `;
  
      })
      .join('');

  const recordBadges =
    (g.missingRecord || [])
      .map(x => {
  
        const count = x.signupCount || 0;
  
        let colorClass =
          'border-rose-200 bg-rose-100 text-rose-700';
  
        if (count > 0 && count < 3) {
  
          colorClass =
            'border-amber-200 bg-amber-100 text-amber-700';
  
        } else if (count >= 3) {
  
          colorClass =
            'border-emerald-200 bg-emerald-100 text-emerald-700';
  
        }
  
        return `
          <button
            onclick="openRecordAssignment('${g.game_id}','${x.code}')"
            class="inline-flex items-center rounded-lg border ${colorClass} hover:opacity-80 px-2 py-1 text-[11px] font-bold mr-1 mb-1 transition">
  
            ${x.name}(${count})
  
          </button>
        `;
  
      })
      .join('');


    return `

      <tr class="hover:bg-slate-50 transition">

        <!-- 聯賽 -->
        <td class="py-3 px-4">

          <div class="font-bold text-slate-900">
            ${g.tournament || ''}
          </div>

          <div class="flex items-center gap-1.5 mt-0.5">
            <span class="text-xs text-slate-500">${g.game_code || ''}</span>
            ${formatTournamentTypeBadge(g.tournament_type, false)}
          </div>

        </td>

        <!-- 時間 -->
        <td class="py-3 px-4">

          <div class="font-semibold text-slate-900">
            ${g.date || ''}
          </div>

          <div class="text-xs text-slate-500">
            ${g.time || ''}
          </div>

        </td>

        <!-- 對戰 -->
        <td class="py-3 px-4">

          <div class="font-bold text-slate-900">
            ${g.away_team || ''}
            <span class="mx-1 text-slate-400">
              vs
            </span>
            ${g.home_team || ''}
          </div>

        </td>

        <!-- 球場 -->
        <td class="py-3 px-4 text-slate-600">

          ${g.field || ''}

        </td>

        <!-- 缺額 -->
        <td class="py-3 px-4">

          <div class="flex flex-wrap">

            ${judgeBadges}

            ${recordBadges}

          </div>

        </td>

      </tr>

    `;

  }).join('');

}

/*********************************************************
 * 缺額賽事表格－手機版
 *********************************************************/
function renderVacancyCards(games){

  const container =
    document.getElementById(
      'vacancy-card-container'
    );

  const footer =
    document.getElementById(
      'vacancy-table-footer'
    );

  const countBox =
    document.getElementById(
      'vacancyGameCount'
    );

  if(!container){
    return;
  }

  if(!games.length){

    container.innerHTML = `
      <div class="text-center py-10 text-slate-400">
        ✅ 本週無缺額賽事
      </div>
    `;

    if(footer){
      footer.textContent =
        '本週無缺額賽事';
    }

    if(countBox){
      countBox.textContent =
        '共 0 場需補派';
    }

    return;
  }

  if(footer){
    footer.textContent =
      `顯示 ${games.length} 筆缺額賽事`;
  }

  if(countBox){
    countBox.textContent =
      `共 ${games.length} 場待完成派遣`;
  }

  container.innerHTML = games.map(g => {

    const judgeBadges =
      (g.missingJudge || [])
      .map(x => `

        <button
          onclick="openJudgeAssignment('${g.game_id}','${x.code}')"
          class="
            px-2.5
            py-1
            text-xs
            font-bold
            rounded-lg
            border
            border-rose-200
            bg-rose-50
            text-rose-700
          ">

          ${x.name}

        </button>

      `)
      .join('');

    const recordBadges =
      (g.missingRecord || [])
      .map(x => `

        <button
          onclick="openRecordAssignment('${g.game_id}','${x.code}')"
          class="
            px-2.5
            py-1
            text-xs
            font-bold
            rounded-lg
            border
            border-amber-200
            bg-amber-50
            text-amber-700
          ">

          ${x.name}

        </button>

      `)
      .join('');

    return `

      <div
        id="game-${g.game_id}"
        class="p-4 border-b border-slate-200">

        <div class="flex items-center gap-2 items-start">
        
          <div>
        
            <div class="text-base font-black text-slate-900">
              🕒 ${g.date || ''} ${g.time || ''}
            </div>
        
            <div class="text-sm text-slate-600 mt-1">
              📍 ${g.field || ''}
            </div>
        
          </div>
        
          <div class="text-right">
        
            <div class="text-xs text-slate-500">
              ${g.tournament || ''}
            </div>
        
            <div class="text-xs text-slate-400">
              ${g.game_code || ''}
            </div>

            <div class="mt-1">
              ${formatTournamentTypeBadge(g.tournament_type, false)}
            </div>
        
          </div>
        
        </div>
        
        <div class="mt-3 text-sm font-semibold text-slate-700">
        
          ${g.away_team || ''}
          <span class="text-slate-400 px-1">
            vs
          </span>
          ${g.home_team || ''}
        
        </div>

        <div class="mt-4">

          <div class="
            text-xs
            font-bold
            text-slate-500
            mb-2">

            待派遣職位

          </div>

          <div class="
            flex
            flex-wrap
            gap-2">

            ${judgeBadges}
            ${recordBadges}

          </div>

        </div>

      </div>

    `;

  }).join('');

  lucide.createIcons();
}


/*********************************************************
 * Sidebar
 *********************************************************/
function toggleSidebar(){

  document
    .getElementById('sidebar')
    ?.classList
    .toggle('-translate-x-full');

  document
    .getElementById('sidebar-overlay')
    ?.classList
    .toggle('hidden');

}

/*********************************************************
 * Dashboard 快速指派
 *********************************************************/
function openAssignment(gameId){

  const games =
    window._dashboardData?.vacancyGames || [];

  const game =
    games.find(
      g => String(g.game_id) === String(gameId)
    );

  if(!game){

    showToast('找不到賽事資料');

    return;

  }

  document.getElementById(
    'modal-title'
  ).textContent =
    `快速指派｜${game.game_code}`;

  const judgeRoles =
    game.missingJudge || [];

  const recordRoles =
    game.missingRecord || [];

  document.getElementById(
    'modal-content'
  ).innerHTML = `

    <div class="space-y-4">

      <div>

        <div class="text-base font-bold text-slate-900">
          ${game.away_team}
          vs
          ${game.home_team}
        </div>

        <div class="text-sm text-slate-500">
          ${game.date}
          ${game.time}
        </div>

        <div class="text-sm text-slate-500">
          📍 ${game.field}
        </div>

      </div>

      <div>

        <div class="font-bold mb-2">
          缺額職務
        </div>

        <div class="flex flex-wrap gap-2">

          ${judgeRoles.map(role => `
            <button
              class="assign-role-btn bg-rose-100 text-rose-700 border border-rose-200 rounded-lg px-3 py-2 text-sm font-bold"
              onclick="openJudgeAssignment('${gameId}','${role.code}')">
          
              ${role.name}
          
            </button>
          `).join('')}

          ${recordRoles.map(role => `
            <button
              class="assign-role-btn bg-amber-100 text-amber-700 border border-amber-200 rounded-lg px-3 py-2 text-sm font-bold"
              onclick="openRecordAssignment('${gameId}','${role.code}')">
          
              ${role.name}
          
            </button>
          `).join('')}

        </div>

      </div>

      <div class="text-xs text-slate-500">

        點選缺額職務後，
        將自動跳往對應排班頁處理。

      </div>

    </div>

  `;

  document
    .getElementById('admin-modal')
    .classList
    .remove('hidden');

}

/*********************************************************
 * 前往排班頁
 *********************************************************/
function openJudgePage(gameId){

  closeModal();

  showToast(
    `請至排班頁處理 ${gameId}`
  );

  location.href =
    'judge_dashboard_admin.html';

}

/*********************************************************
 * 裁判指派
 *********************************************************/
window.openJudgeAssignment = function(
  gameId,
  role
){

  sessionStorage.setItem(
    'returnToDashboard',
    'Y'
  );

  location.href =
    `judge_dashboard_admin.html?gameId=${gameId}&role=${encodeURIComponent(role)}`;

};


/*********************************************************
 * 紀錄指派
 *********************************************************/
window.openRecordAssignment = function(
  gameId,
  role
){

  sessionStorage.setItem(
    'returnToDashboard',
    'Y'
  );

  location.href =
    `record_dashboard_admin.html?gameId=${gameId}&role=${encodeURIComponent(role)}`;

};

/*********************************************************
 * 複製場次代號
 *********************************************************/
function copyGameCode(code){

  navigator.clipboard
    .writeText(code)
    .then(() => {

      showToast(
        `已複製 ${code}`
      );

    });

}

/*********************************************************
 * 裁判 Dashboard 接 URL
 *********************************************************/
function getUrlParams(){

  const params =
    new URLSearchParams(
      location.search
    );

  return {
    gameId : params.get('gameId'),
    role   : params.get('role')
  };

}

/*********************************************************
 * Modal
 *********************************************************/
function showModal(title){

  setText(
    'modal-title',
    title
  );

  document
    .getElementById('admin-modal')
    ?.classList
    .remove('hidden');

}

function closeModal(){

  document
    .getElementById('admin-modal')
    ?.classList
    .add('hidden');

}

/*********************************************************
 * Toast
 *********************************************************/
function showToast(msg){

  const toast =
    document.getElementById(
      'toast'
    );

  if(!toast){
    return;
  }

  setText(
    'toast-msg',
    msg
  );

  toast.classList.remove(
    'translate-y-20',
    'opacity-0'
  );

  setTimeout(() => {

    toast.classList.add(
      'translate-y-20',
      'opacity-0'
    );

  },3000);

}

/*********************************************************
 * 共用工具
 *********************************************************/
function setText(id,value){

  const el =
    document.getElementById(id);

  if(el){
    el.textContent = value;
  }

}

/*********************************************************
 * RWD 自動切換
 *********************************************************/
window.addEventListener('resize', () => {

  if(window._dashboardData){

    renderVacancyGames(
      window._dashboardData
    );

  }

});

/*********************************************************
 * 聚焦網址指定賽事
 *********************************************************/
function focusGameFromUrl(){

  if(window.autoAssignOpened){
    return;
  }

  const params =
    new URLSearchParams(
      location.search
    );

  const gameId =
    params.get('gameId');

  const role =
    params.get('role');

  if(!gameId){
    return;
  }

  window.autoAssignOpened = true;

  setTimeout(()=>{

    const card =
      document.getElementById(
        `game-${gameId}`
      );

    if(card){

      card.scrollIntoView({
        behavior:'smooth',
        block:'center'
      });

      card.classList.add(
        'ring-4',
        'ring-amber-400'
      );

      setTimeout(()=>{
        card.classList.remove(
          'ring-4',
          'ring-amber-400'
        );
      },3000);

    }

    if(role && typeof openAssignJudge === 'function'){

      openAssignJudge(
        gameId,
        role
      );

    }

    history.replaceState(
      {},
      '',
      location.pathname
    );

  },300);

}

// 統計各席位個別數字
function renderStaffStats(data){

  const s = data.staffStats || {};

  const judge = s.judge || {};
  const record = s.record || {};

  const judgeTable =
    document.getElementById(
      'judgeStaffTable'
    );

  if(judgeTable){

    judgeTable.innerHTML = `
      ${buildRow('主審', judge.PU)}
      ${buildRow('一壘', judge.U1)}
      ${buildRow('二壘', judge.U2)}
      ${buildRow('三壘', judge.U3)}
    `;

  }

  const recordTable =
    document.getElementById(
      'recordStaffTable'
    );

  if(recordTable){

    recordTable.innerHTML = `
      ${buildRow('紀錄', record.REC_MAIN)}
      ${buildRow('見習', record.REC_TRAINEE)}
      ${buildRow('影像', record.REC_VIDEO)}
    `;

  }

  const summary =
    document.getElementById(
      'summaryStaffTable'
    );

  if(summary){

    summary.innerHTML = `
      ${buildRow('裁判', s.judgeSummary)}
      ${buildRow('紀錄', s.recordSummary)}
    `;

  }
  
  const judgeVacancy =
    s.judgeSummary?.vacancy || 0;
  
  const recordVacancy =
    s.recordSummary?.vacancy || 0;
  
  const totalVacancy =
    judgeVacancy + recordVacancy;
  
  setText(
    'totalVacancy',
    totalVacancy
  );
  
  const required =
    (s.judgeSummary?.required || 0)
    +
    (s.recordSummary?.required || 0);
  
  const vacancy =
    (s.judgeSummary?.vacancy || 0)
    +
    (s.recordSummary?.vacancy || 0);
  
  const completed =
    required - vacancy;
  
  const fillRate =
    required
      ? Math.round(
          completed / required * 100
        )
      : 0;
  
  setText(
    'staffFillRate',
    `${fillRate}%`
  );
  
  const bar =
    document.getElementById(
      'staffFillRateBar'
    );
  
  if(bar){
  
    bar.style.width =
      `${fillRate}%`;
  
  }
  
  const judgeBadge =
    document.getElementById(
      'judgeStatusBadge'
    );
  
  if(judgeBadge){
  
    judgeBadge.textContent =
      judgeVacancy === 0
        ? '✅ 已補齊'
        : `缺 ${judgeVacancy} 席`;
  
  }
  
  const recordBadge =
    document.getElementById(
      'recordStatusBadge2'
    );
  
  if(recordBadge){
    recordBadge.textContent =
      recordVacancy === 0
        ? '✅ 已補齊'
        : `🚨 缺 ${recordVacancy} 席`;
  }

  setText(
    'judgeTotalRequired',
    s.judgeSummary?.required || 0
  );
  
  setText(
    'judgeTotalAssigned',
    s.judgeSummary?.assigned || 0
  );
  
  setText(
    'judgeTotalSignup',
    s.judgeSummary?.signup || 0
  );
  
  setText(
    'judgeTotalVacancy',
    s.judgeSummary?.vacancy || 0
  );
  
  setText(
    'recordTotalRequired',
    s.recordSummary?.required || 0
  );
  
  setText(
    'recordTotalAssigned',
    s.recordSummary?.assigned || 0
  );
  
  setText(
    'recordTotalSignup',
    s.recordSummary?.signup || 0
  );
  
  setText(
    'recordTotalVacancy',
    s.recordSummary?.vacancy || 0
  );
    
}

function formatStat(stat){

  if(!stat){
    return '0/0/0/0';
  }

  return [
    stat.required || 0,
    stat.assigned || 0,
    stat.signup || 0,
    stat.vacancy || 0
  ].join('/');

}

function vacancyCell(v){

  if(v <= 0){

    return `
      <span class="
        px-2 py-0.5
        rounded-full
        bg-emerald-100
        text-emerald-700
        text-xs font-bold">
        0
      </span>
    `;

  }

  if(v <= 3){

    return `
      <span class="
        px-2 py-0.5
        rounded-full
        bg-amber-100
        text-amber-700
        text-xs font-bold">
        ${v}
      </span>
    `;

  }

  return `
    <span class="
      px-2 py-0.5
      rounded-full
      bg-rose-100
      text-rose-700
      text-xs font-bold">
      ${v}
    </span>
  `;
}


function buildRow(name, stat){

  stat = stat || {};

  const vacancy =
    Number(stat.vacancy || 0);

  let vacancyBadge = '';

  if(vacancy === 0){

    vacancyBadge = `
      <span class="
        inline-flex items-center justify-center
        min-w-[28px]
        px-2 py-0.5
        rounded-full
        bg-emerald-100
        text-emerald-700
        text-xs font-bold">
        0
      </span>
    `;

  }else if(vacancy <= 3){

    vacancyBadge = `
      <span class="
        inline-flex items-center justify-center
        min-w-[28px]
        px-2 py-0.5
        rounded-full
        bg-amber-100
        text-amber-700
        text-xs font-bold">
        ${vacancy}
      </span>
    `;

  }else{

    vacancyBadge = `
      <span class="
        inline-flex items-center justify-center
        min-w-[28px]
        px-2 py-0.5
        rounded-full
        bg-rose-100
        text-rose-700
        text-xs font-bold">
        ${vacancy}
      </span>
    `;

  }

  return `

    <tr class="hover:bg-black/5">

      <td class="py-1 font-semibold">
        ${name}
      </td>

      <td class="text-center">
        ${stat.required || 0}
      </td>

      <td class="text-center">
        ${stat.assigned || 0}
      </td>

      <td class="text-center">
        ${stat.signup || 0}
      </td>

      <td class="text-center">
        ${vacancyBadge}
      </td>

    </tr>

  `;
}

function renderWeeklyDutyBoard(data){

  const title =
    document.getElementById(
      'weeklyBoardTitle'
    );

  if(title){
    title.textContent =
      getBoardTitle()
        .replace(
          '待補派看板',
          '派遣班表'
        );
  }

  const board =
    document.getElementById(
      'weeklyDutyBoard'
    );

  if(!board){
    return;
  }

  const games =
    data.vacancyGames || [];

  if(!games.length){

    board.innerHTML = `
      <div class="text-emerald-400 text-sm">
        ✅ 本週無賽事
      </div>
    `;

    return;
  }

  const isMobile =
    window.innerWidth < 768;

  const sortedGames =
    [...games].sort((a,b)=>{

      const cat =
        (a.category || '')
        .localeCompare(
          b.category || ''
        );

      if(cat !== 0){
        return cat;
      }

      const field =
        (a.field || '')
        .localeCompare(
          b.field || ''
        );

      if(field !== 0){
        return field;
      }

      return (
        (a.time || '')
      ).localeCompare(
        b.time || ''
      );

    });

  // 手機版
  if(isMobile){

    board.innerHTML =
      sortedGames.map(g => `

        <div
          class="
            py-2
            border-b
            border-white/10
          "
        >

          <div
            class="
              flex
              items-center
              justify-between
              text-white
              font-bold
              text-xs
            "
          >
            <span>${g.time || ''} ${g.field || ''}</span>
            ${formatTournamentTypeBadge(g.tournament_type, true)}
          </div>

          ${renderMobileDuty(g)}

        </div>

      `).join('');

    return;
  }

  // 桌機版
  const fieldGroups = {};

  sortedGames.forEach(g => {

    const field =
      g.field || '未設定場地';

    if(!fieldGroups[field]){
      fieldGroups[field] = [];
    }

    fieldGroups[field].push(g);

  });

  board.innerHTML =
    Object.entries(fieldGroups)
      .map(([field, fieldGames]) => {

        const tournaments =
          [
            ...new Set(
              fieldGames
                .map(g => g.tournament)
                .filter(Boolean)
            )
          ];

        const categories =
          [
            ...new Set(
              fieldGames
                .map(g => g.category)
                .filter(Boolean)
            )
          ];

        const tournamentText =
          tournaments.length === 1
            ? tournaments[0]
            : '混合賽事';

        const categoryText =
          categories.length === 1
            ? categories[0]
            : '混合組';

        const rows =
          fieldGames.map(g => `

            <tr
              class="
                border-b
                border-white/10
                hover:bg-white/5
              "
            >

              <td class="py-1.5 px-1 text-center whitespace-nowrap">
                ${g.time || ''}
              </td>

              <td class="
                py-1.5
                px-1
                text-center
                text-amber-300
                font-bold
                whitespace-nowrap
                leading-tight
              ">
                <div>${g.game_code || ''}</div>
                ${formatTournamentTypeBadge(g.tournament_type, true)}
              </td>

              <td class="text-center px-2">
                ${renderDutyCell(g.judges?.PU)}
              </td>

              <td class="text-center px-2">
                ${renderDutyCell(g.judges?.U1)}
              </td>

              <td class="text-center px-2">
                ${
                  Number(g.umpire_count) >= 4
                    ? renderDutyCell(g.judges?.U2)
                    : '-'
                }
              </td>

              <td class="text-center px-2">
                ${
                  Number(g.umpire_count) >= 3
                    ? renderDutyCell(g.judges?.U3)
                    : '-'
                }
              </td>

              <td class="text-center px-2">
                ${renderDutyCell(g.records?.REC_MAIN)}
              </td>

              <td class="text-center px-2">
                ${renderDutyCell(g.records?.REC_TRAINEE)}
              </td>

              <td class="text-center px-2">
                ${renderDutyCell(g.records?.REC_VIDEO)}
              </td>

            </tr>

          `).join('');

        return `

          <div class="mb-3">

            <div
              class="
                sticky
                top-0
                z-10
                bg-slate-900
                text-amber-300
                font-black
                text-sm
                py-2
                px-2
                rounded-md
                border-l-4
                border-amber-400
                mb-1
                mt-2
              "
            >

              <div>
                【${field}】
              </div>

              <div
                style="
                  font-size:11px;
                  color:#fbbf24;
                  margin-top:4px;
                "
              >
                🏆 ${tournamentText}｜${categoryText}
              </div>

            </div>

            <table
              class="
                w-full
                text-[11px]
                text-white
              "
            >

              <thead>

                <tr
                  class="
                    text-slate-400
                    border-b
                    border-white/10
                  "
                >

                  <th class="w-[70px] text-center">時間</th>
                  <th class="w-[96px] text-center">場次</th>
                  <th class="w-[130px] text-center">主審</th>
                  <th class="w-[130px] text-center">一壘</th>
                  <th class="w-[130px] text-center">二壘</th>
                  <th class="w-[130px] text-center">三壘</th>
                  <th class="w-[150px] text-center">紀錄</th>
                  <th class="w-[120px] text-center">實習</th>
                  <th class="w-[120px] text-center">影像</th>

                </tr>

              </thead>

              <tbody>

                ${rows}

              </tbody>

            </table>

          </div>

        `;

      })
      .join('');

}

function shortName(name){

  if(!name){
    return '缺';
  }

  return String(name)
    .trim()
    .substring(0,1);

}

function dutyBadge(
  title,
  name
){

  const missing =
    !name;

  return `
    <span
      class="
        inline-flex
        items-center
        px-1.5
        py-0.5
        rounded
        text-[10px]
        font-black
        ${
          missing
            ? 'bg-rose-500 text-white'
            : 'bg-emerald-400 text-black'
        }
      "
    >
      ${title}${shortName(name)}
    </span>
  `;

}

function getDutyName(
  game,
  roleCode
){

  const assignments =
    game.assignments || [];

  const duty =
    assignments.find(
      x =>
        x.role_code === roleCode
    );

  return duty?.name || '';

}

// 顯示裁判需求
function getJudgePositions(count){

  switch(Number(count || 0)){

    case 1:
      return [
        { code:'PU', label:'主' }
      ];

    case 2:
      return [
        { code:'PU', label:'主' },
        { code:'U1', label:'一' }
      ];

    case 3:
      return [
        { code:'PU', label:'主' },
        { code:'U1', label:'一' },
        { code:'U3', label:'三' }
      ];

    case 4:
      return [
        { code:'PU', label:'主' },
        { code:'U1', label:'一' },
        { code:'U2', label:'二' },
        { code:'U3', label:'三' }
      ];

    default:
      return [
        { code:'PU', label:'主' }
      ];
  }

}

// 紀錄組需求
function getRecordPositions(game){

  const positions = [
    {
      code:'REC_MAIN',
      label:'紀'
    }
  ];

  if(
    game.need_trainee ||
    game.record_count >= 2
  ){

    positions.push({
      code:'REC_TRAINEE',
      label:'實'
    });

  }

  if(
    game.need_video ||
    game.record_count >= 3
  ){

    positions.push({
      code:'REC_VIDEO',
      label:'影'
    });

  }

  return positions;

}

// 前端日期顯示
function getBoardTitle() {

  const games =
    window._dashboardData?.vacancyGames || [];

  if (!games.length) {
    return '本週待補派看板';
  }

  const firstDate =
    games
      .map(g => g.date)
      .filter(Boolean)
      .sort()[0];

  return `本週（${firstDate}）待補派看板`;
}

// 席位改燈號
function buildDutyBadge(
  name,
  missing
){

  return `
    <span class="
      inline-flex
      items-center
      justify-center
      w-[15px]
      h-[15px]
      rounded
      text-[9px]
      leading-none
      font-black
      ${
        missing
          ? 'bg-rose-500 text-yellow-200'
          : 'bg-emerald-400 text-black'
      }
    ">
      ${name}
    </span>
  `;
}

// 產生班表資料
function buildRosterData(){

  console.log(
    '_dashboardData',
    window._dashboardData
  );

  const data =
    window._dashboardData || {};

  if(
    Array.isArray(data.games) &&
    data.games.length
  ){
    return data.games;
  }

  if(
    Array.isArray(data.weeklyGames) &&
    data.weeklyGames.length
  ){
    return data.weeklyGames;
  }

  return data.vacancyGames || [];

}


// 產生班表資料 - 預覽（僅放大 Modal 內檢視，不影響離屏 PNG 匯出與表格對齊）
function showRosterPreview(){

  const html =
    buildRosterHtml(true);

  const area =
    document.getElementById(
      'rosterPrintArea'
    );

  area.innerHTML = html;

  const block =
    area.querySelector('#rosterExportBlock');

  if(block){
    block.style.width = '100%';
    block.style.minWidth = '1120px';
    block.style.padding = '24px 28px';

    const titleEl = block.querySelector('div[style*="font-size:34px"]');
    if(titleEl){
      titleEl.style.fontSize = '42px';
    }

    block.querySelectorAll('div[style*="font-size:18px"]').forEach(el => {
      el.style.fontSize = '22px';
    });

    block.querySelectorAll('div[style*="font-size:22px"]').forEach(el => {
      el.style.fontSize = '26px';
    });

    block.querySelectorAll('div[style*="font-size:16px"]').forEach(el => {
      el.style.fontSize = '20px';
    });

    block.querySelectorAll('div[style*="font-size:14px"]').forEach(el => {
      el.style.fontSize = '17px';
    });

    block.querySelectorAll('table').forEach(tbl => {
      tbl.style.fontSize = '15px';
    });

    block.querySelectorAll('th').forEach(th => {
      th.style.padding = '11px 6px';
      th.style.fontSize = '15px';
    });

    block.querySelectorAll('td').forEach(td => {
      td.style.padding = '11px 6px';
      td.style.fontSize = '15px';
    });

    block.querySelectorAll('td div[style*="font-size:12px"]').forEach(el => {
      el.style.fontSize = '14px';
    });
  }

  document
    .getElementById(
      'rosterPreviewModal'
    )
    .classList
    .remove('hidden');

}

function buildRosterHtml(isPreview = true){

  const games = [...buildRosterData()];

  const tableWidth = '1180px';

  if(!games.length){

    return `
      <div class="p-10 text-center">
        無賽事資料
      </div>
    `;

  }

  const date =
    games[0]?.date || '';

  function renderName(value){

    if(!value){

      return `
        <span style="
          color:#dc2626;
          font-weight:800;
        ">
          -
        </span>
      `;

    }

    return `
      <span style="
        font-weight:600;
      ">
        ${value}
      </span>
    `;

  }

  const groups = {};
  
  games.forEach(g=>{
  
    const tournament =
      g.tournament || '未分類';
  
    const field =
      g.field || '未指定場地';
  
    if(!groups[tournament]){
      groups[tournament] = {};
    }
  
    if(!groups[tournament][field]){
      groups[tournament][field] = [];
    }
  
    groups[tournament][field]
      .push(g);
  
  });

  let sections = '';

  Object.keys(groups)
    .sort()
    .forEach(tournament => {
  
      let fieldSections = '';

      Object.keys(groups[tournament])
        .sort()
        .forEach(field => {
  
          const rows =
            groups[tournament][field]
              .sort((a,b)=>{
  
                return (
                  a.time || ''
                ).localeCompare(
                  b.time || ''
                );
  
              })
              .map(game => {
  
                return `
  
                  <tr>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${game.time || ''}
                    </td>
  
                    <td style="
                      text-align:center;
                      padding:9px 6px;
                      font-weight:700;
                      color:#2563eb;
                      vertical-align:middle;
                    ">
                      <div style="line-height:1.35;white-space:nowrap;">${game.game_code || ''}</div>
                      <div style="line-height:1.35;white-space:nowrap;font-size:12px;font-weight:600;color:#475569;">
                        ${formatRosterTypeText(game.tournament_type)}
                      </div>
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${game.category || ''}
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;">
                      ${game.away_team || ''}
                      vs
                      ${game.home_team || ''}
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${renderName(getJudgeName(game,'PU'))}
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${renderName(getJudgeName(game,'U1'))}
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${
                        Number(game.umpire_count) >= 4
                          ? renderName(
                              getJudgeName(game,'U2')
                            )
                          : '-'
                      }
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${
                        Number(game.umpire_count) >= 3
                          ? renderName(
                              getJudgeName(game,'U3')
                            )
                          : '-'
                      }
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${
                        renderName(
                          getRecordName(
                            game,
                            'REC_MAIN'
                          )
                        )
                      }
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${
                        renderName(
                          getRecordName(
                            game,
                            'REC_TRAINEE'
                          )
                        )
                      }
                    </td>
  
                    <td style="text-align:center;padding:8px 6px;vertical-align:middle;white-space:nowrap;">
                      ${
                        renderName(
                          getRecordName(
                            game,
                            'REC_VIDEO'
                          )
                        )
                      }
                    </td>
  
                  </tr>
  
                `;
  
              })
              .join('');
  
          fieldSections += `
  
            <div style="
              margin-bottom:18px;
            ">
  
              <div style="
                background:#f8fafc;
                border-left:5px solid #f59e0b;
                padding:10px 14px;
                font-size:16px;
                font-weight:800;
                color:#0f172a;
                margin-bottom:6px;
              ">
                📍 ${field}
              </div>
  
              <table
                style="
                  width:100%;
                  border-collapse:collapse;
                  table-layout:fixed;
                  font-size:11px;
                "
              >
  
                <thead>
  
                  <tr style="
                    background:#e2e8f0;
                    font-weight:800;
                  ">
  
                    <th style="width:72px;padding:8px 6px;text-align:center;">時間</th>
                    <th style="width:140px;padding:8px 6px;text-align:center;">場次</th>
                    <th style="width:96px;padding:8px 6px;text-align:center;">組別</th>
                    <th style="width:204px;padding:8px 6px;text-align:center;">對戰</th>
                    <th style="width:86px;padding:8px 6px;text-align:center;">主審</th>
                    <th style="width:86px;padding:8px 6px;text-align:center;">一壘</th>
                    <th style="width:86px;padding:8px 6px;text-align:center;">二壘</th>
                    <th style="width:86px;padding:8px 6px;text-align:center;">三壘</th>
                    <th style="width:86px;padding:8px 6px;text-align:center;">紀錄</th>
                    <th style="width:82px;padding:8px 6px;text-align:center;">實習</th>
                    <th style="width:84px;padding:8px 6px;text-align:center;">影像</th>
  
                  </tr>
  
                </thead>
  
                <tbody>
  
                  ${rows}
  
                </tbody>
  
              </table>
  
            </div>
  
          `;
  
        });

      sections += `
  
        <div style="
          margin-bottom:24px;
        ">

          <div style="
            background:#1e293b;
            color:#fff;
            font-size:18px;
            font-weight:800;
            padding:10px 14px;
            border-radius:8px;
            margin-bottom:6px;
          ">
            ${tournament}
          </div>

          <div style="
            font-size:22px;
            font-weight:700;
            color:#475569;
            margin-bottom:12px;
            padding-left:4px;
          ">
            日期：${date}
          </div>

          ${fieldSections}

        </div>
      `;
  
    });

  return `

    <div
      id="rosterExportBlock"
      class="roster-export-clone"
      style="
        width:${tableWidth};
        background:#fff;
        color:#000;
        padding:28px;
        margin:0 auto;
        overflow:visible;
      "
    >

      <div
        style="
          display:flex;
          justify-content:center;
          align-items:center;
          gap:24px;
          margin-bottom:24px;
        "
      >

        <img
          src="img/bbtlogo.png"
          alt="BBT"
          style="
            width:96px;
            height:auto;
            flex-shrink:0;
          "
        >

        <div
          style="
            font-size:34px;
            font-weight:900;
            line-height:1.2;
          "
        >
          BBT 裁判暨紀錄班表
        </div>

      </div>

      ${sections}

      <div
        style="
          margin-top:24px;
          color:#475569;
          line-height:2;
          font-size:14px;
        "
      >

        <div
          style="
            font-weight:800;
            margin-bottom:8px;
          "
        >
          注意事項
        </div>

        <div>
          1. 如有無法出席情形，請立即通知聯盟調度。
        </div>

        <div>
          2. 請於開賽前 30 分鐘完成報到。
        </div>

        <div>
          3. 如遇天候因素，以聯盟公告為準。
        </div>

      </div>

    </div>

  `;

}

// 產出班表資料 - 匯出圖檔（離屏完整渲染，避免裁切與壓扁）
async function exportRosterImage(){

  const html = buildRosterHtml(false);
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.background = '#ffffff';
  host.style.zIndex = '-1';
  host.innerHTML = html;
  document.body.appendChild(host);

  const target = host.querySelector('#rosterExportBlock');
  if(!target){
    host.remove();
    return;
  }

  showToast('產生圖檔中...');

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const imgs = Array.from(target.querySelectorAll('img'));
    await Promise.all(imgs.map(img => {
      if (img.complete) return Promise.resolve();
      return new Promise(resolve => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    }));

    const exportWidth = target.offsetWidth || target.scrollWidth;
    const exportHeight = target.offsetHeight || target.scrollHeight;

    const canvas = await html2canvas(
      target,
      {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        width: exportWidth,
        height: exportHeight,
        windowWidth: exportWidth,
        windowHeight: exportHeight
      }
    );

    const link = document.createElement('a');
    const date =
      buildRosterData()[0]?.date
        ?.replaceAll('/','-')
        || 'roster';

    link.download = `BBT聯盟裁判／紀錄班表_${date}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();

    showToast('班表圖檔已下載');
  } finally {
    host.remove();
  }

}

// 產出班表資料 - 列印功能
function printRoster(){

  const exportEl = document.getElementById('rosterExportBlock');
  const content = exportEl ? exportEl.innerHTML : buildRosterHtml(false);

  const win =
    window.open(
      '',
      '_blank'
    );

  win.document.write(`
    <!DOCTYPE html>
    <html lang="zh-TW">
      <head>
        <meta charset="UTF-8">
        <title>BBT聯盟裁判／紀錄班表</title>
        <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&display=swap" rel="stylesheet">
        <style>
          body { font-family: 'Noto Sans TC', sans-serif; margin: 0; padding: 16px; }
          table { border-collapse: collapse; width: 100%; }
        </style>
      </head>
      <body>
        ${content}
      </body>
    </html>
  `);

  win.document.close();

  setTimeout(()=>{
    win.print();
  },500);

}

// 產生班表資料 - 關閉視窗
function closeRosterPreview(){

  document
    .getElementById(
      'rosterPreviewModal'
    )
    ?.classList
    .add('hidden');

}

function getJudgeName(game, role){

  const v = game?.judges?.[role];

  if(typeof v === 'string'){
    return v;
  }

  if(v?.name){
    return v.name;
  }

  return '';
}


function getRecordName(game, role){

  const v = game?.records?.[role];

  if(typeof v === 'string'){
    return v;
  }

  if(v?.name){
    return v.name;
  }

  return '';
}


function buildRosterBadge(
  title,
  name
){

  const hasName =
    Boolean(name);

  return `
    <span
      class="
        inline-flex
        items-center
        px-1.5
        py-0.5
        rounded
        text-[10px]
        font-black
        ${
          hasName
            ? 'bg-emerald-400 text-black'
            : 'bg-rose-500 text-white'
        }
      "
    >
      ${title}${hasName ? name.substring(0,1) : '缺'}
    </span>
  `;

}

// 統一席位
function getDutyStatus(value){
  if(!value || value === '-' || value === ''){
    return false;
  }
  return true;
}

// 缺額呈現
function renderDutyCell(value){

  let name = '';

  if(typeof value === 'string'){
    name = value;
  }
  else if(value?.name){
    name = value.name;
  }

  if(name){

    return `
      <span class="
        text-amber-300
        font-semibold
      ">
        ${name}
      </span>
    `;
  }

  return '';
}

// Badge Renderer - 手機版
function renderMobileDuty(game){

  const items = [
    ['主', game.judges?.PU],
    ['一', game.judges?.U1]
  ];

  if(Number(game.umpire_count) >= 4){
    items.push(['二', game.judges?.U2]);
  }

  if(Number(game.umpire_count) >= 3){
    items.push(['三', game.judges?.U3]);
  }

  items.push(
    ['記', game.records?.REC_MAIN],
    ['實', game.records?.REC_TRAINEE],
    ['影', game.records?.REC_VIDEO]
  );

  return `
    <div class="flex flex-wrap gap-1 mt-2">

      ${items.map(([label,val])=>`

        <span class="
          px-2
          py-0.5
          rounded
          text-[10px]
          font-black
          ${
            val
              ? 'bg-emerald-500 text-white'
              : 'bg-red-600 text-yellow-200'
          }
        ">
          ${label}${val ? '✓' : '缺'}
        </span>

      `).join('')}

    </div>
  `;
}
