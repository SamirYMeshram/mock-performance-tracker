window.APP_CONFIG = {
  appName: 'Study Pulse Pro',
  supabaseUrl: 'https://bcljjhoazecxiqrllbkx.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJjbGpqaG9hemVjeGlxcmxsYmt4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY3Njg5NDksImV4cCI6MjA5MjM0NDk0OX0.Bwb3VYqY2_WPRaJeRxgujmQQ9BB7vW7i7goHcOzfrdY',
  tables: {
    profiles: 'profiles',
    platforms: 'platforms',
    studyItems: 'study_items',
    formTemplates: 'form_templates',
    formTemplateFields: 'form_template_fields',
    activitySessions: 'activity_sessions',
    revisionEntries: 'revision_entries',
    testAttempts: 'test_attempts',
    missedQuestions: 'missed_questions',
    videoEntries: 'video_entries',
    readingEntries: 'reading_entries'
  },
  views: {
    studyCatalog: 'v_study_item_catalog',
    revisionMetrics: 'v_revision_entry_metrics',
    testMetrics: 'v_test_attempt_metrics',
    videoMetrics: 'v_video_entry_metrics'
  },
  notes: {
    clientSideSafeKeysOnly: true,
    warning: 'Do not place service_role, secret keys, or personal access tokens in frontend code.'
  }
};
