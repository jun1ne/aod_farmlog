This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## 프로젝트 문서 (세션 시작 때 자동으로 함께 읽음)

기능, 우선순위, 일정, 역할, 데이터 사용처는 아래 문서를 기준으로 한다.

@README.md
@docs/팜로그기획서/팜로그기획서.md
@docs/역할분담일정/역할분담일정.md

### 문서 규칙

- 폴더: `docs/팜로그기획서/`, `docs/역할분담일정/` (결과서·발표자료가 생기면 같은 방식으로 폴더 추가)
- 각 폴더의 Word(`.docx`) 또는 한글(`.hwpx`) 1개가 원본이고, 파일 이름에 버전을 붙인다(예: `팜로그기획서_v0.2.docx`). `폴더이름.md`는 원본에서 만든 사본이니 직접 고치지 않는다.
  - `.hwpx`는 `npm run docs`가 md로 바꾼다. `.docx`는 아직 자동 변환이 없어서, 원본이 바뀌면 md 사본도 다시 만들어 함께 커밋한다.
- 작업 기준은 항상 현재 문서다. 이전 판은 git 이력으로 본다.
- 코드와 문서 내용이 다르면 임의로 한쪽에 맞추지 말고 사용자에게 알린다.

### 바뀐 내용 반영

- 위 문서는 세션 시작 때 한 번만 읽힌다. 세션 시작 훅(`.claude/settings.json`)이 `npm run docs`를 먼저 돌리고, 바뀐 문서가 있으면 `[docs 자동 갱신]` 알림을 남긴다. 알림이 있으면 해당 md를 다시 읽는다.
- 세션 도중 사용자가 한글 문서를 고쳤다고 하면 `npm run docs`를 실행하고 바뀐 md를 다시 읽는다.
- 작업 중 README.md나 문서 내용과 달라지는 변경(폴더 구조, 실행 방법, 데이터 형식, 담당 등)을 하면 같은 작업에서 README.md(특히 "데이터 형식" 절)도 함께 고친다. 한글 원본 문서(기획서·계획서)는 직접 고치지 말고 바꿔야 할 내용을 사용자에게 알린다.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
