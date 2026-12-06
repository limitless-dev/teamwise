import { describe, expect, it } from "vitest";

import { matchPeople, type GitlabPerson, type JiraPerson } from "./people";

const jira = (
  username: string,
  displayName: string,
  email: string | null = null
): JiraPerson => ({ username, displayName, email, hasAvatar: false });

const gitlab = (username: string, displayName: string): GitlabPerson => ({
  username,
  displayName,
  hasAvatar: false,
});

/** "Name: jira-username / gitlab-username", with "-" for a missing account. */
const summary = (people: ReturnType<typeof matchPeople>) =>
  people.map(
    (person) =>
      `${person.displayName}: ${person.jira?.username ?? "-"} / ${person.gitlab?.username ?? "-"}`
  );

describe("matchPeople", () => {
  it("puts two accounts together on the same username, whatever its case", () => {
    expect(
      summary(
        matchPeople(
          [jira("Nora.Dev", "Nora Haddad")],
          [gitlab("nora.dev", "N. Haddad")]
        )
      )
    ).toEqual(["Nora Haddad: Nora.Dev / nora.dev"]);
  });

  it("puts them together when the Jira e-mail address names the GitLab username", () => {
    expect(
      summary(
        matchPeople(
          [jira("hsuzuki", "Hana Suzuki", "hana.suzuki@example.invalid")],
          [gitlab("hana.suzuki", "Hana S.")]
        )
      )
    ).toEqual(["Hana Suzuki: hsuzuki / hana.suzuki"]);
  });

  it("puts them together on the same name, accents and bracketed notes aside", () => {
    expect(
      summary(
        matchPeople(
          [jira("jose.g", "José García (Contractor)")],
          [gitlab("jgarcia", "jose  garcia")]
        )
      )
    ).toEqual(["José García (Contractor): jose.g / jgarcia"]);
  });

  it("does not guess between two people who share a name", () => {
    expect(
      summary(
        matchPeople(
          [jira("omar.r", "Omar Rahman"), jira("omar.r2", "Omar Rahman")],
          [gitlab("orahman", "Omar Rahman")]
        )
      )
    ).toEqual([
      "Omar Rahman: omar.r / -",
      "Omar Rahman: omar.r2 / -",
      "Omar Rahman: - / orahman",
    ]);
  });

  it("lets a username claim an account before a shared name can", () => {
    expect(
      summary(
        matchPeople(
          [jira("sam.old", "Sam Lee"), jira("sam.lee", "Sam Lee")],
          [gitlab("sam.lee", "Sam Lee")]
        )
      )
    ).toEqual(["Sam Lee: sam.old / -", "Sam Lee: sam.lee / sam.lee"]);
  });

  it("keeps an account nobody matches as a person of its own, in name order", () => {
    expect(
      summary(
        matchPeople(
          [jira("priya.po", "Priya Nair")],
          [gitlab("noor.ext", "Noor Aziz")]
        )
      )
    ).toEqual(["Noor Aziz: - / noor.ext", "Priya Nair: priya.po / -"]);
  });
});
