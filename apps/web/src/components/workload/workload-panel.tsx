import { useState, type ReactNode } from "react";

import {
  DISCIPLINE_LABELS,
  type Member,
  type SprintIssue,
  type WorkloadIssue,
  type WorkloadPerson,
  type WorkloadView,
} from "@teamwise/contracts";
import {
  Avatar,
  Badge,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@teamwise/ui";

import { avatarSources } from "@/lib/avatars";
import { plural } from "@/lib/format";
import {
  formatPoints,
  isOpen,
  NO_WORK,
  tallyOpen,
} from "@/components/sprints/sprint-helpers";

import { Breakdown } from "./breakdown";
import { HeldChart } from "./held-chart";
import {
  AGE_UNKNOWN,
  ageOf,
  AGES,
  byAttention,
  cut,
  DUE,
  dueOf,
  kindOf,
  openCount,
  PRIORITIES,
  sayCount,
  whereOf,
} from "./workload-helpers";
import { WorkloadIssues } from "./workload-issues";

/** Whose work the panel shows: one person's, or the work nobody holds. */
export type PanelSubject = { kind: "person"; id: string } | { kind: "nobody" };

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="space-y-0.5">
        <h3 className="text-heading text-sm font-semibold">{title}</h3>
        {note ? (
          <p className="text-muted-foreground text-xs text-pretty">{note}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** A label over one figure, with what qualifies it underneath. */
function Figure({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-0.5">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-heading text-xl font-semibold tabular-nums">
        {value}
      </dd>
      {note ? (
        <dd className="text-muted-foreground text-xs text-pretty">{note}</dd>
      ) : null}
    </div>
  );
}

/** The cuts of a load the lead asked for, of open issues only. */
function Breakdowns({ issues }: { issues: Array<WorkloadIssue> }) {
  const open = issues.filter(isOpen);
  if (open.length === 0) return null;
  return (
    <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      <Breakdown title="Project and sprint" cuts={cut(open, whereOf)} />
      <Breakdown title="Part and issue type" cuts={cut(open, kindOf)} />
      <Breakdown title="Status" cuts={cut(open, (issue) => issue.status)} />
      <Breakdown
        title="Time in that status"
        cuts={cut(open, (issue) => ageOf(issue), {
          order: [...AGES, AGE_UNKNOWN],
        })}
        tones={{ [AGES[3]]: "warning" }}
      />
      <Breakdown
        title="Priority"
        cuts={cut(open, (issue) => issue.priority, {
          order: PRIORITIES,
          none: "No priority",
        })}
      />
      <Breakdown
        title="Due"
        cuts={cut(open, (issue) => dueOf(issue), { order: DUE })}
        tones={{ [DUE[0]]: "warning" }}
      />
    </div>
  );
}

function PersonContent({
  person,
  member,
  view,
  everything,
  hintOf,
}: {
  person: WorkloadPerson;
  member: Member | null;
  view: WorkloadView;
  everything: Array<SprintIssue>;
  hintOf: (memberId: string) => string | null;
}) {
  const open = openCount(person);
  const points = tallyOpen(person.pointTally ?? NO_WORK);
  const carried = person.issues.filter(
    (issue) => isOpen(issue) && issue.carriedOver > 0
  ).length;
  const teams = member?.teams ?? [];
  // Two Projects may each have a "Backend" Team; the Project tells them apart.
  const severalProjects = new Set(teams.map((team) => team.projectId)).size > 1;
  const works = (member?.disciplines ?? []).map((discipline) =>
    DISCIPLINE_LABELS[discipline].toLowerCase()
  );
  const about = [
    teams.length > 0
      ? teams
          .map((team) =>
            severalProjects ? `${team.projectName}: ${team.name}` : team.name
          )
          .join(", ")
      : "In no Team",
    ...(works.length > 0 ? [`works on ${works.join(" and ")}`] : []),
  ];
  // What they hold where there is no Usual to set it beside.
  const outside =
    person.held === null ? 0 : Math.max(0, person.issues.length - person.held);

  return (
    <>
      <SheetHeader className="flex-row items-center gap-3 pe-14">
        <Avatar
          name={person.displayName}
          src={avatarSources({
            gitlab: person.gitlabUsername,
            jira: person.jiraUsername,
          })}
        />
        <div className="min-w-0 space-y-0.5">
          <SheetTitle className="text-pretty">{person.displayName}</SheetTitle>
          <SheetDescription>
            {person.memberId === null
              ? "Not recorded as a Member"
              : about.join(" · ")}
          </SheetDescription>
        </div>
      </SheetHeader>
      <SheetBody className="space-y-8 py-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
          <Figure
            label="Open issues"
            value={open}
            note={
              person.pointTally
                ? `${plural(Number(formatPoints(points)), "open point")}`
                : null
            }
          />
          <Figure
            label="Against their Usual"
            value={
              person.usual === null || person.held === null ? (
                <span className="text-muted-foreground">·</span>
              ) : (
                <span className="inline-flex flex-wrap items-center gap-2">
                  {person.held}
                  {person.aboveUsual ? (
                    <Badge variant="warning">Above</Badge>
                  ) : null}
                </span>
              )
            }
            note={
              person.usual === null
                ? "No Usual yet"
                : `held this sprint, where ${sayCount(person.usual)} is usual`
            }
          />
          <Figure
            label="Planned next"
            value={person.plannedNext.length}
            note="in the next sprint, not in the load"
          />
          <Figure
            label={view.qaField ? `To test (${view.qaField})` : "To test"}
            value={person.toTest.length}
            note="beside the load, not in it"
          />
        </dl>

        <Section
          title="Sprint by sprint"
          note={`How many issues they held in each closed sprint, finished or not, and what they hold in the sprint under way. The Usual is the average of the last ${view.usualSprints} sprints, counted from the first one they held anything in. A past sprint counts an issue for whoever held it when teamwise read that sprint.`}
        >
          {person.past.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No closed sprint that teamwise has read has them in it. Work on a
              board without sprints has no Usual.
            </p>
          ) : (
            <div className="space-y-6">
              {person.past.map((past) => (
                <div key={past.boardId} className="space-y-2">
                  <h4 className="text-sm font-medium">
                    {past.projectName}
                    {past.boardName === past.projectName ? null : (
                      <span className="text-muted-foreground font-normal">
                        {" · "}
                        {past.boardName}
                      </span>
                    )}
                  </h4>
                  <HeldChart past={past} />
                </div>
              ))}
              {outside > 0 ? (
                <p className="text-muted-foreground text-xs">
                  {plural(outside, "issue")} they hold{" "}
                  {outside === 1 ? "is" : "are"} on a board without sprints, or
                  one without a Usual yet, and {outside === 1 ? "is" : "are"}{" "}
                  not set beside it.
                </p>
              ) : null}
            </div>
          )}
        </Section>

        <Section
          title="What they hold"
          note={
            open === 0
              ? null
              : `${plural(open, "open issue")}, Sub-tasks included, taken apart six ways.${carried > 0 ? ` ${plural(carried, "was", "were")} Carried over from an earlier sprint.` : ""}`
          }
        >
          <Breakdowns issues={person.issues} />
          <WorkloadIssues
            issues={byAttention(person.issues)}
            everything={everything}
            label={`Issues ${person.displayName} holds`}
            qaField={view.qaField}
            hintOf={hintOf}
            empty="Nothing in the active sprints or on a board without sprints is assigned to them."
          />
        </Section>

        {person.plannedNext.length > 0 ? (
          <Section
            title="Planned next"
            note="Already theirs in the sprint after the active one. Planned work is not current, so it is not in the figures above."
          >
            <WorkloadIssues
              issues={person.plannedNext}
              everything={everything}
              label={`Issues planned next for ${person.displayName}`}
              qaField={view.qaField}
              hintOf={hintOf}
              empty=""
            />
          </Section>
        ) : null}

        {person.toTest.length > 0 ? (
          <Section
            title="To test"
            note={`Open issues that name them${view.qaField ? ` as ${view.qaField}` : " as the QA"}. Someone else holds each of these.`}
          >
            <WorkloadIssues
              issues={byAttention(person.toTest)}
              everything={everything}
              label={`Issues ${person.displayName} tests`}
              qaField={view.qaField}
              hintOf={hintOf}
              empty=""
            />
          </Section>
        ) : null}
      </SheetBody>
    </>
  );
}

function NobodyContent({
  view,
  everything,
  hintOf,
}: {
  view: WorkloadView;
  everything: Array<SprintIssue>;
  hintOf: (memberId: string) => string | null;
}) {
  return (
    <>
      <SheetHeader className="pe-14">
        <SheetTitle>Nobody assigned</SheetTitle>
        <SheetDescription>
          Open issues in the active sprints, and on boards without sprints, that
          nobody holds: no assignee, or a Placeholder for one.
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="space-y-6 py-4">
        <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
          <Breakdown
            title="Project and sprint"
            cuts={cut(view.unassigned, whereOf)}
          />
          <Breakdown
            title="Part and issue type"
            cuts={cut(view.unassigned, kindOf)}
          />
        </div>
        <WorkloadIssues
          issues={byAttention(view.unassigned)}
          everything={everything}
          label="Issues nobody holds"
          qaField={view.qaField}
          hintOf={hintOf}
          empty="Every open issue has someone."
        />
      </SheetBody>
    </>
  );
}

/**
 * One person's Workload beside the list it came from: what they hold taken
 * apart, their past sprint by sprint, what is planned next and what they
 * test. Issues ticked here are assigned through the same dialog the Sprints
 * screen has.
 */
export function WorkloadPanel({
  subject,
  view,
  members,
  onClose,
}: {
  /** Null: closed. */
  subject: PanelSubject | null;
  view: WorkloadView;
  members: Array<Member>;
  onClose: () => void;
}) {
  // What it last showed stays while it slides shut.
  const [last, setLast] = useState(subject);
  if (subject && subject !== last) setLast(subject);
  const shown = subject ?? last;

  // The Sub-tasks of a ticked story are looked for among everything current.
  const everything: Array<SprintIssue> = [
    ...view.people.flatMap((person) => person.issues),
    ...view.unassigned,
  ];
  // Beside each name in the Assign dialog: what that person holds already.
  const byMember = new Map(
    view.people.flatMap((person) =>
      person.memberId ? [[person.memberId, person] as const] : []
    )
  );
  const hintOf = (memberId: string) => {
    const person = byMember.get(memberId);
    if (!person) return null;
    const holds = `holds ${openCount(person)}`;
    return person.usual === null
      ? holds
      : `${holds}, usually ${sayCount(person.usual)} a sprint`;
  };

  const person =
    shown?.kind === "person"
      ? (view.people.find((one) => one.id === shown.id) ?? null)
      : null;

  return (
    <Sheet
      open={subject !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-2xl">
        {shown?.kind === "nobody" ? (
          <NobodyContent view={view} everything={everything} hintOf={hintOf} />
        ) : person ? (
          <PersonContent
            key={person.id}
            person={person}
            member={
              members.find((member) => member.id === person.memberId) ?? null
            }
            view={view}
            everything={everything}
            hintOf={hintOf}
          />
        ) : (
          // Someone a refresh took off the page while their panel was open.
          <SheetHeader className="pe-14">
            <SheetTitle>No longer listed</SheetTitle>
            <SheetDescription>
              This person holds no work now and is in no Team.
            </SheetDescription>
          </SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  );
}
