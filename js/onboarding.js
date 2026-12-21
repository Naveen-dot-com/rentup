// ============================================================
// RentUp — First-Time Navigation Guidance Overlay (Standalone)
// Zero edits to existing app logic; auto-runs once per user on dashboard.
// Preview/replay anytime via: dashboard.html?tour=1 or RentUpTour.start()
// ============================================================

(function () {
  'use strict';

  const TOUR_VERSION = 'v1';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const ICONS = {
    home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M14 8H8"/><path d="M16 12H8"/><path d="M13 16H8"/>',
    door: '<path d="M13 4h3a2 2 0 0 1 2 2v14"/><path d="M2 20h3"/><path d="M13 20h9"/><path d="M10 12v.01"/><path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z"/>',
    building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    menu: '<line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>',
    sunMoon: '<path d="M12 8a2.83 2.83 0 0 0 4 4 4 4 0 1 1-4-4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.9 4.9 1.4 1.4"/><path d="m17.7 17.7 1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.3 17.7-1.4 1.4"/><path d="m19.1 4.9-1.4 1.4"/>',
    chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    pdf: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
    sparkles: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/><path d="M5 3v4"/><path d="M19 17v4"/><path d="M3 5h4"/><path d="M17 19h4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    bulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
  };

  const iconSvg = (name) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.compass}</svg>`;

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const isHi = () => {
    try {
      return (localStorage.getItem('rentup_lang') || 'en') === 'hi';
    } catch {
      return false;
    }
  };

  const getUser = () => {
    try {
      return JSON.parse(localStorage.getItem('rentup_user') || 'null') || {};
    } catch {
      return {};
    }
  };

  const hasToken = () => {
    try {
      return Boolean(localStorage.getItem('rentup_token'));
    } catch {
      return false;
    }
  };

  const getStorageKey = () => {
    const u = getUser();
    const id = String(u.id || u.email || u.name || 'default')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_@.-]/g, '_');
    return `rentup_tour_done_${TOUR_VERSION}_${id}`;
  };

  const isMobile = () => window.innerWidth <= 768;

  const isSidebarOpen = () => document.body.classList.contains('sidebar-open');

  function wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function buildCopy(firstName) {
    const hi = isHi();
    const greetName = firstName ? (hi ? `${firstName} जी` : firstName) : '';
    return {
      skip: hi ? 'छोड़ें' : 'Skip',
      back: hi ? 'पिछला' : 'Back',
      next: hi ? 'आगे' : 'Next',
      start: hi ? 'टूर शुरू करें' : 'Start Tour',
      done: hi ? 'शुरू करें' : 'Got it, let’s go',
      stepOf: (i, total) => (hi ? `चरण ${i} / ${total}` : `Step ${i} of ${total}`),
      kbdHint: hi
        ? 'नेविगेट करें · बंद करें'
        : 'navigate · skip',
      welcomeBadge: hi ? 'त्वरित गाइड' : 'Quick Tour',
      welcomeTitle: hi
        ? (greetName ? `RentUp में स्वागत है, ${greetName}!` : 'RentUp में आपका स्वागत है!')
        : (greetName ? `Welcome to RentUp, ${greetName}!` : 'Welcome to RentUp!'),
      welcomeDesc: hi
        ? 'सिर्फ 30 सेकंड में जानें कि आपकी संपत्तियाँ, कमरे, बिलिंग, शेयर लिंक और AI असिस्टेंट कहाँ हैं।'
        : 'Take a 30-second interactive tour to see where everything lives and how to manage your rentals effortlessly.',
      features: hi
        ? [
            { icon: 'door', label: 'कमरे व किरायेदार' },
            { icon: 'receipt', label: 'स्मार्ट बिलिंग' },
            { icon: 'pdf', label: 'PDF व Excel रिपोर्ट' },
            { icon: 'sparkles', label: 'AI असिस्टेंट' },
          ]
        : [
            { icon: 'door', label: 'Rooms & Tenants' },
            { icon: 'receipt', label: 'Smart Billing' },
            { icon: 'pdf', label: 'PDF & Excel' },
            { icon: 'sparkles', label: 'AI Assistant' },
          ],
      doneBadge: hi ? 'तैयार हैं!' : 'All Set!',
      doneTitle: hi ? 'अब आप शुरू करने के लिए तैयार हैं!' : 'You’re ready to roll!',
      doneDesc: hi
        ? 'शुरुआत करने के लिए Properties में अपना बिजली दर सेट करें, फिर Rooms जोड़ें और Billing में पहला बिल बनाएं।'
        : 'Quick start: check your electricity rate in Properties, add your Rooms, and generate monthly bills in Billing.',
      doneTip: hi
        ? 'इस गाइड को कभी भी दोबारा देखने के लिए URL में ?tour=1 जोड़ें।'
        : 'Replay this tour anytime by adding ?tour=1 to your dashboard URL.',
      steps: [
        {
          id: 'nav',
          selector: '.sidebar nav',
          inSidebar: true,
          radius: 14,
          pad: 8,
          icon: 'compass',
          title: hi ? 'मुख्य नेविगेशन मेन्यू' : 'Your Navigation Hub',
          subtitle: hi ? 'बाएँ साइडबार में सब कुछ' : 'Everything organized on the left',
          desc: hi
            ? 'यहाँ से आप ऐप के हर हिस्से में तुरंत जा सकते हैं — इसी क्रम में:'
            : 'Jump cleanly between every section of RentUp from here:',
          map: hi
            ? [
                ['Dashboard', 'कुल कमाई, चार्ट व हालिया बिल'],
                ['Billing', 'मासिक बिल, स्टेटस और PDF/Excel'],
                ['Rooms', 'किरायेदार और शेयर करने योग्य लिंक'],
                ['Properties', 'बिल्डिंग का पता व बिजली दर'],
                ['Settings', 'मुद्रा (₹/$/€) और डेटा बैकअप'],
              ]
            : [
                ['Dashboard', 'Live KPIs, revenue charts & activity'],
                ['Billing', 'Monthly bills, statuses & PDF/Excel'],
                ['Rooms', 'Tenants & shareable portal links'],
                ['Properties', 'Buildings, addresses & unit rates'],
                ['Settings', 'Currency & full JSON data backups'],
              ],
        },
        {
          id: 'billing',
          selector: '.nav-link[data-page="billing"]',
          inSidebar: true,
          radius: 12,
          pad: 4,
          icon: 'receipt',
          title: hi ? 'बिलिंग और चालान' : 'Billing & Invoices',
          subtitle: hi ? 'मासिक किराया, बिजली व गैस' : 'Rent, electricity & gas in seconds',
          desc: hi
            ? 'नया बिल बनाते समय पिछली बिजली रीडिंग और किराया अपने-आप भर जाते हैं। एक टैप में Paid / Partial / Unpaid बदलें और PDF या Excel डाउनलोड करें।'
            : 'Previous electricity readings and rent auto-fill when creating a bill. Tap any status badge to cycle Paid / Partial / Unpaid, or export clean PDF and Excel files.',
        },
        {
          id: 'rooms',
          selector: '.nav-link[data-page="rooms"]',
          inSidebar: true,
          radius: 12,
          pad: 4,
          icon: 'door',
          title: hi ? 'कमरे और किरायेदार पोर्टल' : 'Rooms & Tenant Portal',
          subtitle: hi ? 'हर कमरे का निजी शेयर लिंक' : 'No-login portal for every tenant',
          desc: hi
            ? 'हर कमरे के कार्ड पर Share बटन से निजी लिंक कॉपी करें। किरायेदार बिना लॉगिन सिर्फ अपने बिल, रसीद PDF और सुरक्षित AI चैट देख सकते हैं।'
            : 'Tap the Share button on any room card to copy a private Tenant Portal link. Tenants see only their own bills, receipts, and an isolated AI helper — no login required.',
          tip: hi
            ? 'Edit Room से आप कभी भी लिंक बंद या रीजेनरेट कर सकते हैं।'
            : 'Pause or regenerate any room’s link anytime inside Edit Room.',
        },
        {
          id: 'properties',
          selector: '.nav-link[data-page="properties"]',
          inSidebar: true,
          radius: 12,
          pad: 4,
          icon: 'building',
          title: hi ? 'संपत्तियाँ और बिजली दर' : 'Properties & Unit Rates',
          subtitle: hi ? 'पता और प्रति यूनिट दर' : 'Addresses & default electricity rate',
          desc: hi
            ? 'अपनी बिल्डिंग्स और प्रति यूनिट बिजली दर यहाँ जोड़ें। बिल बनाते समय बिजली राशि इसी दर से अपने-आप जुड़ जाती है।'
            : 'Add your buildings, addresses, and electricity rate per unit here. Monthly bills automatically calculate electricity charges using this rate.',
        },
        {
          id: 'settings',
          selector: '.nav-link[data-page="settings"]',
          inSidebar: true,
          radius: 12,
          pad: 4,
          icon: 'settings',
          title: hi ? 'सेटिंग्स और बैकअप' : 'Settings & Data Backup',
          subtitle: hi ? 'मुद्रा और JSON एक्सपोर्ट' : 'Currency & safe backups',
          desc: hi
            ? 'अपनी पसंद की मुद्रा (INR ₹, PKR, USD, EUR, GBP) चुनें और अपने पूरे डेटा का JSON बैकअप एक क्लिक में डाउनलोड करें।'
            : 'Switch your display currency (INR ₹, PKR, USD, EUR, GBP) and download a full JSON backup of all your properties, rooms, and bills anytime.',
        },
        {
          id: 'profile',
          selector: '#btn-user-profile',
          inSidebar: true,
          radius: 12,
          pad: 4,
          icon: 'user',
          title: hi ? 'प्रोफ़ाइल और पासवर्ड' : 'Account & Profile',
          subtitle: hi ? 'फ़ोटो और सुरक्षा' : 'Photo & password management',
          desc: hi
            ? 'अपनी प्रोफ़ाइल फ़ोटो अपलोड करें (क्लाउड पर सिंक होती है) और कभी भी अपना पासवर्ड सुरक्षित रूप से बदलें।'
            : 'Tap your profile card to upload a display photo (synced with your account) or update your password securely.',
        },
        {
          id: 'toggle',
          selector: '#sidebar-toggle',
          inSidebar: false,
          radius: 14,
          pad: 5,
          icon: 'menu',
          title: hi ? 'साइडबार कंट्रोल' : 'Sidebar Toggle',
          subtitle: isMobile()
            ? (hi ? 'मेन्यू खोलें या बाएँ से स्वाइप करें' : 'Tap or swipe from the left edge')
            : (hi ? 'अधिक स्क्रीन स्पेस के लिए छोटा करें' : 'Collapse for extra workspace'),
          desc: isMobile()
            ? (hi
                ? 'मोबाइल पर मेन्यू खोलने के लिए इस बटन को दबाएं या स्क्रीन के बाएँ किनारे से स्वाइप करें।'
                : 'Tap here anytime to open the navigation drawer, or simply swipe inward from the left edge of the screen.')
            : (hi
                ? 'बड़े चार्ट और बिलिंग टेबल आराम से देखने के लिए इस बटन से साइडबार को छोटा या बड़ा करें।'
                : 'Collapse the sidebar down to sleek icons whenever you want extra room for charts and wide billing tables.'),
        },
        {
          id: 'topbar',
          selector: '.top-bar',
          inSidebar: false,
          radius: 14,
          pad: 6,
          icon: 'sunMoon',
          title: hi ? 'थीम और भाषा' : 'Theme & Language',
          subtitle: hi ? 'लाइट/डार्क और English / हिंदी' : 'Light / Dark · English / हिंदी',
          desc: hi
            ? 'आँखों के आराम के लिए Light या Dark मोड बदलें, और एक टैप में पूरा ऐप व PDF रसीदें English या हिंदी में देखें।'
            : 'Switch effortlessly between crisp Light and Dark modes, and toggle the entire app — including PDF bills — between English and Hindi.',
        },
        {
          id: 'stats',
          selector: '#stats-grid',
          inSidebar: false,
          radius: 18,
          pad: 8,
          icon: 'activity',
          title: hi ? 'लाइव ओवरव्यू कार्ड्स' : 'Live Snapshot Cards',
          subtitle: hi ? 'तुरंत स्थिति देखें' : 'Your portfolio at a glance',
          desc: hi
            ? 'संपत्तियाँ, कमरे, इस महीने की आय और बकाया बिल यहाँ हमेशा अपडेट रहते हैं।'
            : 'Track total properties, rooms, current monthly revenue, and unpaid bills in real time as you record payments.',
        },
        {
          id: 'report',
          selector: '#btn-dash-pdf',
          inSidebar: false,
          radius: 12,
          pad: 5,
          icon: 'pdf',
          title: hi ? 'PDF डैशबोर्ड रिपोर्ट' : 'One-Tap PDF Report',
          subtitle: hi ? 'शेयर और प्रिंट के लिए तैयार' : 'Print-ready with all 4 charts',
          desc: hi
            ? 'ऊपर दिए बटन से सभी आंकड़ों, चारों ग्राफ़ और हाल की गतिविधि की सुंदर A4 PDF रिपोर्ट डाउनलोड करें।'
            : 'Export a polished A4 report including all KPI totals, all 4 charts, and recent billing activity — with full Hindi and ₹ support.',
        },
        {
          id: 'charts',
          selector: '.charts-grid',
          inSidebar: false,
          radius: 18,
          pad: 8,
          icon: 'chart',
          title: hi ? 'रेवेन्यू चार्ट्स और फ़िल्टर' : 'Interactive Charts & Filters',
          subtitle: hi ? 'साल, संपत्ति या कमरे के अनुसार' : 'Filter by year, property or room',
          desc: hi
            ? 'किराया, बिजली यूनिट और गैस खर्च के ट्रेंड देखें। पुराने महीने देखने के लिए किसी भी चार्ट को दाएँ-बाएँ स्क्रॉल या ड्रैग करें।'
            : 'Compare rent, electricity units, and gas over time. Use the filters above to slice by year, property, or room — and scroll charts horizontally.',
        },
        {
          id: 'assistant',
          selector: '#assistant-fab',
          inSidebar: false,
          radius: 999,
          pad: 7,
          icon: 'sparkles',
          title: hi ? 'RentUp AI असिस्टेंट' : 'RentUp AI Assistant',
          subtitle: hi ? 'अंग्रेज़ी या हिंदी में कुछ भी पूछें' : 'Ask anything about your rentals',
          desc: hi
            ? 'बकाया बिल, कुल कमाई, बिजली रीडिंग या किसी भी कमरे का हिसाब — यहाँ लिखकर पूछें और तुरंत जवाब पाएं!'
            : 'Ask questions in plain English or Hindi — like “Who has unpaid bills this month?” or “Total rent for Room 11” — and get instant answers.',
          preferTopMobile: true,
        },
      ],
    };
  }

  let state = {
    active: false,
    mode: 'idle', // 'welcome' | 'step' | 'done'
    stepIndex: 0,
    steps: [],
    copy: null,
    openedDrawerForTour: false,
    prevFocus: null,
    prevOverflow: '',
    rafId: 0,
    root: null,
    svg: null,
    cutout: null,
    ring: null,
    card: null,
    arrow: null,
    onKeyDown: null,
    onResizeOrScroll: null,
  };

  function resolveSteps(copy) {
    return copy.steps.filter((s) => Boolean(document.querySelector(s.selector)));
  }

  function ensureMobileDrawer(shouldOpen) {
    if (!isMobile()) return Promise.resolve();
    const open = isSidebarOpen();
    if (shouldOpen && !open) {
      state.openedDrawerForTour = true;
      if (window.AppleFluid?.toggleMobileDrawer) {
        window.AppleFluid.toggleMobileDrawer();
      } else {
        document.body.classList.add('sidebar-open');
        document.getElementById('sidebar-toggle')?.classList.add('active');
      }
      return wait(410);
    }
    if (!shouldOpen && open) {
      if (window.AppleFluid?.closeMobileDrawer) {
        window.AppleFluid.closeMobileDrawer();
      } else {
        document.body.classList.remove('sidebar-open');
        document.getElementById('sidebar-toggle')?.classList.remove('active');
      }
      state.openedDrawerForTour = false;
      return wait(360);
    }
    return Promise.resolve();
  }

  function createDom() {
    const root = document.createElement('div');
    root.id = 'rt-tour-root';
    root.className = 'rt-tour-root';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'RentUp Navigation Guide');

    // SVG mask cutout backdrop
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'rt-tour-svg');
    svg.setAttribute('aria-hidden', 'true');

    const defs = document.createElementNS(SVG_NS, 'defs');
    const mask = document.createElementNS(SVG_NS, 'mask');
    mask.setAttribute('id', 'rt-tour-mask');

    const maskBg = document.createElementNS(SVG_NS, 'rect');
    maskBg.setAttribute('x', '0');
    maskBg.setAttribute('y', '0');
    maskBg.setAttribute('width', '100%');
    maskBg.setAttribute('height', '100%');
    maskBg.setAttribute('fill', '#ffffff');

    const cutout = document.createElementNS(SVG_NS, 'rect');
    cutout.setAttribute('class', 'rt-tour-cutout');
    cutout.setAttribute('x', '50%');
    cutout.setAttribute('y', '50%');
    cutout.setAttribute('width', '0');
    cutout.setAttribute('height', '0');
    cutout.setAttribute('rx', '14');
    cutout.setAttribute('ry', '14');

    mask.appendChild(maskBg);
    mask.appendChild(cutout);
    defs.appendChild(mask);

    const backdrop = document.createElementNS(SVG_NS, 'rect');
    backdrop.setAttribute('class', 'rt-tour-backdrop');
    backdrop.setAttribute('x', '0');
    backdrop.setAttribute('y', '0');
    backdrop.setAttribute('width', '100%');
    backdrop.setAttribute('height', '100%');
    backdrop.setAttribute('mask', 'url(#rt-tour-mask)');

    svg.appendChild(defs);
    svg.appendChild(backdrop);

    const ring = document.createElement('div');
    ring.className = 'rt-tour-ring';
    ring.setAttribute('aria-hidden', 'true');

    const card = document.createElement('div');
    card.className = 'rt-tour-card';
    card.setAttribute('tabindex', '-1');

    root.appendChild(svg);
    root.appendChild(ring);
    root.appendChild(card);
    document.body.appendChild(root);

    state.root = root;
    state.svg = svg;
    state.cutout = cutout;
    state.ring = ring;
    state.card = card;
  }

  function hideSpotlight() {
    if (!state.cutout || !state.ring) return;
    state.cutout.setAttribute('width', '0');
    state.cutout.setAttribute('height', '0');
    state.ring.classList.remove('is-active');
  }

  function positionSpotlightAndCard(step) {
    if (!state.active || state.mode !== 'step' || !step) return;
    const el = document.querySelector(step.selector);
    if (!el) return;

    const rawRect = el.getBoundingClientRect();
    const pad = step.pad ?? 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const x = Math.max(4, rawRect.left - pad);
    const y = Math.max(4, rawRect.top - pad);
    const w = Math.min(vw - x - 4, rawRect.width + pad * 2);
    const h = Math.min(vh - y - 4, rawRect.height + pad * 2);
    const maxR = Math.min(w, h) / 2;
    const r = Math.min(step.radius ?? 14, maxR);

    state.cutout.setAttribute('x', String(x));
    state.cutout.setAttribute('y', String(y));
    state.cutout.setAttribute('width', String(Math.max(0, w)));
    state.cutout.setAttribute('height', String(Math.max(0, h)));
    state.cutout.setAttribute('rx', String(r));
    state.cutout.setAttribute('ry', String(r));

    state.ring.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    state.ring.style.width = `${Math.max(0, w)}px`;
    state.ring.style.height = `${Math.max(0, h)}px`;
    state.ring.style.borderRadius = `${r}px`;
    state.ring.classList.add('is-active');

    const card = state.card;
    const arrow = card.querySelector('.rt-tour-arrow');

    if (isMobile()) {
      card.removeAttribute('data-side');
      card.style.left = '';
      card.style.right = '';
      card.style.top = '';
      card.style.bottom = '';
      // Place card opposite to the highlighted element so it never covers it
      const rectCenterY = y + h / 2;
      const placeTop = step.preferTopMobile || rectCenterY > vh * 0.56;
      card.classList.toggle('is-mobile-top', placeTop);
      return;
    }

    card.classList.remove('is-mobile-top');
    const cardRect = card.getBoundingClientRect();
    const cw = cardRect.width || 392;
    const ch = cardRect.height || 230;
    const gap = 16;
    const margin = 16;

    // Choose best side based on available space
    const spaceRight = vw - (x + w);
    const spaceLeft = x;
    const spaceBottom = vh - (y + h);
    const spaceTop = y;

    let side = 'bottom';
    if (step.id === 'assistant' && spaceLeft >= cw + gap + margin) {
      side = 'left';
    } else if (step.inSidebar && spaceRight >= cw + gap + margin) {
      side = 'right';
    } else if (spaceBottom >= ch + gap + margin) {
      side = 'bottom';
    } else if (spaceTop >= ch + gap + margin) {
      side = 'top';
    } else if (spaceRight >= cw + gap + margin) {
      side = 'right';
    } else if (spaceLeft >= cw + gap + margin) {
      side = 'left';
    } else {
      side = spaceBottom >= spaceTop ? 'bottom' : 'top';
    }

    let left = margin;
    let top = margin;

    if (side === 'right') {
      left = x + w + gap;
      top = y + h / 2 - ch / 2;
    } else if (side === 'left') {
      left = x - cw - gap;
      top = y + h / 2 - ch / 2;
    } else if (side === 'bottom') {
      left = x + w / 2 - cw / 2;
      top = y + h + gap;
    } else {
      left = x + w / 2 - cw / 2;
      top = y - ch - gap;
    }

    left = Math.max(margin, Math.min(vw - cw - margin, left));
    top = Math.max(margin, Math.min(vh - ch - margin, top));

    card.setAttribute('data-side', side);
    card.style.bottom = 'auto';
    card.style.right = 'auto';
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;

    if (arrow) {
      if (side === 'right' || side === 'left') {
        const ay = Math.max(22, Math.min(ch - 36, y + h / 2 - top - 7));
        arrow.style.top = `${Math.round(ay)}px`;
        arrow.style.left = '';
      } else {
        const ax = Math.max(22, Math.min(cw - 36, x + w / 2 - left - 7));
        arrow.style.left = `${Math.round(ax)}px`;
        arrow.style.top = '';
      }
    }
  }

  function renderWelcome() {
    state.mode = 'welcome';
    hideSpotlight();
    const c = state.copy;
    const card = state.card;
    card.classList.add('is-centered', 'is-shown');
    card.classList.remove('is-mobile-top');
    card.removeAttribute('data-side');
    card.style.left = '';
    card.style.top = '';
    card.style.right = '';
    card.style.bottom = '';

    card.innerHTML = `
      <div class="rt-tour-top" style="margin-bottom:0.5rem">
        <span class="rt-tour-pill">${esc(c.welcomeBadge)}</span>
        <button type="button" class="rt-tour-skip" data-tour-action="skip">${esc(c.skip)}</button>
      </div>
      <div class="rt-tour-hero-badge">${iconSvg('home')}</div>
      <h2 class="rt-tour-title">${esc(c.welcomeTitle)}</h2>
      <p class="rt-tour-desc">${esc(c.welcomeDesc)}</p>
      <div class="rt-tour-features">
        ${c.features.map((f) => `<div class="rt-tour-feature">${iconSvg(f.icon)}<span>${esc(f.label)}</span></div>`).join('')}
      </div>
      <div class="rt-tour-actions">
        <button type="button" class="rt-tour-btn rt-tour-btn-secondary" data-tour-action="skip">${esc(c.skip)}</button>
        <button type="button" class="rt-tour-btn rt-tour-btn-primary" data-tour-action="start">${esc(c.start)} →</button>
      </div>
      <div class="rt-tour-kbd-row">
        <span><kbd class="rt-tour-kbd">Enter</kbd> ${esc(c.start)}</span>
        <span><kbd class="rt-tour-kbd">Esc</kbd> ${esc(c.skip)}</span>
      </div>
    `;
    card.querySelector('[data-tour-action="start"]')?.focus({ preventScroll: true });
  }

  function renderDone() {
    state.mode = 'done';
    hideSpotlight();
    const c = state.copy;
    const card = state.card;
    card.classList.add('is-centered', 'is-shown');
    card.classList.remove('is-mobile-top');
    card.removeAttribute('data-side');
    card.style.left = '';
    card.style.top = '';
    card.style.right = '';
    card.style.bottom = '';

    const confettiColors = ['#5856d6', '#34c759', '#ff9f0a', '#32d4c2', '#ff453a', '#8987f7'];
    const dots = confettiColors
      .map((color, idx) => {
        const left = 12 + idx * 14 + (idx % 2 === 0 ? 2 : -2);
        const delay = (idx * 65) + 'ms';
        return `<span style="left:${left}%;top:42px;background:${color};animation-delay:${delay}"></span>`;
      })
      .join('');

    card.innerHTML = `
      <div class="rt-tour-confetti" aria-hidden="true">${dots}</div>
      <div class="rt-tour-top" style="justify-content:center;margin-bottom:0.625rem">
        <span class="rt-tour-pill">${esc(c.doneBadge)}</span>
      </div>
      <div class="rt-tour-hero-badge is-success">${iconSvg('check')}</div>
      <h2 class="rt-tour-title">${esc(c.doneTitle)}</h2>
      <p class="rt-tour-desc">${esc(c.doneDesc)}</p>
      <div class="rt-tour-tip" style="justify-content:center;text-align:center">${iconSvg('bulb')}<span>${esc(c.doneTip)}</span></div>
      <div class="rt-tour-actions">
        <button type="button" class="rt-tour-btn rt-tour-btn-primary" data-tour-action="finish">${esc(c.done)}</button>
      </div>
    `;
    card.querySelector('[data-tour-action="finish"]')?.focus({ preventScroll: true });
  }

  async function renderStep(index) {
    const steps = state.steps;
    if (!steps.length) {
      renderDone();
      return;
    }
    if (index < 0) {
      await ensureMobileDrawer(false);
      renderWelcome();
      return;
    }
    if (index >= steps.length) {
      await ensureMobileDrawer(false);
      renderDone();
      return;
    }

    state.mode = 'step';
    state.stepIndex = index;
    const step = steps[index];
    const c = state.copy;

    // Open/close mobile drawer to reveal the actual target
    await ensureMobileDrawer(Boolean(step.inSidebar));
    if (!state.active || state.mode !== 'step' || state.stepIndex !== index) return;

    const el = document.querySelector(step.selector);
    if (!el) {
      renderStep(index + 1);
      return;
    }

    // Scroll main-page elements into comfortable view before measuring
    if (!step.inSidebar) {
      const rect = el.getBoundingClientRect();
      const computedPos = window.getComputedStyle(el).position;
      if (computedPos !== 'fixed' && (rect.top < 72 || rect.bottom > window.innerHeight - 96)) {
        el.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        await wait(320);
      }
    }

    if (!state.active || state.mode !== 'step' || state.stepIndex !== index) return;

    const pct = Math.round(((index + 1) / steps.length) * 100);
    const mapHtml = step.map
      ? `<div class="rt-tour-map">${step.map.map(([label, desc]) => `<div class="rt-tour-map-item"><span class="rt-tour-map-dot"></span><span><strong>${esc(label)}</strong> — ${esc(desc)}</span></div>`).join('')}</div>`
      : '';
    const tipHtml = step.tip
      ? `<div class="rt-tour-tip">${iconSvg('bulb')}<span>${esc(step.tip)}</span></div>`
      : '';

    const dotsHtml = steps
      .map((_, i) => {
        const cls = i === index ? 'rt-tour-dot is-active' : i < index ? 'rt-tour-dot is-done' : 'rt-tour-dot';
        return `<button type="button" class="${cls}" data-tour-goto="${i}" aria-label="${esc(c.stepOf(i + 1, steps.length))}"></button>`;
      })
      .join('');

    const card = state.card;
    card.classList.remove('is-centered');
    card.innerHTML = `
      <div class="rt-tour-arrow" aria-hidden="true"></div>
      <div class="rt-tour-top">
        <span class="rt-tour-pill">${esc(c.stepOf(index + 1, steps.length))}</span>
        <button type="button" class="rt-tour-skip" data-tour-action="skip">${esc(c.skip)}</button>
      </div>
      <div class="rt-tour-head">
        <div class="rt-tour-icon">${iconSvg(step.icon)}</div>
        <div>
          <h2 class="rt-tour-title">${esc(step.title)}</h2>
          <div class="rt-tour-subtitle">${esc(step.subtitle || '')}</div>
        </div>
      </div>
      <p class="rt-tour-desc">${esc(step.desc)}</p>
      ${mapHtml}
      ${tipHtml}
      <div class="rt-tour-progress-bar" aria-hidden="true">
        <div class="rt-tour-progress-fill" style="width:${pct}%"></div>
      </div>
      <div class="rt-tour-footer">
        <div class="rt-tour-dots">${dotsHtml}</div>
        <div class="rt-tour-actions">
          <button type="button" class="rt-tour-btn rt-tour-btn-secondary" data-tour-action="prev">← ${esc(c.back)}</button>
          <button type="button" class="rt-tour-btn rt-tour-btn-primary" data-tour-action="next">${index === steps.length - 1 ? esc(isHi() ? 'समाप्त करें' : 'Finish') : `${esc(c.next)} →`}</button>
        </div>
      </div>
      <div class="rt-tour-kbd-row">
        <span><kbd class="rt-tour-kbd">←</kbd> <kbd class="rt-tour-kbd">→</kbd> ${esc(c.kbdHint)}</span>
        <span><kbd class="rt-tour-kbd">Esc</kbd> ${esc(c.skip)}</span>
      </div>
    `;

    // Measure & place after DOM paint
    requestAnimationFrame(() => {
      positionSpotlightAndCard(step);
      card.classList.add('is-shown');
      // Subtle haptic cue if available
      try {
        if (window.AppleFluid?.triggerHaptic) window.AppleFluid.triggerHaptic('tap');
      } catch {}
    });
  }

  function finish(markDone = true) {
    if (!state.active) return;
    state.active = false;
    if (markDone) {
      try {
        localStorage.setItem(getStorageKey(), '1');
      } catch {}
    }

    if (state.openedDrawerForTour && isMobile()) {
      ensureMobileDrawer(false);
    }

    if (state.onKeyDown) document.removeEventListener('keydown', state.onKeyDown, true);
    if (state.onResizeOrScroll) {
      window.removeEventListener('resize', state.onResizeOrScroll);
      window.removeEventListener('scroll', state.onResizeOrScroll, true);
    }
    if (state.rafId) cancelAnimationFrame(state.rafId);

    const root = state.root;
    if (root) {
      root.classList.remove('is-visible');
      root.classList.add('is-closing');
      setTimeout(() => {
        root.remove();
      }, 280);
    }

    state.root = null;
    state.svg = null;
    state.cutout = null;
    state.ring = null;
    state.card = null;

    if (state.prevFocus && typeof state.prevFocus.focus === 'function' && document.contains(state.prevFocus)) {
      state.prevFocus.focus({ preventScroll: true });
    }
    state.prevFocus = null;
  }

  function bindEvents() {
    state.card.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-tour-action]');
      if (actionBtn) {
        const act = actionBtn.getAttribute('data-tour-action');
        if (act === 'skip' || act === 'finish') finish(true);
        else if (act === 'start') renderStep(0);
        else if (act === 'next') renderStep(state.stepIndex + 1);
        else if (act === 'prev') renderStep(state.stepIndex - 1);
        return;
      }
      const gotoBtn = e.target.closest('[data-tour-goto]');
      if (gotoBtn) {
        const idx = Number(gotoBtn.getAttribute('data-tour-goto'));
        if (Number.isInteger(idx)) renderStep(idx);
      }
    });

    // Clicking dark dimmed backdrop gently does nothing on steps (avoids accidental dismissal);
    // users exit cleanly via Skip or Esc.
    state.onKeyDown = (e) => {
      if (!state.active) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finish(true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (state.mode === 'welcome') renderStep(0);
        else if (state.mode === 'step') renderStep(state.stepIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (state.mode === 'step') renderStep(state.stepIndex - 1);
      } else if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        if (state.mode === 'welcome') renderStep(0);
        else if (state.mode === 'step') renderStep(state.stepIndex + 1);
        else if (state.mode === 'done') finish(true);
      }
    };
    document.addEventListener('keydown', state.onKeyDown, true);

    state.onResizeOrScroll = () => {
      if (!state.active || state.mode !== 'step' || state.rafId) return;
      state.rafId = requestAnimationFrame(() => {
        state.rafId = 0;
        if (state.active && state.mode === 'step') {
          positionSpotlightAndCard(state.steps[state.stepIndex]);
        }
      });
    };
    window.addEventListener('resize', state.onResizeOrScroll, { passive: true });
    window.addEventListener('scroll', state.onResizeOrScroll, true);
  }

  function start(force = false) {
    if (state.active) return;
    if (!force && !hasToken()) return;
    if (document.querySelector('.modal-overlay.active')) return;

    const u = getUser();
    const firstName = String(u.name || '').trim().split(/\s+/)[0] || '';
    state.copy = buildCopy(firstName);
    state.steps = resolveSteps(state.copy);
    state.active = true;
    state.openedDrawerForTour = false;
    state.prevFocus = document.activeElement;

    createDom();
    bindEvents();
    renderWelcome();

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        state.root?.classList.add('is-visible');
      });
    });
  }

  function reset() {
    try {
      localStorage.removeItem(getStorageKey());
    } catch {}
  }

  function maybeAutoStart() {
    if (!hasToken()) return;
    const params = new URLSearchParams(window.location.search);
    const force = params.get('tour') === '1';
    if (!force) {
      try {
        if (localStorage.getItem(getStorageKey()) === '1') return;
      } catch {
        return;
      }
    }
    // Wait briefly so dashboard icons, sidebar, stats, and assistant FAB finish mounting
    setTimeout(() => start(force), force ? 320 : 520);
  }

  window.RentUpTour = { start: () => start(true), reset, skip: () => finish(true) };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', maybeAutoStart);
  } else {
    maybeAutoStart();
  }
})();
