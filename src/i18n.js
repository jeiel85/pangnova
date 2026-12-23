const KO = {
  title: '팡노바', tagline: '딱 한 방. 전부 터집니다.', play: '터뜨리기', best: '최고 점수', bestStage: '최고 스테이지', bestChain: '최대 연쇄',
  lab: '연구소', settings: '설정', stage: '스테이지', boss: '보스', goal: '{n}개 터뜨리기', bossGoal: '대장을 부수세요',
  hint: '꾹 눌러 조준하고, 손을 떼면 팡!', again: '한 발 더!', chain: '연쇄',
  cheers: ['좋아요!', '대단해요!', '미쳤다!', '폭주 중!', '도파민 펑펑!', '팡노바!!!'], cleared: '싹쓸이!', saved: '남은 한 방 보너스',
  pick: '강화 카드를 고르세요', levels: 'Lv.{a} → {b}', newCard: '새 카드', common: '일반', rare: '희귀', epic: '전설',
  missed: '아깝다! {n}개 부족', bossMissed: '아깝다! 체력 {n} 남음', retry: '하트 하나로 다시 도전', over: '게임 끝', newBest: '신기록!', dust: '별가루', restart: '한 판 더', home: '처음으로',
  paused: '일시정지', resume: '계속하기', quit: '그만하고 정산', sound: '효과음', music: '음악', haptics: '진동', calm: '번쩍임·흔들림 줄이기', language: '언어', close: '닫기', privacy: '개인정보처리방침', licenses: '오픈소스 라이선스',
  labIntro: '별가루로 사는 강화는 사라지지 않습니다.', max: '최대', themes: '테마', locked: '{n}스테이지 도달 시 열림', using: '사용 중', use: '사용',
  noGl: '이 기기의 그래픽 기능(WebGL2)이 부족해 실행할 수 없습니다. Android System WebView를 업데이트해 주세요.',
  words: ['팡!', '펑!', '빵!', '쾅!', '뽕!', '콰광!', '와!', '짱!'],
  perk: {
    radius: ['큰 폭발', '폭발이 커집니다'], linger: ['긴 여운', '폭발이 오래 남습니다'], bolt: ['번개 사슬', '터질 때 번개가 옮겨붙습니다'],
    shard: ['별 파편', '터질 때 파편이 튑니다'], gold: ['황금 비', '황금 공이 많아집니다'], combo: ['연쇄 배당', '연쇄 점수가 커집니다'],
    tap: ['한 방 더', '스테이지마다 한 번 더 터치'], gravity: ['중력 폭발', '폭발이 공을 빨아들입니다'], bomb: ['폭탄 풍년', '폭탄 공이 많아집니다'],
    echo: ['메아리', '폭발이 한 번 더 터집니다'], crowd: ['바글바글', '공만 늘고 목표는 그대로'], heart: ['하트', '하트를 하나 얻습니다'],
  },
  labItem: { radius: ['기본 화력', '폭발 크기 +1.5%'], heart: ['심장 강화', '시작 하트 +1'], head: ['선물 상자', '카드 1장 들고 시작'], dust: ['별가루 자석', '별가루 +12%'] },
  themeName: { night: '밤거리', comic: '만화책', soda: '민트소다', lava: '용암' },
};
const EN = {
  title: 'PANGNOVA', tagline: 'One tap. Everything pops.', play: 'BLOW IT UP', best: 'Best score', bestStage: 'Best stage', bestChain: 'Best chain',
  lab: 'Lab', settings: 'Settings', stage: 'STAGE', boss: 'BOSS', goal: 'Pop {n}', bossGoal: 'Break the boss',
  hint: 'Hold to aim, let go to blast!', again: 'One more shot!', chain: 'CHAIN',
  cheers: ['Nice!', 'Great!', 'Insane!', 'Rampage!', 'DOPAMINE!', 'PANGNOVA!!!'], cleared: 'CLEARED!', saved: 'Unused shot bonus',
  pick: 'Pick an upgrade', levels: 'Lv.{a} → {b}', newCard: 'New', common: 'Common', rare: 'Rare', epic: 'Epic',
  missed: 'So close! {n} short', bossMissed: 'So close! {n} HP left', retry: 'Spend a heart, try again', over: 'Game over', newBest: 'NEW BEST!', dust: 'Stardust', restart: 'Play again', home: 'Home',
  paused: 'Paused', resume: 'Resume', quit: 'End run', sound: 'Sound', music: 'Music', haptics: 'Vibration', calm: 'Reduce flashes and shake', language: 'Language', close: 'Close', privacy: 'Privacy policy', licenses: 'Open source licences',
  labIntro: 'Upgrades bought with stardust are permanent.', max: 'Max', themes: 'Themes', locked: 'Reach stage {n}', using: 'In use', use: 'Use',
  noGl: 'This device cannot run the game (WebGL2 is missing). Please update Android System WebView.',
  words: ['BANG!', 'POP!', 'PANG!', 'BOOM!', 'POW!', 'KABOOM', 'WOW!', 'YES!'],
  perk: {
    radius: ['Big Bang', 'Blasts get larger'], linger: ['Afterglow', 'Blasts last longer'], bolt: ['Chain Bolt', 'Pops can throw lightning'],
    shard: ['Star Shards', 'Pops can throw shards'], gold: ['Gold Rain', 'More gold orbs'], combo: ['Chain Bonus', 'Chains score more'],
    tap: ['Extra Shot', 'One more tap per stage'], gravity: ['Gravity Well', 'Blasts pull orbs in'], bomb: ['Bomb Crop', 'More bomb orbs'],
    echo: ['Echo', 'Blasts can go off twice'], crowd: ['Crowded', 'More orbs, same goal'], heart: ['Heart', 'Gain one heart'],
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
