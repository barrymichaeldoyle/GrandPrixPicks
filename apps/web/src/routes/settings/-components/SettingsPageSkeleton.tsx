import { SettingsSection } from '@/components/SettingsSection';

const IN_APP_SKELETON_WIDTHS = ['w-40', 'w-32', 'w-32'];

export function SettingsPageSkeleton() {
  return (
    <div>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <h1 className="night-title mb-6">Settings</h1>
        <div className="grid items-start gap-6 md:grid-cols-[10rem_minmax(0,1fr)] lg:gap-10">
          <div className="hidden space-y-2 md:block">
            {[0, 1, 2].map((item) => (
              <div
                key={item}
                className="h-9 animate-pulse rounded-sm bg-surface-muted"
              />
            ))}
          </div>
          <div className="space-y-4">
            <SettingsSection id="profile" title="Profile">
              <div className="flex animate-pulse items-center gap-3">
                <div className="h-12 w-12 shrink-0 rounded-full bg-surface-muted" />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="h-4 w-32 rounded bg-surface-muted" />
                  <div className="h-3 w-24 rounded bg-surface-muted" />
                </div>
              </div>
            </SettingsSection>

            <SettingsSection title="Your car">
              <div className="mx-auto h-[26rem] max-w-sm animate-pulse rounded-xl bg-surface-muted" />
            </SettingsSection>

            <SettingsSection title="Regional">
              <div className="min-h-[170px] space-y-4">
                <div className="space-y-2">
                  <div className="h-3 w-80 max-w-full animate-pulse rounded bg-surface-muted" />
                  <div className="h-3 w-64 max-w-full animate-pulse rounded bg-surface-muted" />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-24 animate-pulse rounded bg-surface-muted" />
                    <div className="h-10 animate-pulse rounded-sm border border-border bg-surface-muted" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-24 animate-pulse rounded bg-surface-muted" />
                    <div className="h-10 animate-pulse rounded-sm border border-border bg-surface-muted" />
                  </div>
                </div>
              </div>
            </SettingsSection>

            <SettingsSection id="notifications" title="Notifications">
              <div className="space-y-6">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-text-muted">
                    In-App
                  </p>
                  <div className="divide-y divide-border">
                    {/* Keyed by row, not width: two rows share `w-32`. */}
                    {IN_APP_SKELETON_WIDTHS.map((width, row) => (
                      <div key={row} className="flex items-center gap-3 py-3">
                        <div
                          className={`h-3 ${width} animate-pulse rounded bg-surface-muted`}
                        />
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-text-muted">Email</p>
                  <div className="divide-y divide-border">
                    {[0, 1].map((index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between gap-4 py-3"
                      >
                        <div className="h-3 w-40 animate-pulse rounded bg-surface-muted" />
                        <div className="h-6 w-11 shrink-0 animate-pulse rounded-full bg-surface-muted" />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </SettingsSection>
          </div>
        </div>
      </div>
    </div>
  );
}
