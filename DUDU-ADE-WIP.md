# Dudu ADE 보드 업그레이드 재개 메모 (1103)

브랜치 `dudu-ade`, 이전 작업 커밋 68f2e7d6 위에 이어서 작업했습니다. 타입체크(`pnpm tc`)와 관련 단위 테스트(36개 파일, 200개)는 통과한 상태로 커밋했습니다.

## 1. 요청 항목별 상태

| 항목 | 상태 | 비고 |
|---|---|---|
| 카테고리(프레임, 만들기, 이름과 색 변경, 접기, 끌어 넣기와 빼기, 카테고리별 정렬) | 완료 | 자동 분류는 탭 이름(customTitle), 없으면 워크스페이스 이름 |
| 사용자 수정 저장 및 복원 | 완료 | localStorage `dudu-ade:boards:v2` |
| 카드 상태 표시(작업 중, 확인 필요, 대기) | 완료 | AgentStateDot 재사용, 탭 단위 상태 |
| 현황판 겸 미니맵 | 완료 | 오른쪽 아래, 항목 누르면 카드로 이동 및 강조, 미니맵 누르면 그 위치로 이동 |
| 보드 탭(여러 보드 저장, 전환, 이름 변경, 삭제) | 완료 | 첫 보드만 모든 터미널 자동 추가, 새 보드는 빈 보드(추가 메뉴로 터미널 올림) |
| 레이아웃 프리셋(격자, 카테고리별 열, 한 줄) | 완료 | 카테고리 묶음을 유지한 채 배치 |
| 메모류 카드(스티커, 텍스트, 체크리스트, 칸반) | 완료 | |
| 웹 타일 | 완료(실행 확인 안 함) | sandbox iframe, Orca 브라우저 창 재사용은 안 함 |
| Git 카드 | 완료(실행 확인 안 함) | window.api.git.status 15초마다 |
| 자산 독(항상 보드 오른쪽, 접기, 너비 조절, 썸네일, 필터, 검색, 새 배지, 핀, 크게 보기, 보드로 끌어 놓기, 출처 카드로 이동) | 완료 | 기존 "자산" 전용 화면 유지 |
| 크게 보기에서 PDF | 완료 | 기존 PdfViewer 지연 로드 |
| 터미널별 모델 뱃지(Opus, Sonnet, Haiku, Fable 색 구분, effort) | 완료 | 카드 머리줄, 현황판, 카테고리 헤더 분포 |
| 사이드바 터미널 행 모델 뱃지 | 안 함 | 다음 할 일 |
| 잉크/마크업, 코드 노드, 다이어그램, 팀/핸드오프 | 안 함 | |
| 앱 빌드와 서명 | 완료 | `dist/mac-arm64/Dudu ADE.app`(ad-hoc 서명, 검증 통과), 서명한 앱으로 `dist/dudu-ade-macos-arm64.dmg` 재생성. 설치는 헤드가 사용자와 정한 뒤 진행 |

## 2. 모델 뱃지 동작 방식
- 방법 1(훅 데이터의 model): Orca 에 필드는 있으나 Dudu ADE 는 훅 쓰기를 막아 두어 훅 데이터가 들어오지 않으므로 쓰지 않았습니다.
- 방법 2(사용): 메인 프로세스 `src/main/dudu-ade/terminal-agent-models.ts` 가 `ps -axww` 로 claude 프로세스를 찾고, `ps eww` 로 그 프로세스의 `ORCA_PANE_KEY`(탭id:리프id), `CLAUDE_CONFIG_DIR` 를 읽습니다. `<설정 폴더>/sessions/<pid>.json` 에서 sessionId, cwd 를 얻고 `<설정 폴더>/projects/<cwd 의 영숫자 외 문자를 - 로>/<sessionId>.jsonl` 끝 256KB 만 읽어 마지막 assistant 줄의 `"model"` 값만 정규식으로 뽑습니다. 대화 내용은 파싱하거나 보관하지 않습니다. 수정 시각과 크기가 같으면 다시 읽지 않습니다. 렌더러가 5초마다 IPC `duduAde:terminalAgentModels` 로 묻습니다.
- 방법 3: effort 는 실행 인자 `--effort <값>` 에서만 읽습니다(턴마다 바뀌는 effort 는 반영 안 됨).
- 한계: node 로 실행한 claude, 공백이 든 CLAUDE_CONFIG_DIR, 200자 넘는 cwd(폴더 이름 잘림), Windows 는 지원 안 함. 실제 앱에서 뱃지가 뜨는지는 실행 테스트를 못 해 확인 전입니다(수동으로 Figma 창 pid 의 경로를 따라가 claude-opus-5-5 를 읽는 것만 확인).

## 3. 바꾼 파일과 설계 결정
- 저장 구조: v1(`dudu-ade:board:v1`, 보드 1개)을 v2(`dudu-ade:boards:v2`, 보드 여러 개)로 처음 실행 때 자동 이전합니다. v1 키는 지우지 않아 이전 빌드로 돌아가도 기존 보드가 남습니다. 이전 직후 한 번 카테고리별로 자동 배치합니다(arrangePending).
- 카드는 `cards: Record<키, 위치>` 하나로 통일했습니다. 키는 터미널(작업공간::탭::리프), `asset:<id>`, `note:<id>`.
- 카테고리 프레임 영역은 멤버 카드의 외곽에서 계산하고, 비어 있으면 anchor 위치에 표시합니다. 카드 머리줄을 끌어 놓은 지점이 들어간 프레임(가장 작은 것)에 소속되고, 어느 프레임 밖이면 미분류(null)가 됩니다. null 은 자동 분류가 다시 넣지 않습니다.
- 주요 파일(모두 `src/renderer/src/components/dudu-ade/`): board-layout-state.ts(형태, 배치 계산), board-sync.ts(자동 분류와 배치), board-workspaces-storage.ts(저장, 이전), dudu-ade-store.ts 와 dudu-ade-store-types.ts, InfiniteBoard.tsx, use-board-view-model.ts, BoardToolbar.tsx, BoardWorkspaceTabs.tsx, BoardCategoryFrame.tsx, BoardMissionMap.tsx, BoardNoteCard.tsx, BoardAgentBadges.tsx, board-agent-labels.ts, AssetDock.tsx, AssetLightbox.tsx
- 그 밖: `src/main/dudu-ade/terminal-agent-models.ts`, `src/shared/dudu-ade-terminal-models.ts`, preload `shell-bridge.ts`, `shell-api.ts`(선택 필드 duduAdeTerminalAgentModels), `register-core-handlers.ts`(+테스트 목)

## 4. 다음에 할 일(순서)
1. (완료) 빌드, 서명, DMG 재생성
2. 사이드바 터미널 행에 모델 뱃지(가능하면)
3. 헤드에게 보고: 설치 시 보드 저장 데이터 자동 이전, 실행 확인 못 한 항목(웹 타일 iframe, Git 카드, 모델 뱃지, PDF 크게 보기)
4. 시간이 남으면 잉크/마크업, 코드 노드, 다이어그램

## 5. 알려진 문제
- 카테고리가 커지면 프레임끼리 겹칠 수 있습니다. 레이아웃 프리셋으로 다시 정리합니다.
- 상태는 탭 단위입니다. 한 탭에 창이 여러 개면(Loopit 데스크 6칸) 같은 상태가 표시됩니다.
- 현황판은 보드에 올라온 터미널만 보여 줍니다.
- 웹 타일은 localhost 페이지가 iframe 을 막으면(X-Frame-Options) 비어 보입니다. claude.ai 링크는 앱 안에서 표시할 수 없어 브라우저로 엽니다.
- `pnpm lint` 전체 게이트(현지화 카탈로그 등)는 돌리지 않았고 oxlint 만 통과시켰습니다.

## 6. 빌드와 서명
```
export PATH=~/projects/_tools/dudu-ade-bin:$(brew --prefix node@24)/bin:$PATH ORCA_PNPM_GLOBAL_VIRTUAL_STORE=0 CSC_IDENTITY_AUTO_DISCOVERY=false
cd ~/projects/_tools/orca && pnpm tc
node config/scripts/run-vitest.mjs run --config config/vitest.config.ts src/renderer/src/components/dudu-ade src/main/dudu-ade src/main/ipc/register-core-handlers src/preload
pnpm build:mac
codesign --force --deep --sign - --entitlements resources/build/entitlements.mac.plist "dist/mac-arm64/Dudu ADE.app"
# DMG 를 다시 만들 때: hdiutil create -volname "Dudu ADE" -srcfolder "dist/mac-arm64/Dudu ADE.app" -ov -format UDZO dist/dudu-ade-macos-arm64.dmg
```

## 7. 지켜야 할 규칙
- `/Applications/Dudu ADE.app`, `/Applications/Orca.app` 과 두 앱의 데이터 폴더는 읽기만 합니다. 끄거나 실행하거나 설치하지 않습니다(설치하면 사용자의 에이전트 창이 꺼짐). 빌드한 앱 실행 테스트도 하지 않습니다.
- `~/.claude-yuna` 는 열거나 읽지 않습니다(앱 코드가 CLAUDE_CONFIG_DIR 을 따르는 것은 괜찮지만 그 폴더로 시험하지 않음).
- push 하지 않습니다. 커밋은 `git commit --no-verify`.
- 화면 문구는 한국어, 엠대시와 가운뎃점 금지, "손님" 금지.
- 디스크 여유 10GB 아래로 떨어질 것 같으면 멈추고 보고합니다.
