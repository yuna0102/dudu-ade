/** On-screen Korean for the 에이전트 menu (kept apart from dudu-ade-copy.ts). No em dashes or middle dots. */
export const AGENTS_COPY = {
  group: '에이전트',
  dashboard: '대시보드',
  instructions: '지침',
  skills: '스킬',
  connect: '연결',
  connectHint: '새 AI 계정 연결',
  groups: {
    common: '공통 지침',
    claude: 'Claude',
    codex: 'Codex',
    antigravity: 'Antigravity (Gemini)',
    grok: 'Grok',
    skill: '스킬'
  },
  edit: '편집',
  save: '저장',
  cancel: '취소',
  notCreated: '아직 없는 파일입니다. 편집을 눌러 내용을 쓰고 저장하면 새로 만듭니다.',
  pick: '왼쪽에서 파일을 고르세요.',
  saved: '저장했습니다',
  conflict: '다른 곳에서 파일이 바뀌었습니다. 다시 불러온 뒤 고쳐 주세요.',
  missing: '파일이나 폴더가 없어 저장하지 못했습니다. 해당 에이전트를 먼저 설치해 주세요.',
  denied: '이 파일은 열 수 없습니다.',
  reload: '다시 불러오기',
  openAllSkills: '전체 스킬 페이지 열기',
  installed: '설치됨',
  notInstalled: '설치 안 됨',
  tools: '연결된 에이전트',
  windows: '지금 창별 모델',
  noWindows: '열린 에이전트 창이 없습니다.',
  usageLater:
    '사용량과 성능 통계(완료 수, 평균 소요, 다시 고친 비율, 완료당 비용)는 다음 단계에서 붙입니다.',
  close: '닫기',
  usage: '사용량'
} as const

export const AGENT_CONTROLS_COPY = {
  menu: '모델과 사용량',
  unknownModel: '모델 확인 중',
  usage: '사용량 보기',
  cost: '토큰 비용 보기',
  compact: '대화 압축(compact)',
  modelPicker: '모델 선택기 열기 (/model)',
  dynamicTitle: '세션 제목 자동 동기화 (/title on)',
  refreshUsage: '사용량 새로 고침',
  session: '5시간',
  weekly: '주간',
  noUsage: '사용량 정보 없음',
  otherAgent: '이 에이전트는 창에서 직접 명령을 입력해 주세요'
} as const
