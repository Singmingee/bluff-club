// BLUFF CLUB v2.0 — ONE game only: 3D 1st-person BUCKSHOT ROULETTE.
import { fmt } from './core/util.js?v=3.2.3';

export const GAMES = [
  {
    id: 'buckshot',
    no: '01',
    en: 'BUCKSHOT ROULETTE 3D',
    kr: '벅샷 룰렛 3D',
    icon: 'shotgun',
    accent: '#6fb1ff',
    accent2: '#e5484d',
    tag: '3D 1인칭 · 3라운드 · 도구 8종',
    desc: '어두운 지하 테이블, 장전된 산탄총. 3개 라운드를 돌파하고 더블 오어 낫싱으로 상금을 키워라.',
    record(s) {
      if (!s || !s.played) return '딜러 격파 0회';
      return `딜러 격파 ${s.wins}회 · ${s.wins}승 ${s.losses}패 · 최고 +${fmt(s.best || 0)}`;
    },
  },
];

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g]));
