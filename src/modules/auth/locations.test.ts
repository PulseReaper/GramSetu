import { describe, expect, it } from "vitest";
import { getVisibleLocationLevels } from "./locations";

describe("getVisibleLocationLevels", () => {
  it("starts with only the district step", () => {
    expect(getVisibleLocationLevels({})).toEqual(["district"]);
  });

  it("reveals only the next reachable step after each selection", () => {
    expect(getVisibleLocationLevels({ districtCode: "362" })).toEqual(["district", "block"]);
    expect(getVisibleLocationLevels({ districtCode: "362", blockCode: "3463" })).toEqual(["district", "block", "gp"]);
    expect(getVisibleLocationLevels({ districtCode: "362", blockCode: "3463", gpCode: "119652" })).toEqual(["district", "block", "gp", "village"]);
  });

  it("keeps the complete hierarchy visible after the village is selected", () => {
    expect(getVisibleLocationLevels({ districtCode: "362", blockCode: "3463", gpCode: "119652", villageCode: "408863" })).toEqual(["district", "block", "gp", "village"]);
  });

  it("respects the role's deepest required level", () => {
    expect(getVisibleLocationLevels({}, "block")).toEqual(["district"]);
    expect(getVisibleLocationLevels({ districtCode: "362" }, "block")).toEqual(["district", "block"]);
    expect(getVisibleLocationLevels({ districtCode: "362", blockCode: "3463" }, "block")).toEqual(["district", "block"]);
  });

  it("hides descendants when a parent selection is missing", () => {
    expect(getVisibleLocationLevels({ districtCode: "362", gpCode: "119652", villageCode: "408863" })).toEqual(["district", "block"]);
  });
});
