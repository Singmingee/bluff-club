// BLUFF CLUB — the 5 games shown on the lobby grid

import { fmt } from './core/util.js';

export const GAMES = [
  {
    id: 'liars-dice',
    no: '01',
    en: "LIAR'S DICE",
    kr: '라이어스 다이스',
    icon: 'dice',
    accent: '#2ed689',
    accent2: '#f2c46d',
    tag: '2–4인 · AI 심리전',
    desc: '5개의 주사위, 1개의 거짓말. 컵 속 눈을 읽고 입찰을 올려라!',
    record(s) {
      if (!s || !s.played) return 'READY · 첫 입찰을 기다리는 중';
      if (s.wins > 0) return `${s.wins}승 ${s.losses}패 · 최대 ${s.best || 2}인전 우승`;
      return `${s.wins}승 ${s.losses}패 · 첫 우승 도전`;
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
    tag: '솔로 · 연승 배수',
    desc: '높음? 낮음? 적중할수록 배수가 폭발한다. ×12.0+까지 질러라!',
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
    tag: '1:1 · 도구 4종',
    desc: '공포탄이면 한 턴 더! 도구를 써서 딜러를 먼저 무너뜨려라.',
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
    tag: '솔로 · 6연발 배수',
    desc: '6칸 실린더, LIVE 1~3개. 철컥—살아남고 배수를 터뜨려라!',
    record(s) {
      if (!s || !s.played) return '최고 배수 ×—';
      if (s.best > 0) return `최고 배수 ×${s.best} · ${s.wins}승 ${s.losses}패`;
      return `${s.wins}승 ${s.losses}패 · 최고 배수 ×—`;
    },
  },
];

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));
