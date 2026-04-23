
(function () {
  const APP = window.APP_CONFIG || {};
  const supabaseLib = window.supabase || {};
  const createClient = supabaseLib.createClient;

  const state = {
    client: null,
    session: null,
    user: null,
    activeView: 'dashboard',
    dom: {},
    catalog: [],
    templatesByKey: new Map(),
    templateFieldsByKey: new Map(),
    entries: [],
    raw: {
      sessions: [],
      revisions: [],
      tests: [],
      missedQuestions: [],
      videos: [],
      readings: []
    },
    charts: {},
    filters: {
      dashboardSearch: '',
      dashboardPlatform: 'all',
      dashboardActivity: 'all',
      dashboardSort: 'recommended',
      resultsSearch: '',
      resultsActivity: 'all',
      resultsSort: 'newest'
    }
  };

  const VIEW_META = {
    dashboard: {
      title: 'Dashboard',
      subtitle: 'Choose a study item, let the app understand its activity type, and save only the raw facts that belong to it.'
    },
    results: {
      title: 'Results',
      subtitle: 'Every saved activity is shown from the real parent-child session flow, not from fake local summaries.'
    },
    performance: {
      title: 'Performance',
      subtitle: 'Derived metrics are calculated in the UI from raw stored facts and metric views. They are never stored as repeated raw columns.'
    },
    account: {
      title: 'Account',
      subtitle: 'Connected to your Supabase project with safe frontend-only credentials.'
    }
  };

  const FIELD_RULE_MAP = {
    total_questions: 'ask_total_questions',
    max_marks: 'ask_max_marks',
    marks_obtained: 'ask_marks_obtained',
    total_duration_seconds: 'ask_total_duration',
    time_taken_seconds: 'ask_time_taken',
    right_count: 'ask_right_count',
    wrong_count: 'ask_wrong_count',
    skipped_count: 'ask_skipped_count',
    unseen_count: 'ask_unseen_count',
    rank: 'ask_rank',
    total_rank: 'ask_total_rank',
    percentile: 'ask_percentile',
    utilized_seconds: 'ask_time_breakdown',
    wasted_seconds: 'ask_time_breakdown',
    correct_time_seconds: 'ask_time_breakdown',
    wrong_time_seconds: 'ask_time_breakdown',
    skipped_time_seconds: 'ask_time_breakdown',
    range_from: 'ask_range_from',
    range_to: 'ask_range_to',
    result_notes: 'ask_notes',
    mistake_notes: 'capture_mistake_notes',
    confidence_level: 'capture_confidence_level',
    notes: 'ask_notes',
    question_marks: 'ask_question_marks',
    question_time_seconds: 'ask_question_time',
    question_note: 'ask_notes'
  };

  const DURATION_KEYS = new Set([
    'total_duration_seconds',
    'time_taken_seconds',
    'utilized_seconds',
    'wasted_seconds',
    'correct_time_seconds',
    'wrong_time_seconds',
    'skipped_time_seconds',
    'question_time_seconds',
    'time_spent_seconds'
  ]);

  const DECIMAL_KEYS = new Set([
    'max_marks',
    'marks_obtained',
    'percentile',
    'question_marks',
    'marks_received'
  ]);

  const REPEATABLE_TEST_OPTION_KEYS = ['A', 'B', 'C', 'D', 'E'];

  const FALLBACK_FIELDS = {
    revision: {
      session: [
        field('completed_count', 'Completed count', 'How much did you complete?', 'number', true, 1, 'main'),
        field('target_count_snapshot', 'Total target', 'Prefilled from the selected study item. Adjust only if needed.', 'number', true, 2, 'main'),
        field('mistake_notes', 'Mistake notes', 'Optional note about what you forgot or where you struggled.', 'textarea', false, 3, 'main'),
        field('confidence_level', 'Confidence level', 'Optional self-rating from 1 to 5.', 'select', false, 4, 'main', { options: [1, 2, 3, 4, 5] })
      ],
      missed_question: []
    },
    test: {
      session: [
        field('total_questions', 'Total questions', 'Enter the total number of questions shown in the attempt.', 'number', true, 1, 'overall'),
        field('max_marks', 'Total exam marks', 'Required whenever marks obtained is entered.', 'number', false, 2, 'overall'),
        field('marks_obtained', 'Marks obtained', 'Enter your raw obtained marks only if the platform shows them.', 'number', false, 3, 'overall'),
        field('total_duration_seconds', 'Total exam duration', 'UI shows HH:MM:SS. Backend stores integer seconds.', 'duration', false, 4, 'overall'),
        field('time_taken_seconds', 'Time taken', 'UI shows HH:MM:SS. Backend stores integer seconds.', 'duration', true, 5, 'overall'),
        field('right_count', 'Right answers', 'Enter correct answers if shown by the platform.', 'number', false, 6, 'overall'),
        field('wrong_count', 'Wrong answers', 'Enter wrong answers if shown by the platform.', 'number', false, 7, 'overall'),
        field('skipped_count', 'Skipped answers', 'Enter skipped answers if shown by the platform.', 'number', false, 8, 'overall'),
        field('unseen_count', 'Unseen answers', 'Enter unseen answers if shown by the platform.', 'number', false, 9, 'overall'),
        field('rank', 'Rank', 'Rank in the test if the platform shows it.', 'number', false, 10, 'overall'),
        field('total_rank', 'Total rank', 'Total participants/rank count if shown.', 'number', false, 11, 'overall'),
        field('percentile', 'Percentile', 'Percentile if the platform shows it.', 'number', false, 12, 'overall'),
        field('utilized_seconds', 'Utilized time', 'Time you consider effectively used.', 'duration', false, 13, 'time_breakdown'),
        field('wasted_seconds', 'Wasted time', 'Time you consider wasted.', 'duration', false, 14, 'time_breakdown'),
        field('correct_time_seconds', 'Correct-answer time', 'Time spent on correct questions.', 'duration', false, 15, 'time_breakdown'),
        field('wrong_time_seconds', 'Wrong-answer time', 'Time spent on wrong questions.', 'duration', false, 16, 'time_breakdown'),
        field('skipped_time_seconds', 'Skipped-answer time', 'Time spent on skipped questions.', 'duration', false, 17, 'time_breakdown'),
        field('range_from', 'Range from', 'Start of the practice/test range for range-based items.', 'number', false, 18, 'range'),
        field('range_to', 'Range to', 'End of the practice/test range for range-based items.', 'number', false, 19, 'range'),
        field('result_notes', 'Attempt notes', 'Optional note about the overall attempt.', 'textarea', false, 20, 'overall')
      ],
      missed_question: [
        field('question_number', 'Question number', 'Enter the question number from the test.', 'number', true, 1, 'missed_questions'),
        field('issue_type', 'Result type', 'Only wrong, skipped, and unseen are allowed.', 'select', true, 2, 'missed_questions', { options: ['wrong', 'skipped', 'unseen'] }),
        field('question_text', 'Question', 'Paste the full question text.', 'textarea', true, 3, 'missed_questions'),
        field('options_json', 'Options', 'Store options in structured form.', 'json', false, 4, 'missed_questions'),
        field('selected_option_key', 'Your answer', 'Enter the option you selected if any.', 'text', false, 5, 'missed_questions'),
        field('correct_option_key', 'Correct answer', 'Enter the correct option if known.', 'text', false, 6, 'missed_questions'),
        field('question_marks', 'Question marks', 'Marks for this question if shown.', 'number', false, 7, 'missed_questions'),
        field('marks_received', 'Marks received', 'Actual marks gained or lost on this question.', 'number', false, 8, 'missed_questions'),
        field('question_time_seconds', 'Time spent', 'UI shows HH:MM:SS. Backend stores seconds.', 'duration', false, 9, 'missed_questions'),
        field('question_note', 'Question note', 'Optional note about the mistake, shortcut, or concept issue.', 'textarea', false, 10, 'missed_questions')
      ]
    },
    video: {
      session: [
        field('watched_videos', 'Watched videos', 'How many videos did you watch in this session?', 'number', true, 1, 'main'),
        field('total_videos_snapshot', 'Total videos', 'Prefilled from the selected study item. Adjust only if needed.', 'number', true, 2, 'main'),
        field('time_spent_seconds', 'Time spent', 'UI shows HH:MM:SS. Backend stores integer seconds.', 'duration', false, 3, 'main'),
        field('notes', 'Notes', 'Optional note about what you studied.', 'textarea', false, 4, 'main')
      ],
      missed_question: []
    },
    reading: {
      session: [
        field('reading_state', 'Reading status', 'Choose the state that best reflects this session.', 'select', true, 1, 'main', { options: ['completed', 'partial', 'not_read'] }),
        field('time_spent_seconds', 'Time spent', 'UI shows HH:MM:SS. Backend stores integer seconds.', 'duration', false, 2, 'main'),
        field('notes', 'Notes / Summary', 'Optional summary, note, or takeaway.', 'textarea', false, 3, 'main')
      ],
      missed_question: []
    }
  };

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    cacheDom();
    bindGlobalEvents();

    if (!createClient || !APP.supabaseUrl || !APP.supabaseAnonKey) {
      renderFatalState('Missing Supabase configuration', 'The frontend cannot start because the public Supabase URL or anon key is missing.');
      return;
    }

    state.client = createClient(APP.supabaseUrl, APP.supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true
      }
    });

    try {
      const result = await state.client.auth.getSession();
      const session = result?.data?.session;
      if (session?.user) {
        await applySession(session);
      } else {
        renderLoginIdle();
      }
    } catch (error) {
      showToast(normalizeError(error), 'error', 'Connection issue');
    }

    state.client.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        await applySession(session);
      } else {
        resetSignedInState();
        showLogin();
      }
    });
  }

  function cacheDom() {
    state.dom = {
      loginScreen: document.getElementById('loginScreen'),
      appScreen: document.getElementById('appScreen'),
      loginForm: document.getElementById('loginForm'),
      heroTopicCount: document.getElementById('heroTopicCount'),
      authStatusPill: document.getElementById('authStatusPill'),
      viewTitle: document.getElementById('viewTitle'),
      viewSubtitle: document.getElementById('viewSubtitle'),
      catalogCount: document.getElementById('catalogCount'),
      topEntryCount: document.getElementById('topEntryCount'),
      topUserLabel: document.getElementById('topUserLabel'),
      topSignOutBtn: document.getElementById('topSignOutBtn'),
      modalRoot: document.getElementById('modalRoot'),
      toastRoot: document.getElementById('toastRoot'),
      views: {
        dashboard: document.getElementById('view-dashboard'),
        results: document.getElementById('view-results'),
        performance: document.getElementById('view-performance'),
        account: document.getElementById('view-account')
      }
    };
  }

  function bindGlobalEvents() {
    state.dom.loginForm?.addEventListener('submit', handleLoginSubmit);
    state.dom.topSignOutBtn?.addEventListener('click', handleSignOut);
    state.dom.toastRoot?.classList.add('toast-root');

    document.querySelectorAll('.nav-item').forEach((button) => {
      button.addEventListener('click', () => setView(button.dataset.view));
    });

    state.dom.modalRoot.addEventListener('click', handleModalClick);
    state.dom.modalRoot.addEventListener('input', handleModalInput);
    state.dom.modalRoot.addEventListener('change', handleModalInput);
    state.dom.modalRoot.addEventListener('keydown', handleDurationKeydown, true);
    state.dom.modalRoot.addEventListener('paste', handleDurationPaste, true);
    state.dom.modalRoot.addEventListener('focusin', handleModalFocusIn);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && state.dom.modalRoot.innerHTML.trim()) closeModal();
    });
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = form.email.value.trim();
    const password = form.password.value;
    const submitButton = form.querySelector('button[type="submit"]');

    if (!email || !password) {
      showToast('Enter both email and password.', 'error', 'Missing fields');
      return;
    }

    try {
      toggleButton(submitButton, true, 'Signing in...');
      const result = await state.client.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
    } catch (error) {
      showToast(normalizeError(error), 'error', 'Sign-in failed');
    } finally {
      toggleButton(submitButton, false, 'Sign in');
    }
  }

  async function applySession(session) {
    state.session = session;
    state.user = session.user;

    state.dom.topUserLabel.textContent = session.user.email || 'Signed in';
    state.dom.authStatusPill.textContent = 'Connected';

    try {
      await loadAllData();
      showApp();
      setView(state.activeView);
      showToast('Your study data is loaded from the real Supabase schema.', 'success', 'Signed in');
    } catch (error) {
      showToast(normalizeError(error), 'error', 'Load failed');
      showLogin();
    }
  }

  async function loadAllData() {
    await Promise.all([loadMetadata(), loadEntriesData()]);
  }

  async function loadMetadata() {
    const [catalogRes, templateRes, fieldsRes] = await Promise.all([
      state.client
        .from(APP.views.studyCatalog)
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true }),
      state.client
        .from(APP.tables.formTemplates)
        .select('*')
        .eq('is_active', true)
        .order('template_key', { ascending: true }),
      state.client
        .from(APP.tables.formTemplateFields)
        .select('*')
        .order('display_order', { ascending: true })
    ]);

    if (catalogRes.error) throw catalogRes.error;
    if (templateRes.error) throw templateRes.error;
    if (fieldsRes.error) throw fieldsRes.error;

    state.catalog = catalogRes.data || [];
    state.templatesByKey = new Map((templateRes.data || []).map((template) => [template.template_key, template]));
    state.templateFieldsByKey = groupTemplateFields(templateRes.data || [], fieldsRes.data || []);

    state.dom.heroTopicCount.textContent = String(state.catalog.length || 0);
    state.dom.catalogCount.textContent = String(state.catalog.length || 0);
  }

  async function loadEntriesData() {
    const sessionsRes = await state.client
      .from(APP.tables.activitySessions)
      .select('*')
      .eq('user_id', state.user.id)
      .order('created_at', { ascending: false });

    if (sessionsRes.error) throw sessionsRes.error;

    state.raw.sessions = sessionsRes.data || [];
    const sessionIds = state.raw.sessions.map((row) => row.id);

    if (!sessionIds.length) {
      state.raw.revisions = [];
      state.raw.tests = [];
      state.raw.missedQuestions = [];
      state.raw.videos = [];
      state.raw.readings = [];
      state.entries = [];
      state.dom.topEntryCount.textContent = '0';
      return;
    }

    const [revisionRes, testRes, videoRes, readingRes] = await Promise.all([
      state.client.from(APP.tables.revisionEntries).select('*').in('session_id', sessionIds).order('created_at', { ascending: false }),
      state.client.from(APP.tables.testAttempts).select('*').in('session_id', sessionIds).order('created_at', { ascending: false }),
      state.client.from(APP.tables.videoEntries).select('*').in('session_id', sessionIds).order('created_at', { ascending: false }),
      state.client.from(APP.tables.readingEntries).select('*').in('session_id', sessionIds).order('created_at', { ascending: false })
    ]);

    if (revisionRes.error) throw revisionRes.error;
    if (testRes.error) throw testRes.error;
    if (videoRes.error) throw videoRes.error;
    if (readingRes.error) throw readingRes.error;

    state.raw.revisions = revisionRes.data || [];
    state.raw.tests = testRes.data || [];
    state.raw.videos = videoRes.data || [];
    state.raw.readings = readingRes.data || [];

    const attemptIds = state.raw.tests.map((row) => row.id);
    if (attemptIds.length) {
      const missedRes = await state.client
        .from(APP.tables.missedQuestions)
        .select('*')
        .in('test_attempt_id', attemptIds)
        .order('created_at', { ascending: false });
      if (missedRes.error) throw missedRes.error;
      state.raw.missedQuestions = missedRes.data || [];
    } else {
      state.raw.missedQuestions = [];
    }

    state.entries = buildEntries();
    state.dom.topEntryCount.textContent = String(state.entries.length || 0);
  }

  function buildEntries() {
    const catalogById = new Map(state.catalog.map((item) => [item.id, item]));
    const revisionBySession = new Map(state.raw.revisions.map((row) => [row.session_id, row]));
    const testBySession = new Map(state.raw.tests.map((row) => [row.session_id, row]));
    const videoBySession = new Map(state.raw.videos.map((row) => [row.session_id, row]));
    const readingBySession = new Map(state.raw.readings.map((row) => [row.session_id, row]));

    const missedByAttempt = new Map();
    state.raw.missedQuestions.forEach((row) => {
      if (!missedByAttempt.has(row.test_attempt_id)) missedByAttempt.set(row.test_attempt_id, []);
      missedByAttempt.get(row.test_attempt_id).push(row);
    });

    return (state.raw.sessions || [])
      .map((session) => {
        const item = catalogById.get(session.study_item_id);
        if (!item) return null;

        let child = null;
        let missedRows = [];
        if (item.activity_type === 'revision') child = revisionBySession.get(session.id);
        if (item.activity_type === 'test') {
          child = testBySession.get(session.id);
          missedRows = child ? (missedByAttempt.get(child.id) || []).slice().sort((a, b) => a.question_number - b.question_number) : [];
        }
        if (item.activity_type === 'video') child = videoBySession.get(session.id);
        if (item.activity_type === 'reading') child = readingBySession.get(session.id);

        if (!child) return null;

        const metrics = buildEntryMetrics(item.activity_type, child, missedRows);
        return {
          id: session.id,
          session,
          item,
          child,
          missedRows,
          metrics,
          createdAt: session.created_at,
          sessionDate: session.session_date
        };
      })
      .filter(Boolean)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  function buildEntryMetrics(activityType, child, missedRows) {
    if (activityType === 'revision') {
      const completionPercent = child.target_count_snapshot > 0
        ? round2((child.completed_count / child.target_count_snapshot) * 100)
        : null;
      const status = child.completed_count === 0
        ? 'Not started'
        : child.completed_count >= child.target_count_snapshot
          ? 'Completed'
          : 'Partial';
      return { completionPercent, status };
    }

    if (activityType === 'test') {
      const attemptedCount = safeInt(child.right_count) + safeInt(child.wrong_count) + safeInt(child.skipped_count);
      const accuracyDenominator = safeInt(child.right_count) + safeInt(child.wrong_count);
      const accuracyPercent = accuracyDenominator > 0
        ? round2((safeInt(child.right_count) / accuracyDenominator) * 100)
        : null;
      const scorePercent = child.max_marks && child.marks_obtained !== null && child.marks_obtained !== undefined
        ? round2((Number(child.marks_obtained) / Number(child.max_marks)) * 100)
        : null;
      return {
        attemptedCount,
        accuracyPercent,
        scorePercent,
        missedCount: missedRows.length,
        unresolvedTotal: safeInt(child.wrong_count) + safeInt(child.skipped_count) + safeInt(child.unseen_count)
      };
    }

    if (activityType === 'video') {
      const completionPercent = child.total_videos_snapshot > 0
        ? round2((child.watched_videos / child.total_videos_snapshot) * 100)
        : null;
      const status = child.watched_videos === 0
        ? 'Not started'
        : child.watched_videos >= child.total_videos_snapshot
          ? 'Completed'
          : 'Partial';
      return { completionPercent, status };
    }

    if (activityType === 'reading') {
      return { status: humanizeSnakeCase(child.reading_state) };
    }

    return {};
  }

  function setView(viewName) {
    state.activeView = viewName;

    document.querySelectorAll('.nav-item').forEach((button) => {
      button.classList.toggle('active', button.dataset.view === viewName);
    });

    Object.entries(state.dom.views).forEach(([name, element]) => {
      element.classList.toggle('active', name === viewName);
    });

    state.dom.viewTitle.textContent = VIEW_META[viewName]?.title || APP.appName || 'Study Pulse Pro';
    state.dom.viewSubtitle.textContent = VIEW_META[viewName]?.subtitle || '';
    renderCurrentView();
  }

  function renderCurrentView() {
    if (state.activeView === 'dashboard') renderDashboard();
    if (state.activeView === 'results') renderResults();
    if (state.activeView === 'performance') renderPerformance();
    if (state.activeView === 'account') renderAccount();
  }


function renderDashboard() {
  const root = state.dom.views.dashboard;
  const platforms = ['all', ...new Set(state.catalog.map((item) => item.platform_name))];
  const items = state.catalog.filter((item) => {
    const searchText = `${item.full_path} ${item.display_name} ${item.platform_name} ${item.main_category || ''} ${item.sub_category || ''} ${item.activity_type} ${item.template_key || ''}`.toLowerCase();
    const matchesSearch = !state.filters.dashboardSearch || searchText.includes(state.filters.dashboardSearch.toLowerCase());
    const matchesPlatform = state.filters.dashboardPlatform === 'all' || item.platform_name === state.filters.dashboardPlatform;
    const matchesActivity = state.filters.dashboardActivity === 'all' || item.activity_type === state.filters.dashboardActivity;
    return matchesSearch && matchesPlatform && matchesActivity;
  });

  const filtered = items.slice().sort((a, b) => {
    const sortKey = state.filters.dashboardSort || 'recommended';
    if (sortKey === 'platform_az') return a.platform_name.localeCompare(b.platform_name) || a.full_path.localeCompare(b.full_path);
    if (sortKey === 'activity') return a.activity_type.localeCompare(b.activity_type) || a.full_path.localeCompare(b.full_path);
    if (sortKey === 'name_az') return a.full_path.localeCompare(b.full_path);
    return (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.full_path.localeCompare(b.full_path);
  });

  const itemEntries = buildEntriesByStudyItemMap();
  const statsByActivity = countByActivityType(state.entries);

  root.innerHTML = `
    <div class="stack-block wide-panel">
      <section class="panel glass">
        <div class="dashboard-top-grid">
          <div class="dashboard-stat-card">
            <small>How this works</small>
            <strong>Raw-facts activity entry</strong>
            <p class="muted" style="margin-top:10px">
              Select the exact study item first. The item decides the activity type, the right form,
              the right validations, and the correct child table. This is not a generic form.
            </p>
            <div class="kpi-inline">
              <span class="chip"><strong>${state.catalog.length}</strong> study items</span>
              <span class="chip"><strong>${state.entries.length}</strong> saved entries</span>
              <span class="chip"><strong>${statsByActivity.test}</strong> test sessions</span>
              <span class="chip"><strong>${statsByActivity.revision + statsByActivity.video}</strong> progress sessions</span>
            </div>
          </div>
        </div>

        <div class="search-bar" style="margin-top:18px">
          <input id="dashboardSearch" type="text" placeholder="Search platform, topic, activity, or full path..." value="${escapeHtml(state.filters.dashboardSearch)}" style="min-width:280px;flex:1" />
          <select id="dashboardPlatformFilter">
            ${platforms.map((platform) => `<option value="${escapeHtml(platform)}" ${platform === state.filters.dashboardPlatform ? 'selected' : ''}>${platform === 'all' ? 'All platforms' : escapeHtml(platform)}</option>`).join('')}
          </select>
          <select id="dashboardActivityFilter">
            ${['all', 'revision', 'test', 'video', 'reading'].map((activity) => `<option value="${activity}" ${activity === state.filters.dashboardActivity ? 'selected' : ''}>${activity === 'all' ? 'All activity types' : humanizeSnakeCase(activity)}</option>`).join('')}
          </select>
          <select id="dashboardSortFilter">
            ${[
              ['recommended', 'Recommended order'],
              ['name_az', 'Name A–Z'],
              ['platform_az', 'Platform A–Z'],
              ['activity', 'Activity type']
            ].map(([value, label]) => `<option value="${value}" ${value === state.filters.dashboardSort ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </div>

        <div class="helper-bar" style="margin-top:14px">
          <span class="helper-note">Only the required raw facts for the selected activity are shown.</span>
          <span class="helper-note">Date and timestamps are automatic and never asked.</span>
          <span class="helper-note">Test entries store only wrong, skipped, and unseen questions.</span>
        </div>
      </section>

      <section class="topic-list-grid" id="dashboardTopicList">
        ${filtered.map((item) => renderStudyItemCard(item, itemEntries)).join('') || `<div class="empty-state">No study items matched your current filters.</div>`}
      </section>
    </div>
  `;

  root.querySelector('#dashboardSearch')?.addEventListener('input', (event) => {
    state.filters.dashboardSearch = event.target.value;
    renderDashboard();
  });
  root.querySelector('#dashboardPlatformFilter')?.addEventListener('change', (event) => {
    state.filters.dashboardPlatform = event.target.value;
    renderDashboard();
  });
  root.querySelector('#dashboardActivityFilter')?.addEventListener('change', (event) => {
    state.filters.dashboardActivity = event.target.value;
    renderDashboard();
  });
  root.querySelector('#dashboardSortFilter')?.addEventListener('change', (event) => {
    state.filters.dashboardSort = event.target.value;
    renderDashboard();
  });

  root.querySelectorAll('[data-open-form]').forEach((button) => {
    button.addEventListener('click', () => openStudyItemForm(button.dataset.openForm));
  });

  root.querySelectorAll('[data-open-entry-detail]').forEach((button) => {
    button.addEventListener('click', () => openEntryDetail(button.dataset.openEntryDetail));
  });
}

function renderStudyItemCard(item, itemEntries) {
  const entriesForItem = itemEntries.get(item.id) || [];
  const lastEntry = entriesForItem[0];
  const helperParts = [];
  if (item.form_title && item.form_title !== humanizeSnakeCase(item.activity_type)) helperParts.push(item.form_title);
  if (item.target_count) helperParts.push(`Target ${item.target_count}`);

  const chips = [];
  if (lastEntry) {
    if (item.activity_type === 'test') {
      chips.push(`<span class="chip"><strong>${lastEntry.child.total_questions ?? '—'}</strong> questions</span>`);
      if (lastEntry.metrics.accuracyPercent !== null) chips.push(`<span class="chip"><strong>${lastEntry.metrics.accuracyPercent}%</strong> accuracy</span>`);
      if (lastEntry.metrics.scorePercent !== null) chips.push(`<span class="chip"><strong>${lastEntry.metrics.scorePercent}%</strong> score</span>`);
    }
    if (item.activity_type === 'revision') {
      chips.push(`<span class="chip"><strong>${lastEntry.child.completed_count}/${lastEntry.child.target_count_snapshot}</strong> completed</span>`);
      if (lastEntry.metrics.completionPercent !== null) chips.push(`<span class="chip"><strong>${lastEntry.metrics.completionPercent}%</strong> progress</span>`);
    }
    if (item.activity_type === 'video') {
      chips.push(`<span class="chip"><strong>${lastEntry.child.watched_videos}/${lastEntry.child.total_videos_snapshot}</strong> watched</span>`);
      if (lastEntry.metrics.completionPercent !== null) chips.push(`<span class="chip"><strong>${lastEntry.metrics.completionPercent}%</strong> completion</span>`);
    }
    if (item.activity_type === 'reading') {
      chips.push(`<span class="chip"><strong>${escapeHtml(humanizeSnakeCase(lastEntry.child.reading_state))}</strong> status</span>`);
      chips.push(`<span class="chip"><strong>${escapeHtml(formatDuration(lastEntry.child.time_spent_seconds))}</strong> time</span>`);
    }
  }

  return `
    <article class="topic-card">
      <div class="topic-head">
        <div class="topic-head-main">
          <div class="topic-icon">${escapeHtml(item.platform_icon || '📘')}</div>
          <div class="topic-meta">
            <h3 class="topic-title">${escapeHtml(item.full_path)}</h3>
            <div class="topic-sub">
              <span class="badge">${escapeHtml(item.platform_name)}</span>
              <span class="badge">${escapeHtml(humanizeSnakeCase(item.activity_type))}</span>
              ${item.form_title ? `<span class="badge">${escapeHtml(item.form_title)}</span>` : ''}
              <span class="badge ${lastEntry ? 'success' : 'warn'}">${lastEntry ? `Last saved ${escapeHtml(formatDate(lastEntry.sessionDate || lastEntry.createdAt))}` : 'No entry yet'}</span>
            </div>
            <p class="muted small">${escapeHtml(item.short_description || item.form_description || 'Open the correct activity form and save only raw facts.')}</p>
            ${chips.length ? `<div class="entry-summary-grid">${chips.join('')}</div>` : ''}
          </div>
        </div>
        <div class="topic-actions">
          <button class="topic-toggle" type="button" data-open-form="${item.id}">Open entry form</button>
          <span class="muted">${escapeHtml(helperParts.join(' • '))}</span>
          ${lastEntry ? `<button class="btn btn-soft btn-sm" type="button" data-open-entry-detail="${lastEntry.id}">Latest entry</button>` : ''}
        </div>
      </div>
    </article>
  `;
}

function renderResults() {

    const root = state.dom.views.results;
    const filtered = state.entries.filter((entry) => {
      const searchText = `${entry.item.full_path} ${entry.item.platform_name} ${entry.item.activity_type} ${JSON.stringify(entry.child)}`.toLowerCase();
      const matchesSearch = !state.filters.resultsSearch || searchText.includes(state.filters.resultsSearch.toLowerCase());
      const matchesActivity = state.filters.resultsActivity === 'all' || entry.item.activity_type === state.filters.resultsActivity;
      return matchesSearch && matchesActivity;
    }).slice().sort((a, b) => {
      const sortKey = state.filters.resultsSort || 'newest';
      if (sortKey === 'oldest') return new Date(a.createdAt) - new Date(b.createdAt);
      if (sortKey === 'platform_az') return a.item.platform_name.localeCompare(b.item.platform_name) || a.item.full_path.localeCompare(b.item.full_path);
      if (sortKey === 'activity') return a.item.activity_type.localeCompare(b.item.activity_type) || a.item.full_path.localeCompare(b.item.full_path);
      if (sortKey === 'name_az') return a.item.full_path.localeCompare(b.item.full_path);
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    root.innerHTML = `
      <div class="view-shell card glass-panel">
        <div class="section-head">
          <div>
            <span class="eyebrow">Saved activity sessions</span>
            <h3>Results from the real database</h3>
            <p>
              These rows are reconstructed from <code>activity_sessions</code> and the linked child tables.
              No fake combined table is used.
            </p>
          </div>
        </div>

        <div class="filter-panel">
          <div class="filter-grid">
            <label class="field">
              <span>Search results</span>
              <input id="resultsSearchInput" class="search-input" type="text" placeholder="Search by platform, item path, or saved facts..." value="${escapeHtml(state.filters.resultsSearch)}" />
            </label>
            <label class="field">
              <span>Activity type</span>
              <select id="resultsActivitySelect">
                ${['all', 'revision', 'test', 'video', 'reading'].map((activity) => `<option value="${activity}" ${activity === state.filters.resultsActivity ? 'selected' : ''}>${activity === 'all' ? 'All activity types' : humanizeSnakeCase(activity)}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span>Sort</span>
              <select id="resultsSortSelect">
                ${[
                  ['newest', 'Newest first'],
                  ['oldest', 'Oldest first'],
                  ['name_az', 'Name A–Z'],
                  ['platform_az', 'Platform A–Z'],
                  ['activity', 'Activity type']
                ].map(([value, label]) => `<option value="${value}" ${value === state.filters.resultsSort ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
            </label>
            <div class="helper-note">
              ${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'} shown.
              Tests display missed-question counts separately from overall attempt facts.
            </div>
          </div>
        </div>

        ${filtered.length ? `<div class="entry-grid">${filtered.map(renderResultCard).join('')}</div>` : renderEmptyState('No saved entries match the current filter.', 'Save a new activity or change the search/activity filter.')}
      </div>
    `;

    root.querySelector('#resultsSearchInput')?.addEventListener('input', (event) => {
      state.filters.resultsSearch = event.target.value;
      renderResults();
    });

    root.querySelector('#resultsActivitySelect')?.addEventListener('change', (event) => {
      state.filters.resultsActivity = event.target.value;
      renderResults();
    });

    root.querySelector('#resultsSortSelect')?.addEventListener('change', (event) => {
      state.filters.resultsSort = event.target.value;
      renderResults();
    });

    root.querySelectorAll('[data-open-entry-detail]').forEach((button) => {
      button.addEventListener('click', () => openEntryDetail(button.dataset.openEntryDetail));
    });
  }

  function renderResultCard(entry) {
    return `
      <article class="entry-card">
        <div class="entry-card-head">
          <div>
            <span class="activity-pill ${entry.item.activity_type}">${humanizeSnakeCase(entry.item.activity_type)}</span>
            <h4>${escapeHtml(entry.item.full_path)}</h4>
            <p class="muted-line">${escapeHtml(entry.item.platform_name)} • ${formatDateTime(entry.createdAt)}</p>
          </div>
          <button class="btn btn-secondary" type="button" data-open-entry-detail="${entry.id}">Details</button>
        </div>

        <div class="entry-summary">
          ${renderSummaryPills(entry).join('')}
        </div>
      </article>
    `;
  }

  function renderSummaryPills(entry) {
    const pills = [];

    if (entry.item.activity_type === 'revision') {
      pills.push(summaryPill('Completed', `${entry.child.completed_count}/${entry.child.target_count_snapshot}`));
      pills.push(summaryPill('Completion', entry.metrics.completionPercent !== null ? `${entry.metrics.completionPercent}%` : '—'));
      pills.push(summaryPill('Status', entry.metrics.status || '—'));
      pills.push(summaryPill('Confidence', entry.child.confidence_level ?? '—'));
    }

    if (entry.item.activity_type === 'test') {
      pills.push(summaryPill('Questions', entry.child.total_questions));
      pills.push(summaryPill('Marks', entry.child.marks_obtained !== null && entry.child.marks_obtained !== undefined
        ? `${formatMaybeDecimal(entry.child.marks_obtained)}${entry.child.max_marks ? ` / ${formatMaybeDecimal(entry.child.max_marks)}` : ''}`
        : (entry.child.max_marks ? `Max ${formatMaybeDecimal(entry.child.max_marks)}` : '—')));
      pills.push(summaryPill('Accuracy', entry.metrics.accuracyPercent !== null ? `${entry.metrics.accuracyPercent}%` : '—'));
      pills.push(summaryPill('Missed rows', entry.missedRows.length));
    }

    if (entry.item.activity_type === 'video') {
      pills.push(summaryPill('Watched', `${entry.child.watched_videos}/${entry.child.total_videos_snapshot}`));
      pills.push(summaryPill('Completion', entry.metrics.completionPercent !== null ? `${entry.metrics.completionPercent}%` : '—'));
      pills.push(summaryPill('Status', entry.metrics.status || '—'));
      pills.push(summaryPill('Time', formatDuration(entry.child.time_spent_seconds)));
    }

    if (entry.item.activity_type === 'reading') {
      pills.push(summaryPill('Reading state', humanizeSnakeCase(entry.child.reading_state)));
      pills.push(summaryPill('Time', formatDuration(entry.child.time_spent_seconds)));
      pills.push(summaryPill('Session date', formatDate(entry.sessionDate)));
      pills.push(summaryPill('Notes', entry.child.notes ? 'Added' : 'None'));
    }

    return pills;
  }


function renderPerformance() {
  const root = state.dom.views.performance;
  const testEntries = state.entries.filter((entry) => entry.item.activity_type === 'test');
  const platformCounts = {};
  state.entries.forEach((entry) => {
    const key = entry.item.platform_name || 'Other';
    platformCounts[key] = (platformCounts[key] || 0) + 1;
  });
  const activityCounts = countByActivityType(state.entries);
  const recentAccuracy = testEntries
    .filter((entry) => entry.metrics.accuracyPercent !== null && entry.metrics.accuracyPercent !== undefined)
    .slice(0, 12)
    .reverse();
  const avgAccuracy = average(testEntries.map((entry) => entry.metrics.accuracyPercent).filter(isFiniteNumber));
  const completionEntries = state.entries.filter((entry) => ['revision', 'video'].includes(entry.item.activity_type) && entry.metrics.completionPercent !== null && entry.metrics.completionPercent !== undefined);
  const avgCompletion = average(completionEntries.map((entry) => entry.metrics.completionPercent).filter(isFiniteNumber));

  const tableRows = Object.entries(platformCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, count]) => `<tr><td>${escapeHtml(name)}</td><td>${escapeHtml(String(count))}</td></tr>`)
    .join('');

  root.innerHTML = `
    <div class="stack-block">
      <section class="panel glass">
        <div class="stat-grid">
          <div class="stat-card"><small>Total saved entries</small><strong>${state.entries.length}</strong></div>
          <div class="stat-card"><small>Average test accuracy</small><strong>${avgAccuracy !== null ? `${avgAccuracy}%` : '—'}</strong></div>
          <div class="stat-card"><small>Average completion</small><strong>${avgCompletion !== null ? `${avgCompletion}%` : '—'}</strong></div>
          <div class="stat-card"><small>Platforms used</small><strong>${Object.keys(platformCounts).length}</strong></div>
        </div>
        <div class="helper-bar" style="margin-top:14px">
          <span class="helper-note">Accuracy, score %, attempted counts, and completion % are derived in UI from raw saved facts.</span>
          <span class="helper-note">Nothing here is stored as repeated raw database values.</span>
        </div>
      </section>

      <section class="chart-grid">
        <article class="chart-card"><h3>Entries by platform</h3><canvas id="chartPlatform"></canvas></article>
        <article class="chart-card"><h3>Recent accuracy trend</h3><canvas id="chartAccuracy"></canvas></article>
        <article class="chart-card"><h3>Activity type mix</h3><canvas id="chartSource"></canvas></article>
        <article class="chart-card"><h3>Top activity lanes</h3>
          <table class="topics-table" style="margin-top:12px">
            <thead><tr><th>Platform</th><th>Entries</th></tr></thead>
            <tbody>${tableRows || '<tr><td colspan="2">No data yet.</td></tr>'}</tbody>
          </table>
        </article>
      </section>
    </div>
  `;

  destroyCharts();
  createChart('chartPlatform', 'bar', {
    labels: Object.keys(platformCounts),
    datasets: [{ label: 'Entries', data: Object.values(platformCounts) }]
  });
  createChart('chartAccuracy', 'line', {
    labels: recentAccuracy.map((entry) => formatDate(entry.sessionDate)),
    datasets: [{ label: 'Accuracy %', data: recentAccuracy.map((entry) => Number(entry.metrics.accuracyPercent || 0)), tension: 0.35 }]
  });
  createChart('chartSource', 'doughnut', {
    labels: ['Revision', 'Test', 'Video', 'Reading'],
    datasets: [{ label: 'Entry types', data: [activityCounts.revision, activityCounts.test, activityCounts.video, activityCounts.reading] }]
  });
}


function renderAccount() {
  const root = state.dom.views.account;
  const activityCounts = countByActivityType(state.entries);
  const isProjectAdmin = Boolean(state.user?.email && state.user.email.toLowerCase() === 'sam@gmail.com');

  root.innerHTML = `
    <div class="account-grid">
      <section class="panel glass">
        <h3>Account</h3>
        <div class="info-list">
          <div class="info-row"><span class="muted">Email</span><strong>${escapeHtml(state.user?.email || '—')}</strong></div>
          <div class="info-row"><span class="muted">User ID</span><strong>${escapeHtml(state.user?.id || '—')}</strong></div>
          <div class="info-row"><span class="muted">Catalog rows</span><strong>${state.catalog.length}</strong></div>
          <div class="info-row"><span class="muted">Saved entries</span><strong>${state.entries.length}</strong></div>
        </div>
        <div class="helper-bar" style="margin-top:18px">
          <button class="btn btn-danger" type="button" id="signOutBtn">Sign out</button>
        </div>
      </section>

      <section class="panel glass">
        <h3>Schema model</h3>
        <div class="code-box">activity_sessions
revision_entries
test_attempts
missed_questions
video_entries
reading_entries
v_study_item_catalog
v_revision_entry_metrics
v_test_attempt_metrics
v_video_entry_metrics</div>
        <div class="simple-note" style="margin-top:14px">This frontend uses the public client configuration only. Service-role and secret keys are intentionally not embedded in browser code.</div>
      </section>

      <section class="panel glass">
        <h3>Current activity mix</h3>
        <div class="info-list">
          <div class="info-row"><span class="muted">Revision</span><strong>${activityCounts.revision}</strong></div>
          <div class="info-row"><span class="muted">Test</span><strong>${activityCounts.test}</strong></div>
          <div class="info-row"><span class="muted">Video</span><strong>${activityCounts.video}</strong></div>
          <div class="info-row"><span class="muted">Reading</span><strong>${activityCounts.reading}</strong></div>
        </div>
      </section>

      <section class="panel glass">
        <h3>Admin quick entry</h3>
        <p class="muted">Choose any study item and open the exact required form. The selected item still controls the activity type and required fields.</p>
        <div class="helper-bar" style="margin-top:14px;flex-direction:column;align-items:stretch">
          <select id="adminQuickItemSelect">
            <option value="">Select a study item</option>
            ${state.catalog.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.full_path)}</option>`).join('')}
          </select>
          <div class="chip-row">
            <span class="chip"><strong>${isProjectAdmin ? 'Admin access' : 'User mode'}</strong></span>
            <span class="chip">Opens the same raw-facts entry form</span>
          </div>
          <button class="btn btn-primary" type="button" id="adminQuickOpenBtn">Open selected entry form</button>
        </div>
      </section>
    </div>
  `;

  root.querySelector('#signOutBtn')?.addEventListener('click', handleSignOut);
  root.querySelector('#adminQuickOpenBtn')?.addEventListener('click', () => {
    const value = root.querySelector('#adminQuickItemSelect')?.value;
    if (!value) {
      showToast('Select a study item first.', 'error', 'Item required');
      return;
    }
    openStudyItemForm(value);
  });
}

function createChart(canvasId, type, data) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return;
  state.charts[canvasId] = new Chart(canvas, {
    type,
    data,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#dfe8ff' } } },
      scales: type === 'doughnut' ? {} : {
        x: { ticks: { color: '#aeb8d6' }, grid: { color: 'rgba(255,255,255,.06)' } },
        y: { ticks: { color: '#aeb8d6' }, grid: { color: 'rgba(255,255,255,.06)' }, beginAtZero: true }
      }
    }
  });
}

async function handleSignOut() {
    try {
      await state.client.auth.signOut();
      showToast('You have been signed out.', 'info', 'Signed out');
    } catch (error) {
      showToast(normalizeError(error), 'error', 'Sign-out failed');
    }
  }


function openStudyItemForm(itemId) {
  const item = state.catalog.find((catalogItem) => catalogItem.id === itemId);
  if (!item) {
    showToast('The selected study item could not be found.', 'error', 'Item missing');
    return;
  }

  const sessionFields = getVisibleFields(item, 'session');
  const canCaptureMissed = item.activity_type === 'test' && shouldCaptureMissedQuestions(item);
  const latestEntry = state.entries.find((entry) => entry.item.id === item.id);

  openModal(`
    <div class="modal-shell entry-modal-shell">
      <div class="modal-head">
        <div>
          <span class="eyebrow">${escapeHtml(item.platform_name)} • ${escapeHtml(humanizeSnakeCase(item.activity_type))}</span>
          <h3>${escapeHtml(item.full_path)}</h3>
          <p class="muted">${escapeHtml(item.form_description || 'Enter only the raw facts that belong to this activity.')}</p>
        </div>
        <button class="modal-icon-btn" type="button" data-close-modal aria-label="Close form">×</button>
      </div>

      <div class="chip-row modal-chip-row">
        <span class="chip"><strong>${escapeHtml(item.platform_name)}</strong></span>
        <span class="chip"><strong>${escapeHtml(item.form_title || humanizeSnakeCase(item.template_key))}</strong></span>
        ${item.target_count ? `<span class="chip"><strong>Target ${escapeHtml(String(item.target_count))}</strong></span>` : ''}
        <span class="chip"><strong>${latestEntry ? `Last saved ${escapeHtml(formatDate(latestEntry.sessionDate || latestEntry.createdAt))}` : 'No entry yet'}</strong></span>
      </div>

      <form id="activityForm" class="topic-form modal-form" data-item-id="${escapeHtml(item.id)}">
        <div class="helper-bar">
          <span class="helper-note">Session date and timestamps are automatic.</span>
          <span class="helper-note">Derived values are shown for guidance only and are not stored as raw columns.</span>
        </div>

        <div id="formOverview" class="entry-summary-grid">${renderFormOverview(item, {})}</div>

        <div class="form-title-block modal-form-title">
          <strong>${escapeHtml(item.form_title || 'Activity form')}</strong>
          <span class="muted small">${escapeHtml(item.short_description || 'The selected study item decides which raw facts belong here.')}</span>
        </div>

        <div class="form-grid">
          ${sessionFields.map((fieldDef) => renderSessionField(item, fieldDef)).join('')}
        </div>

        ${canCaptureMissed ? `
          <section class="issue-shell">
            <div class="issue-toolbar">
              <div>
                <strong>Missed question details only</strong>
                <div class="muted small">Store only wrong, skipped, and unseen questions. Do not add correct questions.</div>
              </div>
              <button class="btn btn-soft btn-sm" type="button" data-add-missed-row>Add missed question</button>
            </div>
            <div id="missedQuestionsList" class="issue-list"></div>
            <div class="simple-note">Suggested rows = wrong + skipped + unseen, but you can still save even if you do not fill them all right now.</div>
          </section>
        ` : ''}

        <div class="divider"></div>
        <div class="helper-bar">
          <button id="saveActivityBtn" class="btn btn-primary" type="submit">Save activity</button>
          <button class="btn btn-soft" type="button" data-close-modal>Cancel</button>
          <span class="muted">Save flow: activity_sessions → correct child table${canCaptureMissed ? ' → missed_questions' : ''}</span>
        </div>
      </form>
    </div>
  `, { className: 'entry-form-modal' });

  const form = document.getElementById('activityForm');
  applySessionFieldDefaults(form, item, sessionFields);
  form?.addEventListener('submit', handleActivitySave);
  syncFormOverviewFromDom(item, form);

  const firstField = form?.querySelector('input:not([type="hidden"]):not([readonly]), textarea, select');
  requestAnimationFrame(() => firstField?.focus?.({ preventScroll: true }));
}

function renderSessionField(item, fieldDef) {
    const name = `field:${fieldDef.field_key}`;
    const isFullSpan = fieldDef.input_type === 'textarea' || fieldDef.field_key === 'result_notes' || fieldDef.field_key === 'notes' || fieldDef.field_key === 'mistake_notes';
    const helper = fieldDef.helper_text || '';
    const requiredMark = fieldDef.required ? ' *' : '';
    const defaultValue = getDefaultFieldValue(item, fieldDef);

    if (fieldDef.input_type === 'textarea') {
      return `
        <label class="field ${isFullSpan ? 'full-span' : ''}">
          <span>${escapeHtml(fieldDef.show_label)}${requiredMark}</span>
          <textarea name="${escapeHtml(name)}" data-field-key="${escapeHtml(fieldDef.field_key)}" ${fieldDef.required ? 'required' : ''} placeholder="${escapeHtml(helper || fieldDef.show_label)}">${escapeHtml(defaultValue ?? '')}</textarea>
          ${helper ? `<small>${escapeHtml(helper)}</small>` : ''}
        </label>
      `;
    }

    if (fieldDef.input_type === 'select') {
      const options = getFieldOptions(fieldDef, item);
      return `
        <label class="field ${isFullSpan ? 'full-span' : ''}">
          <span>${escapeHtml(fieldDef.show_label)}${requiredMark}</span>
          <select name="${escapeHtml(name)}" data-field-key="${escapeHtml(fieldDef.field_key)}" ${fieldDef.required ? 'required' : ''}>
            <option value="">Select</option>
            ${options.map((option) => {
              const optionValue = String(option);
              const selected = String(defaultValue ?? '') === optionValue ? 'selected' : '';
              return `<option value="${escapeHtml(optionValue)}" ${selected}>${escapeHtml(humanizeSnakeCase(optionValue))}</option>`;
            }).join('')}
          </select>
          ${helper ? `<small>${escapeHtml(helper)}</small>` : ''}
        </label>
      `;
    }

    if (fieldDef.input_type === 'duration') {
      return `
        <label class="field">
          <span>${escapeHtml(fieldDef.show_label)}${requiredMark}</span>
          <input
            type="text"
            name="${escapeHtml(name)}"
            value="${escapeHtml(defaultValue ?? '')}"
            data-field-key="${escapeHtml(fieldDef.field_key)}"
            data-duration="true"
            inputmode="numeric"
            maxlength="8"
            autocomplete="off"
            ${fieldDef.required ? 'required' : ''}
            placeholder="00:00:00"
          />
          ${helper ? `<small>${escapeHtml(helper)}</small>` : ''}
        </label>
      `;
    }

    if (fieldDef.input_type === 'number') {
      const step = DECIMAL_KEYS.has(fieldDef.field_key) ? '0.01' : '1';
      const min = fieldDef.field_key === 'marks_received' ? '' : 'min="0"';
      return `
        <label class="field">
          <span>${escapeHtml(fieldDef.show_label)}${requiredMark}</span>
          <input
            type="number"
            name="${escapeHtml(name)}"
            value="${escapeHtml(defaultValue ?? '')}"
            data-field-key="${escapeHtml(fieldDef.field_key)}"
            step="${step}"
            ${min}
            ${fieldDef.required ? 'required' : ''}
            placeholder="${escapeHtml(helper || fieldDef.show_label)}"
          />
          ${helper ? `<small>${escapeHtml(helper)}</small>` : ''}
        </label>
      `;
    }

    return `
      <label class="field">
        <span>${escapeHtml(fieldDef.show_label)}${requiredMark}</span>
        <input
          type="text"
          name="${escapeHtml(name)}"
          value="${escapeHtml(defaultValue ?? '')}"
          data-field-key="${escapeHtml(fieldDef.field_key)}"
          ${fieldDef.required ? 'required' : ''}
          placeholder="${escapeHtml(helper || fieldDef.show_label)}"
        />
        ${helper ? `<small>${escapeHtml(helper)}</small>` : ''}
      </label>
    `;
  }

  function applySessionFieldDefaults(form, item, sessionFields) {
    if (!form) return;
    sessionFields.forEach((fieldDef) => {
      const input = form.elements[`field:${fieldDef.field_key}`];
      if (!input) return;
      const defaultValue = getDefaultFieldValue(item, fieldDef);
      if (defaultValue !== null && defaultValue !== undefined && input.value === '') {
        input.value = String(defaultValue);
      }
      if (fieldDef.input_type === 'duration' && input.value) {
        input.value = normalizeDurationInput(input.value);
      }
    });
  }

  function getDefaultFieldValue(item, fieldDef) {
    if (fieldDef.field_key === 'target_count_snapshot' && item.target_count) return item.target_count;
    if (fieldDef.field_key === 'total_videos_snapshot' && item.target_count) return item.target_count;
    return '';
  }

  function handleModalClick(event) {
    const target = event.target;

    if (target.classList.contains('modal-backdrop')) {
      closeModal();
      return;
    }

    const closeButton = target.closest('[data-close-modal]');
    if (closeButton) {
      closeModal();
      return;
    }

    const addMissedButton = target.closest('[data-add-missed-row]');
    if (addMissedButton) {
      const form = document.getElementById('activityForm');
      const item = getModalItem();
      const list = document.getElementById('missedQuestionsList');
      if (!form || !item || !list) return;
      const index = list.querySelectorAll('.issue-card').length + 1;
      list.insertAdjacentHTML('beforeend', renderMissedQuestionRow(item, index));
      syncFormOverviewFromDom(item, form);
      return;
    }

    const removeButton = target.closest('[data-remove-missed-row]');
    if (removeButton) {
      removeButton.closest('.issue-card')?.remove();
      const item = getModalItem();
      const form = document.getElementById('activityForm');
      if (item && form) syncFormOverviewFromDom(item, form);
      return;
    }
  }


function isDurationInput(element) {
  return element instanceof HTMLInputElement && element.matches('[data-duration="true"]');
}

function setDurationInputValue(input, digits) {
  const cleanDigits = String(digits || '').replace(/\D/g, '').slice(-6);
  input.dataset.durationDigits = cleanDigits;
  input.value = normalizeDurationInput(cleanDigits);
  requestAnimationFrame(() => {
    const end = input.value.length;
    try { input.setSelectionRange(end, end); } catch (_error) {}
  });
}

function handleDurationKeydown(event) {
  const input = event.target;
  if (!isDurationInput(input)) return;
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  const allowedKeys = ['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'];
  if (allowedKeys.includes(event.key)) return;

  const existing = (input.dataset.durationDigits || input.value || '').replace(/\D/g, '').slice(-6);

  if (/^[0-9]$/.test(event.key)) {
    event.preventDefault();
    setDurationInputValue(input, `${existing}${event.key}`.slice(-6));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }

  if (event.key === 'Backspace' || event.key === 'Delete') {
    event.preventDefault();
    setDurationInputValue(input, existing.slice(0, -1));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }

  if (event.key === ':') {
    event.preventDefault();
    return;
  }

  if (event.key.length === 1) {
    event.preventDefault();
  }
}

function handleDurationPaste(event) {
  const input = event.target;
  if (!isDurationInput(input)) return;
  const pasted = event.clipboardData?.getData('text') || '';
  event.preventDefault();
  setDurationInputValue(input, pasted);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function handleModalFocusIn(event) {
  const input = event.target;
  if (!isDurationInput(input)) return;
  const existingDigits = String(input.dataset.durationDigits || input.value || '').replace(/\D/g, '').slice(-6);
  if (existingDigits || input.value) {
    input.dataset.durationDigits = existingDigits;
    input.value = normalizeDurationInput(existingDigits || input.value);
  }
}

  function handleModalInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (target.matches('[data-duration="true"]')) {
      const digits = String(target.dataset.durationDigits || target.value || '').replace(/\D/g, '').slice(-6);
      target.dataset.durationDigits = digits;
      target.value = normalizeDurationInput(digits);
    }

    const form = target.closest('#activityForm');
    if (!form) return;
    const item = getModalItem();
    if (!item) return;
    syncFormOverviewFromDom(item, form);
  }

  function getModalItem() {
    const form = document.getElementById('activityForm');
    const itemId = form?.dataset?.itemId;
    return itemId ? state.catalog.find((catalogItem) => catalogItem.id === itemId) : null;
  }

  function renderMissedQuestionRow(item, index) {
    const showQuestionMarks = shouldShowFieldForItem(item, { field_key: 'question_marks', is_required: false, input_type: 'number', show_label: 'Question marks' }, 'missed_question');
    const showQuestionTime = shouldShowFieldForItem(item, { field_key: 'question_time_seconds', is_required: false, input_type: 'duration', show_label: 'Time spent' }, 'missed_question');
    const showQuestionNote = shouldShowFieldForItem(item, { field_key: 'question_note', is_required: false, input_type: 'textarea', show_label: 'Question note' }, 'missed_question');

    return `
      <article class="issue-card" data-missed-row>
        <div class="issue-card-head">
          <div>
            <strong>Missed question ${index}</strong>
            <p>Only wrong, skipped, or unseen questions belong here.</p>
          </div>
          <button class="btn btn-danger" type="button" data-remove-missed-row>Remove</button>
        </div>

        <div class="issue-grid">
          <label class="field">
            <span>Question number *</span>
            <input type="number" min="1" step="1" data-mq="question_number" placeholder="e.g. 17" />
          </label>

          <label class="field">
            <span>Result type *</span>
            <select data-mq="issue_type">
              <option value="">Select</option>
              <option value="wrong">Wrong</option>
              <option value="skipped">Skipped</option>
              <option value="unseen">Unseen</option>
            </select>
          </label>

          <label class="field full-span">
            <span>Question *</span>
            <textarea data-mq="question_text" placeholder="Paste the full question text here"></textarea>
          </label>

          <div class="field full-span">
            <span>Options</span>
            <small>These are converted into <code>options_json</code> automatically.</small>
            <div class="issue-option-grid">
              ${REPEATABLE_TEST_OPTION_KEYS.map((key) => `
                <label class="field">
                  <span>Option ${key}</span>
                  <input type="text" data-mq-option="${key}" placeholder="Option ${key}" />
                </label>
              `).join('')}
            </div>
          </div>

          <label class="field">
            <span>Your answer</span>
            <select data-mq="selected_option_key">
              <option value="">Blank</option>
              ${REPEATABLE_TEST_OPTION_KEYS.map((key) => `<option value="${key}">${key}</option>`).join('')}
            </select>
          </label>

          <label class="field">
            <span>Correct answer</span>
            <select data-mq="correct_option_key">
              <option value="">Unknown</option>
              ${REPEATABLE_TEST_OPTION_KEYS.map((key) => `<option value="${key}">${key}</option>`).join('')}
            </select>
          </label>

          ${showQuestionMarks ? `
            <label class="field">
              <span>Question marks</span>
              <input type="number" min="0" step="0.01" data-mq="question_marks" placeholder="e.g. 1" />
            </label>
          ` : ''}

          <label class="field">
            <span>Marks received</span>
            <input type="number" step="0.01" data-mq="marks_received" placeholder="e.g. -0.25 or 0" />
          </label>

          ${showQuestionTime ? `
            <label class="field">
              <span>Time spent</span>
              <input type="text" data-mq="question_time_seconds" data-duration="true" inputmode="numeric" maxlength="8" placeholder="00:00:00" />
            </label>
          ` : ''}

          ${showQuestionNote ? `
            <label class="field full-span">
              <span>Question note</span>
              <textarea data-mq="question_note" placeholder="Reason, concept issue, shortcut, or memory note"></textarea>
            </label>
          ` : ''}
        </div>
      </article>
    `;
  }

  async function handleActivitySave(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const item = getModalItem();
    const saveButton = document.getElementById('saveActivityBtn');

    if (!item) {
      showToast('Study item not found for this form.', 'error', 'Cannot save');
      return;
    }

    try {
      toggleButton(saveButton, true, 'Saving...');
      const sessionFields = getVisibleFields(item, 'session');
      const sessionPayload = collectSessionPayload(form, item, sessionFields);
      validateSessionPayload(item, sessionPayload);

      let missedRows = [];
      if (item.activity_type === 'test' && shouldCaptureMissedQuestions(item)) {
        missedRows = collectMissedQuestionRows(form, item);
      }

      await saveActivity(item, sessionPayload, missedRows);
      await loadEntriesData();
      closeModal();
      renderCurrentView();
      showToast('Activity saved to the correct parent-child tables.', 'success', 'Saved');
    } catch (error) {
      showToast(normalizeError(error), 'error', 'Save failed');
    } finally {
      toggleButton(saveButton, false, 'Save activity');
    }
  }

  function collectSessionPayload(form, item, sessionFields) {
    const payload = {};

    sessionFields.forEach((fieldDef) => {
      const input = form.elements[`field:${fieldDef.field_key}`];
      if (!input) return;
      const rawValue = input.value;
      const value = parseFieldValue(fieldDef, rawValue);

      if (fieldDef.required && isEmptyFieldValue(value)) {
        throw new Error(`${fieldDef.show_label} is required.`);
      }

      payload[fieldDef.field_key] = value;
    });

    return payload;
  }

  function validateSessionPayload(item, payload) {
    if (item.activity_type === 'revision') {
      if (safeInt(payload.completed_count) > safeInt(payload.target_count_snapshot)) {
        throw new Error('Completed count cannot be greater than total target.');
      }
    }

    if (item.activity_type === 'video') {
      if (safeInt(payload.watched_videos) > safeInt(payload.total_videos_snapshot)) {
        throw new Error('Watched videos cannot be greater than total videos.');
      }
    }

    if (item.activity_type === 'test') {
      if (payload.marks_obtained !== null && payload.marks_obtained !== undefined && payload.marks_obtained !== '') {
        if (payload.max_marks === null || payload.max_marks === undefined || payload.max_marks === '') {
          throw new Error('Total exam marks must be entered whenever marks obtained is entered.');
        }
      }

      if (payload.max_marks !== null && payload.max_marks !== undefined && payload.max_marks !== '') {
        if (payload.marks_obtained === null || payload.marks_obtained === undefined || payload.marks_obtained === '') {
          throw new Error('Marks obtained must be entered whenever total exam marks is entered.');
        }
      }

      if (payload.total_duration_seconds !== null && payload.total_duration_seconds !== undefined
        && payload.time_taken_seconds !== null && payload.time_taken_seconds !== undefined
        && payload.time_taken_seconds > payload.total_duration_seconds) {
        throw new Error('Time taken cannot be greater than total exam duration.');
      }

      if (payload.rank !== null && payload.total_rank !== null && payload.rank > payload.total_rank) {
        throw new Error('Rank cannot be greater than total rank.');
      }

      const combinedCounts = safeInt(payload.right_count) + safeInt(payload.wrong_count) + safeInt(payload.skipped_count) + safeInt(payload.unseen_count);
      if (payload.total_questions !== null && payload.total_questions !== undefined && combinedCounts > payload.total_questions) {
        throw new Error('Right + wrong + skipped + unseen cannot exceed total questions.');
      }

      if ((payload.range_from !== null && payload.range_to !== null) && payload.range_from > payload.range_to) {
        throw new Error('Range from cannot be greater than range to.');
      }
    }
  }

  function collectMissedQuestionRows(form, item) {
    const rows = [];
    const questionNumbers = new Set();

    form.querySelectorAll('[data-missed-row]').forEach((rowElement) => {
      const row = {
        question_number: parseOptionalInt(getMissedValue(rowElement, 'question_number')),
        issue_type: trimOrNull(getMissedValue(rowElement, 'issue_type')),
        question_text: trimOrNull(getMissedValue(rowElement, 'question_text')),
        selected_option_key: trimOrNull(getMissedValue(rowElement, 'selected_option_key')),
        correct_option_key: trimOrNull(getMissedValue(rowElement, 'correct_option_key')),
        question_marks: parseOptionalDecimal(getMissedValue(rowElement, 'question_marks')),
        marks_received: parseOptionalDecimal(getMissedValue(rowElement, 'marks_received')),
        question_time_seconds: hhmmssToSeconds(getMissedValue(rowElement, 'question_time_seconds')),
        question_note: trimOrNull(getMissedValue(rowElement, 'question_note'))
      };

      const optionEntries = {};
      REPEATABLE_TEST_OPTION_KEYS.forEach((key) => {
        const value = trimOrNull(rowElement.querySelector(`[data-mq-option="${key}"]`)?.value);
        if (value) optionEntries[key] = value;
      });
      row.options_json = optionEntries;

      const isBlank = !row.question_number
        && !row.issue_type
        && !row.question_text
        && Object.keys(row.options_json).length === 0
        && !row.selected_option_key
        && !row.correct_option_key
        && row.question_marks === null
        && row.marks_received === null
        && row.question_time_seconds === null
        && !row.question_note;

      if (isBlank) return;

      if (!row.question_number) throw new Error('Each missed question row needs a question number.');
      if (!row.issue_type) throw new Error(`Question ${row.question_number}: result type is required.`);
      if (!['wrong', 'skipped', 'unseen'].includes(row.issue_type)) {
        throw new Error(`Question ${row.question_number}: only wrong, skipped, or unseen are allowed.`);
      }
      if (!row.question_text) throw new Error(`Question ${row.question_number}: question text is required.`);

      if (questionNumbers.has(row.question_number)) {
        throw new Error(`Question number ${row.question_number} is duplicated in missed questions.`);
      }
      questionNumbers.add(row.question_number);

      rows.push(row);
    });

    return rows;
  }

  function getMissedValue(rowElement, key) {
    return rowElement.querySelector(`[data-mq="${key}"]`)?.value || '';
  }

  async function saveActivity(item, sessionPayload, missedRows) {
    let createdSessionId = null;

    try {
      const sessionRes = await state.client
        .from(APP.tables.activitySessions)
        .insert({
          user_id: state.user.id,
          study_item_id: item.id
        })
        .select()
        .single();

      if (sessionRes.error) throw sessionRes.error;
      createdSessionId = sessionRes.data.id;

      if (item.activity_type === 'revision') {
        const childPayload = {
          session_id: createdSessionId,
          completed_count: safeInt(sessionPayload.completed_count),
          target_count_snapshot: safeInt(sessionPayload.target_count_snapshot),
          mistake_notes: trimOrNull(sessionPayload.mistake_notes),
          confidence_level: sessionPayload.confidence_level ? Number(sessionPayload.confidence_level) : null
        };

        const childRes = await state.client.from(APP.tables.revisionEntries).insert(childPayload);
        if (childRes.error) throw childRes.error;
      }

      if (item.activity_type === 'test') {
        const childPayload = {
          session_id: createdSessionId,
          total_questions: safeInt(sessionPayload.total_questions),
          max_marks: parseOptionalDecimal(sessionPayload.max_marks),
          marks_obtained: parseOptionalDecimal(sessionPayload.marks_obtained),
          total_duration_seconds: parseOptionalInt(sessionPayload.total_duration_seconds),
          time_taken_seconds: parseOptionalInt(sessionPayload.time_taken_seconds),
          right_count: parseOptionalInt(sessionPayload.right_count),
          wrong_count: parseOptionalInt(sessionPayload.wrong_count),
          skipped_count: parseOptionalInt(sessionPayload.skipped_count),
          unseen_count: parseOptionalInt(sessionPayload.unseen_count),
          rank: parseOptionalInt(sessionPayload.rank),
          total_rank: parseOptionalInt(sessionPayload.total_rank),
          percentile: parseOptionalDecimal(sessionPayload.percentile),
          utilized_seconds: parseOptionalInt(sessionPayload.utilized_seconds),
          wasted_seconds: parseOptionalInt(sessionPayload.wasted_seconds),
          correct_time_seconds: parseOptionalInt(sessionPayload.correct_time_seconds),
          wrong_time_seconds: parseOptionalInt(sessionPayload.wrong_time_seconds),
          skipped_time_seconds: parseOptionalInt(sessionPayload.skipped_time_seconds),
          range_from: parseOptionalInt(sessionPayload.range_from),
          range_to: parseOptionalInt(sessionPayload.range_to),
          result_notes: trimOrNull(sessionPayload.result_notes)
        };

        const attemptRes = await state.client
          .from(APP.tables.testAttempts)
          .insert(childPayload)
          .select()
          .single();

        if (attemptRes.error) throw attemptRes.error;

        if (missedRows.length) {
          const payload = missedRows.map((row) => ({
            test_attempt_id: attemptRes.data.id,
            question_number: row.question_number,
            issue_type: row.issue_type,
            question_text: row.question_text,
            options_json: row.options_json,
            selected_option_key: row.selected_option_key,
            correct_option_key: row.correct_option_key,
            question_marks: row.question_marks,
            marks_received: row.marks_received,
            question_time_seconds: row.question_time_seconds,
            question_note: row.question_note
          }));

          const missedRes = await state.client.from(APP.tables.missedQuestions).insert(payload);
          if (missedRes.error) throw missedRes.error;
        }
      }

      if (item.activity_type === 'video') {
        const childPayload = {
          session_id: createdSessionId,
          watched_videos: safeInt(sessionPayload.watched_videos),
          total_videos_snapshot: safeInt(sessionPayload.total_videos_snapshot),
          time_spent_seconds: parseOptionalInt(sessionPayload.time_spent_seconds),
          notes: trimOrNull(sessionPayload.notes)
        };

        const childRes = await state.client.from(APP.tables.videoEntries).insert(childPayload);
        if (childRes.error) throw childRes.error;
      }

      if (item.activity_type === 'reading') {
        const childPayload = {
          session_id: createdSessionId,
          reading_state: trimOrNull(sessionPayload.reading_state),
          time_spent_seconds: parseOptionalInt(sessionPayload.time_spent_seconds),
          notes: trimOrNull(sessionPayload.notes)
        };

        const childRes = await state.client.from(APP.tables.readingEntries).insert(childPayload);
        if (childRes.error) throw childRes.error;
      }
    } catch (error) {
      if (createdSessionId) {
        try {
          await state.client.from(APP.tables.activitySessions).delete().eq('id', createdSessionId);
        } catch (_rollbackError) {
          // best-effort cleanup only
        }
      }
      throw error;
    }
  }

  function openEntryDetail(sessionId) {
    const entry = state.entries.find((item) => item.id === sessionId);
    if (!entry) {
      showToast('That entry could not be found.', 'error', 'Entry missing');
      return;
    }

    openModal(`
      <div class="modal-stack">
        <div class="modal-head">
          <div>
            <span class="eyebrow">${escapeHtml(entry.item.platform_name)} • ${humanizeSnakeCase(entry.item.activity_type)}</span>
            <h3>${escapeHtml(entry.item.full_path)}</h3>
            <p>Saved on ${formatDateTime(entry.createdAt)}. Session date: ${formatDate(entry.sessionDate)}.</p>
          </div>
          <button class="btn btn-secondary" type="button" data-close-modal>Close</button>
        </div>

        <section class="modal-section">
          <div class="section-head">
            <div>
              <span class="eyebrow">Raw saved facts</span>
              <h3>Summary</h3>
            </div>
          </div>
          <div class="template-grid">
            ${renderEntryDetailFields(entry).join('')}
          </div>
        </section>

        ${entry.item.activity_type === 'test' ? `
          <section class="modal-section">
            <div class="section-head">
              <div>
                <span class="eyebrow">Missed question rows</span>
                <h3>${entry.missedRows.length} stored rows</h3>
                <p>Only wrong, skipped, and unseen questions are shown here.</p>
              </div>
            </div>
            ${entry.missedRows.length ? `
              <div class="issue-list">
                ${entry.missedRows.map(renderSavedMissedQuestionCard).join('')}
              </div>
            ` : renderEmptyState('No missed question rows saved for this attempt.', 'The attempt summary exists, but no missed rows were stored.')}
          </section>
        ` : ''}
      </div>
    `);
  }

  function renderEntryDetailFields(entry) {
    if (entry.item.activity_type === 'revision') {
      return [
        detailField('Completed count', entry.child.completed_count),
        detailField('Total target', entry.child.target_count_snapshot),
        detailField('Mistake notes', entry.child.mistake_notes || '—'),
        detailField('Confidence level', entry.child.confidence_level ?? '—'),
        detailField('Derived completion (UI only)', entry.metrics.completionPercent !== null ? `${entry.metrics.completionPercent}%` : '—'),
        detailField('Derived status (UI only)', entry.metrics.status || '—')
      ];
    }

    if (entry.item.activity_type === 'test') {
      return [
        detailField('Total questions', entry.child.total_questions),
        detailField('Total exam marks', entry.child.max_marks ?? '—'),
        detailField('Marks obtained', entry.child.marks_obtained ?? '—'),
        detailField('Total exam duration', formatDuration(entry.child.total_duration_seconds)),
        detailField('Time taken', formatDuration(entry.child.time_taken_seconds)),
        detailField('Right answers', entry.child.right_count ?? '—'),
        detailField('Wrong answers', entry.child.wrong_count ?? '—'),
        detailField('Skipped answers', entry.child.skipped_count ?? '—'),
        detailField('Unseen answers', entry.child.unseen_count ?? '—'),
        detailField('Rank', entry.child.rank ?? '—'),
        detailField('Total rank', entry.child.total_rank ?? '—'),
        detailField('Percentile', entry.child.percentile ?? '—'),
        detailField('Utilized time', formatDuration(entry.child.utilized_seconds)),
        detailField('Wasted time', formatDuration(entry.child.wasted_seconds)),
        detailField('Correct-answer time', formatDuration(entry.child.correct_time_seconds)),
        detailField('Wrong-answer time', formatDuration(entry.child.wrong_time_seconds)),
        detailField('Skipped-answer time', formatDuration(entry.child.skipped_time_seconds)),
        detailField('Range', entry.child.range_from !== null && entry.child.range_to !== null ? `${entry.child.range_from} → ${entry.child.range_to}` : '—'),
        detailField('Attempt notes', entry.child.result_notes || '—'),
        detailField('Derived attempted count (UI only)', entry.metrics.attemptedCount ?? '—'),
        detailField('Derived accuracy (UI only)', entry.metrics.accuracyPercent !== null ? `${entry.metrics.accuracyPercent}%` : '—'),
        detailField('Derived score (UI only)', entry.metrics.scorePercent !== null ? `${entry.metrics.scorePercent}%` : '—')
      ];
    }

    if (entry.item.activity_type === 'video') {
      return [
        detailField('Watched videos', entry.child.watched_videos),
        detailField('Total videos', entry.child.total_videos_snapshot),
        detailField('Time spent', formatDuration(entry.child.time_spent_seconds)),
        detailField('Notes', entry.child.notes || '—'),
        detailField('Derived completion (UI only)', entry.metrics.completionPercent !== null ? `${entry.metrics.completionPercent}%` : '—'),
        detailField('Derived status (UI only)', entry.metrics.status || '—')
      ];
    }

    return [
      detailField('Reading state', humanizeSnakeCase(entry.child.reading_state)),
      detailField('Time spent', formatDuration(entry.child.time_spent_seconds)),
      detailField('Notes / Summary', entry.child.notes || '—')
    ];
  }

  function renderSavedMissedQuestionCard(row) {
    const optionsText = row.options_json && typeof row.options_json === 'object'
      ? Object.entries(row.options_json).map(([key, value]) => `${key}: ${value}`).join('\n')
      : '—';

    return `
      <article class="issue-card">
        <div class="issue-card-head">
          <div>
            <h4>Question ${row.question_number}</h4>
            <p>${humanizeSnakeCase(row.issue_type)}</p>
          </div>
        </div>
        <div class="detail-grid" style="margin-top:14px">
          ${detailField('Question', row.question_text)}
          ${detailField('Options', optionsText || '—')}
          ${detailField('Your answer', row.selected_option_key || '—')}
          ${detailField('Correct answer', row.correct_option_key || '—')}
          ${detailField('Question marks', row.question_marks ?? '—')}
          ${detailField('Marks received', row.marks_received ?? '—')}
          ${detailField('Time spent', formatDuration(row.question_time_seconds))}
          ${detailField('Question note', row.question_note || '—')}
        </div>
      </article>
    `;
  }

  function syncFormOverviewFromDom(item, form) {
    const overview = document.getElementById('formOverview');
    if (!overview || !form) return;

    const sessionFields = getVisibleFields(item, 'session');
    const currentValues = {};
    sessionFields.forEach((fieldDef) => {
      const input = form.elements[`field:${fieldDef.field_key}`];
      currentValues[fieldDef.field_key] = parseFieldValue(fieldDef, input?.value || '');
    });

    const missedCount = form.querySelectorAll('[data-missed-row]').length;
    overview.innerHTML = renderFormOverview(item, currentValues, missedCount);
  }

  function renderFormOverview(item, values, missedCount) {
    if (item.activity_type === 'revision') {
      const completed = safeInt(values.completed_count);
      const total = safeInt(values.target_count_snapshot || item.target_count);
      const completion = total > 0 ? round2((completed / total) * 100) : null;
      return [
        overviewCard('Completed', total ? `${completed}/${total}` : '—'),
        overviewCard('Completion', completion !== null ? `${completion}%` : '—'),
        overviewCard('Status', completed === 0 ? 'Not started' : (total && completed >= total ? 'Completed' : 'Partial')),
        overviewCard('Confidence', values.confidence_level || '—')
      ].join('');
    }

    if (item.activity_type === 'test') {
      const right = safeInt(values.right_count);
      const wrong = safeInt(values.wrong_count);
      const skipped = safeInt(values.skipped_count);
      const unseen = safeInt(values.unseen_count);
      const attempted = right + wrong + skipped;
      const suggestedMissed = wrong + skipped + unseen;
      const accuracyDenominator = right + wrong;
      const accuracy = accuracyDenominator > 0 ? round2((right / accuracyDenominator) * 100) : null;
      const score = values.max_marks && values.marks_obtained !== null && values.marks_obtained !== undefined && values.max_marks !== 0
        ? round2((Number(values.marks_obtained) / Number(values.max_marks)) * 100)
        : null;

      return [
        overviewCard('Attempted', attempted || '0'),
        overviewCard('Accuracy', accuracy !== null ? `${accuracy}%` : '—'),
        overviewCard('Score', score !== null ? `${score}%` : '—'),
        overviewCard('Missed rows', `${missedCount || 0}${suggestedMissed ? ` / suggested ${suggestedMissed}` : ''}`)
      ].join('');
    }

    if (item.activity_type === 'video') {
      const watched = safeInt(values.watched_videos);
      const total = safeInt(values.total_videos_snapshot || item.target_count);
      const completion = total > 0 ? round2((watched / total) * 100) : null;
      return [
        overviewCard('Watched', total ? `${watched}/${total}` : '—'),
        overviewCard('Completion', completion !== null ? `${completion}%` : '—'),
        overviewCard('Status', watched === 0 ? 'Not started' : (total && watched >= total ? 'Completed' : 'Partial')),
        overviewCard('Time', formatDuration(values.time_spent_seconds))
      ].join('');
    }

    return [
      overviewCard('Reading state', values.reading_state ? humanizeSnakeCase(values.reading_state) : '—'),
      overviewCard('Time', formatDuration(values.time_spent_seconds)),
      overviewCard('Notes', values.notes ? 'Added' : 'None'),
      overviewCard('Session metadata', 'Automatic')
    ].join('');
  }

  function getVisibleFields(item, scope) {
    const group = state.templateFieldsByKey.get(item.template_key) || getFallbackTemplateGroup(item.activity_type);
    const fields = (group[scope] || []).slice().sort((a, b) => a.display_order - b.display_order);

    return fields
      .filter((fieldDef) => shouldShowFieldForItem(item, fieldDef, scope))
      .map((fieldDef) => ({
        ...fieldDef,
        required: isFieldRequired(item, fieldDef, scope)
      }));
  }

  function shouldShowFieldForItem(item, fieldDef, scope) {
    if (fieldDef.is_hidden || fieldDef.is_auto) return false;

    const rules = item.ui_rules_json || {};

    if (item.activity_type === 'test') {
      if (fieldDef.field_key === 'max_marks' && (rules.ask_marks_obtained === true || rules.ask_max_marks === true)) {
        return true;
      }

      if (scope === 'missed_question') {
        if (['question_number', 'issue_type', 'question_text', 'options_json', 'selected_option_key', 'correct_option_key', 'marks_received'].includes(fieldDef.field_key)) {
          return true;
        }
      }

      const ruleKey = FIELD_RULE_MAP[fieldDef.field_key];
      if (ruleKey && Object.prototype.hasOwnProperty.call(rules, ruleKey)) {
        return Boolean(rules[ruleKey]);
      }

      return true;
    }

    if (item.activity_type === 'revision' || item.activity_type === 'video' || item.activity_type === 'reading') {
      const ruleKey = FIELD_RULE_MAP[fieldDef.field_key];
      if (ruleKey && Object.prototype.hasOwnProperty.call(rules, ruleKey)) {
        return Boolean(rules[ruleKey]);
      }
      return true;
    }

    return true;
  }

  function isFieldRequired(item, fieldDef, scope) {
    if (fieldDef.is_required) return true;
    if (item.activity_type === 'test' && fieldDef.field_key === 'max_marks' && item.ui_rules_json?.ask_marks_obtained) return true;
    if (scope === 'missed_question' && ['question_number', 'issue_type', 'question_text'].includes(fieldDef.field_key)) return true;
    return false;
  }

  function shouldCaptureMissedQuestions(item) {
    return item.activity_type === 'test' && item.ui_rules_json?.capture_missed_questions !== false;
  }

  function getFieldOptions(fieldDef, item) {
    if (Array.isArray(fieldDef.ui_config_json?.options)) return fieldDef.ui_config_json.options;
    if (fieldDef.field_key === 'reading_state') return ['completed', 'partial', 'not_read'];
    if (fieldDef.field_key === 'issue_type') return ['wrong', 'skipped', 'unseen'];
    if (fieldDef.field_key === 'confidence_level') return [1, 2, 3, 4, 5];
    return [];
  }

  function parseFieldValue(fieldDef, rawValue) {
    if (fieldDef.input_type === 'duration') return hhmmssToSeconds(rawValue);
    if (fieldDef.input_type === 'number') return DECIMAL_KEYS.has(fieldDef.field_key) ? parseOptionalDecimal(rawValue) : parseOptionalInt(rawValue);
    if (fieldDef.input_type === 'textarea' || fieldDef.input_type === 'text' || fieldDef.input_type === 'json') return trimOrNull(rawValue);
    if (fieldDef.input_type === 'select') return trimOrNull(rawValue);
    return trimOrNull(rawValue);
  }

  function groupTemplateFields(templates, fields) {
    const templateIdToKey = new Map(templates.map((template) => [template.id, template.template_key]));
    const grouped = new Map();

    fields.forEach((fieldRow) => {
      const templateKey = templateIdToKey.get(fieldRow.template_id);
      if (!templateKey) return;
      if (!grouped.has(templateKey)) {
        grouped.set(templateKey, { session: [], missed_question: [] });
      }
      const bucket = grouped.get(templateKey);
      const normalized = {
        ...fieldRow,
        required: Boolean(fieldRow.is_required)
      };
      if (fieldRow.field_scope === 'missed_question') {
        bucket.missed_question.push(normalized);
      } else {
        bucket.session.push(normalized);
      }
    });

    return grouped;
  }

  function getFallbackTemplateGroup(activityType) {
    return FALLBACK_FIELDS[activityType] || { session: [], missed_question: [] };
  }

  function buildEntriesByStudyItemMap() {
    const map = new Map();
    state.entries.forEach((entry) => {
      if (!map.has(entry.item.id)) map.set(entry.item.id, []);
      map.get(entry.item.id).push(entry);
    });
    return map;
  }

  function countByActivityType(entries) {
    return entries.reduce((accumulator, entry) => {
      accumulator[entry.item.activity_type] += 1;
      return accumulator;
    }, { revision: 0, test: 0, video: 0, reading: 0 });
  }

  function renderActivityMixChart() {
    const canvas = document.getElementById('activityMixChart');
    if (!canvas) return;
    const counts = countByActivityType(state.entries);
    state.charts.activityMix = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: ['Revision', 'Test', 'Video', 'Reading'],
        datasets: [{
          data: [counts.revision, counts.test, counts.video, counts.reading],
          backgroundColor: ['#74a8ff', '#f4c36f', '#6dd7a7', '#ff8097'],
          borderWidth: 0
        }]
      },
      options: baseChartOptions(false)
    });
  }

  function renderSessionTrendChart() {
    const canvas = document.getElementById('sessionTrendChart');
    if (!canvas) return;
    const grouped = aggregateSessionsByRecentDate(10);
    state.charts.sessionTrend = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: grouped.labels,
        datasets: [{
          label: 'Sessions',
          data: grouped.values,
          backgroundColor: '#74a8ff',
          borderRadius: 10
        }]
      },
      options: baseChartOptions(true)
    });
  }

  function renderAccuracyTrendChart() {
    const canvas = document.getElementById('accuracyTrendChart');
    if (!canvas) return;

    const tests = state.entries
      .filter((entry) => entry.item.activity_type === 'test' && isFiniteNumber(entry.metrics.accuracyPercent))
      .slice(0, 10)
      .reverse();

    state.charts.accuracyTrend = new Chart(canvas, {
      type: 'line',
      data: {
        labels: tests.map((entry) => formatDate(entry.sessionDate)),
        datasets: [{
          label: 'Accuracy %',
          data: tests.map((entry) => entry.metrics.accuracyPercent),
          borderColor: '#f4c36f',
          backgroundColor: 'rgba(244,195,111,.18)',
          fill: true,
          tension: 0.32,
          pointRadius: 4
        }]
      },
      options: baseChartOptions(true)
    });
  }

  function renderCompletionTrendChart() {
    const canvas = document.getElementById('completionTrendChart');
    if (!canvas) return;

    const entries = state.entries
      .filter((entry) => ['revision', 'video'].includes(entry.item.activity_type) && isFiniteNumber(entry.metrics.completionPercent))
      .slice(0, 10)
      .reverse();

    state.charts.completionTrend = new Chart(canvas, {
      type: 'line',
      data: {
        labels: entries.map((entry) => formatDate(entry.sessionDate)),
        datasets: [{
          label: 'Completion %',
          data: entries.map((entry) => entry.metrics.completionPercent),
          borderColor: '#6dd7a7',
          backgroundColor: 'rgba(109,215,167,.18)',
          fill: true,
          tension: 0.32,
          pointRadius: 4
        }]
      },
      options: baseChartOptions(true)
    });
  }

  function baseChartOptions(showAxes) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: '#dce7ff',
            font: {
              family: 'Inter'
            }
          }
        }
      },
      scales: showAxes ? {
        x: {
          ticks: { color: '#b6c7e8' },
          grid: { color: 'rgba(255,255,255,.05)' }
        },
        y: {
          beginAtZero: true,
          ticks: { color: '#b6c7e8' },
          grid: { color: 'rgba(255,255,255,.05)' }
        }
      } : {}
    };
  }

  function aggregateSessionsByRecentDate(dayCount) {
    const today = new Date();
    const labels = [];
    const values = [];
    for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
      const current = new Date(today);
      current.setDate(today.getDate() - offset);
      const key = current.toISOString().slice(0, 10);
      labels.push(formatDate(key));
      values.push(state.entries.filter((entry) => (entry.sessionDate || '').slice(0, 10) === key).length);
    }
    return { labels, values };
  }

  function destroyCharts() {
    Object.values(state.charts).forEach((chart) => {
      if (chart && typeof chart.destroy === 'function') chart.destroy();
    });
    state.charts = {};
  }

  function openModal(content, options = {}) {
    closeModal(true);
    state.dom.modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-card ${options.className || ''}" role="dialog" aria-modal="true">${content}</div>
      </div>
    `;

    document.body.classList.add('modal-open');
    const backdrop = state.dom.modalRoot.querySelector('.modal-backdrop');
    requestAnimationFrame(() => backdrop?.classList.add('is-open'));
  }

  function closeModal(immediate = false) {
    const backdrop = state.dom.modalRoot.querySelector('.modal-backdrop');
    if (!backdrop) {
      document.body.classList.remove('modal-open');
      return;
    }

    if (immediate) {
      state.dom.modalRoot.innerHTML = '';
      document.body.classList.remove('modal-open');
      return;
    }

    if (backdrop.dataset.closing === 'true') return;
    backdrop.dataset.closing = 'true';
    backdrop.classList.remove('is-open');
    backdrop.classList.add('is-closing');

    window.setTimeout(() => {
      if (backdrop.isConnected) state.dom.modalRoot.innerHTML = '';
      document.body.classList.remove('modal-open');
    }, 320);
  }

  function renderLoginIdle() {
    state.dom.authStatusPill.textContent = 'Waiting for sign-in';
    state.dom.heroTopicCount.textContent = 'Schema';
  }

  function showLogin() {
    state.dom.loginScreen.classList.remove('hidden');
    state.dom.appScreen.classList.add('hidden');
  }

  function showApp() {
    state.dom.loginScreen.classList.add('hidden');
    state.dom.appScreen.classList.remove('hidden');
  }

  function resetSignedInState() {
    state.session = null;
    state.user = null;
    state.entries = [];
    state.raw = {
      sessions: [],
      revisions: [],
      tests: [],
      missedQuestions: [],
      videos: [],
      readings: []
    };
    state.dom.topEntryCount.textContent = '0';
    state.dom.catalogCount.textContent = '0';
    state.dom.topUserLabel.textContent = 'Not signed in';
    state.dom.authStatusPill.textContent = 'Supabase auth';
    destroyCharts();
  }

  function renderFatalState(title, body) {
    state.dom.loginScreen.innerHTML = `
      <div class="login-layout">
        <div class="login-story card glass-panel">
          <span class="eyebrow">Startup error</span>
          <h1>${escapeHtml(title)}</h1>
          <p class="lead">${escapeHtml(body)}</p>
        </div>
      </div>
    `;
  }

  function summaryPill(label, value) {
    return `
      <div class="summary-pill">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(String(value ?? '—'))}</strong>
      </div>
    `;
  }

  function overviewCard(label, value) {
    return `
      <span class="chip"><strong>${escapeHtml(label)}:</strong> ${escapeHtml(String(value ?? '—'))}</span>
    `;
  }

  function detailField(label, value) {
    return `
      <div class="detail-card">
        <span class="field-label">${escapeHtml(label)}</span>
        <div class="code-block">${escapeHtml(String(value ?? '—'))}</div>
      </div>
    `;
  }

  function renderEmptyState(title, body) {
    return `
      <div class="empty-state">
        <strong>${escapeHtml(title)}</strong>
        <p>${escapeHtml(body)}</p>
      </div>
    `;
  }

  function normalizeError(error) {
    if (!error) return 'Unknown error';
    if (typeof error === 'string') return error;
    if (error.message) return error.message;
    return 'Something went wrong.';
  }

  function showToast(message, type = 'info', title = 'Study Pulse Pro') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<strong>${escapeHtml(title)}</strong><p>${escapeHtml(message)}</p>`;
    state.dom.toastRoot.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('is-visible'));
    window.setTimeout(() => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 260);
    }, 3600);
  }

  function toggleButton(button, isLoading, loadingText) {
    if (!button) return;
    if (!button.dataset.originalText) button.dataset.originalText = button.textContent;
    button.disabled = isLoading;
    button.textContent = isLoading ? loadingText : button.dataset.originalText;
  }

  function parseOptionalInt(value) {
    if (value === null || value === undefined || value === '') return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.trunc(numeric) : null;
  }

  function parseOptionalDecimal(value) {
    if (value === null || value === undefined || value === '') return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  }

  function safeInt(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.trunc(numeric) : 0;
  }

  function trimOrNull(value) {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    return trimmed === '' ? null : trimmed;
  }

  function isEmptyFieldValue(value) {
    return value === null || value === undefined || value === '';
  }

  function normalizeDurationInput(rawValue) {
    const digits = String(rawValue || '').replace(/\D/g, '').slice(-6);
    if (!digits) return '';
    const padded = digits.padStart(6, '0');
    return `${padded.slice(0, 2)}:${padded.slice(2, 4)}:${padded.slice(4, 6)}`;
  }

  function hhmmssToSeconds(value) {
    const normalized = String(value || '').trim();
    if (!normalized) return null;
    const masked = normalizeDurationInput(normalized);
    const [hours, minutes, seconds] = masked.split(':').map((part) => Number(part));
    if ([hours, minutes, seconds].some((part) => !Number.isFinite(part))) return null;
    return (hours * 3600) + (minutes * 60) + seconds;
  }

  function formatDuration(secondsValue) {
    if (secondsValue === null || secondsValue === undefined || secondsValue === '') return '—';
    const numeric = Number(secondsValue);
    if (!Number.isFinite(numeric)) return '—';
    const value = Math.max(0, Math.trunc(numeric));
    const hours = String(Math.floor(value / 3600)).padStart(2, '0');
    const minutes = String(Math.floor((value % 3600) / 60)).padStart(2, '0');
    const seconds = String(value % 60).padStart(2, '0');
    return `${hours}:${minutes}:${seconds}`;
  }

  function round2(value) {
    return Math.round(Number(value) * 100) / 100;
  }

  function average(values) {
    if (!values.length) return null;
    return round2(values.reduce((sum, value) => sum + Number(value), 0) / values.length);
  }

  function humanizeSnakeCase(value) {
    return String(value || '')
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (match) => match.toUpperCase());
  }

  function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(undefined, { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
  }

  function formatDateTime(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return new Intl.DateTimeFormat(undefined, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  }

  function formatMaybeDecimal(value) {
    if (value === null || value === undefined || value === '') return '—';
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return String(value);
    return Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(2).replace(/\.00$/, '');
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function field(fieldKey, showLabel, helperText, inputType, isRequired, displayOrder, sectionKey, uiConfigJson = {}) {
    return {
      id: `${fieldKey}-${sectionKey}`,
      template_id: `fallback-${sectionKey}`,
      field_scope: sectionKey === 'missed_questions' ? 'missed_question' : 'session',
      field_key: fieldKey,
      show_label: showLabel,
      helper_text: helperText,
      input_type: inputType,
      is_required: isRequired,
      is_auto: false,
      is_hidden: false,
      display_order: displayOrder,
      section_key: sectionKey,
      repeat_group_key: sectionKey === 'missed_questions' ? 'missed_questions' : null,
      ui_config_json: uiConfigJson
    };
  }
})();
