/**
 * 앱에서 쓰는 환경변수 모음.
 *
 * - 값은 프로젝트 최상위 `.env`에 넣습니다 (`.env.example` 참고).
 * - Expo는 `EXPO_PUBLIC_`로 시작하는 값만 앱에 넣어 주며, 앱 안의 값은 누구나 볼 수 있습니다.
 *   인증키(KAMIS 등)는 앱에 넣지 않고 data/의 정제 스크립트에서만 씁니다.
 * - Expo가 빌드할 때 글자 그대로 치환하므로 `process.env.EXPO_PUBLIC_이름` 형태로 바로 적어야 합니다.
 *   (`process.env[name]`처럼 쓰면 값이 들어가지 않음)
 * - `.env`를 고친 뒤에는 `npx expo start --clear`로 다시 시작합니다.
 *
 * 지금은 앱이 직접 읽는 값이 없습니다. 생기면 아래에 추가합니다.
 */
export const Env = {} as const;
