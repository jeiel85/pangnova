const KO = {
  title: '팡노바', tagline: '모인 곳을 노려 펑펑', play: '터뜨리기', best: '최고 점수', bestStage: '최고 스테이지', bestShot: '한 방 최다',
  lab: '연구소', settings: '설정', stage: '스테이지', boss: '보스', goal: '{s}초 안에 {n}개', bossGoal: '방패가 열린 쪽을 노리세요',
  hint: '공이 모인 곳을 누르세요', feverHint: '한 번에 많이 터뜨리면 피버가 빨리 찹니다', fever: '피버', feverOn: '피버! 폭탄 무한',
  surprise: { rain: '황금 비!', flood: '와르르!', giant: '왕방울!' }, crown: '점수 ×{n}!', rage: '대장이 화났다!',
  debut: { crown: '왕관 공: 점수 2배, 폭탄 가득', water: '× 물방울: 닿으면 폭발이 꺼집니다', split: '뭉친 공: 셋으로 갈라집니다' }, fuse: '{name} {a}/{b} → {to}', fusion: '합체', shot: '한 방에', big: '한 방 {n}개!\n폭탄 +1', feverTotal: '피버 {n}개!', bigHint: '폭탄 하나로 {n}개를 터뜨리면 폭탄을 돌려받습니다',
  twist: {
    dash: ['후다닥', '공이 빠르게 돌아다닙니다'], tiny: ['깨알', '작은 공이 잔뜩 나옵니다'], jumbo: ['큼직', '큰 공이 나옵니다'],
    dark: ['깜깜', '폭발 빛에 공이 드러납니다'], boom: ['화약고', '폭탄 공이 잔뜩 나옵니다'],
  },
  cleared: '싹쓸이!', saved: '남은 시간 보너스',
  pick: '강화 카드를 고르세요', levels: 'Lv.{a} → {b}', newCard: '새 카드', common: '일반', rare: '희귀', epic: '전설',
  soClose: '아깝다!', missed: '{n}개 부족', bossMissed: '체력 {n} 남음', retry: '하트 하나로 다시 도전', over: '게임 끝', newBest: '신기록!', dust: '별가루', restart: '한 판 더', home: '처음으로',
  paused: '일시정지', resume: '계속하기', quit: '그만하고 정산', sound: '효과음', music: '음악', haptics: '진동', calm: '번쩍임·흔들림 줄이기', language: '언어', close: '닫기', privacy: '개인정보처리방침', licenses: '오픈소스 라이선스',
  labIntro: '별가루로 사는 강화는 사라지지 않습니다.', max: '최대', themes: '테마', locked: '{n}스테이지 도달 시 열림', using: '사용 중', use: '사용',
  noGl: '이 기기의 그래픽 기능(WebGL2)이 부족해 실행할 수 없습니다. Android System WebView를 업데이트해 주세요.',
  words: ['팡!', '펑!', '빵!', '쾅!', '뽕!', '콰광!', '와!', '×2'],
  perk: {
    radius: ['큰 폭발', '폭발이 커집니다'], linger: ['긴 여운', '폭발이 오래 남습니다'], bolt: ['번개 사슬', '터질 때 번개가 옮겨붙습니다'],
    shard: ['별 파편', '터질 때 파편이 튑니다'], gold: ['황금 비', '황금 공이 많아집니다'], combo: ['연쇄 배당', '연쇄 점수가 커집니다'],
    tap: ['한 방 더', '폭탄을 하나 더 들 수 있습니다'], gravity: ['중력 폭발', '폭발이 공을 빨아들입니다'], bomb: ['폭탄 풍년', '폭탄 공이 많아집니다'],
    echo: ['메아리', '폭발이 한 번 더 터집니다'], crowd: ['바글바글', '공만 늘고 목표는 그대로'], heart: ['하트', '하트를 하나 얻습니다'],
    storm: ['천둥 구름', '18연쇄마다 먼 공에 벼락 2발'], meteor: ['유성 폭탄', '던진 폭탄에서 파편 10개가 튑니다'], hole: ['블랙홀', '던진 폭탄이 먼 공까지 빨아들입니다'],
    jackpot: ['잭팟', '황금 공 점수 3배, 피버 충전 4배'], relay: ['무한 릴레이', '폭탄이 25% 빨리 채워집니다'],
  },
  labItem: { radius: ['기본 화력', '폭발 크기 +1.5%'], heart: ['심장 강화', '시작 하트 +1'], head: ['선물 상자', '카드 1장 들고 시작'], dust: ['별가루 자석', '별가루 +12%'] },
  themeName: { night: '밤거리', comic: '만화책', soda: '민트소다', lava: '용암' },
};
const EN = {
  title: 'PANGNOVA', tagline: 'Find the crowd. Blast it.', play: 'BLOW IT UP', best: 'Best score', bestStage: 'Best stage', bestShot: 'Best bomb',
  lab: 'Lab', settings: 'Settings', stage: 'STAGE', boss: 'BOSS', goal: 'Pop {n} in {s}s', bossGoal: 'Hit it through the open side',
  hint: 'Tap where orbs crowd together', feverHint: 'Big blasts fill the fever gauge faster', fever: 'FEVER', feverOn: 'FEVER! No limits',
  surprise: { rain: 'GOLD RAIN!', flood: 'FLOOD!', giant: 'GIANT!' }, crown: 'SCORE ×{n}!', rage: 'BOSS IS MAD!',
  debut: { crown: 'Crown orb: double score, full bombs', water: '× Water: puts out nearby blasts', split: 'Cluster: breaks into three' }, fuse: '{name} {a}/{b} → {to}', fusion: 'Fusion', shot: 'IN ONE BOMB', big: '{n} IN ONE!\n+1 BOMB', feverTotal: 'FEVER: {n}!', bigHint: 'Pop {n} with one bomb to get it back',
  twist: {
    dash: ['RUSH', 'Orbs run fast'], tiny: ['TINY', 'Lots of small orbs'], jumbo: ['JUMBO', 'Large orbs'],
    dark: ['LIGHTS OUT', 'Blasts light up the orbs'], boom: ['POWDER KEG', 'Lots of bomb orbs'],
  },
  cleared: 'CLEARED!', saved: 'Time bonus',
  pick: 'Pick an upgrade', levels: 'Lv.{a} → {b}', newCard: 'New', common: 'Common', rare: 'Rare', epic: 'Epic',
  soClose: 'So close!', missed: '{n} short', bossMissed: '{n} HP left', retry: 'Spend a heart, try again', over: 'Game over', newBest: 'NEW BEST!', dust: 'Stardust', restart: 'Play again', home: 'Home',
  paused: 'Paused', resume: 'Resume', quit: 'End run', sound: 'Sound', music: 'Music', haptics: 'Vibration', calm: 'Reduce flashes and shake', language: 'Language', close: 'Close', privacy: 'Privacy policy', licenses: 'Open source licences',
  labIntro: 'Upgrades bought with stardust are permanent.', max: 'Max', themes: 'Themes', locked: 'Reach stage {n}', using: 'In use', use: 'Use',
  noGl: 'This device cannot run the game (WebGL2 is missing). Please update Android System WebView.',
  words: ['BANG!', 'POP!', 'PANG!', 'BOOM!', 'POW!', 'KABOOM', 'WOW!', '×2'],
  perk: {
    radius: ['Big Bang', 'Blasts get larger'], linger: ['Afterglow', 'Blasts last longer'], bolt: ['Chain Bolt', 'Pops can throw lightning'],
    shard: ['Star Shards', 'Pops can throw shards'], gold: ['Gold Rain', 'More gold orbs'], combo: ['Chain Bonus', 'Chains score more'],
    tap: ['Extra Shot', 'Hold one more bomb'], gravity: ['Gravity Well', 'Blasts pull orbs in'], bomb: ['Bomb Crop', 'More bomb orbs'],
    echo: ['Echo', 'Blasts can go off twice'], crowd: ['Crowded', 'More orbs, same goal'], heart: ['Heart', 'Gain one heart'],
    storm: ['Thunderhead', 'Every 18 pops, 2 bolts strike far orbs'], meteor: ['Meteor Bomb', 'Thrown bombs spray 10 shards'], hole: ['Black Hole', 'Thrown bombs pull in distant orbs'],
    jackpot: ['Jackpot', 'Gold: 3x score, 4x fever charge'], relay: ['Endless Relay', 'Bombs refill 25% faster'],
  },
  labItem: { radius: ['Firepower', 'Blast size +1.5%'], heart: ['Strong Heart', '+1 starting heart'], head: ['Gift Box', 'Start with a card'], dust: ['Dust Magnet', 'Stardust +12%'] },
  themeName: { night: 'Night', comic: 'Comic', soda: 'Mint Soda', lava: 'Lava' },
};
export const STRINGS = { ko: KO, en: EN };

let lang = 'ko';
export const setLang = (l) => { lang = l; };
export const getLang = () => lang;
export const detectLang = (tag) => (/^ko\b/i.test(tag ?? '') ? 'ko' : 'en');
export const t = (key, vars = {}) =>
  STRINGS[lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k]);
export const list = (key) => STRINGS[lang][key];

const UNITS = { ko: [[1e16, '경'], [1e12, '조'], [1e8, '억'], [1e4, '만']], en: [[1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']] };
export function formatNumber(n, l = lang) {
  // Four digits read fine as they are; units start where the number gets long.
  if (n < 10000) return Math.floor(n).toLocaleString('en-US');
  for (const [size, unit] of UNITS[l]) {
    if (n >= size) {
      const v = n / size;
      const digits = v < 10 ? 2 : v < 100 ? 1 : 0;
      const cut = Math.floor(v * 10 ** digits) / 10 ** digits;
      return `${cut.toLocaleString('en-US', { maximumFractionDigits: digits })}${unit}`;
    }
  }
  return String(n);
}
