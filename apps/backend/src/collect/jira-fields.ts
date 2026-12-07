import { Inject, Injectable } from "@nestjs/common";

import type { AppConfig } from "../config/config";
import { APP_CONFIG } from "../config/config.module";
import { JiraClient } from "../integrations/jira/jira.client";
import type { JiraFieldList } from "../integrations/jira/jira.schemas";

/**
 * The custom fields teamwise reads. Jira gives each a different ID on every
 * instance, so they are found by name; one that is not there is null.
 */
export type JiraCustomFields = {
  points: string | null;
  flagged: string | null;
  /** `many`: the field holds a list of people rather than one. */
  qa: { id: string; name: string; many: boolean } | null;
  /**
   * What JQL orders by to list issues as a board ranks them, e.g.
   * `cf[10005]`. Null on a Jira without such a field.
   */
  rank: string | null;
};

export const NO_CUSTOM_FIELDS: JiraCustomFields = {
  points: null,
  flagged: null,
  qa: null,
  rank: null,
};

/**
 * `jql` with its issues in the order a board ranks them, which is the order
 * Jira's own sprint and Backlog show. Without a Rank field the order is
 * whatever Jira answers in.
 */
export const inBoardOrder = (jql: string, fields: JiraCustomFields) =>
  fields.rank ? `${jql} ORDER BY ${fields.rank} ASC` : jql;

/**
 * Names a QA field goes by, the likeliest first. "Tester Assignee" is what
 * the team's own Jira calls it.
 */
const QA_NAMES = [
  /^tester assignee$/i,
  /^qa$/i,
  /^qa\b/i,
  /\bqa\b/i,
  /^tester$/i,
  /\btester\b/i,
  /\btested by\b/i,
  /\bquality\b/i,
];

type Field = JiraFieldList[number];

/**
 * The field boards rank issues by: Jira Software's own, told by its kind
 * whatever an admin named it, else a custom field named "Rank". JQL takes a
 * custom field as `cf[<number>]`, which no translation of its name changes.
 */
function rankClause(custom: Field[]): string | null {
  const field =
    custom.find((one) => one.schema?.custom?.endsWith(":gh-lexo-rank")) ??
    custom.find((one) => /^rank$/i.test(one.name));
  const number = /^customfield_(\d+)$/.exec(field?.id ?? "")?.[1];
  return number ? `cf[${number}]` : null;
}

const holdsPeople = (field: Field) =>
  // An older Jira may not describe its fields; the name then has to do.
  !field.schema ||
  field.schema.type === "user" ||
  (field.schema.type === "array" && field.schema.items === "user");

/**
 * Picks the custom fields out of Jira's field list. The QA field is the
 * first user field with a name such as "Tester Assignee" or "QA". `qaField`
 * is the name or ID the .env gives for it, taken when no name is recognised.
 */
export function pickCustomFields(
  list: JiraFieldList,
  qaField: string | null
): JiraCustomFields {
  const custom = list.filter((field) => field.custom);
  const byName = (name: RegExp) =>
    custom.find((field) => name.test(field.name));

  const recognised = QA_NAMES.map((name) =>
    custom.find((field) => name.test(field.name) && holdsPeople(field))
  ).find((field) => field !== undefined);
  const wanted = qaField?.trim().toLowerCase();
  const qa =
    recognised ??
    (wanted
      ? custom.find(
          (field) =>
            field.id.toLowerCase() === wanted ||
            field.name.toLowerCase() === wanted
        )
      : undefined);

  return {
    points: (byName(/^story points?$/i) ?? byName(/story point/i))?.id ?? null,
    flagged: byName(/^flagged$/i)?.id ?? null,
    qa: qa
      ? { id: qa.id, name: qa.name, many: qa.schema?.type === "array" }
      : null,
    rank: rankClause(custom),
  };
}

const CACHE_MS = 60 * 60_000;

/** Jira's custom fields, asked for once an hour. */
@Injectable()
export class JiraFields {
  private cached: { at: number; fields: JiraCustomFields } | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly jira: JiraClient
  ) {}

  /** Throws what the read of Jira's field list throws. */
  async find(): Promise<JiraCustomFields> {
    if (this.cached && Date.now() - this.cached.at < CACHE_MS) {
      return this.cached.fields;
    }
    const list = await this.jira.listFields();
    const fields = pickCustomFields(
      list.data,
      this.config.integrations.jiraQaField
    );
    this.cached = { at: Date.now(), fields };
    return fields;
  }
}
