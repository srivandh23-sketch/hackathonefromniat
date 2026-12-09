/**
 * Bilingual dictionary (English + Tamil) for RLS WORKERS.
 * Brand name "RLS WORKERS" stays in Latin letters across both languages.
 */
export const I18N = {
  en: {
    skipToMain: 'Skip to main content',
    subtitle: 'Relief Logistics Swarm',
    tagline: 'Every supply. Every route. One swarm.',
    demoDataLabel: 'DEMO DATA',
    weatherRiskLabel: 'Weather Risk',
    prototypeShort: 'Rule-based prototype (not trained AI)',
    prototypeBanner: 'Rule-based prototype, not a trained AI model. Modules are ready for future AI integration.',
    emergencyDisclaimer: 'Prototype only, not an official emergency service. For urgent danger, call 112 or your local emergency number.',
    navGroupLabel: 'Operations',
    navConsole: 'Swarm Console',
    navMap: 'Map & Directory',
    navOrders: 'Orders & Fleet',
    navSupplies: 'Supplies & Centres',
    navRbac: 'Account & Tests',
    systemDemo: 'DEMO Mode Active',
    systemLive: 'Open-Meteo Live + Demo DB',
    activeRoleLabel: 'Active Role',
    rolePrefix: 'Role',
    runSwarm: 'Run Swarm Orchestration',
    verifyAuthorities: 'Prototype – verify with local authorities',
    heroTitle: 'Autonomous Emergency Response & Supply Chain Logistics Swarm',
    heroCopy: 'Coordinate weather risk, supplier stock, relief centre distance, hazard detours, and human-confirmed dispatch.',
    consoleTitle: 'Swarm Console — Orchestration Controls',
    mapTitle: 'Tactical Map & Accessible Location Directory',
    ordersTitle: 'Delivery Orders & Human-Confirmed Dispatch',
    fleetTitle: 'Simulated Fleet Tracker (DEMO)',
    volunteerTitle: 'Volunteer Connect',
    inventoryTitle: 'Smart Resource Inventory (DEMO DATA)',
    centresTitle: 'Relief Centre Management',
    accountTitle: 'RLS WORKERS Account & Session Mode',
    emptyOrders: 'No delivery orders yet. Run Swarm Orchestration and create a Proposed Match.',
    emptySupplies: 'No matching supply listings found for the current filter.'
  },
  ta: {
    skipToMain: 'முதன்மை பகுதிக்குச் செல்லவும்',
    subtitle: 'நிவாரண விநியோக குழு',
    tagline: 'ஒவ்வொரு பொருளும். ஒவ்வொரு பாதையும். ஒரு குழு.',
    demoDataLabel: 'DEMO DATA',
    weatherRiskLabel: 'வானிலை அபாயம்',
    prototypeShort: 'விதி-அடிப்படையிலான முன்மாதிரி (AI மாதிரி அல்ல)',
    prototypeBanner: 'விதி-அடிப்படையிலான முன்மாதிரி, பயிற்சி பெற்ற AI மாதிரி அல்ல. எதிர்கால AI இணைப்புக்குத் தயாராக உள்ளது.',
    emergencyDisclaimer: 'இது ஒரு முன்மாதிரி மட்டுமே; அதிகாரப்பூர்வ அவசர சேவை அல்ல. அவசர ஆபத்திற்கு 112 அல்லது உள்ளூர் அவசர எண்ணை அழைக்கவும்.',
    navGroupLabel: 'செயல்பாடுகள்',
    navConsole: 'RLS WORKERS குழு',
    navMap: 'வரைபடம் & பட்டியல்',
    navOrders: 'ஆணைகள் & வாகனங்கள்',
    navSupplies: 'பொருட்கள் & மையங்கள்',
    navRbac: 'கணக்கு & சோதனைகள்',
    systemDemo: 'DEMO நிலை',
    systemLive: 'நேரலை வானிலை + DEMO',
    activeRoleLabel: 'செயலில் உள்ள பங்கு',
    rolePrefix: 'பங்கு',
    runSwarm: 'குழு இயக்கத்தைத் தொடங்கு',
    verifyAuthorities: 'முன்மாதிரி – உள்ளூர் அதிகாரிகளிடம் சரிபார்க்கவும்',
    heroTitle: 'RLS WORKERS அவசர உதவி மற்றும் விநியோக குழு',
    heroCopy: 'வானிலை அபாயம், இருப்பு நிலை, நிவாரண மைய தூரம், மாற்றுப் பாதைகள் மற்றும் மனித ஒப்புதலை ஒருங்கிணைக்கவும்.',
    consoleTitle: 'RLS WORKERS குழு — இயக்கக் கட்டுப்பாடுகள்',
    mapTitle: 'வரைபடம் & அணுகக்கூடிய இடப் பட்டியல்',
    ordersTitle: 'விநியோக ஆணைகள் & மனித ஒப்புதல்',
    fleetTitle: 'மாதிரி வாகனக் கண்காணிப்பு (DEMO)',
    volunteerTitle: 'தன்னார்வலர் இணைப்பு',
    inventoryTitle: 'பொருள் இருப்பு மேலாண்மை (DEMO DATA)',
    centresTitle: 'நிவாரண மைய மேலாண்மை',
    accountTitle: 'RLS WORKERS கணக்கு & அமர்வு நிலை',
    emptyOrders: 'விநியோக ஆணைகள் இல்லை. குழு இயக்கத்தைத் தொடங்கி முன்மொழிவை உருவாக்கவும்.',
    emptySupplies: 'தேர்ந்தெடுத்த வடிகட்டிக்குப் பொருந்தும் பொருட்கள் இல்லை.'
  }
};

export const CATEGORY_LABELS = {
  Water: { en: 'Water', ta: 'குடிநீர்' },
  Food: { en: 'Food', ta: 'உணவு' },
  Clothes: { en: 'Clothes', ta: 'உடைகள்' },
  'First Aid': { en: 'First Aid', ta: 'முதலுதவி' },
  Power: { en: 'Power', ta: 'மின்சாரம்' }
};

export const VALUE_LABELS = {
  High: { en: 'High', ta: 'அதிகம்' },
  Medium: { en: 'Medium', ta: 'நடுத்தரம்' },
  Low: { en: 'Low', ta: 'குறைவு' },
  'In Stock': { en: 'In Stock', ta: 'கையிருப்பு உள்ளது' },
  'Low Stock': { en: 'Low Stock', ta: 'குறைந்த கையிருப்பு' },
  'Out of Stock': { en: 'Out of Stock', ta: 'கையிருப்பு இல்லை' },
  Idle: { en: 'Idle', ta: 'தயார் நிலை' },
  'En Route': { en: 'En Route', ta: 'வழியில்' },
  Delivered: { en: 'Delivered', ta: 'வழங்கப்பட்டது' },
  Open: { en: 'Open', ta: 'திறந்துள்ளது' },
  'Near Capacity': { en: 'Near Capacity', ta: 'நிரம்பும் நிலை' },
  Closed: { en: 'Closed', ta: 'மூடப்பட்டுள்ளது' }
};

export const CHECKLIST_TA = {
  'chk-water': 'குடிநீர் மற்றும் சுத்திகரிப்பு மாத்திரைகள் சீல் செய்யப்பட்டுள்ளன',
  'chk-food': 'உலர் உணவு தொகுப்புகள் பரிசோதிக்கப்பட்டு பேக் செய்யப்பட்டுள்ளன',
  'chk-clothes': 'உலர் உடைகள் மற்றும் போர்வைகள் நீர்ப்புகா பைகளில் உள்ளன',
  'chk-firstaid': 'முதலுதவி பொருட்கள் மற்றும் காலாவதி தேதி சரிபார்க்கப்பட்டது',
  'chk-docs': 'விநியோக ஆவணங்கள் மற்றும் உள்ளூர் அனுமதிகள் தயார்',
  'chk-contacts': 'அவசர ஒருங்கிணைப்பாளர் மற்றும் கிடங்கு தொடர்புகள் சரிபார்க்கப்பட்டன'
};

/** Translates known status/category/priority values for the active language. */
export function translateValue(val, lang = 'en') {
  if (lang !== 'ta') return val;
  return VALUE_LABELS[val]?.ta || CATEGORY_LABELS[val]?.ta || val;
}

