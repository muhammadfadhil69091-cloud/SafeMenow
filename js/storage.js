/**
 * SafeMe: Offline Rescue — Versioned localStorage Data Layer
 * Persists Products/SDK Tiers, Microblog Updates, and Incoming SOS Packets.
 */
(function (global) {
  'use strict';

  const SafeMe = (global.SafeMe = global.SafeMe || {});

  const KEYS = Object.freeze({
    PRODUCTS: 'safeme_products_v1',
    POSTS: 'safeme_posts_v1',
    SOS_QUEUE: 'safeme_sos_queue_v1',
    ADMIN_SESSION: 'safeme_admin_session_v1'
  });

  const DEFAULT_PRODUCTS = [
    {
      id: 'prod-citizen-free',
      name: 'SafeMe Citizen App — Free',
      tier: 'B2C Public',
      priceLabel: 'Free Forever',
      summary: 'Offline peer-to-peer chat, one-tap GPS SOS, QR courier relay, and 3200 Hz acoustic whistle for families and travelers.',
      features: [
        'Zero-internet SOS status & victim headcount (1 to 15 people)',
        'QR code & 3200 Hz acoustic courier relay with zero hardware',
        'Daily offline neighbor chat for hiking, campuses, and concerts'
      ],
      specs: 'iOS 14+ & Android 8+ | 6.4 MB install | Zero background tracking',
      highlighted: false
    },
    {
      id: 'prod-partner-sdk',
      name: 'SafeMe Partner SDK — Institutions',
      tier: 'Partner Embed (< 2MB)',
      priceLabel: 'Institutional License',
      summary: 'Drop-in < 2MB SDK for weather, local news, university, and municipal apps with automatic multi-app arbitration.',
      features: [
        'Under 2MB binary footprint with near-zero idle battery drain',
        'Signed offline advisory broadcast verification to block hoaxes',
        'Co-exists across multiple installed partner apps automatically'
      ],
      specs: 'Android AAR & iOS XCFramework | < 1.8 MB | Offline-first SQLite queue',
      highlighted: true
    },
    {
      id: 'prod-enterprise-command',
      name: 'SafeMe Enterprise Command — B2B',
      tier: 'SAR, Mining & Insurers',
      priceLabel: 'Custom Deployment',
      summary: 'Operational Safety & Incident Command console for SAR/BPBD teams, mining sites, high-rises, and insurance responders.',
      features: [
        'Live triage map of relayed SOS packets and collective victim counts',
        'Signed evacuation route pushes and facility mustering checklists',
        'Audit-ready incident logs and post-blackout compliance reporting'
      ],
      specs: 'Browser Command Console + Relay Gateways | Role-based triage export',
      highlighted: false
    }
  ];

  const DEFAULT_POSTS = [
    {
      id: 'post-qr-courier-protocol',
      title: 'How QR & Acoustic Courier Relay Bridges 10 km Dead Zones',
      category: 'Field Protocol',
      publishedAt: '2026-12-08',
      author: 'SafeMe Field Engineering',
      summary: 'When towers collapse, moving pedestrians, cyclists, and volunteers carry signed SOS QR packets to the edge of signal coverage.',
      body: 'During major earthquakes or coastal floods, cellular backhaul often fails within minutes. SafeMe encodes compact SOS packets—status, collective victim count, timestamp, and GPS coordinates—into a scannable QR frame and optional 3200 Hz acoustic pulse. Any passing smartphone running SafeMe or a Partner SDK app scans the packet in under two seconds and automatically forwards it the moment it reaches intact connectivity.'
    },
    {
      id: 'post-sdk-v2-release',
      title: 'SafeMe Partner SDK v2.4 Cuts Footprint to 1.7 MB with Zero Idle Drain',
      category: 'SDK Release',
      publishedAt: '2026-11-29',
      author: 'SDK Core Team',
      summary: 'Weather, transit, and campus apps can now embed full offline SOS and relay capabilities without impacting battery benchmarks.',
      body: 'Version 2.4 introduces event-driven wakeups and cross-app packet arbitration. If a citizen has three partner apps installed on one phone, the SDK automatically elects a single active relay handler so devices never duplicate broadcasts or drain battery while idle.'
    },
    {
      id: 'post-earthquake-family-kit',
      title: '72-Hour Blackout Checklist: Preparing Elderly & Children Without Phones',
      category: 'Preparedness',
      publishedAt: '2026-11-15',
      author: 'Community Resilience Desk',
      summary: 'One charged smartphone in a household can register collective victim counts for neighbors, seniors, and kids in a single tap.',
      body: 'Disaster telemetry consistently shows that seniors and young children rarely carry charged smartphones during sudden evacuations. SafeMe lets one responder or family member switch the victim counter to 2–5 or 6–15 people, attaching a single verified GPS anchor so SAR/BPBD teams dispatch the right transport capacity on the first trip.'
    }
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function safeRead(key) {
    try {
      const raw = global.localStorage.getItem(key);
      if (raw === null) {
        return { ok: true, missing: true, data: null };
      }
      return { ok: true, missing: false, data: JSON.parse(raw) };
    } catch (err) {
      return { ok: false, missing: false, data: null, error: err && err.message ? err.message : 'Unable to read localStorage.' };
    }
  }

  function safeWrite(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Unable to write to localStorage.' };
    }
  }

  function ensureSeeded() {
    const prodRes = safeRead(KEYS.PRODUCTS);
    if (!prodRes.ok) return prodRes;
    if (prodRes.missing || !Array.isArray(prodRes.data)) {
      const writeProd = safeWrite(KEYS.PRODUCTS, clone(DEFAULT_PRODUCTS));
      if (!writeProd.ok) return writeProd;
    }

    const postRes = safeRead(KEYS.POSTS);
    if (!postRes.ok) return postRes;
    if (postRes.missing || !Array.isArray(postRes.data)) {
      const writePost = safeWrite(KEYS.POSTS, clone(DEFAULT_POSTS));
      if (!writePost.ok) return writePost;
    }

    const sosRes = safeRead(KEYS.SOS_QUEUE);
    if (!sosRes.ok) return sosRes;
    if (sosRes.missing || !Array.isArray(sosRes.data)) {
      const writeSos = safeWrite(KEYS.SOS_QUEUE, []);
      if (!writeSos.ok) return writeSos;
    }

    return { ok: true };
  }

  function getProducts() {
    const seed = ensureSeeded();
    if (!seed.ok) return { ok: false, items: [], error: seed.error };
    const res = safeRead(KEYS.PRODUCTS);
    if (!res.ok || !Array.isArray(res.data)) {
      return { ok: false, items: [], error: res.error || 'Corrupt products data.' };
    }
    return { ok: true, items: res.data };
  }

  function saveProducts(items) {
    return safeWrite(KEYS.PRODUCTS, items);
  }

  function getPosts() {
    const seed = ensureSeeded();
    if (!seed.ok) return { ok: false, items: [], error: seed.error };
    const res = safeRead(KEYS.POSTS);
    if (!res.ok || !Array.isArray(res.data)) {
      return { ok: false, items: [], error: res.error || 'Corrupt updates data.' };
    }
    return { ok: true, items: res.data };
  }

  function savePosts(items) {
    return safeWrite(KEYS.POSTS, items);
  }

  function getSosQueue() {
    const seed = ensureSeeded();
    if (!seed.ok) return { ok: false, items: [], error: seed.error };
    const res = safeRead(KEYS.SOS_QUEUE);
    if (!res.ok || !Array.isArray(res.data)) {
      return { ok: false, items: [], error: res.error || 'Corrupt SOS queue data.' };
    }
    return { ok: true, items: res.data };
  }

  function saveSosQueue(items) {
    return safeWrite(KEYS.SOS_QUEUE, items);
  }

  function addSosPacket(packet) {
    const res = getSosQueue();
    if (!res.ok) return res;
    const next = [packet, ...res.items].slice(0, 50);
    const write = saveSosQueue(next);
    return write.ok ? { ok: true, item: packet } : write;
  }

  function resetDemoData() {
    const p = safeWrite(KEYS.PRODUCTS, clone(DEFAULT_PRODUCTS));
    if (!p.ok) return p;
    const m = safeWrite(KEYS.POSTS, clone(DEFAULT_POSTS));
    if (!m.ok) return m;
    return { ok: true };
  }

  function getAdminSession() {
    const res = safeRead(KEYS.ADMIN_SESSION);
    if (!res.ok || !res.data) return null;
    return res.data;
  }

  function setAdminSession(session) {
    if (!session) {
      try {
        global.localStorage.removeItem(KEYS.ADMIN_SESSION);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err.message };
      }
    }
    return safeWrite(KEYS.ADMIN_SESSION, session);
  }

  function generateId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  SafeMe.storage = {
    KEYS,
    DEFAULT_PRODUCTS,
    DEFAULT_POSTS,
    ensureSeeded,
    getProducts,
    saveProducts,
    getPosts,
    savePosts,
    getSosQueue,
    saveSosQueue,
    addSosPacket,
    resetDemoData,
    getAdminSession,
    setAdminSession,
    generateId
  };
})(window);
