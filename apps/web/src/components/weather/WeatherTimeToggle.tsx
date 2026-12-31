export type WeatherTimeToggleProps = {
  showViewerTime: boolean;
  onTimeViewChange: (viewerTime: boolean) => void;
};

export function WeatherTimeToggle({
  showViewerTime,
  onTimeViewChange,
}: WeatherTimeToggleProps) {
  return (
    <div
      className="night-tog flex shrink-0"
      role="group"
      aria-label="Show session times in"
    >
      {[
        { label: 'Track time', viewer: false },
        { label: 'My time', viewer: true },
      ].map(({ label, viewer }) => (
        <button
          key={label}
          type="button"
          onClick={() => onTimeViewChange(viewer)}
          aria-pressed={showViewerTime === viewer}
          data-active={showViewerTime === viewer}
          className="night-tog-option"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
