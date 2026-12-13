import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import ClubPager, { pageWindow } from "./ClubPager";

describe("pageWindow", () => {
  it("shows every page when there are only a few", () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it("keeps the first, the last and the neighbours of the current page, with gaps between", () => {
    expect(pageWindow(1, 10)).toEqual([1, 2, "gap", 10]);
    expect(pageWindow(6, 10)).toEqual([1, "gap", 5, 6, 7, "gap", 10]);
    expect(pageWindow(10, 10)).toEqual([1, "gap", 9, 10]);
  });

  it("shows a lone page rather than a gap standing for it", () => {
    expect(pageWindow(4, 10)).toEqual([1, 2, 3, 4, 5, "gap", 10]);
  });
});

const pager = () => within(screen.getByRole("navigation", { name: "Leaderboard pages" }));

describe("ClubPager", () => {
  const renderPager = (page: number, extra: Partial<React.ComponentProps<typeof ClubPager>> = {}) => {
    const onPage = jest.fn();
    const onPageSize = jest.fn();
    render(
      <ClubPager
        label="Leaderboard pages"
        page={page}
        pageSize={20}
        total={87}
        noun="players"
        onPage={onPage}
        pageSizes={[10, 20, 50]}
        onPageSize={onPageSize}
        {...extra}
      />,
    );
    return { onPage, onPageSize };
  };

  it("says where you are in the list and marks the current page", () => {
    renderPager(2);
    expect(pager().getByText("21–40")).toBeInTheDocument();
    expect(pager().getByText(/of 87 players/)).toBeInTheDocument();
    expect(pager().getByRole("button", { name: "Page 2" })).toHaveAttribute("aria-current", "page");
    expect(pager().getByRole("button", { name: "Page 5" })).toBeInTheDocument();
  });

  it("steps back and forward, and stops at either end", () => {
    const { onPage } = renderPager(1);
    expect(pager().getByRole("button", { name: "Previous page" })).toBeDisabled();
    fireEvent.click(pager().getByRole("button", { name: "Next page" }));
    fireEvent.click(pager().getByRole("button", { name: "Page 5" }));
    expect(onPage.mock.calls).toEqual([[2], [5]]);
  });

  it("offers how many to show a page", () => {
    const { onPageSize } = renderPager(5);
    expect(pager().getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(pager().getByRole("button", { name: "20" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(pager().getByRole("button", { name: "50" }));
    expect(onPageSize).toHaveBeenCalledWith(50);
  });

  it("leaves out the size choice when it isn't given", () => {
    renderPager(1, { pageSizes: undefined, onPageSize: undefined });
    expect(pager().queryByRole("group", { name: "Per page" })).not.toBeInTheDocument();
  });
});
