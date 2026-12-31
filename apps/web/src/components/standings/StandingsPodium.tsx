import { Podium } from '@/components/night/Podium';
import { PodiumSlot } from '@/components/night/PodiumSlot';

/** The table's top three, drawn. Hidden from assistive tech: the table says it. */
export function StandingsPodium({
  drivers,
  className = '',
}: {
  /** Drivers in standings order; only the first three are used. */
  drivers: readonly {
    code: string;
    team: string | null;
    nationality?: string | null;
  }[];
  className?: string;
}) {
  if (drivers.length < 3) {
    return null;
  }
  return (
    <div aria-hidden className={className}>
      <Podium layout="podium">
        {drivers.slice(0, 3).map((driver, index) => (
          <PodiumSlot
            key={driver.code}
            position={index + 1}
            driver={driver}
            mood={index === 0 ? 'happy' : 'ok'}
          />
        ))}
      </Podium>
    </div>
  );
}
