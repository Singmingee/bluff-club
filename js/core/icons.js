// BLUFF CLUB — inline SVG icon set (no external assets, no emoji dependency)

const ICONS = {
  logo: '<path d="M12 1.8 22.2 12 12 22.2 1.8 12z"/><path d="M12 7.2 16.8 12 12 16.8 7.2 12z" fill="currentColor" stroke="none"/>',
  coin: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4 16.2 12 12 16.6 7.8 12z" fill="currentColor" stroke="none"/>',
  flame: '<path d="M12 2.2c1.9 3.6 5.9 5.6 5.9 10.4a5.9 5.9 0 0 1-11.8 0c0-1.9.9-3.4 2-4.8.5 1.4 1.4 2 2.4 2C10 6.8 10.9 4 12 2.2z" fill="currentColor" stroke="none"/>',
  soundOn: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.2 5.8a9 9 0 0 1 0 12.4"/>',
  soundOff: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" stroke="none"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.3 9.3a2.8 2.8 0 1 1 4.4 2.3c-1 .6-1.7 1.2-1.7 2.4"/><circle cx="12" cy="17.4" r="1.1" fill="currentColor" stroke="none"/>',
  arrowLeft: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
  arrowRight: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
  bolt: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12L13 2z" fill="currentColor" stroke="none"/>',
  eye: '<path d="M2.5 12S6.2 5.5 12 5.5 21.5 12 21.5 12 17.8 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  magnifier: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.4 15.4 21 21"/>',
  beer: '<path d="M5 8h10v12H5z"/><path d="M15 10.5h2.5a2.5 2.5 0 0 1 0 5H15"/><path d="M5 5.5c1.5-1.4 3-1.4 4.5 0 1.5-1.4 3-1.4 4.5 0"/>',
  cuffs: '<circle cx="7.5" cy="12" r="4"/><circle cx="16.5" cy="12" r="4"/><path d="M11.5 12h1"/>',
  saw: '<path d="M14.5 4.5a2.5 2.5 0 0 1 3.5 0l1.5 1.5a2.5 2.5 0 0 1 0 3.5L8 21H3v-4.5z"/><path d="M3 16.5h5V21"/><path d="M3.5 21l1.2-1.2M6 21l1.2-1.2M8.5 21l1.2-1.2"/>',
  heart: '<path d="M12 20.5S4.5 16 2.7 11.3A5 5 0 0 1 12 7.6a5 5 0 0 1 9.3 3.7C19.5 16 12 20.5 12 20.5z" fill="currentColor" stroke="none"/>',
  crown: '<path d="M3 18h18l-1.5-10-5 4L12 5 9.5 12l-5-4z" fill="currentColor" stroke="none"/>',
  edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="M14.5 7.5l3 3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" stroke="none"/>',
  cards: '<rect x="4" y="7" width="10" height="14" rx="2"/><path d="M8 4.5h9a2.5 2.5 0 0 1 2.5 2.5v10"/>',
  spade: '<path d="M12 3c3 3.4 6.5 5.5 6.5 8.7a3.6 3.6 0 0 1-5.4 3.1L13 21h-2l-.1-6.2a3.6 3.6 0 0 1-5.4-3.1C5.5 8.5 9 6.4 12 3z" fill="currentColor" stroke="none"/>',
  shotgun: '<path d="M2.5 8.5h14v2.8h-14z"/><path d="M16.5 8.5h3.2l1 1.4-1 1.4h-3.2z"/><path d="M5.5 11.3 2.5 18l3 1.4 2.6-8.1z"/><path d="M9.5 13.2h4"/><path d="M12.5 11.3c0 1.8-2 2-2.4.4"/>',
  revolver: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="7.4" r="1.2"/><circle cx="16.4" cy="12" r="1.2"/><circle cx="12" cy="16.6" r="1.2"/><circle cx="7.6" cy="12" r="1.2"/><circle cx="15.1" cy="8.9" r="1.1"/><circle cx="8.9" cy="15.1" r="1.1"/><path d="M19.5 4.5 21.5 2.5"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3 3 0 0 0 7 10.5M17 6h3v1.5a3 3 0 0 1-3 3M12 14v4M8.5 20h7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  check: '<path d="M5 12.5 10 17.5 19 7"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c1-3.8 3.8-5.5 7.5-5.5s6.5 1.7 7.5 5.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  logout: '<path d="M9.5 4.5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h3.5"/><path d="M15 8l4 4-4 4"/><path d="M19 12H9"/>',
  shield: '<path d="M12 2.8 19.5 5.2v6c0 4.6-3.2 8.1-7.5 10-4.3-1.9-7.5-5.4-7.5-10v-6z"/><path d="M8.8 11.8l2.3 2.3 4.2-4.4"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1.2 1.2"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1.2-1.2"/>',
  shop: '<path d="M5 8h14l-1.2 11.2a1.5 1.5 0 0 1-1.5 1.3H7.7a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M8.5 10V7a3.5 3.5 0 0 1 7 0v3"/>',
  users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5c.8-3 3-4.4 6-4.4s5.2 1.4 6 4.4"/><path d="M16 5.6a3.2 3.2 0 0 1 0 6M18.2 15.4c1.7.7 2.7 2 3.2 4"/>',
};

export function icon(name, size = 18, cls = '') {
  const body = ICONS[name] || ICONS.spade;
  return `<svg class="ic ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
