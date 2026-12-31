import { Text } from '../../tw';

/** A heading past the kerb, where the page is for reading: cream, not yellow. */
export function ReadingTitle({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="text-foreground text-[28px] leading-[32px] font-black"
    >
      {children}
    </Text>
  );
}
