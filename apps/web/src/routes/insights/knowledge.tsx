import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  InfoIcon,
  SettingsIcon,
  UserRoundIcon,
  UserRoundXIcon,
  UsersRoundIcon,
} from "lucide-react";

import type { KnowledgeView } from "@teamwise/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Metric,
  MetricLabel,
  MetricPeriod,
  MetricValue,
  SelectInput,
  Skeleton,
} from "@teamwise/ui";

import { plural } from "@/lib/format";
import { useAiStatus, useHandover, useWriteHandover } from "@/hooks/api/use-ai";
import { knowledgeQueryOptions, useKnowledge } from "@/hooks/api/use-insights";
import { ProjectHeading } from "@/components/dashboard/markers";
import { AiPack } from "@/components/insights/ai-pack";
import { summarise } from "@/components/insights/knowledge-helpers";
import { RepositoryKnowledgeCard } from "@/components/insights/repository-knowledge-card";
import { ReviewSuggestions } from "@/components/insights/review-suggestions";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { CategoryGroups } from "@/components/repositories/category-groups";
import { ExcludedNote } from "@/components/repositories/excluded-note";
import { RepositoryFilterBar } from "@/components/repositories/repository-filter-bar";
import { useRepositoryFilters } from "@/components/repositories/repository-filters";

const NOBODY = "nobody";

function Summary({ view }: { view: KnowledgeView }) {
  const summary = summarise(view);
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Metric>
        <MetricLabel>
          <UserRoundXIcon
            aria-hidden
            className={summary.orphaned > 0 ? "text-destructive" : undefined}
          />
          Nobody here knows
        </MetricLabel>
        <MetricValue
          className={summary.orphaned > 0 ? "text-destructive" : undefined}
        >
          {summary.orphaned}
        </MetricValue>
        <MetricPeriod>
          {summary.orphaned === 0
            ? "Every Area has someone who knows it"
            : `${plural(summary.orphaned, "Area", "Areas")} whose Knowledge went with people who left`}
        </MetricPeriod>
      </Metric>
      <Metric>
        <MetricLabel>
          <UserRoundIcon
            aria-hidden
            className={summary.single > 0 ? "text-warning" : undefined}
          />
          One person knows
        </MetricLabel>
        <MetricValue>{summary.single}</MetricValue>
        <MetricPeriod>
          one holds {view.ownerSharePercent}% or more, nobody else{" "}
          {view.secondSharePercent}%
        </MetricPeriod>
      </Metric>
      <Metric>
        <MetricLabel>
          <UsersRoundIcon aria-hidden className="text-success" />
          Shared
        </MetricLabel>
        <MetricValue>
          {summary.shared}
          <span className="text-muted-foreground text-xl font-medium">
            {" "}
            of {summary.areas}
          </span>
        </MetricValue>
        <MetricPeriod>Areas more than one person here knows</MetricPeriod>
      </Metric>
    </div>
  );
}

/** An inner component, so each Member's plan is read when they are chosen. */
function HandoverPlan({ memberId, name }: { memberId: string; name: string }) {
  const handover = useHandover(memberId);
  const write = useWriteHandover(memberId);
  return (
    <AiPack
      note={handover.data}
      loading={handover.isPending}
      writing={write.isPending}
      error={write.error ?? handover.error}
      about={`A model words a plan from the figures on this page and ${name}'s open work: which Areas to pass on and to whom, and who could take what is in hand. It plans; it does not assess anyone. Written only when you ask.`}
      askLabel="Write a handover plan"
      onWrite={() => {
        write.mutate();
      }}
    />
  );
}

function KnowledgePage() {
  const [without, setWithout] = useState<string | null>(null);
  const knowledge = useKnowledge(without);
  const ai = useAiStatus();
  const view = knowledge.data;
  const repositories = useRepositoryFilters(view?.projects);
  const projects = repositories.narrow(view?.projects ?? []);
  const shown = view ? { ...view, projects } : null;
  const summary = shown ? summarise(shown) : null;

  return (
    <Page
      className="max-w-7xl"
      title="Knowledge"
      description="Who knows each Area of the code: the lines of theirs that still stand and the changes they reviewed, fading once they have been away from it for a year. Facts about the code, never a rating of anyone."
      freshness={view?.freshness}
    >
      {knowledge.isError ? (
        <QueryError
          error={knowledge.error}
          onRetry={() => void knowledge.refetch()}
        />
      ) : null}

      {knowledge.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : !view || !shown ? null : view.projects.length === 0 &&
        view.excluded.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>No Repositories yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with its Repositories. Teamwise clones each one and
              works out who wrote what still stands.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button render={<Link to="/settings/projects" />}>
              Set up a Project
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <Summary view={shown} />

          {view.unsortedAuthors > 0 ? (
            <Alert variant="info">
              <InfoIcon />
              <AlertTitle>
                {plural(view.unsortedAuthors, "Author is", "Authors are")} not
                sorted yet
              </AlertTitle>
              <AlertDescription>
                <p>
                  An Author nobody sorted counts as still here, so an Area can
                  look safer than it is.{" "}
                  <Link
                    to="/settings/authors"
                    className="text-foreground underline underline-offset-4"
                  >
                    Sort the Authors
                  </Link>
                </p>
              </AlertDescription>
            </Alert>
          ) : null}

          <Card className="gap-4">
            <CardHeader>
              <CardTitle>
                <h2>What if someone leaves</h2>
              </CardTitle>
              <CardDescription>
                Choose a Member and the page is worked out again without them.
                It is a question, not a forecast: nothing is kept and nobody is
                marked.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <SelectInput
                  aria-label="The Member to work the page out without"
                  className="w-64 max-w-full"
                  value={without ?? NOBODY}
                  onValueChange={(value) => {
                    setWithout(value === NOBODY ? null : value);
                  }}
                  options={[
                    { value: NOBODY, label: "Nobody: as things are" },
                    ...view.members.map((member) => ({
                      value: member.memberId,
                      label: member.name,
                    })),
                  ]}
                />
                {view.without && summary ? (
                  <p role="status" className="text-sm">
                    {summary.worse === 0
                      ? `Without ${view.without.name}, every Area would stand as it does now.`
                      : `Without ${view.without.name}, ${plural(summary.worse, "Area", "Areas")} would be worse off, marked below.`}
                  </p>
                ) : null}
              </div>
              {view.without && ai.data?.configured ? (
                <div className="border-t pt-4">
                  <HandoverPlan
                    key={view.without.memberId}
                    memberId={view.without.memberId}
                    name={view.without.name}
                  />
                </div>
              ) : null}
            </CardContent>
          </Card>

          <ReviewSuggestions suggestions={view.suggestions} />

          <RepositoryFilterBar repositories={repositories} />

          {projects.map((project) => (
            <section key={project.projectId} className="flex flex-col gap-3">
              <ProjectHeading name={project.projectName} />
              <CategoryGroups repositories={project.repositories}>
                {(repository) => (
                  <RepositoryKnowledgeCard
                    key={repository.repositoryId}
                    repository={repository}
                    whatIf={view.without?.memberId ?? null}
                  />
                )}
              </CategoryGroups>
            </section>
          ))}

          <ExcludedNote excluded={view.excluded} from="Insights" />
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/insights/knowledge")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(knowledgeQueryOptions()),
  component: KnowledgePage,
});
