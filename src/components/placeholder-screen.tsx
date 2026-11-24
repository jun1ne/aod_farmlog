import type { ReactNode } from 'react';

import { AppText, Card, Screen } from '@/components/ui';

type Props = {
  title: string;
  owner: string;
  /** 이 화면에 들어갈 내용 (기획서 기준) */
  plans: string[];
  /** 아래 탭이 없는 화면이면 false */
  withTabs?: boolean;
  children?: ReactNode;
};

/** 기능을 만들기 전까지 쓰는 임시 화면. 기능을 만들면 각자 화면으로 교체 */
export function PlaceholderScreen({ title, owner, plans, withTabs, children }: Props) {
  return (
    <Screen eyebrow={`담당: ${owner} · 준비 중`} title={title} withTabs={withTabs}>
      <Card raised>
        {plans.map((plan) => (
          <AppText key={plan}>• {plan}</AppText>
        ))}
      </Card>
      {children}
    </Screen>
  );
}
