// Default dashboard config: the starter content every new account begins with.
// The owner edits it per friend in the admin panel; nothing here is meant to be
// the final content, just a filled-in template so there is less to type.
export const PORTAL_DEFAULTS = {
  caseHeader: {
    kicker: 'Case file',
    title: 'VERITYN-4471',
    status: 'Recovery approved',
    email: 'client@example.com', // placeholder; replaced with the user's own email
    officer: 'M. Vance',
    officerLabel: 'Recovery officer:',
    signedInAs: 'Signed in as',
    signoutLabel: 'Sign out',
  },
  stats: [
    { label: 'Recovery approved', value: '$187,450.00', sub: 'Cleared and held in escrow', theme: 'sc-gold' },
    { label: 'Funds held', value: '$187,450.00', sub: 'Against case 4471', theme: 'sc-green' },
    { label: 'Release fee', value: '$18,745.00', sub: 'Due before transfer', theme: 'sc-red' },
    { label: 'Capital listed', value: '$246,800.00', sub: 'Original claimed loss', theme: 'sc-blue' },
  ],
  ledger: {
    title: 'Case ledger',
    columns: ['Stage', 'Status', 'Recovery', 'Release fee', 'Updated'],
    rows: [
      { stage: 'Intake', status: 'Opened', pill: 'pill--case_opened', recovery: '$0.00', fee: '$0.00', updated: '2 Nov 2026' },
      { stage: 'Loss traced', status: 'Investigating', pill: 'pill--undergoing_investigation', recovery: '$0.00', fee: '$0.00', updated: '9 Nov 2026' },
      { stage: 'Escrow', status: 'Escrowed', pill: 'pill--approved', recovery: '$187,450.00', fee: '$18,745.00', updated: '21 Nov 2026' },
      { stage: 'Release', status: 'Pending', pill: 'pill--pending', recovery: '$0.00', fee: '$18,745.00', updated: 'Pending' },
    ],
  },
  summary: {
    org: 'Verityn Recovery Group',
    fileLabel: 'File 4471 · political donation fraud',
    figs: [
      { label: 'Case file no.', note: 'Opened 2 November 2026', value: '4471', valueDecimals: '.00', isId: true },
      { label: 'Recovery total', note: 'Cleared and held in escrow', value: '$187,450', valueDecimals: '.00' },
      { label: 'Total capital listed', note: 'Donations to Liberty Future Fund PAC', value: '$246,800', valueDecimals: '.00' },
      { label: 'Release fee', note: '10% of recovery · due before transfer', value: '$18,745', valueDecimals: '.00', due: true },
    ],
  },
  cta: {
    kicker: 'Next step',
    title: 'Release your recovered funds',
    body: 'The recovery balance is cleared and held in escrow. The release fee is the only amount standing between you and your funds.',
    primary: 'Pay release fee',
    secondary: 'Return to home',
  },
  cases: {
    kicker: 'My cases',
    title: 'Case files',
    sub: 'Every file linked to client@example.com.',
    count: '2 files',
    tableTitle: 'Open and closed files',
    columns: ['File', 'Type', 'Status', 'Recovery', 'Release fee'],
    rows: [
      { file: 'VERITYN-4471', type: 'Political donor fraud', status: 'Recovery approved', pill: 'pill--approved', recovery: '$187,450.00', fee: '$18,745.00' },
      { file: 'VERITYN-3902', type: 'Wire transfer fraud', status: 'Pending', pill: 'pill--pending', recovery: '$0.00', fee: '$0.00' },
    ],
  },
  kyc: {
    kicker: 'Compliance',
    title: 'KYC verification',
    sub: 'Checks completed 4 November 2026.',
    status: 'Verified',
    pill: 'pill--approved',
    logTitle: 'Verification log',
    columns: ['Check', 'Result', 'Date'],
    rows: [
      { check: 'Identity document', result: 'Passed', pill: 'pill--approved', date: '2 Nov 2026' },
      { check: 'Address', result: 'Passed', pill: 'pill--approved', date: '3 Nov 2026' },
      { check: 'Source of funds', result: 'Passed', pill: 'pill--approved', date: '4 Nov 2026' },
    ],
  },
  documents: {
    kicker: 'Files',
    title: 'Documents',
    sub: 'Case file VERITYN-4471.',
    count: '4 files',
    tableTitle: 'Case documents',
    columns: ['Document', 'Type', 'Added', 'Status'],
    rows: [
      { document: 'Engagement letter', type: 'PDF', added: '2 Nov 2026', status: 'Signed', pill: 'pill--approved' },
      { document: 'Case ledger', type: 'PDF', added: '21 Nov 2026', status: 'Current', pill: 'pill--approved' },
      { document: 'Escrow statement', type: 'PDF', added: '21 Nov 2026', status: 'Current', pill: 'pill--approved' },
      { document: 'Release authorisation', type: 'PDF', added: '—', status: 'Awaiting fee', pill: 'pill--pending' },
    ],
  },
  settings: {
    kicker: 'Account',
    title: 'Settings',
    sub: 'Profile and case preferences.',
    tableTitle: 'Profile',
    rows: [
      { label: 'Name', value: 'Client User' },
      { label: 'Email', value: 'client@example.com' },
      { label: 'Phone', value: '+1 (213) 872-4702' },
      { label: 'Recovery officer', value: 'M. Vance' },
      { label: 'Case', value: 'VERITYN-4471' },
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
