import { laurelBranch } from '@grandprixpicks/shared/podium';

const metals = ['text-podium-gold', 'text-podium-silver', 'text-podium-bronze'];

export function RankMarker({
  rank,
  isViewer,
}: {
  rank: number;
  isViewer?: boolean;
}) {
  const metal = metals[rank - 1];
  return (
    <span
      className={`relative inline-flex h-8 min-w-9 shrink-0 items-center justify-center ${metal ?? (isViewer ? 'text-accent' : 'text-text-muted')}`}
    >
      {metal ? (
        <svg
          aria-hidden="true"
          className="absolute size-full"
          viewBox="0 0 36 32"
          fill="currentColor"
        >
          <path d={laurelBranch} />
          <path d={laurelBranch} transform="translate(36 0) scale(-1 1)" />
        </svg>
      ) : null}
      <span
        className={
          metal
            ? 'text-base leading-none font-black italic'
            : 'gpp-mono text-sm'
        }
      >
        {rank}
      </span>
    </span>
  );
}
