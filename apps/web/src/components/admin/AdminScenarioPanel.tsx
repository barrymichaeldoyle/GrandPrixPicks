import { api } from '@convex-generated/api';
import { Link } from '@tanstack/react-router';
import { useMutation } from 'convex/react';
import { useQuery } from '@/integrations/convex/query';
import type { ReactNode } from 'react';
import { useState } from 'react';

import { Button } from '@/components/Button/Button';
import { InlineLoader } from '@/components/InlineLoader';

type ScenarioSummary = {
  scenario: string | null;
  namespace: string;
  description: string | null;
  actor: {
    clerkUserId: string;
    email: string | null;
    displayName: string | null;
  } | null;
  race: {
    raceId: string;
    slug: string;
    name: string;
    status: string;
    hasSprint: boolean;
  } | null;
  state: {
    signedIn: boolean;
    weekendType: string;
    racePhase: string;
    predictionShape: string;
    resultsShape: string;
    hasRank: boolean;
  } | null;
  data: {
    userCount: number;
    raceCount: number;
    predictionCount: number;
    resultSessions: string[];
    scoreSessions: {
      userId: string;
      sessionType: string;
      points: number;
    }[];
  };
  routes: {
    webRaceDetail: string;
    webLeaderboard: string;
  } | null;
};

type ScenarioName =
  | 'race_upcoming_signed_in_no_picks'
  | 'race_upcoming_signed_in_complete'
  | 'race_upcoming_signed_in_top5_only'
  | 'race_upcoming_signed_in_complete_h2h'
  | 'race_locked_signed_in_no_picks'
  | 'race_locked_signed_in_complete_no_results'
  | 'race_locked_signed_in_complete_h2h_no_results'
  | 'race_partial_results_standard'
  | 'race_partial_results_sprint'
  | 'race_finished_scored_standard'
  | 'race_finished_scored_sprint'
  | 'race_finished_scored_h2h_standard';

function defaultNamespaceForScenario(scenario: ScenarioName) {
  return `scenario__${scenario}`;
}

export function AdminScenarioPanel() {
  const scenarios = useQuery(api.testingScenarios.listScenariosAdmin, {});
  const applyScenario = useMutation(api.testingScenarios.applyScenarioAdmin);
  const clearScenario = useMutation(api.testingScenarios.clearScenarioAdmin);

  const initialScenario =
    (scenarios?.[0]?.name as ScenarioName | undefined) ??
    'race_upcoming_signed_in_no_picks';
  const [selectedScenario, setSelectedScenario] =
    useState<ScenarioName>(initialScenario);
  const [namespace, setNamespace] = useState(
    defaultNamespaceForScenario(initialScenario),
  );
  const [lastSummary, setLastSummary] = useState<ScenarioSummary | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  function handleScenarioChange(next: ScenarioName) {
    setSelectedScenario(next);
    setNamespace((current) =>
      current === defaultNamespaceForScenario(selectedScenario)
        ? defaultNamespaceForScenario(next)
        : current,
    );
  }

  async function handleApply(openAfterApply = false) {
    setIsApplying(true);
    setErrorMessage(null);
    try {
      const summary = await applyScenario({
        scenario: selectedScenario,
        namespace: namespace.trim() || undefined,
        resetFirst: true,
      });
      const typedSummary = summary as ScenarioSummary;
      setLastSummary(typedSummary);
      if (openAfterApply && typedSummary.routes?.webRaceDetail) {
        window.location.assign(typedSummary.routes.webRaceDetail);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to apply scenario.',
      );
    } finally {
      setIsApplying(false);
    }
  }

  async function handleClear() {
    if (!namespace.trim()) {
      setErrorMessage('Namespace is required to clear a scenario.');
      return;
    }
    setIsClearing(true);
    setErrorMessage(null);
    try {
      await clearScenario({ namespace: namespace.trim() });
      setLastSummary(null);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to clear scenario.',
      );
    } finally {
      setIsClearing(false);
    }
  }

  const selectedScenarioDefinition =
    scenarios?.find((scenario) => scenario.name === selectedScenario) ?? null;
  const latestState = lastSummary?.state ?? null;
  const latestRace = lastSummary?.race ?? null;
  const latestActor = lastSummary?.actor ?? null;
  const latestData = lastSummary?.data ?? null;

  return (
    <section className="rounded-xl border border-border bg-surface-sunken p-4">
      <div className="mb-4">
        <h3 className="text-lg font-semibold text-text">Testing Scenarios</h3>
        <p className="text-sm text-text-muted">
          Apply a named race-detail scenario, then jump straight into the app to
          verify the flow.
        </p>
      </div>

      {scenarios === undefined ? (
        <InlineLoader />
      ) : (
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium tracking-wide text-text-muted uppercase">
              Scenario
            </span>
            <select
              value={selectedScenario}
              onChange={(event) =>
                handleScenarioChange(event.target.value as ScenarioName)
              }
              className="w-full rounded-lg border border-border bg-surface-sunken px-3 py-2 text-sm text-text"
            >
              {scenarios.map((scenario) => (
                <option key={scenario.name} value={scenario.name}>
                  {scenario.name}
                </option>
              ))}
            </select>
          </label>

          {selectedScenarioDefinition ? (
            <div className="rounded-lg border border-border bg-surface-sunken p-3 text-sm">
              <p className="font-medium text-text">
                {selectedScenarioDefinition.name}
              </p>
              <p className="mt-1 text-text-muted">
                {selectedScenarioDefinition.description}
              </p>
            </div>
          ) : null}

          <label className="block space-y-1">
            <span className="text-xs font-medium tracking-wide text-text-muted uppercase">
              Namespace
            </span>
            <input
              value={namespace}
              onChange={(event) => setNamespace(event.target.value)}
              className="w-full rounded-lg border border-border bg-surface-sunken px-3 py-2 text-sm text-text"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              loading={isApplying}
              onClick={() => void handleApply()}
            >
              Apply Scenario
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={isApplying}
              onClick={() => void handleApply(true)}
            >
              Apply And Open
            </Button>
            <Button
              variant="secondary"
              size="sm"
              loading={isClearing}
              onClick={() => void handleClear()}
            >
              Clear Namespace
            </Button>
            {lastSummary?.routes?.webRaceDetail ? (
              <Button asChild variant="text" size="sm">
                <Link
                  to="/races/$raceSlug"
                  params={{
                    raceSlug:
                      lastSummary.routes.webRaceDetail.split('/races/')[1] ??
                      '',
                  }}
                >
                  Open Race Page
                </Link>
              </Button>
            ) : null}
          </div>

          {errorMessage ? (
            <p className="text-sm text-red-400">{errorMessage}</p>
          ) : null}

          {lastSummary ? (
            <div className="space-y-3 rounded-lg border border-border bg-surface-sunken p-3 text-sm">
              <p className="font-medium text-text">
                {lastSummary.scenario ?? 'Scenario applied'}
              </p>
              {lastSummary.description ? (
                <p className="mt-1 text-text-muted">
                  {lastSummary.description}
                </p>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <ScenarioSummaryCard title="Expected State">
                  {latestState ? (
                    <div className="mt-2 space-y-1 text-text">
                      <p>Weekend: {latestState.weekendType}</p>
                      <p>Phase: {latestState.racePhase}</p>
                      <p>Top 5/H2H: {latestState.predictionShape}</p>
                      <p>Results: {latestState.resultsShape}</p>
                      <p>
                        Race rank visible: {latestState.hasRank ? 'yes' : 'no'}
                      </p>
                    </div>
                  ) : (
                    <p className="mt-2 text-text-muted">No state summary.</p>
                  )}
                </ScenarioSummaryCard>

                <ScenarioSummaryCard title="Seeded Entities">
                  {latestRace ? (
                    <div className="mt-2 space-y-1 text-text">
                      <p>Race: {latestRace.name}</p>
                      <p>Status: {latestRace.status}</p>
                      <p>
                        Sprint weekend: {latestRace.hasSprint ? 'yes' : 'no'}
                      </p>
                      <p>Slug: {latestRace.slug}</p>
                    </div>
                  ) : (
                    <p className="mt-2 text-text-muted">No race seeded.</p>
                  )}
                </ScenarioSummaryCard>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <ScenarioSummaryCard title="Viewer Context">
                  {latestActor ? (
                    <div className="mt-2 space-y-1 text-text">
                      <p>Name: {latestActor.displayName ?? 'Unknown'}</p>
                      <p>Clerk ID: {latestActor.clerkUserId}</p>
                      <p>Email: {latestActor.email ?? 'n/a'}</p>
                    </div>
                  ) : (
                    <p className="mt-2 text-text-muted">No actor summary.</p>
                  )}
                </ScenarioSummaryCard>

                <ScenarioSummaryCard title="Published Sessions">
                  {latestData ? (
                    <div className="mt-2 space-y-1 text-text">
                      <p>Predictions: {latestData.predictionCount}</p>
                      <p>
                        Result sessions:{' '}
                        {latestData.resultSessions.length > 0
                          ? latestData.resultSessions.join(', ')
                          : 'none'}
                      </p>
                      <p>Score rows: {latestData.scoreSessions.length}</p>
                    </div>
                  ) : (
                    <p className="mt-2 text-text-muted">No data summary.</p>
                  )}
                </ScenarioSummaryCard>
              </div>

              <p className="text-xs text-text-muted">
                Namespace: {lastSummary.namespace}
              </p>
              {lastSummary.routes?.webRaceDetail ? (
                <p className="text-xs text-text-muted">
                  Route: {lastSummary.routes.webRaceDetail}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function ScenarioSummaryCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-md border border-border bg-surface-sunken p-3">
      <p className="text-xs font-medium tracking-wide text-text-muted uppercase">
        {title}
      </p>
      {children}
    </div>
  );
}
