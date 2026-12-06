import { describe, expect, it } from "vitest";

import { areaFinder, NO_AREA, proposeAreas } from "./areas";
import { suggestStanding } from "./authors";

describe("proposeAreas", () => {
  it("looks inside folders that only hold other things", () => {
    const areas = proposeAreas([
      "",
      "src",
      "src/billing",
      "src/billing/pdf",
      "src/payments",
      "src/pages/checkout",
      "test/integration",
      "docs",
    ]);

    expect(areas).toEqual([
      { name: "billing", paths: ["src/billing"] },
      { name: "checkout", paths: ["src/pages/checkout"] },
      { name: "docs", paths: ["docs"] },
      { name: "payments", paths: ["src/payments"] },
      { name: "test", paths: ["test"] },
    ]);
  });

  it("keeps the path of two folders that share a name", () => {
    const areas = proposeAreas(["packages/api/auth", "packages/web/auth"]);

    // "packages" is looked into, "api" and "web" are the Areas.
    expect(areas.map((area) => area.name)).toEqual(["api", "web"]);
    expect(
      proposeAreas(["apps/auth", "libs/auth"]).map((area) => area.name)
    ).toEqual(["apps/auth", "libs/auth"]);
  });
});

describe("areaFinder", () => {
  const areaOf = areaFinder([
    { name: "Billing", paths: ["src/billing", "test/billing"] },
    { name: "Invoices", paths: ["src/billing/invoices"] },
  ]);

  it("gives a file to the Area with the closest path above it", () => {
    expect(areaOf("src/billing/vat.ts")).toBe("Billing");
    expect(areaOf("test/billing/vat.spec.ts")).toBe("Billing");
    expect(areaOf("src/billing/invoices/pdf.ts")).toBe("Invoices");
  });

  it("does not match a folder that merely starts the same", () => {
    expect(areaOf("src/billing-export/run.ts")).toBe(NO_AREA);
    expect(areaOf("package.json")).toBe(NO_AREA);
  });
});

describe("suggestStanding", () => {
  const members = [
    {
      id: "m1",
      displayName: "Nora Haddad",
      jiraUsername: "nhaddad",
      gitlabUsername: "nora.dev",
    },
  ];

  it("recognises a Member by the username in their address, then by name", () => {
    expect(
      suggestStanding({ email: "nora.dev@corp.example", name: "N" }, members)
    ).toMatchObject({ standing: "member", memberId: "m1" });
    expect(
      suggestStanding({ email: "nhaddad@corp.example", name: "N" }, members)
    ).toMatchObject({ standing: "member", memberId: "m1" });
    expect(
      suggestStanding(
        { email: "home@else.example", name: "nora haddad" },
        members
      )
    ).toMatchObject({ standing: "member", memberId: "m1" });
  });

  it("offers to ignore a bot, and says nothing of a stranger", () => {
    expect(
      suggestStanding(
        { email: "ci-bot@corp.example", name: "atlas-ci-bot" },
        members
      )
    ).toMatchObject({ standing: "ignored" });
    // "Abbott" is a person.
    expect(
      suggestStanding(
        { email: "t.abbott@corp.example", name: "Tim Abbott" },
        members
      )
    ).toBeNull();
  });
});
