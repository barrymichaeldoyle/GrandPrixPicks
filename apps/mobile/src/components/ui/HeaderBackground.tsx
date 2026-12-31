import { View } from '../../tw';

/** Behind a pushed screen's title: the same sky as the screen below it. */
export function HeaderBackground() {
  return <View className="flex-1 bg-page" />;
}

export function TabBarBackground() {
  return <View className="flex-1 border-t-4 border-ink bg-panel-deep" />;
}
