import type { ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleDashedIcon, FlaskConicalIcon } from "lucide-react";

import type {
  CheckStatus,
  ConnectionCheckReport,
  SystemIdentity,
} from "@teamwise/contracts";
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
  CodeSnippet,
  Skeleton,
  Stepper,
  StepperContent,
  StepperDescription,
  StepperStep,
  StepperTitle,
  type StepState,
} from "@teamwise/ui";

import { hostOf, plural, timeAgo } from "@/lib/format";
import {
  appInfoQueryOptions,
  useAppInfo,
  useIdentity,
} from "@/hooks/api/use-app-info";
import { useLatestConnectionCheck } from "@/hooks/api/use-connection-check";
import { useMembers } from "@/hooks/api/use-members";
import { useProjects } from "@/hooks/api/use-projects";
import { StatusIcon } from "@/components/connection-check/status";
import { Page } from "@/components/layout/page";

/** The worst result among one system's checks in the latest report. */
function systemStatus(
  report: ConnectionCheckReport | null | undefined,
  system: "jira" | "gitlab" | "llm"
): CheckStatus | null {
  const results = report?.results.filter((r) => r.system === system) ?? [];
  if (results.length === 0) return null;
  for (const status of ["fail", "warn", "pass"] as const) {
    if (results.some((r) => r.status === status)) return status;
  }
  return "skipped";
}

function SystemRow({
  name,
  host,
  configured,
  identity,
  status,
  offNote,
}: {
  name: string;
  host: string | null;
  configured: boolean;
  identity?: SystemIdentity;
  status: CheckStatus | null;
  /** Shown when the system is not configured. */
  offNote: string;
}) {
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      {status ? (
        <StatusIcon status={status} className="mt-0.5" />
      ) : (
        <CircleDashedIcon
          aria-label="Not checked yet"
          className="text-muted-foreground mt-0.5 size-4 shrink-0"
        />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-medium">{name}</span>
          {host ? (
            <span className="text-muted-foreground font-mono text-xs">
              {host}
            </span>
          ) : null}
        </div>
        <p className="text-muted-foreground text-sm">
          {!configured
            ? offNote
            : identity?.status === "ok"
              ? `Signed in as ${identity.displayName} (${identity.username}).`
              : identity?.status === "unavailable"
                ? identity.reason
                : status === null
                  ? "Not checked yet."
                  : "Configured."}
        </p>
      </div>
    </li>
  );
}

function Step({
  state,
  number,
  title,
  children,
  action,
}: {
  state: StepState;
  number: number;
  title: string;
  children: ReactNode;
  action: ReactNode;
}) {
  return (
    <StepperStep state={state} number={number}>
      <StepperContent>
        <StepperTitle>{title}</StepperTitle>
        <StepperDescription>{children}</StepperDescription>
      </StepperContent>
      <div className="shrink-0">{action}</div>
    </StepperStep>
  );
}

function SetupPage() {
  const appInfo = useAppInfo();
  const identity = useIdentity();
  const report = useLatestConnectionCheck();
  const projects = useProjects();
  const members = useMembers();

  const info = appInfo.data;
  // In simulated mode the base URLs point at this app's own simulator.
  const hostLabel = (url: string | null) =>
    info?.mode === "simulated" && url ? "built-in simulator" : hostOf(url);
  const projectRows = projects.data ?? [];
  const repositoryCount = projectRows.reduce(
    (sum, p) => sum + p.counts.repositories,
    0
  );
  const sourceCount = projectRows.reduce(
    (sum, p) => sum + p.counts.jiraSources,
    0
  );
  const memberCount = members.data?.length ?? 0;
  const latest = report.data;
  const attention = latest ? latest.totals.warn + latest.totals.fail : 0;

  // The first step still to do is the current one; those after it wait.
  const done = [
    projectRows.length > 0 && repositoryCount + sourceCount > 0,
    memberCount > 0,
    Boolean(latest) && latest?.totals.fail === 0,
  ];
  const firstOpen = done.indexOf(false);
  const stateOf = (index: number): StepState =>
    done[index] ? "completed" : index === firstOpen ? "current" : "upcoming";

  return (
    <Page
      title="Setup"
      description="What teamwise is connected to, and what it still needs to know before it can show your work."
    >
      {info?.mode === "simulated" ? (
        <Alert variant="info">
          <FlaskConicalIcon />
          <AlertTitle>You are looking at simulated data</AlertTitle>
          <AlertDescription>
            <p>
              Jira, GitLab and the LLM gateway are answered by a built-in
              simulator, so teamwise can be tried without reaching the company
              network. For example Projects that match the simulator, run:
            </p>
            <CodeSnippet className="mb-4">pnpm demo:seed</CodeSnippet>
            <p>
              On the machine that can reach the real systems, set
              INTEGRATION_MODE=live and the base URLs and tokens in .env, then
              restart the backend.
            </p>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Connected systems</CardTitle>
            <CardDescription>
              Where teamwise reads from, and whose tokens it uses.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {info ? (
              <ul className="divide-y">
                <SystemRow
                  name="Jira"
                  host={hostLabel(info.jira.baseUrl)}
                  configured={info.jira.configured}
                  identity={identity.data?.jira}
                  status={systemStatus(latest, "jira")}
                  offNote="Not configured: JIRA_BASE_URL or JIRA_TOKEN is blank in .env."
                />
                <SystemRow
                  name="GitLab"
                  host={hostLabel(info.gitlab.baseUrl)}
                  configured={info.gitlab.configured}
                  identity={identity.data?.gitlab}
                  status={systemStatus(latest, "gitlab")}
                  offNote="Not configured: GITLAB_BASE_URL or GITLAB_TOKEN is blank in .env."
                />
                <SystemRow
                  name="LLM gateway"
                  host={hostLabel(info.llm.baseUrl)}
                  configured={info.llm.configured}
                  status={systemStatus(latest, "llm")}
                  offNote="AI is off: LLM_BASE_URL or LLM_API_KEY is blank in .env."
                />
              </ul>
            ) : (
              <Skeleton className="h-36 w-full" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Setup</CardTitle>
            <CardDescription>
              What teamwise needs to know before it can show your work.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Stepper>
              <Step
                state={stateOf(0)}
                number={1}
                title="Projects, Jira Sources and Repositories"
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link to="/settings/projects" />}
                  >
                    Projects
                  </Button>
                }
              >
                {projectRows.length === 0
                  ? "Add each Project you lead, with its Jira project or board and its GitLab repositories."
                  : `${plural(projectRows.length, "Project")} with ${plural(repositoryCount, "Repository", "Repositories")} and ${plural(sourceCount, "Jira Source")}.`}
              </Step>
              <Step
                state={stateOf(1)}
                number={2}
                title="Members and Teams"
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link to="/settings/members" />}
                  >
                    Members
                  </Button>
                }
              >
                {memberCount === 0
                  ? "Add the people you work with, then group them into Teams on each Project."
                  : `${plural(memberCount, "Member")}.`}
              </Step>
              <Step
                state={stateOf(2)}
                number={3}
                title="Connection check"
                action={
                  <Button
                    variant="outline"
                    size="sm"
                    render={<Link to="/connection-check" />}
                  >
                    {latest ? "Open" : "Run it"}
                  </Button>
                }
              >
                {latest
                  ? `Ran ${timeAgo(latest.startedAt)}: ${latest.totals.pass} passed, ${attention > 0 ? `${attention} need attention` : "nothing needs attention"}.`
                  : "Confirms that every data source teamwise depends on can actually be read."}
              </Step>
            </Stepper>
          </CardContent>
        </Card>
      </div>
    </Page>
  );
}

export const Route = createFileRoute("/setup")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(appInfoQueryOptions()),
  component: SetupPage,
});
