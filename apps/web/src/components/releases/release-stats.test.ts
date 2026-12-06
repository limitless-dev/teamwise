import { describe, expect, it } from "vitest";

import type { RepositoryReleases } from "@teamwise/contracts";

import {
  dateOfDay,
  dayOf,
  kindOf,
  releaseStatistics,
  waitingForRelease,
} from "./release-stats";

// A Thursday, at noon here.
const NOW = new Date(2026, 11, 3, 12).getTime();
const daysAgo = (days: number) =>
  new Date(2026, 11, 3 - days, 10).toISOString();

let ids = 0;
function repository(
  name: string,
  releases: Array<[tag: string, daysAgo: number | null, commits?: number]>,
  more: Partial<RepositoryReleases> = {}
): RepositoryReleases {
  ids += 1;
  return {
    repositoryId: `00000000-0000-4000-8000-${String(ids).padStart(12, "0")}`,
    name,
    titled: false,
    gitlabPath: `group/${name}`,
    productionBranch: "master",
    releases: releases.map(([tag, days, commits]) => ({
      tag,
      at: days === null ? null : daysAgo(days),
      sha: null,
      url: null,
      commitCount: commits ?? null,
      issueKeys: [],
    })),
    olderNotRead: false,
    unreleased: null,
    problem: null,
    ...more,
  };
}

describe("kindOf", () => {
  it("reads the step from a tag that is a version number", () => {
    expect(kindOf("v3.0.0")).toBe("major");
    expect(kindOf("v2.4.0")).toBe("minor");
    expect(kindOf("2.4")).toBe("minor");
    expect(kindOf("v2.4.1")).toBe("patch");
    expect(kindOf("release-1.0.7")).toBe("patch");
  });

  it("calls anything else other", () => {
    expect(kindOf("v2.4.0-rc1")).toBe("other");
    expect(kindOf("2026.11.03")).toBe("other");
    expect(kindOf("production")).toBe("other");
  });
});

describe("releaseStatistics", () => {
  const backend = repository("backend", [
    ["v2.1.1", 2, 3],
    ["v2.1.0", 9, 14],
    ["v2.0.0", 30],
    ["v1.9.0", 100],
    ["undated", null],
  ]);
  const portal = repository("portal", [
    ["v2.1.0", 9],
    ["v2.0.0", 44],
  ]);

  it("counts the Releases of the period and of the time before it", () => {
    const month = releaseStatistics([backend, portal], "30d", NOW);
    // Thirty days back from today does not reach the Release made 30 days ago.
    expect(month.count).toBe(3);
    expect(month.previous).toBe(2);
    expect(month.span.end - month.span.start).toBe(30);

    const quarter = releaseStatistics([backend, portal], "90d", NOW);
    expect(quarter.count).toBe(5);
    // The first Release read was made 100 days ago, part-way through the 90
    // days before: that time is not known in full, so nothing is compared.
    expect(quarter.previous).toBeNull();
    expect(quarter.undated).toBe(1);
  });

  it("gives a rate a week over a month, and a month over longer", () => {
    expect(releaseStatistics([backend], "30d", NOW).rate).toEqual({
      value: (2 / 30) * 7,
      per: "week",
    });
    expect(releaseStatistics([backend], "90d", NOW).rate).toEqual({
      value: 1,
      per: "month",
    });
    expect(releaseStatistics([], "90d", NOW).rate).toBeNull();
  });

  it("takes the usual gap between days with a Release, not between Releases", () => {
    const quarter = releaseStatistics([backend, portal], "90d", NOW);
    // Days with a Release: 100, 44, 30, 9 and 2 days ago. The two Releases
    // made 9 days ago are one day, and the gap into the period counts.
    expect(quarter.usualGap).toBe((14 + 21) / 2);
    expect(quarter.quiet).toMatchObject({
      days: 56,
      to: quarter.span.end - 45,
    });
    expect(quarter.sinceLast).toBe(2);
    expect(quarter.last?.release.tag).toBe("v2.1.1");
  });

  it("counts the time since the last Release as a quiet stretch still running", () => {
    const quiet = repository("quiet", [
      ["v1.1.0", 50],
      ["v1.0.0", 60],
    ]);
    const month = releaseStatistics([quiet], "30d", NOW);
    expect(month.count).toBe(0);
    expect(month.usualGap).toBeNull();
    expect(month.quiet).toMatchObject({ days: 50, to: null });
    expect(month.busiest).toBeNull();
    expect(month.run).toBe(0);
  });

  it("draws days for a month, weeks counted back from today for longer", () => {
    const month = releaseStatistics([backend, portal], "30d", NOW);
    expect(month.unit).toBe("day");
    expect(month.buckets).toHaveLength(30);
    expect(month.buckets.at(-10)!.releases).toHaveLength(2);

    const quarter = releaseStatistics([backend, portal], "90d", NOW);
    expect(quarter.unit).toBe("week");
    expect(quarter.buckets).toHaveLength(13);
    // Ninety days are twelve weeks and six days: the oldest column is short.
    expect(quarter.buckets[0]!.end - quarter.buckets[0]!.start).toBe(6);
    expect(
      quarter.buckets.at(-1)!.releases.map((one) => one.release.tag)
    ).toEqual(["v2.1.1"]);
    expect(quarter.busiest?.releases).toHaveLength(2);
    expect(quarter.run).toBe(2);
  });

  it("draws calendar months once the Releases read go back over a year", () => {
    const old = repository("old", [
      ["v2.0.0", 3],
      ["v1.0.0", 400],
    ]);
    const all = releaseStatistics([old], "all", NOW);
    expect(all.unit).toBe("month");
    expect(dateOfDay(all.span.start).getDate()).toBe(1);
    expect(all.buckets).toHaveLength(15);
    expect(all.buckets.at(-1)!.end - all.buckets.at(-1)!.start).toBe(3);
    expect(all.count).toBe(2);
    expect(all.previous).toBeNull();
  });

  it("says when and what kind", () => {
    const quarter = releaseStatistics([backend, portal], "90d", NOW);
    // 2 days ago was a Tuesday; 9, 30 and 44 days ago were Tuesdays too.
    expect(quarter.weekdays).toEqual([0, 0, 5, 0, 0, 0, 0]);
    expect(quarter.kinds).toEqual({ major: 2, minor: 2, patch: 1, other: 0 });
    expect(quarter.largest?.release.tag).toBe("v2.1.0");
    expect(quarter.largest?.repository).toBe("backend");
  });

  it("keeps each Repository's own figures", () => {
    const quarter = releaseStatistics([backend, portal], "90d", NOW);
    const [first, second] = quarter.repositories;
    expect(first!.made.map((one) => one.release.tag)).toEqual([
      "v2.0.0",
      "v2.1.0",
      "v2.1.1",
    ]);
    expect(first!.usualGap).toBe(21);
    expect(second!.made).toHaveLength(2);
    expect(second!.last?.release.tag).toBe("v2.1.0");
  });

  it("does not compare with a time that was not read in full", () => {
    const cut = repository(
      "cut",
      [
        ["v3.0.0", 5],
        ["v2.0.0", 50],
      ],
      { olderNotRead: true }
    );
    const month = releaseStatistics([cut], "30d", NOW);
    // The 30 days before reach back 60 days; the reading stops at 50.
    expect(month.previous).toBeNull();
    expect(month.shortBefore).toBeNull();

    const quarter = releaseStatistics([cut], "90d", NOW);
    expect(quarter.shortBefore?.repositories).toEqual(["cut"]);
    expect(Math.floor(quarter.shortBefore!.before)).toBe(
      Math.floor(dayOf(NOW)) - 50
    );
  });
});

describe("waitingForRelease", () => {
  it("adds up what is on production branches and in no Release", () => {
    const waiting = waitingForRelease([
      repository("a", [], {
        unreleased: { count: 4, issueKeys: [], oldestAt: daysAgo(9) },
      }),
      repository("b", [], {
        unreleased: { count: 2, issueKeys: [], oldestAt: daysAgo(3) },
      }),
      repository("c", [], {
        unreleased: { count: 0, issueKeys: [], oldestAt: null },
      }),
      repository("d", []),
    ]);
    expect(waiting.commits).toBe(6);
    expect(waiting.repositories).toEqual(["a", "b"]);
    expect(waiting.oldestAt).toBe(daysAgo(9));
    expect(waiting.measured).toBe(3);
  });
});
