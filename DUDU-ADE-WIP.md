# Dudu ADE 작업 메모

## 0. 앞으로 늘 챙길 원칙 (사용자 요청, 계속 누적)

새 기능을 만들거나 고칠 때 사용자가 말하지 않아도 확인합니다. 새로 배운 것은 이 목록에 한 줄씩 더합니다.

| 원칙                          | 확인할 것                                                                                                                               |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 뒤로 가면 직전 화면           | 새 화면은 뒤로, 앞으로 기록에 넣는다(`dudu-ade-nav-entry.ts`, `use-panel-history.ts`). 자산, 스킬, 설정에서 돌아와도 보던 화면이 나온다 |
| 알아낼 수 있는 것은 묻지 않음 | 맥, 작업 공간, 모델은 앱이 먼저 정하고 사용자는 바꾸기만 한다                                                                           |
| 급한 것 먼저                  | 답을 기다리는 일이 맨 위. 숫자는 지금 할 일만 센다                                                                                      |
| 이미 끝난 일은 정리           | 목록에는 새로고침과 되돌리기를 같이 둔다                                                                                                |
| 보내기 전 확인                | 음성과 추천은 무엇을 어디에 보낼지 보여 주고 "예"를 받은 뒤 실행한다                                                                    |
| AI가 있는 창에만 보냄         | AI가 꺼진 창에 글을 보내면 명령으로 실행된다. 저장된 상태가 아니라 실제 프로세스로 확인한다(`running-agents.ts`)                        |
| 누른 뒤 결과가 보임           | 창을 열거나 보내면 그 카드로 이동한다(`focus-when-listed.ts`)                                                                           |
| 지워도 자료는 남음            | 폴더 삭제는 묶음만 없앤다. 파일은 지우지 않고 되돌리기를 준다                                                                           |
| 기능은 적게, 이름은 쉽게      | 자주 쓰지 않는 것은 아이콘과 이름표로. 같은 일을 하는 버튼을 두 개 만들지 않는다                                                        |
| 색은 오르카 한 벌             | `main.css` 어두운 테마 토큰만 쓴다. 새 색을 직접 적지 않는다                                                                            |
| 대화 하나는 창 하나           | 이미 열린 세션은 새로 열지 않고 그 창으로 이동한다                                                                                      |
| 개인 자료 분리                | 개인 폴더와 개인 계정 대화는 목록에 넣지 않는다                                                                                         |
| 안내는 화면에서 하나씩        | 설명을 한꺼번에 띄우지 않는다. 기능이 바뀌면 `guide-chapters.ts` 를 같이 고친다                                                         |
| 묻는 것은 한곳에              | 터미널의 질문과 허락은 "결정" 탭에 저절로 뜨고 그 자리에서 답한다. 문서를 고르게 하지 않는다                                            |
| 연결은 한곳에서               | 계정과 외부 서비스는 에이전트 > 연결. 한 폴더에만 있는 연결은 모든 폴더로 넓힌다                                                        |
| 자료는 내용으로 묶음          | 폴더가 아니라 읽은 내용으로 주제를 정한다. 없어진 파일은 빼고 보여 준다                                                                 |
| 새 창은 관련된 창 옆에        | 맡긴 일로 연 창은 내용이 가장 비슷한 터미널 옆, 같은 영역에 둔다(`board-place-beside.ts`)                                               |
| 음성은 정확도가 먼저          | macOS 받아쓰기(`native/dudu-dictation`)가 기본. 다른 모델은 설정에서 고를 때만                                                          |
| 새 맥처럼 확인                | 빈 자료로 처음 여는 상태도 본다. 원래 앱의 첫 안내와 팁은 띄우지 않는다                                                                 |
| 버전                          | Dudu 버전은 `dudu-ade-version.ts` 와 릴리즈 태그를 같이 올린다. `package.json` 은 바탕이 된 Orca 버전                                   |
| 데모로 먼저                   | 바뀐 앱은 데모에서 눌러 본 뒤 설치한다. 쓰는 앱 교체는 사용자 확인 후                                                                   |

## 이전 기록: Dudu ADE 보드 업그레이드 재개 메모 (1103)

브랜치 `dudu-ade`, 이전 작업 커밋 68f2e7d6 위에 이어서 작업했습니다. 타입체크(`pnpm tc`)와 관련 단위 테스트(36개 파일, 200개)는 통과한 상태로 커밋했습니다.

## 1. 요청 항목별 상태

| 항목                                                                                                                       | 상태                  | 비고                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 카테고리(프레임, 만들기, 이름과 색 변경, 접기, 끌어 넣기와 빼기, 카테고리별 정렬)                                          | 완료                  | 자동 분류는 탭 이름(customTitle), 없으면 워크스페이스 이름                                                                                       |
| 사용자 수정 저장 및 복원                                                                                                   | 완료                  | localStorage `dudu-ade:boards:v2`                                                                                                                |
| 카드 상태 표시(작업 중, 확인 필요, 대기)                                                                                   | 완료                  | AgentStateDot 재사용, 탭 단위 상태                                                                                                               |
| 현황판 겸 미니맵                                                                                                           | 완료                  | 오른쪽 아래, 항목 누르면 카드로 이동 및 강조, 미니맵 누르면 그 위치로 이동                                                                       |
| 보드 탭(여러 보드 저장, 전환, 이름 변경, 삭제)                                                                             | 완료                  | 첫 보드만 모든 터미널 자동 추가, 새 보드는 빈 보드(추가 메뉴로 터미널 올림)                                                                      |
| 레이아웃 프리셋(격자, 카테고리별 열, 한 줄)                                                                                | 완료                  | 카테고리 묶음을 유지한 채 배치                                                                                                                   |
| 메모류 카드(스티커, 텍스트, 체크리스트, 칸반)                                                                              | 완료                  |                                                                                                                                                  |
| 웹 타일                                                                                                                    | 완료(실행 확인 안 함) | sandbox iframe, Orca 브라우저 창 재사용은 안 함                                                                                                  |
| Git 카드                                                                                                                   | 완료(실행 확인 안 함) | window.api.git.status 15초마다                                                                                                                   |
| 자산 독(항상 보드 오른쪽, 접기, 너비 조절, 썸네일, 필터, 검색, 새 배지, 핀, 크게 보기, 보드로 끌어 놓기, 출처 카드로 이동) | 완료                  | 기존 "자산" 전용 화면 유지                                                                                                                       |
| 크게 보기에서 PDF                                                                                                          | 완료                  | 기존 PdfViewer 지연 로드                                                                                                                         |
| 터미널별 모델 뱃지(Opus, Sonnet, Haiku, Fable 색 구분, effort)                                                             | 완료                  | 카드 머리줄, 현황판, 카테고리 헤더 분포                                                                                                          |
| 사이드바 터미널 행 모델 뱃지                                                                                               | 안 함                 | 다음 할 일                                                                                                                                       |
| 잉크/마크업, 코드 노드, 다이어그램, 팀/핸드오프                                                                            | 안 함                 |                                                                                                                                                  |
| 앱 빌드와 서명                                                                                                             | 완료                  | `dist/mac-arm64/Dudu ADE.app`(ad-hoc 서명, 검증 통과), 서명한 앱으로 `dist/dudu-ade-macos-arm64.dmg` 재생성. 설치는 헤드가 사용자와 정한 뒤 진행 |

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
- 상태는 탭 단위입니다. 한 탭에 창이 여러 개면(6칸 데스크) 같은 상태가 표시됩니다.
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
- 개인 계정 설정 폴더(`~/.claude-<이름>`)는 열거나 읽지 않습니다(앱 코드가 CLAUDE_CONFIG_DIR 을 따르는 것은 괜찮지만 그 폴더로 시험하지 않음).
- push 하지 않습니다. 커밋은 `git commit --no-verify`.
- 화면 문구는 한국어, 엠대시와 가운뎃점 금지, "손님" 금지.
- 디스크 여유 10GB 아래로 떨어질 것 같으면 멈추고 보고합니다.

## 7. 1104 보드 추가 작업 (빌드, 설치, 커밋 전)

| 항목                      | 상태                  | 비고                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 카드 가장자리 크기 조절   | 완료                  | 아래 가장자리(세로만), 오른쪽 가장자리(가로만), 모서리(둘 다). 손잡이 두께는 줌에 반비례(최소 8px, 모서리 16px). 최대 크기 제한 없음                                                                                                                                                                                    |
| 카드 연결선               | 완료                  | 카드 오른쪽 보라 점을 다른 카드로 끌어 화살표 생성, 선 클릭으로 선택(이름 입력, 삭제 버튼, Delete 키, Esc 해제). 보드별 `links` 필드, 예전 저장 데이터는 읽을 때 빈 배열                                                                                                                                                |
| 터미널 간 전송 애니메이션 | 완료(실행 확인 안 함) | CLI `terminal send` 가 `ORCA_TERMINAL_HANDLE` 을 `fromTerminal` 로 실어 보내고, 메인이 30초 동안 메모리에 보관(`main/dudu-ade/terminal-handoffs.ts`), 보드가 1초마다 IPC `duduAde:terminalHandoffs` 로 읽어 4초 동안 표시. 연결선이 있으면 그 선에 흐르는 점선과 점, 없으면 회색 임시 점선                              |
| 산출물 칩                 | 완료(실행 확인 안 함) | 자산의 출처 터미널 카드 오른쪽 바깥에 최근 5개 칩, 나머지는 +N(누르면 자산 독). 누르면 크게 보기, 끌어서 보드에 놓으면 일반 자산 카드. 저장 필드 없음(자산 카드가 있으면 칩에서 빠지는 방식)                                                                                                                            |
| 채팅 세션 카드            | 완료(실행 확인 안 함) | `unifiedTabsByWorktree` 의 agent-session 탭을 카드로(키 `작업공간::탭::chat`). 본문은 `agentSession.conversationOutline` 으로 최근 4턴 글 미리보기(5초마다), 상태와 모델은 로컬 채팅 상태 피드. "채팅 UI에서 계속하기" 로 터미널이 닫히면 `cli-chat-resume-run.ts` 에서 카드 키를 이어 붙여 위치, 카테고리, 연결선 유지 |
| 카드 안 클릭 정확도       | 완료(실행 확인 안 함) | 원인: xterm 이 축소된 화면 크기를 축소 전 셀 크기로 나눠 셀을 계산. 카드 본문에서 마우스 이벤트를 실제 크기 좌표로 다시 보냄(`use-unscaled-terminal-mouse.ts`)                                                                                                                                                          |

한계

- 카드를 끄는 도중에는 연결선과 칩이 따라오지 않고 놓은 뒤 붙습니다(드래그 중 위치가 카드 안에만 있음).
- 터미널 미리보기는 실제 창의 줄 수만큼만 그립니다. 카드를 실제 창보다 길게 늘리면 아래가 빈 공간이 됩니다(실제 창 크기를 바꾸지 않는 설계).
- 전송 애니메이션은 Dudu ADE 터미널 안에서 직접 `orca terminal send` 를 쓸 때만 보입니다. desk.py 는 ORCA_* 값을 지우고 CLI 를 부르므로 보낸 쪽을 알 수 없습니다. SendMessage(Claude 세션끼리)는 이 경로를 타지 않습니다.
- 채팅 카드는 이 컴퓨터의 채팅만 보입니다. 카드 본문은 읽기 전용 글 미리보기이고 실제 채팅 화면(NativeChatView)은 쓰지 않았습니다(같은 세션을 두 곳에 띄우면 입력창, 초안, 시각 자료 소유권이 겹침).
- 드래그 선택은 보정하지 않아 줌 상태에서 선택 범위가 조금 어긋날 수 있습니다.
- lint-staged 의 추가 oxlint 설정(js-plugins, react-doctor)과 ast-grep 은 돌리지 않았습니다.

## 8. 1105 보드 추가 작업 6~17 (빌드, 설치, 커밋 전)

- 17 원인: 실제 창의 크기 변경(`pty:resize`, `onExternalPtyResize`)은 크기 변경 알림을 보내지 않아 미리보기가 옛 열 수로 새 화면을 그렸습니다. `main/ipc/terminal-preview.ts` 에서 데이터가 올 때마다 PTY 크기를 비교해 다르면 재동기화합니다.
- 6: 사용자가 크기를 바꾼 카드만 `fitPty`, 손을 뗄 때만 PTY 크기를 가져옵니다(`gridClaimToken`). 크기를 가진 동안에는 뷰어 소유라 실제 창은 PTY 크기를 바꾸지 못합니다.
- 7: `BoardSurfaceToggle.tsx`, 채팅에서 터미널은 기존 포크라 채팅 탭이 남습니다(보드에서는 숨김).
- 8, 9, 10: 카드 본문은 잠김과 포커스 두 상태, `use-board-terminal-focus.ts`, `board-terminal-focus.ts`.
- 11: `terminalFontSize` 앱 전체 설정에 저장, 포커스된 터미널 카드에서만.
- 12: `BoardAssetPanel.tsx`, `board-asset-panels.ts`, 저장 필드 `assetPanels`. 3번 칩은 제거했습니다.
- 13: 카테고리에 `rect` 추가. `use-board-tools.ts`, `board-areas.ts`. 상자 선택은 Shift+드래그(일반 드래그는 팬 유지), 중첩 미지원.
- 14: `board-auto-layout.ts`, `use-board-auto-layout.ts`. 저장 필드 `autoPush`, 카드 `pinned`.
- 15: `BoardCardLabel.tsx`, `board-card-label.ts`.
- 16: 연결선은 값 전달이 아니라 두 창의 상호작용 규칙입니다. `BoardLinkEditor.tsx`, `board-link-send.ts`, `use-board-link-rules.ts`. 링크 필드 rule, twoWay, trigger, appliedFingerprint. 적용은 양쪽 창에 안내 메시지를 보내고, 작업이 끝날 때 트리거는 보내는 쪽에 한 줄 알림을 넣습니다(안내 때문에 끝난 작업은 세지 않음, 쿨다운 60초). 특정 문구 트리거는 미구현.
- 실행 확인은 하나도 하지 못했습니다.
- 8 추가: 보드가 뒤의 작업 화면을 덮기만 해서 뒤 터미널이 포커스를 유지했고 붙여넣기와 키 입력이 그쪽으로 갔습니다. `use-board-focus-guard.ts` 가 보드가 열린 동안 뒤 입력칸의 포커스를 뺍니다.
- 17 추가: 재동기화는 목표 크기당 한 번만 합니다. 스냅샷이 그 크기에 못 미쳐도 쓰기마다 재동기화가 반복되지 않습니다.
- 18: 여러 카드 선택과 함께 이동. `board-selection.ts`, `use-board-tools.ts`, `use-board-tool-keys.ts`. 도구에 이동(H) 추가, 선택 도구의 빈 곳 드래그는 상자 선택, Space 또는 H 로 팬. 실행 확인 안 함.
- 19: 휠 팬. deltaMode 를 픽셀로 환산, Shift 는 좌우, 메모와 자산 본문, 자산 패널은 실제로 스크롤할 곳이 있을 때만 휠을 받습니다. 포커스된 터미널은 휠을 계속 받습니다.
- 20: rows 상한 1000, 미리보기 격자 상한을 뷰포트 상수로 통일(rows 200 제한 제거). 보드 카드만 재생 5000줄, 보관 20000줄. 실제 창은 설정의 스크롤백을 따릅니다.
- 21: 아티팩트, MD 문서 카드. 메모 종류 artifact, markdown 으로 추가해 선택, 이동, 연결선, 영역, 핀이 그대로 적용됩니다. 경로 검증은 메인(`main/dudu-ade/board-markdown.ts`, `board-markdown-paths.ts`). 실행 확인 안 함.
- 22: 채팅 전환이 탭 전체를 닫던 문제 수정. 탭에 다른 창이 있으면 `terminal.close` 로 원본 창 하나만 닫습니다(`cli-chat-resume-close-terminal.ts`). 다른 작업이 도는 창이면 닫지 않고 안내합니다. 채팅 카드는 읽기 실패 시 "불러오는 중"에 머물지 않습니다.
- 23: 창 이름으로 카드 이어받기(`board-identity.ts`), 복원 시드(`board-restore.ts`, 메인 `board-restore.ts`), 배치 저장과 되돌리기(`board-layout-seed.ts`, `use-board-layout-files.ts`, 메인 `board-layout-file.ts`). 저장 필드 names, seenAt, restoredFrom, restoredProgress, 카드 placed. 실행 확인 안 함.
- 24: 레이아웃 파일 version 2(windows 포함), 자동 저장(`board-layout-autosave.ts`), 이름 기반 규칙 판단(`board-link-rule.ts`), 역할 이름은 desk.json 의 대화번호 기준(`main/dudu-ade/desk-session-names.ts`), 변환기 `scripts/dudu-ade/board-to-layout.mjs`. 저장 폴더 격리: 설치 앱만 실제 폴더를 쓰고 개발과 e2e 는 userData 안을 씁니다. 자동 동기화가 오래된 보드로 복원을 덮던 경합도 수정.

## 9. 진행 현황 (1106 기준)

| 구분                                                                         | 상태                                                  |
| ---------------------------------------------------------------------------- | ----------------------------------------------------- |
| 보드 기본(무한 캔버스, 카드, 영역, 연결선, 메모, 자산 패널)                  | 구현, 설치 앱에서 사용 중                             |
| 채팅 카드 실제 대화, 터미널/채팅 전환, 창 이름 기준 복원, 레이아웃 자동 저장 | 구현, 커밋 d18b359a 까지                              |
| HTML 미리보기 보안(sandbox, 폼 저장 허용, 내용 해시 고정), UTF-8             | 구현, 최신 빌드 반영                                  |
| 영역 색상과 이름 편집, 대기 창 알림 아이콘                                   | 구현, 최신 빌드 반영(알림 아이콘은 설치 후 확인)      |
| 최신 빌드(d18b359a) 실제 설치 확인                                           | 미완료(사용자 설치 대기)                              |
| 삭제된 아티팩트 링크는 로컬 파일로 열기                                      | 미구현(앱 기획 요청, INDEX.md 의 삭제 표시 기준 제안) |
| 오픈소스 공개 준비(맥 전용 경로 정리)                                        | 계획 없음                                             |

설치 후 확인 목록: 모든 창 카드 표시, 폼 저장 허용 흐름, 알림 아이콘, 영역 색상, 한글 표시, 채팅 카드 유지.

## 9. 1211 에이전트 메뉴와 창 상단 메뉴 (브랜치 feat/agents-menu, 커밋 전, 실행 확인 안 함)

- 사이드바 맨 위 접는 묶음 "에이전트": 대시보드, 지침, 스킬, 연결. `DuduAdeAgentsNav.tsx`, 패널 `AgentsPanel.tsx`, 문구 `agents-copy.ts`, 스토어 `panel: 'agents'`, `agentsTab`.
- 지침: 메인 `main/dudu-ade/agent-instructions.ts`. 홈의 에이전트별 지침 파일과 등록된 프로젝트 폴더(와 바로 아래 폴더)의 CLAUDE.md, AGENTS.md, GEMINI.md, GROK.md 를 나열하고, 나열한 경로만 읽고 쓴다. 저장은 mtime 이 같을 때만(다르면 conflict), 없는 파일은 wx 로 새로 만든다. `.claude-<이름>` 폴더(개인 계정)는 나열하지 않는다.
- 스킬: `~/.claude/skills/*/SKILL.md` 를 같은 편집기로 보고 고친다. 전체 스킬 페이지 버튼은 기존 Skills 화면을 연다.
- 연결: 기존 설정의 계정 화면(`openSettingsTarget({ pane: 'accounts' })`)을 연다.
- 대시보드: 에이전트 CLI 설치 여부, 공급자별 5시간과 주간 사용률(기존 rateLimits), 창별 모델. 성능 통계는 다음 단계.
- 창 상단 메뉴: `AgentControls.tsx`. 터미널 카드 머리줄 계기판 아이콘, 모델, 생각 수준 변경과 `/usage`, `/cost`, `/compact` 를 `terminal.send` 로 입력. Claude 창만 명령 실행, 다른 에이전트는 사용률만.
- 시험: `agent-instructions.test.ts`, `agent-controls.test.ts`, 사이드바 순서 시험 갱신(에이전트 묶음이 맨 위).

## 10. 1211 보드 템플릿, 아티팩트 미리보기 (같은 브랜치, 커밋 전)

- 보드 종류 `kind`(free, code, design, docs, research, operation, content, decision). `board-templates.ts` 가 영역(rect 카테고리)과 시작 카드를 만든다. "+ 새 보드"는 템플릿 고르는 메뉴(`BoardWorkspaceTabs.tsx`). 예전 보드는 kind 가 없어 자유 보드로 본다.
- 칸반 열 이름을 메모마다 `columns` 로 지정(없으면 할 일, 진행 중, 완료). 체크리스트, 칸반, 웹 카드 본문은 `BoardNoteBodies.tsx` 로 분리(BoardNoteCard 줄 수 제한).
- 웹 카드에 Figma 주소를 넣으면 `embed.figma.com` 주소로 바꿔 띄운다(`figma-embed.ts`). 비공개 파일은 iframe 안 로그인이 막힐 수 있다.
- 자산 아티팩트 링크 미리보기: `ArtifactThumb.tsx` 가 한 번에 하나씩 1024x640 웹뷰로 열어 메인에서 캡처(`main/dudu-ade/artifact-thumbs.ts`, userData/dudu-ade-artifact-thumbs/<id>.jpg) 후 이미지를 보여 준다. 로그인이 필요하거나 40초 안에 안 열리면 아이콘으로 둔다. 큰 미리보기는 기존처럼 실제 페이지.

## 11. 1211 추가 템플릿, 설명으로 맞춤 보드 (같은 브랜치, 커밋 전)

- 템플릿 추가: pipeline(계획, 실행, 교차 검토, 연결선 규칙 포함, trigger on-finish, 적용 전), compare(같은 과제 후보 비교), eval(정답 예시 10개 전후 비교). 코드 칸반에 질문, 승인 대기 열, 결정 칸반은 질문, 승인 대기, 검토 중, 결정됨. 템플릿 정의는 `board-template-presets.ts`(줄 수 제한으로 분리), 연결선은 `TemplatePlan.links`.
- 설명으로 맞춤 보드: "+ 새 보드" 첫 항목 → `BoardAiDialog.tsx`. 메인 `main/dudu-ade/board-ai.ts` 가 사용자의 `claude -p` 를 도구 없음(`--tools ""`), MCP 없음, 세션 저장 안 함, `--json-schema`(`shared/dudu-ade-board-ai.ts`)로 불러 영역과 카드 목록만 받는다. 위치는 모델이 정하지 않고 `board-ai-layout.ts` 가 계산하며, 카드 종류, 개수, 글 길이, web 주소(http, https 만)를 검사한다. kind 'custom'. 실측 약 7초, 약 0.05달러(Sonnet).

## 12. 1211 새 보드 갤러리, 창 채우기, 보드별 배치 저장 (같은 브랜치, 커밋 전)

- 버그 원인: 배치 파일(`board-layout.json`)이 보드 하나만 담고 있어 새 보드에도 메인 보드 배치가 덮어써졌다(이름 boardName, 창, 영역, 배율까지). 보드를 바꾸면 그 보드가 파일을 덮어써 메인 배치도 잃었다.
- 고친 형식(`board-layout-boards.ts`): 파일 맨 위는 첫 보드의 배치(예전 빌드와 되돌리기 호환), `boards` 에 보드 id 별 배치. 저장은 활성 보드 항목만 바꾸고 지운 보드는 뺀다. 복원은 보드마다 자기 항목만, 예전 단일 파일은 첫 보드에만 적용. 일회용 복원 파일(board-restore-1105)도 첫 보드에만.
- "+ 새 보드" = `NewBoardDialog.tsx`: 갤러리(템플릿 데이터로 그리는 `BoardTemplatePreview.tsx`) → 창 채우기(`NewBoardSlots.tsx`) → 생성(`board-create.ts`). 설명으로 맞춤 보드도 같은 창 채우기로 이어진다(`BoardAiDialog.tsx` 삭제).
- 창 칸 정의 `board-template-slots.ts`(role, agent, at, 기본 시작 지시). 기존 창은 그 자리에 바로 표시(다른 보드에서도 유지), 새 터미널은 `launchAgentInNewTab`(Claude 는 `-n <역할> --model`, 시작 지시 submit-after-ready), 탭 이름도 역할. 터미널이 목록에 뜨면 `use-board-slot-fill.ts` 가 `board.pendingSlots` 의 자리로 옮긴다(60초 넘으면 포기). 비워 둔 칸은 자리 표시 메모.
- 템플릿 문구 일반화(모델 이름, 내부 역할 이름, 사용자 전용 표현 제거). 시험이 다시 들어가지 않게 막는다(board-templates.test).

## 13. 1211 스킬 메뉴 분류, 한국어 설명, 검색 (같은 브랜치, 커밋 전)

- `SkillList.tsx`: 검색바(이름, 요약, 원래 설명의 모든 단어), 분류별 묶음(`shared/dudu-ade-skills.ts` 의 7개 분류), 스킬마다 한국어 한 줄 설명.
- 설명은 메인 `skill-summaries.ts` 가 만든다. 스킬 목록은 메인이 직접 읽고(렌더러는 아무것도 보내지 않음), 설명 해시가 바뀐 스킬만 `claude -p --model haiku` 한 번에 묶어 요청, `userData/dudu-ade-skill-summaries.json` 에 저장. 실측 약 9초, 0.004달러. claude 가 없거나 실패하면 원래 설명 첫 문장, 분류는 기타.
- 공용 headless 호출 `claude-headless.ts`(board-ai 도 사용). stdin 을 바로 닫아 3초 대기 제거. SKILL.md 의 따옴표, 접힌 블록(`>`) description 도 읽는다.

## 14. 1211 에이전트 그래프, Git 흐름, 코드 파일 카드 (같은 브랜치)

- 데이터(메인): `agent-activity.ts` 가 Claude 창과 하위 에이전트 기록의 끝부분에서 최근 30분 Edit, Write 경로를 읽어 저장소, 브랜치별로 묶는다(`duduAde:agentActivity`). `git-graph.ts` 는 git log 100개와 gh PR, CI(60초 캐시). `code-files.ts` 는 열린 프로젝트, 결과 폴더, 직접 고른 코드 파일만 읽기 전용으로.
- 화면: 도구 막대의 "그래프" 버튼(`BoardViewToggle.tsx`)이 보드를 `AgentGraphView` 로 바꾼다. 노드는 보드 카드 배치를 격자로 줄인 것, 선은 보드 연결선과 지금 오가는 메시지, 하위 에이전트는 점선. 두 번 누르면 캔버스로 돌아가 그 카드 확대. 상세 패널의 파일은 코드 파일 카드로 열린다.
- 터미널 카드 머리줄 아래 활동 띠(`BoardActivityBand.tsx`): 저장소, 브랜치, 마지막 파일, 하위 에이전트 수. 8초마다 갱신(`use-agent-activity.ts`).
- 카드 종류 `code`(복사 버튼, 3초마다 바뀐 내용 반영), `gitgraph`(레인 배치 `git-graph-layout.ts`, PR, CI, 작업 중 에이전트 표시). 코드 템플릿에 Git 흐름 영역 추가.
- 보드 터미널 링크: 첫 클릭이 잠금 층 아래 xterm 까지 전달되고(`clickThroughToTerminal`), 링크는 일반 클릭으로 열린다(`openLinksOnClick`).

## 15. 1211 저녁: 통합 그래프 뷰, 리뷰 반영, 칸반 (빌드 18:43)

- 그래프 보기에 "통합 뷰 / 그래프만" 전환(코드 보드는 통합 뷰 기본): 왼쪽 워크트리별 담당 에이전트, Git 흐름 열, 그래프, 상세
- QA, 코드 점검 반영: 배치 파일 손상 시 자동 저장 중지와 임시 파일 후 교체 저장, 첫 보드 최상위 배치 오염 방지, JSON 파싱 실패 처리, Git 그래프 통과선과 합류선, 저장소 경로 경계 비교, 하위 에이전트 노드 겹침, 새 보드 생성 예외 처리(닫힌 창, 중복 선택, 작업 공간 없음, 실행 실패 알림), 코드 카드 3000줄 제한과 숨김 시 폴링 중지, 민감 파일 이름 차단, 404 오판 축소
- 칸반: 모든 열에 카드 입력, 빈 + 클릭 시 입력칸 포커스, 끌어 옮기기, 사용 안내
- 보류: 지침 편집 중 다른 파일 클릭 시 초안 확인, 일반 셸에서 모델 메뉴 비활성화, 링크 첫 클릭 정책
- 다음 큰 목표 가안: ~/projects/_out/dudu-ade/1211-새보드-흐름-가안/collab.html (모델 칩, 넘기기 패널, 릴레이, 작업별 추천 모델)

## 16. 1211 밤: 모델 칩과 넘기기(가안 1, 2번)

- ModelChip.tsx: 카드 제목 옆 모델 표시를 메뉴로. Claude 창은 그 자리에서 /model, /effort 전환(모델이 확인된 Claude 창만). 다른 AI 에게 넘기기 메뉴
- HandoffDialog.tsx + handoff.ts + handoff-actions.ts: 맡길 일 5단계(설계 fable, 탐색 Gemini, 구현 opus, 교차 리뷰 Gemini xhigh, 최종 승인 opus; 사용자 릴레이 표 기준), 받는 곳(새 AI 창 또는 열린 창), 5줄 인계 문구 자동 작성, 결과 회신 안내, 열린 Claude 창은 보내기 전에 단계 모델로 전환
- 새 창은 보내는 카드 옆자리에 놓이고 인계 연결선이 자동으로 생김(pendingSlots.link)
- launch-agent-window.ts: 새 보드 대화상자와 넘기기가 같은 창 열기 함수 사용
- AgentControls: 모델, 노력 메뉴는 칩으로 옮기고 사용량, 비용, 압축만 남김
- 다음: 3단계 릴레이(저장된 순서 자동 진행, 사용자 확인 단계 정지)

## 17. 릴레이: 지휘 방식 (1214)

- 단계별 모델 고정 대신 지휘 창(fable 또는 opus)이 과업을 나눠 담당 AI 를 고름. 사용자 순서표는 "참고 순서"로만 전달
- 시작: 모델 칩 메뉴 "릴레이 시작" 또는 넘기기 창 아래 "릴레이로". 목표, 지휘 모델, 맡길 수 있는 AI(fable, opus, sonnet, haiku, Gemini, Codex), "매번 확인"
- 소통: 지휘가 `.dudu-relay/<id>/next.json` 에 {member, role, ask, reason, pause, reuse} 를 씀 → 앱이 3초마다 읽고 담당 창을 염(reuse 면 기존 담당 창에 보냄). 담당은 `<n>-<역할>.md` 에 결과 → 끝나면(working 후 조용해짐) 앱이 지휘에게 결과 경로를 알림 → 지휘가 다음을 정함. {done:true} 로 끝
- pause 나 "매번 확인"이면 막대에 제안이 뜨고, 사용자가 AI 를 바꿔 맡길 수 있음
- 보안: next.json 은 허용된 member id 만 통과(모델 이름이 셸 인자로 들어가므로 화이트리스트). main 의 코드 파일 읽기에 `.dudu-relay/<id>/next.json` 경로만 추가 허용
- 파일: relay.ts(+test), relay-actions.ts, use-relay-watch.ts, RelayBar.tsx, RelayDialog.tsx, code-files.ts
- 남은 것: .dudu-relay git 제외 자동 등록, 동시에 여러 담당(병렬), 새 Claude 창 노력 수준

## 18. 동시 진행, git 제외, 공유 지침, 흐름 보기 (1214)

- 동시 진행: next.json 에 {"parallel":[...]} 최대 4개. 같은 batch 는 동시에 열리고(지휘 카드 오른쪽에 세로로), 모두 끝나면 지휘에게 한 번에 알림. 담당 프롬프트에 동시 담당과 범위 안내
- git 제외: 릴레이 시작 시 main `excludeRelayDir` 가 `git rev-parse --git-path info/exclude` 에 `.dudu-relay/` 추가(.gitignore 는 안 건드림)
- 공유 지침: AGENTS.md 하나를 원본으로, CLAUDE.md, GEMINI.md 는 `@AGENTS.md` 가져오기, Codex 는 AGENTS.md 직접 읽음. 새 카드 종류 'shared'(공유 지침) 에서 상태 표시와 "공유 연결 만들기"(없는 파일 생성, 있는 파일은 끝에 한 줄 추가). main relay-files.ts
- 흐름 보기: RelayFlow.tsx, 목표 > 지휘 > batch 열 > 완료. 에이전트 색(Claude 주황, Gemini 파랑, Codex 초록), 진행 중 점선 애니메이션, 확인 대기 점선 노드, 지휘 아래 공유 지침 칩
- 시안: _out/dudu-ade/1211-새보드-흐름-가안/relay-board.html
- 확인 필요: Antigravity 가 GEMINI.md 의 @ 가져오기를 따르는지

## 19. 편집 기능, 서브에이전트, 안내 가이드, 자동 저장 (1214)

- 흐름 편집: 노드 클릭 → 진행 상황(RelayProgress) + 편집(RelayNodeEditor). 아이콘(relay-icons.ts 15종), 목표, 지휘 모델(/model), 담당 모델(같은 Claude 는 /model, 다른 AI 는 새 창에 다시 맡김), 역할 이름(창 제목 변경), 요청(진행 중이면 창에 전달), 빼기(창은 유지). 제안 노드도 편집과 빼기
- 위치와 연결선: 노드 드래그 → relay.layout, 오른쪽 점 드래그 → relay.links.add, 선 클릭 → 숨김 또는 삭제, "배치 처음대로". 단계마다 고정 id 와 결과 파일(step.file) 저장해 이름을 바꿔도 경로 유지
- 서브에이전트: agentActivity 의 subagent 항목 중 90초 안에 활동한 것만 노드 아래 점선 노드로 표시(relay-flow-layout.ts liveSubagents). 클릭하면 맡은 일과 최근 파일. Claude 창만 기록을 읽음
- 공유 지침 카드: 파일 상자 클릭 → SharedFileEditor 에서 바로 고치고 저장(mtime 충돌 확인), "공유 연결 끊기". main readShared/writeShared/unlinkShared, 이름은 AGENTS.md, CLAUDE.md, GEMINI.md 만
- 안내 가이드: NewFeatureGuide.tsx, GUIDE_VERSION 이 바뀐 빌드를 처음 켤 때 7장 안내, 보드 왼쪽 아래 "새 기능 안내"로 다시 열기
- 자동 저장: 릴레이 편집은 보드와 함께 localStorage. 넘기기, 릴레이 창 선택, 흐름 펼침, 통합 뷰는 use-saved-state.ts
- 시안: relay-board.html 화면 2(편집, 서브에이전트, 진행 상황), 화면 3(안내)

## 20. AI 목록 편집, 표 머리줄 버그, 보드 예시안 (1214)

- AI 목록과 강점: RosterEditor.tsx(릴레이 창 "AI 목록과 강점 편집"). 이름, 실행 AI, 모델(영문 숫자 점 하이픈만), 강점, 추가, 빼기, 기본값으로. localStorage `dudu-ade:relay-roster`(relayRoster, saveRelayRoster). 체크 해제한 AI 만 기억해서 새 AI 는 자동 체크. 지휘 후보는 목록의 Claude 항목. launchAgentWindow 의 --model 값은 따옴표로 감쌈
- 표 머리줄 버그: GitHub 작업 목록 머리줄(sticky z-40)이 보드 오버레이(z-30) 위로 비침. AppWorkspaceShell 의 페이지 묶음에 isolate 추가
- app-shell worktree-creation-chat-handoff 테스트 2개 실패는 이전부터(목 누락), 이번 변경과 무관
- 예시안: _out/dudu-ade/1211-새보드-흐름-가안/boards.html (localhost:4810)

## 21. 결정 대기, 외부 툴, 이미지 카드, 템플릿 기본 카드, 릴리스 (1214)

- 노드 상태 표시: 스피너 대신 오른쪽 위 작은 배지(진행 중 퍼지는 점, 끝남 체크, 확인 대기 일시정지)
- 카드 종류 추가: decisions(결정 대기), tools(외부 툴 상태), image(이미지). "+ 카드" 메뉴는 board-note-menu.ts 로 분리
- 결정 대기: decision-items.ts(permission, 릴레이 제안 = 높음 / failed, interrupted = 중간 / 안 본 끝남 = 낮음). 보드 터미널 정보는 board-live.ts 컨텍스트로 카드에 전달
- 외부 툴: main agent-tools.ts(채널 duduAde:agentToolUses, 기존 duduAde:agentTools 와 다름). 작업 기록의 tool_use 에서 gh, git push, figma, chrome, linear 분류. PR 상태는 Git 흐름과 같은 gh 데이터(use-outside-tools.ts prLabel). 흐름 끝에 툴 노드, 1분 안 사용이면 선 위로 점 이동(animateMotion)
- 템플릿: free 를 뺀 모든 템플릿 오른쪽에 "협업 현황" 영역(결정 대기, 외부 툴 상태, 공유 지침). 기획과 디자인 템플릿에 이미지 카드
- 이미지: Finder 이미지 파일을 보드에 놓으면 이미지 카드, 카드에 놓으면 교체. 자산 미리보기와 같은 fs.readFile(chatImageAccess)
- 확인: 웹 카드는 iframe, CSP 에 frame-src 제한 없음. Figma 주소는 figmaEmbedUrl 로 임베드 변환(비공개 파일은 로그인 필요할 수 있음)
- 안내 가이드 GUIDE_VERSION 2026-12-14c, 10장
- 릴리스: v2.0.0 자산만 교체(11:42 빌드). 소스는 커밋하지 않음

## 22. 릴레이 메뉴, 툴 노드 고정, 브랜치 선택 (1214)

- "+ 추가" 메뉴에 "릴레이 시작"(relayFrom '' 이면 첫 창으로 열고 창 선택 가능), "협업 현황 세트"(결정 대기, 공유 지침)
- 외부 툴 상태 카드는 메뉴와 템플릿에서 뺌(기존 카드는 그대로 표시). 대신 릴레이 흐름의 "+ 툴 노드"로 GitHub, Figma, Chrome, Linear 노드 고정(relay.pinnedTools), 툴 노드 상세에서 "흐름에서 빼기"
- 릴레이가 없을 때 보드 위쪽에 "릴레이 시작" 버튼. 축소 0.35 미만이면 카드 연결 점 숨김
- Git 상태 카드: GitStatusBody.tsx 로 분리, 저장소 로컬 브랜치 선택(main git-branches.ts, duduAde:gitBranches). 체크아웃 안 된 브랜치는 마지막 커밋, 원격 대비 올릴/받을 커밋, 원격 삭제 여부

## 23. 추가 메뉴 묶음, 카드 제목, 지침 점수, 스킬 추천 (1214)

- "+ 추가" 카드 메뉴: AddCardMenu.tsx + board-note-menu.ts(ADD_GROUPS). 기본, 문서, 관리, 시각화, 연결(외부 툴 상태는 하위 메뉴, 고르면 릴레이 흐름에 툴 노드 고정, 릴레이 없으면 시작 창 열기)
- 카드 제목: EditableCardTitle.tsx, 두 번 눌러 수정(웹, MD 카드는 주소, 파일 이름 그대로)
- 지침 점수: instruction-score.ts(크기 토큰 추정, 반복, 날짜 덧붙임, 긴 줄, 제목 구조, 강조어), 목록에 수정일과 점수, 열면 InstructionScorePanel, 새로고침 아이콘으로 다시 계산. 앱 안에서만 계산
- 스킬: 작업 기록의 Skill 호출을 tool 'skill' 로 읽음(OutsideTool 타입 분리). 노드 패널 RelaySkills(쓰는 스킬, 추천 스킬 누르면 창에 전달). 추천은 skill-suggest.ts(역할과 요청 단어를 스킬 설명과 맞춤). Claude 담당 첫 지시에 "참고할 스킬" 한 줄
- 사용자 스킬 이름 변경(앱 밖): ~/.claude/skills loopit-* → dudu-*, loopit-design 은 dudu-design 에 합치고 .trash/loopit-design-merged-1214 로 옮김. 전역 CLAUDE.md, loopit_agent 와 역할 폴더 CLAUDE.md 참조 수정

## 24. 1214 오후: 대화상자 입력, 웹 타일, 양방향 릴레이 시안

- 메뉴에서 연 대화상자 입력칸이 안 눌리던 문제: `after-menu.ts` 의 `afterMenuCloses()` 로 메뉴가 닫힌 뒤 열기
- 웹 타일: 구글, 노션, GitHub 처럼 로그인이 필요한 사이트는 iframe 대신 안내와 "앱 브라우저로", "Chrome" 버튼(`web-tile-open.ts`). 12:52 빌드 완료, 릴리즈 미반영, 커밋 전
- 가벼운 오픈소스 브라우저 교체는 하지 않음: 화면 없는 엔진이라 로그인이 안 되고, Electron 에 이미 Chromium 이 있어 메모리가 오히려 늘며, 내려받기 허락이 필요
- 양방향 릴레이 프로토타입: `~/projects/_out/dudu-ade/1211-새보드-흐름-가안/relay-prototype.html` (보드 3종, `#code|ux|strategy&demo` 로 자동 재생). 사용자 확인 뒤 앱 구현 예정(노드를 보드의 기존 터미널에 연결)

## 25. 1214 저녁: 릴레이를 "노드 = 보드의 터미널" 방식으로 다시 구현 (시안 relay-prototype.html 컨펌)

- 데이터: `BoardRelay.nodes[]`(cardKey 로 보드 터미널에 연결, conductor 가 헤드), `edges[]`. 옛 steps 방식 릴레이는 `validRelay` 가 버림(다시 만들어야 함)
- 실행: ▶ 실행(목표) 또는 헤드 터미널에 직접 상의 후 "시작해줘". 헤드가 next.json `{node, ask}` 를 쓰면 노드의 기존 터미널로 보냄(`relay-actions.ts handOut`). 연결 안 된 노드만 새 창을 열고 나타나면 자동 연결(pendingTab, `bindPending`)
- 헤드 알림: 만들 때와 노드, 역할, 관계가 바뀌면 "헤드에 알리기"(`relay-head.ts processPrompt`, told 지문 비교)
- 연결 관계: 흐름의 선 = 두 터미널 사이 보드 연결선(BoardLink). 새 선은 역할 보고 자동 정의(`relay-process.ts autoRelation`), 팝오버에서 BoardLinkEditor 로 수정과 적용. 보드에서 그린 선도 흐름에 나옴
- 화면: 노드 카드(진행 상태 한 줄, 터미널 이동 아이콘, 산출물 아이콘) `RelayNodeCard.tsx`, 노드 옆 팝오버 `RelayPopover.tsx`(설정 더 보기 `RelayNodeSettings.tsx`: 터미널 연결, 새 터미널 위치와 모델, /model, 역할, 범위, 아이콘), 만들기 창 `RelayDialog.tsx`
- 산출물: 카드 산출물 + 결과 md + 에이전트가 고친 코드(`node-outputs.ts`). 코드는 `openInExternalEditor`(code 기본, cursor 선택)
- RelayNodeEditor.tsx 삭제. 가이드 버전 2026-12-14e
- 남은 것: 보드 템플릿(앱 코드, UX, 전략)에 기본 프로세스 자동 넣기는 아직 안 함

## 26. 1214 오후: 템플릿 기본 릴레이, 자가 평가 문서

- `board-template-relay.ts`: 코드, 기획과 디자인, 의사결정, 파이프라인 템플릿에 "헤드" 등 릴레이용 창 자리 추가(오른쪽 "릴레이 터미널" 칸). 보드 만들 때 채운 자리로 릴레이 생성(`board-create.ts`), 헤드가 보드에 뜨면 작업 폴더 설정과 프로세스 알림(`relay-head.ts setupFromHead`)
- 자가 평가와 개선안, 최근 1개월 자료 기반 제안: `~/projects/_out/dudu-ade/1214-자가평가-개선안/index.html`
- 사용자 설정: Pixel Agent Desk 가 넣는 HTTP 훅을 SessionStart 에서 지우는 `~/.claude/hooks/strip-pixel-http-hooks.py` 등록(조용한 curl 훅은 유지)
- 14:41 빌드, 커밋 전

## 27. 1214 저녁: 자가 평가 개선안 3단계 반영 (3-6 대신 굵은 선과 선별 색, 모양)

- 1단계: 릴레이 오른쪽 도킹(접으면 알약, 넓게 토글, 노드 고르면 보드 터미널 강조), 결과 파일 생겨야 완료(awaitingFile, main 에서 .dudu-relay/*.md 읽기 허용), 툴바 받은편지함(InboxButton, use-inbox-items), 연결선 굵게와 선별 color, lineStyle(link-style.ts)
- 2단계: 노드 사용량 막대와 한도 자동 재개(relay-usage.ts, setLimited), 멈춘 노드 다시 보내기(relay-resume.ts), 새 보드 단계 설정(템플릿, 창과 역할, 기본 릴레이)과 역할 이름 편집(TemplateSlot.key), 데스크 창 추천(fitsSlot), Gemini/Codex 모델 표시, 되돌리기 알림, 예전 릴레이 안내
- 3단계: 증거 묶음(relay-evidence.ts, 결과 파일 형식 고정), 사람 확인 필요와 높은 위험도를 받은편지함으로, 리뷰 상한, 파일 겹침 경고(relay-conflicts.ts), 검증자와 관찰 노드 프리셋, 추가 메뉴 검색, 서브에이전트 부모 표시, 가이드 2026-12-14f
- Gemini CLI 개인 로그인 중단으로 모든 gemini 실행을 antigravity(agy)로(launch-agent-in-new-tab.ts)
- 못 한 것: 노드별 토큰 비용(앱에 데이터 없음, 계정 사용률로 대체), 서브에이전트 개별 정지, 웹 타일 로그인 분할 보기

## 28. 1214 Antigravity(Gemini) 통합과 멀티에이전트 모델 간 상호작용 보완

- 에이전트/모델 감지: `terminal-agent-models.ts` 가 Claude 뿐 아니라 `agy`(Antigravity), `codex`, `grok` 프로세스와 `--model`, `--effort`, `--conversation` 인자, `~/.gemini/antigravity-cli/settings.json` 기본 모델을 함께 읽고, `use-board-terminals.ts` 가 Orca 런타임의 `agentStatusByPaneKey`, `paneForegroundAgentByPaneKey` 로 보조 병합. `TerminalAgentModel.agent` 선택 필드 추가
- Antigravity 모델 목록과 인플레이스 전환: 메인 `antigravity-models.ts` 가 `agy models` 로 모델 목록 조회(5분 캐시, 기본 별칭 폴백), `ModelChip.tsx`, `RelayNodeSettings.tsx` 에서 Antigravity 창도 `/model`, `/effort`, `/mode` 전환 지원. `board-agent-labels.ts` 에 Gemini/Codex 뱃지 색과 짧은 이름 추가
- 사용량 표시와 한도 관리: `AgentControls.tsx` 가 `agentOfModel` 로 공급자를 정확히 판별해 Antigravity 창에 Claude 사용량이 잘못 뜨던 문제 수정, `buckets` 풀별 사용률 표시, `/usage`, `/compact`, `/model`, `/title on` 명령과 사용량 새로 고침 추가. `AgentsPanel.tsx` 대시보드에도 풀별 막대, 새로 고침, 창별 에이전트 뱃지 표시. `relay-usage.ts` 가 Antigravity 풀별 버킷을 반영
- 창 실행, 넘기기, 새 보드, 로스터: `launch-agent-window.ts` 가 `agy` 에 `--model`, `--effort` 전달. `HandoffDialog.tsx`, `handoff-actions.ts`, `NewBoardSlots.tsx`, `RosterEditor.tsx` 에서 Antigravity 모델/노력 선택 해제
- 크로스 모델 릴레이, 스킬, 공유 지침, 헤드리스 폴백: `relay-actions.ts`, `RelayPopover.tsx`, `RelaySkills.tsx` 에서 Antigravity 창도 스킬 추천/전송과 보드 전송 애니메이션(`fromHandle`) 지원. `agent-instructions.ts` 가 `~/.gemini/config/skills`, `.agents/skills` 스킬도 탐색. `SharedInstructionsBody.tsx` 에 Antigravity 의 `AGENTS.md` 직접 읽기 상태 반영. `claude-headless.ts` 에 Claude 미설치/실패 시 `agy -p --json-schema` 폴백 추가
- 터미널 제목과 `/rename`: `BoardTerminalCard.tsx` 제목을 `EditableCardTitle` 로 두 번 눌러 수정(보드 이름과 탭 제목 동시 반영), `cardDisplayTitle` 과 `board-identity.ts` 가 기본 `Terminal N` 이름 대신 실제 세션 제목을 우선 표시, Antigravity `AgentControls` 에 `/title on` 동기화 항목 추가
- GitHub `yuna0102/dudu-ade` 기본 브랜치를 `dudu-ade` 에서 `main` 으로 변경
- 검증: 타입체크(`run-typecheck-projects-in-parallel.mjs`), oxlint(275개 파일 0 오류), Vitest 95개 파일 555개 통과

## 1223: 스킬 목록 중복 수정 (빌드, 설치, 커밋 전)

- 원인: `~/.claude/skills/synced` 에 계정별 묶음이 따로 쌓이고 `.trash` 까지 읽어 같은 이름이 2~4개씩 보였습니다(95개).
- 수정: `src/main/skills/skill-root-file-walk.ts` 에서 `.trash` 를 건너뛰고, `.bucket-` 표식이 있는 묶음은 `.last-complete-round` 가 가장 최근인 것만 읽습니다(72개). 스킬 시험 530개와 node 타입 검사 통과.
- 설치된 앱(12/18)에는 아직 들어가지 않았습니다. 예전 묶음은 `~/.claude/skills-보관-1223/` 으로 옮겨 두었습니다.

## 1223: 다른 맥 보드(맥북에서 맥 스튜디오 이어 쓰기) 1~3단계 (설치, 커밋 전)

- **맥 고르기:** 보드 이름 앞 `BoardHostPicker.tsx`. 맥마다 보드를 따로 저장(`dudu-ade:boards:v2:<환경 id>`, `board-host.ts`, `dudu-ade-store.ts setBoardHost`). 맥을 바꾸면 `InfiniteBoard` 를 새로 그림
- **카드:** `BoardTerminal.hostId` 가 있으면 다른 맥의 카드. 목록 `terminal.list`, 상태 `worktree.ps`(`use-remote-board-status.ts`), 이름 바꾸기, 새 터미널, 탭 열기는 `remote-board-actions.ts`
- **연결과 입력:** `dashboard-popout/remote-runtime-terminal-preview-api.ts`(카드마다 자기 연결, 계속 재시도), `remote-preview-input.ts`(순번으로 한 번만 실행, 끊긴 동안 보관). 자동으로 보내지 않는 경우: 30초 지남, 상대 앱 재시작, Enter 등이 있는데 화면이 바뀜. 화면이 닫히면 남은 입력을 알림으로 돌려줌(`report-unsent-input.ts`)
- **크기:** 다른 맥의 크기를 유지하고 축소 표시. "이 맥 크기에 맞추기"를 눌렀을 때만 바꾸고 저장하지 않음. 연결이 끊기면 풀림
- **스튜디오 쪽:** 구독에 선택 항목 `passiveView`(보기 전용이라 질의 응답은 스튜디오가 계속 맡음), `scrollbackRows`(처음 200줄) 추가. 두 맥 모두 새 버전이어야 효과가 있음
- **원격 보드에서 끈 것:** 배치 파일 저장, 넘기기, 릴레이, 채팅 전환, 연결선 알림(그 맥이 직접 보냄), 채팅 카드 목록
- **시험:** `tests/e2e/dudu-ade-remote-board.spec.ts`(앱 두 개를 실제로 연결). `pnpm` 이 없으면 `pnpm` 을 `npm` 으로 넘기는 임시 스크립트로 실행
- **주의:** 지금 `out/` 은 시험용 빌드(`--mode e2e`)라 설치본을 만들기 전에 다시 빌드해야 함
- **원래 있던 실패 11개**(이번 변경과 무관, 원본에서도 같음): `repos-create`, `usage-credentials`, `terminal-subscribe-late-renderer-desktop-depth`

## 1223 저녁: Brain 그래프, ⌘N, Voice, 세션, 현황판 (데모 설치, 정식 설치와 커밋 전)

- **화면 3개:** `SurfaceSwitch.tsx` 의 Terminal, Brain, Voice. Brain 과 Voice 는 창 전체를 덮고 자체 뒤로, 앞으로 버튼이 있음(`DuduAdeOverlay.tsx`)
- **Brain:** `BrainPanel.tsx`(그래프, 질문, 자료 카드), `BrainFolderTree.tsx`(폴더 추가, 이름, 삭제), `BrainNoteDialog.tsx`, 그림은 `brain-nebula.ts` + `nebula-scene.ts`(자리) + `nebula-draw.ts`(그리기). 자동 분류는 `brain-folders.ts`, 사용자가 바꾼 것은 `brain-store.ts`. 질문은 `task-ai.ts` 의 `askBrain`
- **⌘N:** `CommandBar.tsx`, `TaskPlanEditor.tsx`, `use-task-planner.ts`(즉시 추천 뒤 AI 추천으로 교체), 실행은 `task-run.ts`. 담당이 여럿이면 지휘 창 하나를 열고 릴레이로 나눔. 워크트리 만들기 단축키는 ⌘⇧N 만 남김
- **Voice:** `VoicePanel.tsx`, `voice-orb.ts`, `voice-intent.ts`(말 해석), `use-listening.ts`(앱 받아쓰기 연결, 1.6초 조용하면 끝)
- **세션 탭:** `SessionsPanel.tsx`, `session-ledger.ts`(대화가 어느 창에서 열렸는지 장부). 임시 폴더와 개인 대화 제외
- **QA에서 고친 것:** 열지 않은 작업 공간에 맡기면 시작되지 않던 문제(`launch-agent-window.ts`), AI가 꺼진 창이 대상에 남던 문제, 자료가 많은 폴더가 하얗게 뭉치던 문제, 연결 규칙 오알림(`board-link-rule.ts`), "써 달라고 해 줘" 해석, 음성 화면 창 순서가 바뀌던 문제
- **데모 앱:** `~/projects/_tools/orca-demo/install.sh` 로 설치, 갱신. 앱 `~/Applications/Dudu ADE 데모.app`, 자료 `~/Library/Application Support/dudu-ade-demo`. 쓰는 앱과 설정이 나뉨
- **확인하지 못한 것:** 실제 마이크로 말하기(음성 모델 받기 필요), 다른 맥의 세션 이어 열기, Codex 와 Gemini 창을 실제로 연 협업
- **원래 있던 실패:** `worktree-creation-chat-handoff.test.tsx` 2개, `wsl-host-deployment-store.test.ts` 3개(윈도우용). 이번에 고친 파일이 아니며 원본에서 다시 돌려 보지는 않음

## 1223 밤: v2.2.0

- **맥 연결 안내:** `MacSetupDialog.tsx`, `MacLinkSteps.tsx`, `AiAccounts.tsx`, `mac-setup-store.ts`, 읽기는 `main/dudu-ade/mac-setup.ts`(Tailscale, 잠자기, Claude, Gemini, Codex, GitHub 로그인). 처음 한 번 저절로 열리고 보드의 맥 이름 메뉴에서 다시 연다. 원래 Orca 첫 화면과 팁은 `withoutFirstRunFlow` 가 끝난 것으로 처리
- **연결:** `ConnectionsPanel.tsx`, `main/dudu-ade/connections.ts`(`claude mcp list`, `agy mcp list` 를 읽음). 설정값과 키는 화면으로 보내지 않는다
- **결정:** `DecisionsPanel.tsx`, `ask-of.ts`(마지막 말이 질문인지), 선택지는 원래 있던 `NativeChatInteractiveCard` 를 쓴다. 결정 카드 문서 방식(`decision-cards`, `decision-review`)은 지움
- **다른 AI로 바꾸기:** `switch-agent.ts`. 새 창이 지난 대화를 이어받고 자리, 이름, 연결선, 릴레이를 물려받는다. 이전 창은 사용자가 닫는다
- **Voice:** `apple-dictation.ts` + `native/dudu-dictation/main.swift`, 목소리는 `speak-korean.ts`, 말이 점으로 써지는 것은 `voice-words.ts`, 팻말은 `voice-pins.ts`(끌어서 옮기면 창 이름으로 기억), 첨부는 `use-attachments.ts`(⌘N 창과 같이 씀)
- **Brain:** 옵시디언 구조. 이름 겹침은 `graph-names.ts`, 화면 맞춤은 `graph-camera.ts`
- **고친 것:** 앱을 다시 켠 뒤 열지 않은 작업 공간의 터미널이 보드에 안 보이던 문제(`adopt-hidden-terminals.ts`), 한 번 확인한 창의 다음 질문이 안 뜨던 문제(알림 키에 시각 추가)
- **시험용 창:** 데모와 따로 `~/Library/Application Support/dudu-ade-qa` 로 연다(빈 상태에서 시작)
- **확인하지 못한 것:** 사람이 직접 말한 마이크 소리(합성 음성 파일로는 확인), 실제 맥북과의 연결(앱 두 개를 이은 시험은 통과), Codex(이 맥에 없음)

## 1230: v2.2.1 실시간 받아쓰기 한국어, 새 창 자리

- **실시간 표시가 영어로 나오던 문제:** 정확한 한국어 인식기는 결과를 5초쯤 뒤에 몰아서 내고, 그 사이 영어 인식기의 추측이 보였음. 화면 표시용 빠른 한국어 인식기를 따로 붙임(`native/dudu-dictation/main.swift` 의 `live()`). 빠른 인식기는 틀리는 경우가 있어 최종 문장에는 쓰지 않음. 한 분석기에 같이 넣으면 둘 다 늦어지는 경우가 있어 분석기를 나눔
- **말하는 글자가 뭉개지던 문제:** 점이 목소리에 맞춰 크게 흔들리고 늦게 자리를 잡아 읽을 수 없었음. 흔들림을 줄이고 빨리 모이게 함(당시 `voice-words.ts`, 아래 절에서 없앰)
- **새 창 자리:** ⌘N 과 Voice 로 연 창은 이름과 하는 일이 가장 비슷한 터미널 옆 빈자리로 감. 비슷한 창이 없으면 같은 작업 공간의 창 옆. `windowBeside`(task-plan.ts), `placeBeside`(board-place-beside.ts)
- **같이 고친 것:** 새로 연 창으로 이동할 때 "보드에 없습니다" 알림이 잘못 뜨던 문제(`InfiniteBoard.tsx`, 최대 2초 기다림)
- **시험:** `tests/e2e/dudu-ade-place-beside.spec.ts`(가짜 AI). `dudu-ade-board-smoke.spec.ts` 는 2.2 의 첫 실행 안내창 때문에 실패하며 이번에 고치지 않음
- **데모 음성 QA 방법:** 데모 실행 파일에 `--remote-debugging-port=9333 --disable-features=AudioServiceSandbox --use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<48kHz wav>` 를 붙여 켜면 음성 파일이 마이크로 들어감. 시작한 스크립트가 끝나면 앱도 닫히므로 백그라운드 작업으로 띄움. 이 상태의 데모는 실제 목소리를 듣지 않음
- **확인하지 못한 것:** 사람이 직접 말한 마이크 소리, 영어로만 말할 때의 실시간 표시는 부정확(최종 문장은 정상)

## 1230 오후: v2.2.2 말하는 글자를 또렷한 글자로

- 시안 5가지 중 1번을 사용자가 고름(시안보다 작게). 점으로 쓰던 글자(`voice-words.ts`)를 없애고 `VoiceCaption.tsx` 가 32px 굵은 글자로 보여 줌. 새 단어만 떠오르고 최근 세 줄만 남음

## 1230 저녁: v2.2.3 카드에 지금 폴더 표시

- 카드 이름 옆 글자가 터미널을 처음 만든 작업 공간 이름이라, 다른 폴더로 옮겨도 그대로였음. 지금 폴더를 보여 주고 마우스를 올리면 전체 경로가 나옴(`terminal-folder.ts`)
- 셸이 알려 주는 폴더는 프롬프트가 뜰 때만 바뀌어 `cd 폴더 && claude` 에서는 예전 값임. AI가 켜진 창은 AI 프로세스의 폴더를 먼저 씀(`terminal-agent-models.ts` 의 `cwd`)
- 영역 묶음과 작업 공간 필터는 그대로 처음 작업 공간 기준. 다른 맥의 터미널은 AI가 켜진 창이 아니면 작업 공간 이름이 나옴
- 시험: `tests/e2e/dudu-ade-card-folder.spec.ts`

## 1230 밤: 이름 바꾸는 연필 아이콘 (v2.2.4)

- 12/29 에 다른 맥에서 만들던 `backup/1229-orca-2.2-wip` 의 `src` 를 합침. 보드 카드, 카드 위 이름표, 터미널 탭, 나뉜 창 제목에 연필(`RenameTitleButton.tsx`, `TabRenameButton.tsx`)
- 바꾼 이름은 모든 보드와 탭에 같이 적용(`rename-board-window.ts`). 원래 역할 이름은 `roles` 에 남아 창을 다시 열어도 자리를 찾음. 이름을 비우면 역할 이름으로 돌아감
- 같은 백업의 `config/electron-builder.config.cjs`(인증서 없을 때 임시 서명)는 합치지 않음. 지금은 `정식빌드.sh` 가 서명함
- **마이크 권한을 계속 묻던 문제:** 임시 서명의 기준은 빌드마다 바뀌는 지문(cdhash)이라 새 버전은 다른 앱으로 보임. 터미널 데몬은 켜질 때의 옛 앱으로 계속 돌고, 그 터미널에서 켠 프로그램이 마이크를 쓰면 옛 지문으로 기록을 덮어써 정식 앱이 또 물음. `정식빌드.sh` 가 앱 이름표(`identifier "com.dudu.ade"`)를 기준으로 서명하게 함. 확인은 `codesign -d -r- "/Applications/Dudu ADE.app"`
- 터미널 데몬은 백업 폴더 `dudu-ade-backup/1223` 의 앱 파일로 돌고 있으므로, 데몬이 꺼지기 전에는 그 폴더를 지우지 않음
- **이름이 원래대로 돌아가던 문제:** 2.2.3 까지는 카드 위 이름표가 창 제목만 바꾸고 보드의 이름은 그대로 두었고, 데스크 이름이 바꾼 이름을 덮어썼음. 이름표 더블클릭의 첫 클릭 대기가 남아 카드로 확대되며 입력칸이 사라지던 것도 고침(`BoardCardLabel.tsx`)
- **현황판 "확인 필요":** "끝났습니다. 결과를 확인해 주세요" 대신 `완료: <그 창이 마지막에 한 말의 첫 문장>` 과 나머지를 보여 줌(`done-line.ts`). 마지막 말이 없으면 예전 문구
- 앱을 교체한 뒤에는 `~/projects/_tools/orca-demo/앱정리.sh --옮기기` 로 옛 앱을 휴지통에 옮김(사용자 요청 1230). 실행 중인 앱은 저절로 남김

## 1230 낮: 현황판 완료 문구가 실제 창에서 안 뜨던 문제 (v2.2.5)

- **원인:** Claude 훅은 `~/.orca/agent-hooks/claude-hook.sh` 를 거치는데 공식 Orca 가 없는 맥에는 이 파일이 없고, Dudu ADE 는 그 파일을 만들지 않음. 그래서 마지막 답과 시킨 말이 앱에 안 들어옴
- **고침:** 모델을 읽던 세션 기록(`~/.claude/projects/.../<세션>.jsonl`) 끝부분에서 마지막 답과 시각도 읽음(`lastAssistantReply`, `TerminalAgentModel.reply`). 훅이 준 답이 있으면 그것을 먼저 씀. 메모리에만 두고, 개인 계정과 제외 폴더의 답은 읽지 않음
- 같은 이유로 비어 있던 "언제 끝났는지"도 채워, 한 번 확인한 창이 다음에 끝나면 다시 목록에 나옴. 질문으로 끝난 창은 "결정 필요" 에 나옴
- 남은 한계: Antigravity, Codex 창과 다른 맥의 창은 이 방식이 아니라 예전 문구가 나올 수 있음
- 시험: `tests/e2e/dudu-ade-done-words.spec.ts`
