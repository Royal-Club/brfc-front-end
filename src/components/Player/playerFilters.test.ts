import IPlayer from "../../interfaces/IPlayer";
import IPlayerPause from "../../interfaces/IPlayerPause";
import { bySheetOrder, filterTests, initialsOf, lineOf, matchesSearch } from "./playerFilters";

const player = (extra: Partial<IPlayer>): IPlayer =>
  ({
    id: 1,
    name: "Rafid Hasan",
    email: "rafid@example.com",
    employeeId: "11305",
    skypeId: "live.cid.322950f6",
    mobileNo: "01748-141648",
    active: true,
    playingPosition: "STRIKER",
    ...extra,
  }) as IPlayer;

describe("matchesSearch", () => {
  const rafid = player({});

  it("finds a player by name, email, employee ID or MS Teams ID, ignoring case", () => {
    expect(matchesSearch(rafid, "  RAFID ")).toBe(true);
    expect(matchesSearch(rafid, "example.com")).toBe(true);
    expect(matchesSearch(rafid, "11305")).toBe(true);
    expect(matchesSearch(rafid, "live.cid")).toBe(true);
    expect(matchesSearch(rafid, "nobody")).toBe(false);
  });

  it("compares phone numbers as digits, however they are typed", () => {
    expect(matchesSearch(rafid, "0174 8141")).toBe(true);
    expect(matchesSearch(rafid, "01748141648")).toBe(true);
    expect(matchesSearch(player({ mobileNo: "01748141648" }), "0174-814-1648")).toBe(true);
  });

  it("needs three digits before it looks at the phone", () => {
    expect(matchesSearch(player({ name: "A", email: "", employeeId: "", skypeId: "" }), "17")).toBe(false);
  });

  it("matches everyone with an empty search", () => {
    expect(matchesSearch(rafid, "   ")).toBe(true);
  });
});

describe("filterTests", () => {
  const holds = new Map([[2, { playerId: 2 } as IPlayerPause]]);
  const tests = filterTests(holds);

  it("sorts players by status and hold", () => {
    expect(tests.active(player({ active: true }))).toBe(true);
    expect(tests.inactive(player({ active: false }))).toBe(true);
    expect(tests.hold(player({ id: 2 }))).toBe(true);
    expect(tests.hold(player({ id: 3 }))).toBe(false);
  });

  it("counts only active players switched out of the goalkeeper rotation", () => {
    expect(tests.noGk(player({ gkEligible: false }))).toBe(true);
    expect(tests.noGk(player({ gkEligible: false, active: false }))).toBe(false);
    // A response without the field lists nobody.
    expect(tests.noGk(player({ gkEligible: undefined }))).toBe(false);
  });
});

describe("helpers", () => {
  it("puts active players first, then orders by name", () => {
    const list = [
      player({ id: 1, name: "Zed", active: false }),
      player({ id: 2, name: "Bob" }),
      player({ id: 3, name: "Amy" }),
    ];
    expect(list.sort(bySheetOrder).map((p) => p.name)).toEqual(["Amy", "Bob", "Zed"]);
  });

  it("has no line for a player without a position", () => {
    expect(lineOf(player({ playingPosition: "GOALKEEPER" }))).toBe("GK");
    expect(lineOf(player({ playingPosition: "UNASSIGNED" }))).toBeNull();
    expect(lineOf(player({ playingPosition: undefined }))).toBeNull();
  });

  it("takes two initials", () => {
    expect(initialsOf("md nazmul hasan")).toBe("MN");
  });
});
