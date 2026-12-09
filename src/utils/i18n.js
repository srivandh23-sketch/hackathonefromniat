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
