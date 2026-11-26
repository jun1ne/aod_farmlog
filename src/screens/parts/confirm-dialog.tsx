import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui';
import { Colors, Spacing } from '@/constants/theme';

/**
 * 앱 안에서 띄우는 확인창 (웹에서도 똑같이 보이도록 Alert 대신 Modal 사용)
 * visible이 true면 보이고, 바깥이나 취소를 누르면 onCancel
 */
export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = '취소',
  danger,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** 되돌릴 수 없는 일이면 확인 버튼을 빨간색으로 */
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.wrap}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="닫기" />
        <View style={styles.box} accessibilityRole="alert">
          <AppText weight="bold" style={styles.title}>
            {title}
          </AppText>
          {message ? (
            <AppText variant="body" style={{ fontSize: 15, lineHeight: 22 }}>
              {message}
            </AppText>
          ) : null}
          <View style={styles.buttons}>
            <Pressable onPress={onCancel} accessibilityRole="button" style={[styles.button, styles.cancel]}>
              <AppText weight="bold" style={{ fontSize: 16, color: Colors.text }}>
                {cancelLabel}
              </AppText>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              accessibilityRole="button"
              style={[styles.button, { backgroundColor: danger ? Colors.danger : Colors.primary }]}>
              <AppText weight="bold" style={{ fontSize: 16, color: Colors.onPrimary }}>
                {confirmLabel}
              </AppText>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: 'rgba(20, 28, 18, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.xl,
  },
  box: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.background,
    borderRadius: 24,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  title: { fontSize: 19, lineHeight: 26, color: Colors.text },
  buttons: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
  button: { flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cancel: { backgroundColor: Colors.surface, borderWidth: 2, borderColor: Colors.border },
});
