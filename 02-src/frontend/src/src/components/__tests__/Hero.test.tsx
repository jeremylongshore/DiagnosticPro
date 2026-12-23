import { fireEvent, render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import HeroSection from "../Hero";

const Hero = (props: { onStart: (review: boolean) => void }) => <MemoryRouter><HeroSection {...props} /></MemoryRouter>;

describe("Hero Component", () => {
  it("introduces both customer needs at one price", () => {
    const { getByRole, getByText } = render(<Hero onStart={jest.fn()} />);
    expect(getByRole("heading", {level:1})).toHaveTextContent("Diagnose a problem or get a second opinion.");
    expect(getByText("$4.99 per AI report")).toBeInTheDocument();
    expect(getByText(/Clicks but won’t start/)).toBeInTheDocument();
  });

  it("opens the corresponding intake for each choice", () => {
    const onStart = jest.fn();
    const { getByRole } = render(<Hero onStart={onStart} />);
    fireEvent.click(getByRole("button", {name:/Describe a problem/}));
    expect(onStart).toHaveBeenLastCalledWith(false);
    fireEvent.click(getByRole("button", {name:/Review a work order/}));
    expect(onStart).toHaveBeenLastCalledWith(true);
  });

  it("links to every full sample report", () => {
    const { getByRole } = render(<Hero onStart={jest.fn()} />);
    expect(getByRole("link", { name: /Semi.*\$6,850/ })).toHaveAttribute("href", "/sample/semi");
    expect(getByRole("link", { name: /Outboard.*\$9,780/ })).toHaveAttribute("href", "/sample/outboard");
    expect(getByRole("link", { name: /Home AC.*\$3,200/ })).toHaveAttribute("href", "/sample/hvac");
  });
});
