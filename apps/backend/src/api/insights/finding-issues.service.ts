import { BadRequestException, Injectable } from "@nestjs/common";

import type {
  Finding,
  FindingIssueInput,
  FindingIssueOptions,
  FindingIssueResult,
} from "@teamwise/contracts";

import { JiraLinks } from "../../collect/jira-links";
import { JiraClient } from "../../integrations/jira/jira.client";
import { ActionsService } from "../actions/actions.service";
import { InsightsService } from "./insights.service";

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/**
 * What teamwise knows of a Finding, as sentences. It is the first draft of
 * the issue's description and what a model is given to word a better one.
 */
export function findingFacts(finding: Finding, windowDays: number): string[] {
  const facts = [
    `${finding.path} (${finding.area}) has ${plural(finding.lines, "line")} and changed ${plural(finding.changes, "time")} in the last ${windowDays} days, ${plural(finding.churn, "line")} added or removed in all.`,
  ];
  if (finding.fixes > 0) {
    facts.push(
      `${plural(finding.fixes, "of those changes was a Fix", "of those changes were Fixes")}, for ${finding.fixKeys.join(", ")}.`
    );
  }
  if (finding.people.total > 0) {
    facts.push(
      `${plural(finding.people.total, "person", "people")} changed it in that time${finding.people.left > 0 ? `, of whom ${finding.people.left} ${finding.people.left === 1 ? "has" : "have"} left` : ""}.`
    );
  }
  if (finding.markers > 0) {
    facts.push(
      `It holds ${plural(finding.markers, "TODO or FIXME note")}${finding.samples.length > 0 ? `, among them: ${finding.samples.map((sample) => `line ${sample.line} "${sample.text}"`).join("; ")}` : ""}.`
    );
  }
  if (finding.url) facts.push(finding.url);
  return facts;
}

/**
 * Turns a Finding into a Jira issue on the lead's click. The dialog reads
 * Jira as it is now (ADR 0002); the write itself and its record are the
 * actions service's, like every other write.
 */
@Injectable()
export class FindingIssuesService {
  constructor(
    private readonly insights: InsightsService,
    private readonly actions: ActionsService,
    private readonly jira: JiraClient,
    private readonly links: JiraLinks
  ) {}

  async facts(key: string): Promise<{ finding: Finding; facts: string[] }> {
    const [finding, view] = await Promise.all([
      this.insights.finding(key),
      this.insights.debt(),
    ]);
    return { finding, facts: findingFacts(finding, view.windowDays) };
  }

  async options(key: string): Promise<FindingIssueOptions> {
    const { finding, facts } = await this.facts(key);
    const keys = await this.insights.jiraProjectsFor(finding.repositoryId);
    if (keys.length === 0) {
      throw new BadRequestException(
        "No Jira project is set up to put the issue in. Add a Jira Source of the project kind under Settings > Projects."
      );
    }
    const projects = await Promise.all(
      keys.map(async (projectKey) => {
        const [project, mayCreate] = await Promise.all([
          this.jira.getProject(projectKey),
          this.jira.mayCreateIssues(projectKey),
        ]);
        return {
          key: project.data.key,
          name: project.data.name,
          issueTypes: (project.data.issueTypes ?? [])
            .filter((type) => !type.subtask)
            .map((type) => type.name),
          mayCreate: mayCreate.data,
        };
      })
    );
    return {
      key,
      path: finding.path,
      projects,
      draft: {
        summary: `Pay down the debt in ${finding.path}`,
        description: [
          ...facts,
          "",
          "Found by teamwise from the history of the code.",
        ].join("\n"),
      },
    };
  }

  async create(input: FindingIssueInput): Promise<FindingIssueResult> {
    const finding = await this.insights.finding(input.key);
    if (finding.state === "tracked") {
      throw new BadRequestException(
        `That Finding is already tracked by ${finding.issueKey}.`
      );
    }
    const { entry, issueKey } = await this.actions.createIssue({
      projectKey: input.projectKey,
      issueType: input.issueType,
      summary: input.summary,
      description: input.description,
      purpose: `for the debt in ${finding.path}`,
    });
    await this.insights.track(input.key, issueKey);
    return { entry, issueKey, issueUrl: this.links.issue(issueKey) };
  }
}
