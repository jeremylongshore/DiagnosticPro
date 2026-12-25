import { render, screen } from "@testing-library/react";
import { Suspense } from "react";
import { load, page } from "../page";

beforeEach(() => sessionStorage.clear());

test("a dropped connection gets a second try", async () => {
  const importer = jest.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValue("page");
  const reload = jest.fn();
  await expect(load(importer, { wait: 0, reload })).resolves.toBe("page");
  expect(reload).not.toHaveBeenCalled();
});

test("a missing file reloads the page once, then shows the error", async () => {
  const importer = jest.fn().mockRejectedValue(new Error("gone"));
  const reload = jest.fn();
  void load(importer, { wait: 0, reload });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(reload).toHaveBeenCalledTimes(1);
  await expect(load(importer, { wait: 0, reload })).rejects.toThrow("gone");
  expect(reload).toHaveBeenCalledTimes(1);
});

test("a preloaded page shows without its loading screen", async () => {
  const Page = page(async () => ({ default: () => <p>Ready</p> }));
  await Page.preload();
  render(<Suspense fallback="Loading"><Page /></Suspense>);
  expect(screen.getByText("Ready")).toBeTruthy();
});
