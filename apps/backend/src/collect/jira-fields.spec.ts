import { describe, expect, it } from "vitest";

import type { JiraFieldList } from "../integrations/jira/jira.schemas";
import { inBoardOrder, pickCustomFields } from "./jira-fields";

const user = { type: "user" };
const field = (
  id: string,
  name: string,
  schema?: JiraFieldList[number]["schema"]
): JiraFieldList[number] => ({ id, name, custom: true, schema });

describe("pickCustomFields", () => {
  it("finds a QA field the team calls Tester Assignee", () => {
    const { qa } = pickCustomFields(
      [
        { id: "assignee", name: "Assignee", custom: false, schema: user },
        field("customfield_10106", "Story Points", { type: "number" }),
        field("customfield_11200", "Tester Assignee", user),
      ],
      null
    );

    expect(qa).toEqual({
      id: "customfield_11200",
      name: "Tester Assignee",
      many: false,
    });
  });

  it("passes over a field named like QA that holds no person", () => {
    const { qa } = pickCustomFields(
      [
        field("customfield_10301", "QA notes", { type: "string" }),
        field("customfield_11200", "Tester Assignee", user),
      ],
      null
    );

    expect(qa?.name).toBe("Tester Assignee");
  });

  it("takes Tester Assignee over another field named like QA", () => {
    const { qa } = pickCustomFields(
      [
        field("customfield_10300", "QA Lead", user),
        field("customfield_11200", "Tester Assignee", user),
      ],
      null
    );

    expect(qa?.id).toBe("customfield_11200");
  });

  it("falls back on the field the .env names when no name is recognised", () => {
    const fields = [
      field("customfield_10106", "Story Points", { type: "number" }),
      field("customfield_11300", "Verified by", user),
    ];

    expect(pickCustomFields(fields, null).qa).toBeNull();
    expect(pickCustomFields(fields, "verified by").qa?.id).toBe(
      "customfield_11300"
    );
    expect(pickCustomFields(fields, "CUSTOMFIELD_11300").qa?.name).toBe(
      "Verified by"
    );
  });

  it("keeps the field it recognises whatever the .env names", () => {
    const { qa } = pickCustomFields(
      [
        field("customfield_11200", "Tester Assignee", user),
        field("customfield_11300", "Verified by", user),
      ],
      "Verified by"
    );

    expect(qa?.name).toBe("Tester Assignee");
  });

  it("says when the field holds several people", () => {
    const { qa } = pickCustomFields(
      [
        field("customfield_11200", "Tester Assignee", {
          type: "array",
          items: "user",
        }),
      ],
      null
    );

    expect(qa?.many).toBe(true);
  });

  it("finds what boards rank by from its kind, whatever it is named", () => {
    const { rank } = pickCustomFields(
      [
        field("customfield_10400", "Rank", { type: "string" }),
        field("customfield_10005", "الترتيب", {
          type: "any",
          custom: "com.pyxis.greenhopper.jira:gh-lexo-rank",
        }),
      ],
      null
    );

    expect(rank).toBe("cf[10005]");
  });

  it("takes a field named Rank on a Jira that does not describe its fields", () => {
    const fields = [field("customfield_10005", "Rank")];

    expect(pickCustomFields(fields, null).rank).toBe("cf[10005]");
    expect(inBoardOrder("sprint = 42", pickCustomFields(fields, null))).toBe(
      "sprint = 42 ORDER BY cf[10005] ASC"
    );
  });

  it("asks for no order on a Jira without a Rank field", () => {
    const found = pickCustomFields(
      [field("customfield_10106", "Story Points", { type: "number" })],
      null
    );

    expect(found.rank).toBeNull();
    expect(inBoardOrder("sprint = 42", found)).toBe("sprint = 42");
  });
});
