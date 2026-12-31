import type { ReactNode } from 'react';

import { Text, View } from '../../tw';
import { NightTitle } from './Night';

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  /** Optional element rendered to the right of the title (e.g. action button). */
  action?: ReactNode;
};

/**
 * The header for in-content titles on pushed screens (race missing, and
 * similar). Tab roots use `TabChrome` instead: a compact 44pt bar that hides
 * on scroll, so a 28px page title is not sitting on top of a tab that the
 * tab bar already named.
 *
 * No eyebrow slot, for the same reason web dropped one: the caps category word
 * above the title only ever repeated the title.
 */
export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <View className="gap-1.5 pb-3">
      <View className="flex-row items-end justify-between gap-3">
        <View className="min-w-0 flex-1">
          <NightTitle numberOfLines={2}>{title}</NightTitle>
        </View>
        {action ? <View className="self-center">{action}</View> : null}
      </View>
      {subtitle ? (
        <Text className="text-[16px] leading-[22px] text-text-soft">
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
