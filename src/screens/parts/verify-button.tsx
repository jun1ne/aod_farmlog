import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';
import type { GameSettings, GameState, GameSummary } from '@/engine';

/** scripts/validate/server.mjs (검증 도구) 주소 — npm run web:verify로 앱과 같이 켜짐 */
const TOOL = 'http://127.0.0.1:8790';

/**
 * ⚠ 개발용(웹에서만): 이 판의 선택을 검증 도구로 보내 실제값과 비교한 엑셀을 PC에서 엶.
 * 결과 화면에서 __DEV__ && 웹일 때만 그림 — 배포 빌드에는 안 나옴
 */
export function VerifyButton({ settings, state, summary }: { settings: GameSettings; state: GameState; summary: GameSummary }) {
  const [status, setStatus] = useState<{ busy: boolean; text: string }>({ busy: false, text: '' });

  const send = async () => {
    setStatus({ busy: true, text: '검증 중… (30초쯤 걸려요)' });
    const play = {
      playedAt: new Date().toLocaleString('ko-KR'),
      settings,
      log: state.log.map((l) => ({ week: l.week, cards: l.cards, choiceId: l.event?.choiceId })),
      screen: { harvestPct: summary.harvestPct, qualityPct: summary.qualityPct, grade: summary.grade },
    };
    try {
      const res = await fetch(`${TOOL}/validate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(play) });
      const body = (await res.json()) as { ok: boolean; message: string };
      setStatus({ busy: false, text: body.message });
    } catch {
      setStatus({ busy: false, text: '검증 도구가 꺼져 있어요. 터미널에서 npm run web:verify로 켜 주세요.' });
    }
  };

  return (
    <View style={styles.box}>
      <Pressable onPress={send} disabled={status.busy} accessibilityRole="button" style={[styles.button, status.busy && { opacity: 0.5 }]}>
        <AppText weight="bold" style={{ color: Colors.onPrimary }}>
          {status.busy ? '검증 중…' : '🧪 검증 엑셀 열기 (개발용)'}
        </AppText>
      </Pressable>
      {status.text ? <AppText variant="caption">{status.text}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: Spacing.xs, padding: Spacing.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: Colors.primary, borderRadius: 8 },
  button: { backgroundColor: Colors.primary, paddingVertical: Spacing.sm, alignItems: 'center', borderRadius: 6 },
});
