// Blank default dashboard config. A new account sees only section headings and
// a clean slate — no figures, no rows, no case text — until the owner enters
// details for that person in the admin panel.
export const PORTAL_DEFAULTS = {
  caseHeader: {
    kicker: 'Case file',
    title: '',
    status: '',
    email: 'client@example.com', // placeholder only; replaced with the user's own email
    officer: '',
    officerLabel: 'Recovery officer:',
    signedInAs: 'Signed in as',
    signoutLabel: 'Sign out',
  },
  stats: [],
  ledger: {
    title: 'Case ledger',
    columns: ['Stage', 'Status', 'Recovery', 'Release fee', 'Updated'],
    rows: [],
  },
  summary: {
    org: 'Verityn Recovery Group',
    fileLabel: '',
    figs: [],
  },
  cta: {
    kicker: '',
    title: '',
    body: '',
    primary: '',
    secondary: '',
  },
  cases: {
    kicker: 'My cases',
    title: 'Case files',
    sub: '',
    count: '',
    tableTitle: 'Open and closed files',
    columns: ['File', 'Type', 'Status', 'Recovery', 'Release fee'],
    rows: [],
  },
  kyc: {
    kicker: 'Compliance',
    title: 'KYC verification',
    sub: '',
    status: '',
    pill: '',
    logTitle: 'Verification log',
    columns: ['Check', 'Result', 'Date'],
    rows: [],
  },
  documents: {
    kicker: 'Files',
    title: 'Documents',
    sub: '',
    count: '',
    tableTitle: 'Case documents',
    columns: ['Document', 'Type', 'Added', 'Status'],
    rows: [],
  },
  settings: {
    kicker: 'Account',
    title: 'Settings',
    sub: '',
    tableTitle: 'Profile',
    rows: [
      { label: 'Name', value: '' },
      { label: 'Email', value: '' },
    ],
    sessionTitle: 'Session',
    sessionBody: 'Signing out returns you to the client login.',
    signout: 'Sign out',
  },
  footer: {
    desc: 'Professional fund recovery with global reach. We specialize in recovering funds lost to financial fraud and scams.',
    email: 'Ghostclipse@gmail.com',
    phone: '+1 (213) 872-4702',
    location: 'Washington, DC',
    copyright: '© 2026 Verityn Recovery Group. All rights reserved.',
    legal: ['Terms of Service', 'Privacy Policy', 'Cookie Policy'],
  },
};

export const PORTAL_PILLS = [
  'pill--approved', 'pill--pending', 'pill--case_opened',
  'pill--undergoing_investigation', 'pill--alert', '',
];
export const PORTAL_THEMES = ['sc-gold', 'sc-green', 'sc-red', 'sc-blue'];
