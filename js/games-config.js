// BLUFF CLUB — the 5 games shown on the lobby grid

import { fmt } from './core/util.js';

export const GAMES = [
  {
    id: 'lucky-wheel',
    no: '01',
    en: 'LUCKY WHEEL',
    kr: '골드 휠',
    icon: 'wheel',
    accent: '#f2c46d',
    accent2: '#2ed689',
    tag: '솔로 · ×2~×50 잭팟',
    desc: '틱… 틱… 멈출 때! 황동 휠을 돌려 ×2~×50 골드 잭팟을 터뜨려라.',
    record(s) {
      if (!s || !s.played) return '최고 배수 ×—';
      if (s.best > 0) return `최고 배수 ×${s.best} · ${s.wins}승 ${s.losses}패`;
      return `${s.wins}승 ${s.losses}패 · 최고 배수 ×—`;
    },
  },
  {
    id: 'hi-lo',
    no: '02',
    en: 'HI-LO RUSH',
    kr: '하이로우 러시',
    icon: 'cards',
    accent: '#ff9b54',
    accent2: '#ffe1a1',
    tag: '솔로 · HIGH/LOW/SAME 배팅',
    desc: '공개 카드를 보고 높음/낮음/같음에 베팅 — 맞히면 즉시 배당금!',
    record(s) {
      if (!s || !s.played) return '최고 배수 ×—';
      if (s.best > 0) return `최고 배수 ×${s.best} · ${s.wins}승 ${s.losses}패`;
      return `${s.wins}승 ${s.losses}패 · 최고 배수 ×—`;
    },
  },
  {
    id: 'indian-poker',
    no: '03',
    en: 'INDIAN POKER',
    kr: '인디언 포커',
    icon: 'spade',
    accent: '#e5484d',
    accent2: '#ffb057',
    tag: '1:1 / 3인 · 눈치 싸움',
    desc: '상대 카드는 보이는데 내 카드만 안 보인다? 베팅으로 속여라!',
    record(s) {
      if (!s || !s.played) return '최고 승리 —';
      if (s.best > 0) return `최고 승리 +${fmt(s.best)} · ${s.wins}승 ${s.losses}패`;
      return `${s.wins}승 ${s.losses}패 · 최고 승리 —`;
    },
  },
  {
    id: 'buckshot',
    no: '04',
    en: 'BUCKSHOT ROULETTE',
    kr: '벅샷 룰렛',
    icon: 'shotgun',
    accent: '#6fb1ff',
    accent2: '#e5484d',
    tag: '3라운드 · 도구 8종',
    desc: '3개 라운드를 돌파하고 더블 오어 낫싱! 도구 8종과 확률로 딜러를 무너뜨려라.',
    record(s) {
      if (!s || !s.played) return '딜러 격파 0회';
      return `딜러 격파 ${s.wins}회 · ${s.wins}승 ${s.losses}패`;
    },
  },
  {
    id: 'russian-roulette',
    no: '05',
    en: 'RUSSIAN ROULETTE',
    kr: '러시안 룰렛',
    icon: 'revolver',
    accent: '#f2c46d',
    accent2: '#e5484d',
    tag: '2~4인 · 턴제 서바이벌',
    desc: '돌아가며 방아쇠를 당겨라! 철컥 생존, 탕 탈락 — 마지막 생존자가 팟 독식.',
    record(s) {
      if (!s || !s.played) return '최후의 생존자 0회';
      return `최후의 생존자 ${s.wins}회 · ${s.wins}승 ${s.losses}패`;
    },
  },
];

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));
