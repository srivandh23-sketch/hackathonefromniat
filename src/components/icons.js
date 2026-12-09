/**
 * Consistent 2px-stroke inline SVG line-icon set (no emojis).
 * All icons inherit currentColor and stay accessible via aria-hidden="true".
 */
const ICON_PATHS = {
  swarm: '<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="M10.5 7.2L6.5 15.8M13.5 7.2l4 8.6M7.5 18h9"/>',
  map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z"/><path d="M9 4v14M15 6v14"/>',
  truck: '<path d="M1 4h13v11H1z"/><path d="M14 8h4l4 4v3h-8V8z"/><circle cx="5.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/>',
  box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4V7z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
  shield: '<path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  cloudRain: '<path d="M6 15h11a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.2 6.5 4.2 4.2 0 0 0 6 15z"/><path d="M8 18v2M12 18v2M16 18v2"/>',
  alert: '<path d="M12 3L2 20h20L12 3z"/><path d="M12 9v5M12 17h.01"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 6-2 8-2 8h16s-2-2-2-8z"/><path d="M10 19a2 2 0 0 0 4 0"/>',
  play: '<polygon points="6,4 20,12 6,20"/>',
  check: '<polyline points="4,12 9,17 20,6"/>',
  cross: '<line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/>',
  pin: '<path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.5 4.5L21 15"/><path d="M21 20v-5h-5"/>',
  flag: '<path d="M5 21V4h11l-1.5 4L16 12H5"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="1"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  download: '<path d="M12 3v12"/><polyline points="7,10 12,15 17,10"/><path d="M4 19h16"/>',
  search: '<circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 19a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15 19a4.5 4.5 0 0 1 6-3"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M10 21v-5h4v5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/>'
};

export function icon(name, size = 16, extraClass = '') {
  const path = ICON_PATHS[name] || ICON_PATHS.check;
  const cls = extraClass ? `ui-icon ${extraClass}` : 'ui-icon';
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}
