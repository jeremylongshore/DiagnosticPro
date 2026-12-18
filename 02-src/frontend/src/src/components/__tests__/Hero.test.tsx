import { fireEvent, render } from "@testing-library/react";
import "@testing-library/jest-dom";
import Hero from "../Hero";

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

  it("displays the report contents", () => {
    const { getByText } = render(<Hero onStart={jest.fn()} />);
    expect(getByText("Questions to ask")).toBeInTheDocument();
    expect(getByText("15 sections")).toBeInTheDocument();
  });
});
