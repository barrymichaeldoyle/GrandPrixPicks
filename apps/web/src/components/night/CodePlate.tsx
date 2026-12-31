import { plateStyle } from './plateStyle';

const SIZES = {
  sm: 'min-w-11 px-1 pt-1 pb-[5px] text-xs',
  md: 'min-w-14 px-1.5 pt-1.5 pb-[7px] text-lg',
  lg: 'min-w-[4.75rem] px-2 pt-2 pb-[9px] text-xl',
} as const;

type CodePlateProps = {
  code: string;
  team: string | null | undefined;
  size?: keyof typeof SIZES;
  className?: string;
};

export function CodePlate({
  code,
  team,
  size = 'md',
  className = '',
}: CodePlateProps) {
  return (
    <span
      className={`night-plate ${SIZES[size]} ${className}`}
      style={plateStyle(team)}
    >
      {code}
    </span>
  );
}
