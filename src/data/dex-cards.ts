/**
 * 농사 도감 카드 목록 (초안)
 *
 * 게임에서 위기 선택지를 고르면 그 선택지의 `dex` 이름과 같은 카드가 도감에 기록됩니다.
 * 수치는 기획서 6.1~6.3 표(제주특별자치도 농업기술원, 농촌진흥청 기상재해 대응기술 가이드북, 파주 데이터 분석)에서 가져왔고,
 * 근거 자료가 없는 비용·관리 효과는 "게임 설정값"이라고 밝힙니다.
 *
 * TODO: 실제 위기 이벤트(JSON)가 확정되면 카드 이름·얻는 곳을 맞추기, 병해 카드에 AI허브 잎 사진 붙이기
 */

export type DexCategory = 'crisis' | 'disease' | 'skill' | 'money';
export type DexTone = 'heat' | 'cold' | 'humid' | 'water' | 'money';
export type DexArt =
  | 'coldStop'
  | 'heatFlower'
  | 'mold'
  | 'vent'
  | 'fog'
  | 'curtain'
  | 'ventTiming'
  | 'leafThin'
  | 'heater';

export type DexCard = {
  /** 위기 선택지의 dex 값과 같아야 함 */
  name: string;
  category: DexCategory;
  /** 카드 색 */
  tone: DexTone;
  /** 카드 그림 */
  art: DexArt;
  /** 한 줄 요약 (목록에 보임) */
  short: string;
  /** 원리 설명 */
  body: string;
  /** 꼭 기억할 숫자 */
  facts: string[];
  /** 잠겨 있을 때 보여 줄 힌트 */
  hint: string;
  source: string;
  /** 실제 잎·열매 사진을 붙일 카드 (AI허브 시설 작물 질병 진단 이미지) */
  photo?: boolean;
};

export const DEX_CATEGORY_LABEL: Record<DexCategory, string> = {
  crisis: '위기와 장해',
  disease: '병해',
  skill: '관리 기술',
  money: '비용과 선택',
};

export const DEX_CATEGORY_ORDER: DexCategory[] = ['crisis', 'disease', 'skill', 'money'];

export const DEX_CARDS: DexCard[] = [
  {
    name: '저온 생육 정지',
    category: 'crisis',
    tone: 'cold',
    art: 'coldStop',
    short: '5°C 아래로 내려가면 토마토는 자라기를 멈춰요',
    body:
      '토마토는 낮 25~27°C, 밤 17°C 정도에서 잘 자라요. 10°C 아래로 내려가면 자라는 속도가 느려지고 모양이 이상한 열매(기형과)가 늘어나요. 5°C 아래에서는 아예 자라기를 멈춰요. 막 옮겨 심은 어린 모종일수록 더 약해요.',
    facts: ['10°C 이하: 생육 저하 · 기형과 증가', '5°C 이하: 생육 정지'],
    hint: '봄 꽃샘추위를 그냥 버텨 보면 알 수 있어요',
    source: '제주특별자치도 농업기술원',
  },
  {
    name: '고온 착과 불량',
    category: 'crisis',
    tone: 'heat',
    art: 'heatFlower',
    short: '너무 더우면 꽃이 떨어지고 열매가 덜 맺혀요',
    body:
      '낮 온도가 25°C를 넘거나 밤 온도가 20°C를 넘는 날이 이어지면 꽃이 떨어지고 속이 빈 열매(공동과)가 늘어요. 30°C를 넘으면 숨쉬기(호흡)로 쓰는 양분이 많아져서 포기 전체가 약해져요. 차광막으로 한낮 햇빛을 가리면 온도를 최대 4°C 낮출 수 있지만, 빛도 함께 줄어요.',
    facts: ['낮 25°C↑ · 밤 20°C↑: 낙화 · 공동과 증가', '30°C↑: 호흡 소모로 생육 불량', '차광: 최대 4°C 낮춤'],
    hint: '여름 폭염에 차광막을 써 보면 알 수 있어요',
    source: '제주특별자치도 농업기술원 · 농촌진흥청 기상재해 대응기술 가이드북',
  },
  {
    name: '잿빛곰팡이병',
    category: 'disease',
    tone: 'humid',
    art: 'mold',
    short: '습한 날이 이어지면 잎과 열매에 잿빛 곰팡이가 퍼져요',
    body:
      '온실 안 공기가 오랫동안 축축하면 잿빛곰팡이병(회색곰팡이병)과 역병이 늘어나요. 잎·꽃·열매에 잿빛 곰팡이가 피고, 한번 퍼지면 주변 포기로 번져요. 장마철처럼 비가 계속 오는 주에는 특히 조심해야 해요.',
    facts: ['공중습도가 높을수록 회색곰팡이병 · 역병 증가'],
    hint: '장마철 고습을 지켜보기만 하면 알 수 있어요',
    source: '제주특별자치도 농업기술원',
    photo: true,
  },
  {
    name: '여름 환기의 한계',
    category: 'skill',
    tone: 'heat',
    art: 'vent',
    short: '바깥도 더운 여름에는 창을 열어도 2~3°C밖에 안 내려가요',
    body:
      '온실 안이 30°C를 넘으면 환기창을 열어 더운 공기를 빼는 게 기본이에요. 그런데 여름에는 바깥 공기도 뜨거워서 온실 안팎 온도 차이가 2~3°C밖에 나지 않아요. 그래서 폭염 때는 환기만으로 부족하고 차광이나 냉방을 함께 써야 해요.',
    facts: ['30°C 넘으면 환기 필요', '여름 안팎 온도 차: 2~3°C'],
    hint: '여름 폭염에 환기만 해 보면 알 수 있어요',
    source: '제주특별자치도 농업기술원 · 파주 스마트팜 센서 데이터 분석',
  },
  {
    name: '포그 냉방',
    category: 'skill',
    tone: 'water',
    art: 'fog',
    short: '아주 작은 물방울을 뿌려 온도를 4~5°C 낮춰요',
    body:
      '포그는 안개처럼 고운 물방울을 뿌리고, 물이 마르면서 열을 빼앗아 온도를 낮추는 방법이에요. 바깥보다 4~5°C까지 낮출 수 있지만 습도가 올라가요. 물방울이 잎에 맺혀 떨어지면 잎에 장해가 생길 수 있어서 병해도 함께 살펴야 해요.',
    facts: ['외기 대비 4~5°C 낮춤', '습도 상승 · 물방울이 떨어지면 생리장해'],
    hint: '여름 폭염에 큰돈을 들여 보면 알 수 있어요',
    source: '농촌진흥청 기상재해 대응기술 가이드북',
  },
  {
    name: '보온 커튼 효과',
    category: 'skill',
    tone: 'cold',
    art: 'curtain',
    short: '밤에 커튼을 치면 재질에 따라 1~5°C 따뜻해져요',
    body:
      '밤에 온실 안쪽에 커튼을 한 겹 더 치면 열이 덜 빠져나가요. 얇은 폴리에틸렌은 1~2°C, 초산비닐은 2~3°C, 알루미늄을 입힌 천은 4~5°C까지 올려 줘요. 난방보다 돈이 적게 들어서 겨울과 이른 봄에 먼저 쓰는 방법이에요.',
    facts: ['폴리에틸렌 +1~2°C', '초산비닐 +2~3°C', '알루미늄 증착포 +4~5°C'],
    hint: '봄 꽃샘추위에 커튼을 쳐 보면 알 수 있어요',
    source: '농촌진흥청 기상재해 대응기술 가이드북',
  },
  {
    name: '고습과 환기 타이밍',
    category: 'skill',
    tone: 'humid',
    art: 'ventTiming',
    short: '습할 때는 비가 그친 맑은 시간에 환기해야 효과가 커요',
    body:
      '비 오는 날 창을 열면 축축한 바깥 공기가 들어와서 오히려 습도가 올라갈 수 있어요. 비가 그치고 해가 나는 시간에 환기하면 온실 안 습기를 빼기 좋아요. 같은 환기라도 언제 하느냐에 따라 효과가 달라요.',
    facts: ['공중습도가 높으면 병해 증가', '환기는 맑은 시간에'],
    hint: '장마철 고습에 맑은 틈을 노려 보면 알 수 있어요',
    source: '제주특별자치도 농업기술원 · 환기 시점 효과는 게임 설정값',
  },
  {
    name: '적엽과 통풍',
    category: 'skill',
    tone: 'humid',
    art: 'leafThin',
    short: '아랫잎을 따 주면 바람길이 생겨 병이 덜 번져요',
    body:
      '토마토가 자라면 아래쪽 잎이 빽빽해져서 바람이 잘 안 통해요. 늙은 아랫잎을 따 주는 일(적엽)을 하면 포기 사이로 바람이 지나가 잎이 빨리 마르고 곰팡이병이 덜 생겨요. 대신 일손이 많이 들어요.',
    facts: ['아랫잎 따기 → 통풍 · 습기 감소'],
    hint: '장마철 고습에 일손을 많이 써 보면 알 수 있어요',
    source: '게임 설정값 (효과 크기)',
  },
  {
    name: '난방과 연료비',
    category: 'money',
    tone: 'money',
    art: 'heater',
    short: '난방은 확실하지만 연료비가 커서 예산을 잘 따져야 해요',
    body:
      '밤 온도는 15~18°C 정도면 충분해요. 난방을 세게 할수록 추위 걱정은 없지만 연료비가 크게 늘어요. 그래서 농가는 보온 커튼처럼 싼 방법을 먼저 쓰고, 그래도 모자랄 때 난방을 더해요.',
    facts: ['밤 적정 온도 15~18°C', '연료비는 게임 설정값'],
    hint: '봄 꽃샘추위에 난방을 해 보면 알 수 있어요',
    source: '제주특별자치도 농업기술원 · 비용은 게임 설정값',
  },
];

export function findDexCard(name: string) {
  return DEX_CARDS.find((c) => c.name === name);
}
