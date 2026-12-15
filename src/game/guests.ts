import { CHARACTERS, CHAR_BY_ID } from './characters';
import type { CharDef, CharId } from './types';

// Share tuned action sets and reverse-race coefficients, never member identities.
const animals = [
  '토끼|당근 부스터|깡총 견제|달나라 질주',
  '거북이|물살 타기|등껍질 방어|바다 도약',
  '고양이|사뿐 질주|냥냥 펀치|고양이 해일',
  '강아지|폴짝 스텝|왈왈 짖기|멍멍 대소동',
  '곰|꿀 추적|곰 발걸음|불곰 집중력',
  '펭귄|배 슬라이딩|빙판 설치|남극 대작전',
  '여우|꼬리 바람|여우의 반격|구미호 변신',
  '돼지|데굴데굴|꿀꿀 페인트|무한 돌진',
  '개구리|개구리 도약|혀로 견제|연못 대역전',
  '판다|대나무 간식|행운의 죽순|판다 대폭주',
  '호랑이|맹수 질주|포효|호랑이 기세',
  '물범|파도 질주|매끈 회피|빙하 도약',
  '코알라|나무 타기|잎사귀 폭탄|숲의 파도',
  '병아리|총총걸음|삐약 경보|병아리 행진',
  '햄스터|해바라기 추적|쏙쏙 회피|쳇바퀴 가속',
  '사자|왕의 출발|초원 함정|백수의 왕',
  '너구리|꼬리 질주|마지막 추격|너구리 번개',
  '수달|물살 드리블|돌멩이 페인트|급류 돌진',
  '양|양떼 추격|울음 견제|구름 대역전',
  '다람쥐|도토리 충전|행운의 열매|도토리 축제',
];

export const guests: CharDef[] = animals.map((entry, i) => {
  const [type, first, second, ult] = entry.split('|');
  const base = CHARACTERS[i % 10];
  const id = `guest${i}` as const;
  return { ...base, id, profile: base.id, type, name: type,
    skills: [{ ...base.skills[0], id: id+'_1', name: first }, { ...base.skills[1], id: id+'_2', name: second }],
    ult: { ...base.ult, id: id+'_ult', name: ult, cutin: ult+'!' },
  };
});

export const isGuest = (id: CharId) => id.startsWith('guest');
export function registerGuest(def: CharDef, name: string, portrait?: string) {
  CHAR_BY_ID[def.id] = { ...def, name, portrait };
}

export function parseNames(text: string, selected: CharId[], capacity: number) {
  const names = text.normalize('NFC').split(/[,，\n;]+/).map(x => x.trim()).filter(Boolean);
  const used = new Set(selected.map(id => CHAR_BY_ID[id].name.toLowerCase()));
  if (!names.length) throw Error('닉네임을 입력하세요.');
  if (names.length > capacity) throw Error('추가할 수 있는 인원은 '+capacity+'명이에요.');
  for (const name of names) {
    if ([...name].length > 12) throw Error('닉네임은 12자까지 가능해요.');
    if (used.has(name.toLowerCase())) throw Error(name+' 이름이 중복돼요.');
    used.add(name.toLowerCase());
  }
  return names;
}
