# Teamwise

A personal dashboard for a team lead: one place to see the work, people and engineering health of every project they lead, drawn from the company's Jira and GitLab.

## Language

**Project**:
A body of work the team lead is assigned to lead. It is a teamwise concept that groups **Jira Sources** and **Repositories**; it is neither a Jira project nor a GitLab project.
_Avoid_: Jira project, GitLab project, workspace

**Team**:
A named group of **Members** inside one **Project**, defined by hand by the team lead. It mirrors how the lead organises people, not Jira or GitLab permissions.
_Avoid_: Squad, group, GitLab group

**Member**:
A person the team lead works with, identified by their Jira username and GitLab username. A **Member** may belong to several **Teams**.
_Avoid_: User, developer, assignee

**Discipline**:
What a **Member** works on: frontend, backend, or both. The lead says it for each **Member**; one nobody has said anything about has none. It decides nothing by itself: it is how teamwise knows which **Parts** of a story to offer to the person the story goes to.
_Avoid_: Role, specialty, stack, Category (that is a **Repository**'s)

**Jira Source**:
A Jira project key or board ID that the team lead attaches to a **Project** by hand, naming where that **Project**'s issues and sprints live.
_Avoid_: Jira ID, Jira project

**Repository**:
A GitLab codebase attached to a **Project**. GitLab itself calls this a "project".
_Avoid_: GitLab project, repo project

**Title**:
The team lead's own name for a **Repository**, shown in place of GitLab's wherever teamwise names it on a screen. No two **Repositories** share one. A **Repository** without a **Title** goes by GitLab's name, and text that leaves teamwise gives GitLab's name beside the **Title**.
_Avoid_: Display name, alias, label, nickname

**Category**:
A sort of **Repository** the lead tells apart, such as Frontend or Backend, from a list the lead keeps in an order of their own. A **Repository** may carry several, or none; where **Repositories** are laid out by **Category**, it stands under the first it carries. A **Category** may say what a **Repository** given it starts **Excluded** from; after that the **Repository**'s exclusions are its own.
_Avoid_: Kind, type, tier, tag

**Excluded** (of a **Repository**):
Said of a **Repository** the lead has taken out of one of the things teamwise reads for it: Merge Requests, Environments, Releases, unit tests, vulnerabilities, or the code behind the **Findings**. Teamwise reads nothing of that for it and shows it nowhere that is shown; what the lead set up by hand for it is kept.
_Avoid_: Hidden, disabled, muted, paused

**Merge Request**:
A proposed change to a **Repository** awaiting review and merge.
_Avoid_: PR, pull request

**Environment**:
A stage a **Repository** runs on, identified by one long-lived branch. Teamwise knows an **Environment** only through that branch and its pipeline result, never through what is running there. Along the **Deployment Paths** one **Environment** is lower (develop) and the next upper (test).
_Avoid_: Stage, env branch

**Deployment Path**:
A directed pair of **Environments** in one **Repository** along which changes are expected to flow by merge, from the lower to the upper, such as develop to test. Each **Repository** defines its own.
_Avoid_: Promotion Path, flow, pipeline, merge route

**Gap**:
The changes present in one **Environment** but absent from the other on a **Deployment Path**, measured in either direction. A merge commit carries no change of its own and is not counted. Nor is a commit whose changes a squashed merge already took to the other **Environment**: the commits a squashed **Deployment** carried, and the one commit it left on its target.
_Avoid_: Diff, drift, distance

**Deployment**:
A merge of a lower **Environment**'s branch up into an upper one, the way the **Deployment Paths** lead, such as develop into test. It is the team's word for that merge and teamwise means no more by it: how the pipeline went afterwards is a pipeline result, and what is running is outside what teamwise can know. Teamwise knows of a **Deployment** only when it was made through a **Merge Request**.
_Avoid_: Promotion, rollout

**Merge down**:
A merge of an upper **Environment**'s branch back into a lower one, against the **Deployment Paths**, such as test into develop: to resolve conflicts, or to bring back a **Fix** made straight on the upper one. Teamwise knows of a **Merge down** only when it was made through a **Merge Request**. A merge between two **Environments** no path leads between is neither.
_Avoid_: Back-merge, down merge, backport, sync

**Release**:
A tag on a **Repository** marking a **Deployment** to production.
_Avoid_: Version, Jira version

**Package**:
One dependency manifest inside a **Repository** (for example a single `package.json` or `pom.xml`). A **Repository** may hold several.
_Avoid_: Module, service, library

**Area**:
A named part of a **Repository**, made of paths, that the team lead thinks of as one thing (payments, checkout). Teamwise proposes **Areas** from the folders and **Packages**; the lead names, merges and splits them.
_Avoid_: Module, component, folder

**Author**:
A person named in a **Repository**'s history as having written a change. The lead sorts each **Author** once: a **Member**, someone who has **Left**, or ignored (a bot, another team). Until sorted, an **Author** is unknown.
_Avoid_: Committer, contributor, developer

**Left**:
Said of an **Author** who no longer works with the lead. What only they knew of an **Area** counts as gone.
_Avoid_: Inactive, former, departed

**Finding**:
Something teamwise worked out from the history of the code or of the team's work, rather than read from Jira or GitLab as it stands, that the lead may act on. Its figures are teamwise's own. A model may give its own order of **Findings** about code and process; nothing about a **Member** is ever ranked or rated, by teamwise or by a model.
_Avoid_: Insight (the name of the area of the app, not of one item), alert, issue

**Tracked**, **Accepted** (of a **Finding**):
What the lead has done about a **Finding**, which is otherwise open. **Tracked**: it became a Jira issue. **Accepted**: the lead chose to live with it, for a stated reason; it returns only if it gets worse. Either way a **Finding** ends when the code or the history no longer shows it, whatever Jira says.
_Avoid_: Dismissed (said of an attention item), resolved, ignored

**Experiment**:
One change in how the team works that it agrees to try for a sprint, tied to one measure teamwise already works out. The next sprint shows the measure before and after; the lead, not teamwise, decides whether it worked.
_Avoid_: Action item, improvement, goal

**Fix**:
A change that names the key of a Jira issue of type Bug. The files it touched are where the bug lived; the earlier change to the same lines is its probable origin, which is said of a change, never of a person.
_Avoid_: Bugfix, patch, hotfix (a **Fix** made straight on an upper **Environment**)

**Knowledge** (of an **Area**):
What a person can be expected to know of an **Area**: the lines they wrote that still stand and how recently they worked there, with reviewing changes there counting for part. It fades after a year without touching the **Area**. An **Area** has a single owner when one **Member** holds most of it and nobody else a meaningful share; it is orphaned when those who held it have **Left**.
_Avoid_: Ownership (nobody is assigned), expertise, bus factor

**Stage**:
One of the fixed steps a story passes through: Not started, Building, In review, In QA, Waiting to ship, Done. The lead maps each board's Jira statuses onto **Stages** once, so time can be compared across boards.
_Avoid_: Status (Jira's own word, different per board), phase, column

**Strain signal**:
A pattern over weeks suggesting a **Member** is carrying too much: work outside the working hours set in Settings, far more in progress than they usually hold, reviews piling on them. It is something for the lead to ask about, not a verdict, and one late night is not one.
_Avoid_: Burnout score, overtime, alert

**Status** (of a **Merge Request**):
The one thing an open **Merge Request** is waiting on, the first of these that holds: **Draft** (its author has not marked it ready), **Conflicts**, **Pipeline failed** (both back with its author), **Approved** (every approval its rules ask for is given; it waits to be merged), **No reviewer** (nobody was asked), **In review** (with the reviewers who have not approved). Teamwise works it out from what GitLab says; GitLab has no such field.
_Avoid_: State, stage, health

**Backlog**:
The open issues of a scrum board that are in no active or upcoming sprint, in the order the board ranks them. It is planned work, so nothing in it counts toward anyone's **Workload** or the lead's attention.
_Avoid_: Icebox, unplanned, open issues

**Sub-task**:
An issue that belongs to one parent issue, usually a story, and carries one person's part of it. It is wherever its parent is: in the same sprint, or the **Backlog**. A sprint's progress counts parents; a person's **Workload** counts the **Sub-tasks** they hold.
_Avoid_: Task (a Jira issue type of its own), child issue

**Workload**:
What a person is carrying now, across every **Project**: the issues assigned to them in the active sprints and open on boards without sprints, **Sub-tasks** included. It is counted in issues, with story points said beside them where issues carry any. It says what a person holds, never what they finished or how fast: that is said only of a **Team** or a **Project**. A person's **Workload** is set beside their own past, not beside another person's.
_Avoid_: Capacity, utilisation, allocation, performance

**Usual** (of a person's **Workload**):
How many issues a person has held in a sprint, finished ones included, averaged over the last closed sprints they were part of. What they hold in the active sprint is set beside it and marked when it is well above. It is the person's own past: nobody's **Usual** is set beside another's, and one sprint above it is not a **Strain signal**. Work on a board without sprints has none.
_Avoid_: Capacity, baseline, norm, average load

**Carried over**:
Said of an issue that was not done when its sprint closed and went on into a later one. A closed sprint's issues are either finished in it or **Carried over**; both are counted for a **Team** or a **Project**, never for a person.
_Avoid_: Spillover, rolled over, unfinished, slipped

**Part**:
The share of a story a **Sub-task** says it is, read from how its summary opens: the team writes "frontend - <story>" and "backend - <story>". A **Part** may be a **Discipline** or anything else the team writes there, and a **Sub-task** whose summary opens with none has none.
_Avoid_: Kind, type, component, layer

**QA**:
The person who tests an issue, named in a Jira field of its own beside the assignee, who is usually the developer. An issue need not have one.
_Avoid_: Tester, reviewer, second assignee

**Placeholder**:
A Jira user an issue is given to before anyone has taken it: the default assignee Jira fills in, or whoever writes the stories. The lead names the **Placeholders** by their Jira usernames. An issue assigned to one counts as unassigned, and a **Placeholder** carries no work, even one who is also a **Member**.
_Avoid_: Default assignee, system user, dummy assignee

**Stale**:
Said of an open **Merge Request** with no activity for longer than the team lead's threshold.
_Avoid_: Old, abandoned

**Stalled**:
Said of an issue that is in progress but whose status has not changed for longer than the team lead's threshold. An issue not yet started is not **Stalled**.
_Avoid_: Stuck, blocked

**Blocked**:
Said of an issue that Jira flags as impeded or holds in a status named as blocked. Unlike **Stalled**, it is something a person declared, not something teamwise inferred.
_Avoid_: Stuck, stalled

**Do first**, **Do next**, **Can wait**:
The three priorities of what needs the team lead's attention. **Do first**: someone is waiting on the lead, or something is broken or **Blocked**. **Do next**: work that is slowing down, or the lead's own that is pressing. **Can wait**: the lead's own, with nobody waiting and no date close. Teamwise decides the priority by fixed rules; a model does not.
_Avoid_: Urgent, critical, P1
