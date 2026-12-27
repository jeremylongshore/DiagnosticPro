import type { ComponentProps } from "react";
import { fireEvent, render } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import HeroSection from "../Hero";

const Hero = (props: ComponentProps<typeof HeroSection>) => <MemoryRouter><HeroSection {...props} /></MemoryRouter>;

describe("Hero Component", () => {
  it("introduces both customer needs at one price", () => {
    const { getByRole, getByText } = render(<Hero onStart={jest.fn()} />);
    expect(getByRole("heading", {level:1})).toHaveTextContent("Diagnose a problem or get a second opinion.");
    expect(getByText("$4.99 per AI report")).toBeInTheDocument();
  });

  it("opens the corresponding intake for each choice", () => {
    const onStart = jest.fn();
    const { getByRole } = render(<Hero onStart={onStart} />);
    for (const [name, focus] of [[/fixing it myself/, "diy"], [/Check my shop’s quote/, "work_order"], [/Just tell me what’s wrong/, "diagnosis"]] as const) {
      fireEvent.click(getByRole("button", { name }));
      expect(onStart).toHaveBeenLastCalledWith(focus);
    }
  });

  it("links to every full sample report", () => {
    const { getByRole } = render(<Hero onStart={jest.fn()} />);
    expect(getByRole("link", { name: /Fixing it myself/ })).toHaveAttribute("href", "/sample/diy");
    expect(getByRole("link", { name: /Semi.*\$6,850/ })).toHaveAttribute("href", "/sample/semi");
    expect(getByRole("link", { name: /Outboard.*\$9,780/ })).toHaveAttribute("href", "/sample/outboard");
    expect(getByRole("link", { name: /Home AC.*\$3,200/ })).toHaveAttribute("href", "/sample/hvac");
  });

  it("explains a picked part and hands its problem to the form only when asked", () => {
    const onStart = jest.fn();
    const { getByRole, getByText, queryByRole } = render(<Hero onStart={onStart} />);
    expect(queryByRole("button", { name: /That’s my problem/ })).toBeNull();
    fireEvent.click(getByRole("radio", { name: "Solenoid" }));
    expect(getByText(/battery load test/)).toBeInTheDocument();
    expect(onStart).not.toHaveBeenCalled();
    fireEvent.click(getByRole("button", { name: /That’s my problem/ }));
    expect(onStart).toHaveBeenLastCalledWith("diagnosis", "I hear one click, but the engine doesn’t turn over.");
  });

  it.each([
    ["marine", "boat repair", "outboard motor", "/sample/outboard"],
    ["semi-trucks", "truck repair", "diesel particulate filter", "/sample/semi"],
    ["hvac", "AC repair", "outdoor unit", "/sample/hvac"],
  ])("gives the %s page its own machine, headline and sample", (equipmentType, headline, alt, sample) => {
    const { getByRole } = render(<Hero equipmentType={equipmentType} onStart={jest.fn()} />);
    expect(getByRole("heading", { level: 1 })).toHaveTextContent(headline);
    expect(getByRole("img", { name: new RegExp(alt) })).toBeInTheDocument();
    expect(getByRole("link", { name: "See a sample report" })).toHaveAttribute("href", sample);
  });

  it("opens a second opinion when the picked problem is a shop's quote", () => {
    const onStart = jest.fn();
    const { getByRole } = render(<Hero equipmentType="marine" onStart={onStart} />);
    fireEvent.click(getByRole("radio", { name: "Powerhead" }));
    fireEvent.click(getByRole("button", { name: /That’s my problem/ }));
    expect(onStart).toHaveBeenLastCalledWith("work_order", expect.stringContaining("powerhead"));
  });
});
