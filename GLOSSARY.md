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

**Jira Source**:
A Jira project key or board ID that the team lead attaches to a **Project** by hand, naming where that **Project**'s issues and sprints live.
_Avoid_: Jira ID, Jira project

**Repository**:
A GitLab codebase attached to a **Project**. GitLab itself calls this a "project".
_Avoid_: GitLab project, repo project

**Merge Request**:
A proposed change to a **Repository** awaiting review and merge.
_Avoid_: PR, pull request

**Environment**:
A stage a **Repository** is deployed to, identified by one long-lived branch. Teamwise knows an **Environment** only through that branch and its pipeline result, never through the running deployment itself.
_Avoid_: Stage, env branch, deployment

**Promotion Path**:
A directed pair of **Environments** in one **Repository** along which changes are expected to flow by merge, such as develop to test. Each **Repository** defines its own.
_Avoid_: Flow, pipeline, merge route

**Gap**:
The changes present in one **Environment** but absent from the other on a **Promotion Path**, measured in either direction. A merge commit carries no change of its own and is not counted.
_Avoid_: Diff, drift, distance

**Promotion**:
A merge of one **Environment**'s branch into another along a **Promotion Path**. Teamwise knows of a **Promotion** only when it was made through a **Merge Request**.
_Avoid_: Deployment, rollout

**Release**:
A tag on a **Repository** marking a deployment to production.
_Avoid_: Version, Jira version, deployment

**Package**:
One dependency manifest inside a **Repository** (for example a single `package.json` or `pom.xml`). A **Repository** may hold several.
_Avoid_: Module, service, library

**Stale**:
Said of an open **Merge Request** with no activity for longer than the team lead's threshold.
_Avoid_: Old, abandoned

**Stalled**:
Said of an issue that is in progress but whose status has not changed for longer than the team lead's threshold. An issue not yet started is not **Stalled**.
_Avoid_: Stuck, blocked

**Blocked**:
Said of an issue that Jira flags as impeded or holds in a status named as blocked. Unlike **Stalled**, it is something a person declared, not something teamwise inferred.
_Avoid_: Stuck, stalled
