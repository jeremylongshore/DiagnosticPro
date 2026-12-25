import { fireEvent, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "@testing-library/jest-dom";
import DiagnosticForm from "../DiagnosticForm";

describe("DiagnosticForm Component", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders the diagnostic form correctly", () => {
    const mockOnSubmit = jest.fn();
    const { getByRole, getByText } = render(<DiagnosticForm onFormSubmit={mockOnSubmit} />);

    // The section is named by its heading; the old "Diagnosis" eyebrow above it was removed.
    expect(getByRole("heading", { name: "Tell us what's going on" })).toBeInTheDocument();
    expect(getByText("What type of equipment?")).toBeInTheDocument();
    expect(getByText("Basic information")).toBeInTheDocument();
  });

  it("makes the equipment tiles keyboard-operable buttons and names each select by its label", async () => {
    const user = userEvent.setup();
    const mockOnSubmit = jest.fn();
    const { getByRole } = render(<DiagnosticForm onFormSubmit={mockOnSubmit} />);

    // Every equipment tile is a non-submitting toggle button.
    const equipmentLabels = [
      "Cars & SUVs",
      "Gas Trucks",
      "Diesel Trucks",
      "Semi Trucks",
      "Motorcycles",
      "ATVs / UTVs",
      "RVs",
      "Marine",
      "Farm & Ag",
      "Compact Equipment",
      "Lawn & Garden",
      "Power Tools",
      "HVAC",
      "Golf Carts",
      "Electronics",
    ];
    const tiles = equipmentLabels.map((name) => getByRole("button", { name }));
    expect(tiles).toHaveLength(15);
    for (const tile of tiles) {
      expect(tile).toHaveAttribute("type", "button");
      expect(tile).toHaveAttribute("aria-pressed", "false");
    }

    const cars = getByRole("button", { name: "Cars & SUVs" });
    cars.focus();
    await user.keyboard("{Enter}");
    expect(cars).toHaveAttribute("aria-pressed", "true");

    const marine = getByRole("button", { name: "Marine" });
    marine.focus();
    await user.keyboard(" ");
    expect(marine).toHaveAttribute("aria-pressed", "true");
    expect(cars).toHaveAttribute("aria-pressed", "false");

    // Every select is named by its label, including the four behind "Add Details".
    for (const name of ["Make", "Model", "Year"]) {
      expect(getByRole("combobox", { name })).toBeInTheDocument();
    }
    await user.click(getByRole("button", { name: /Add Details for Better Results/ }));
    for (const name of [
      "When did this start?",
      "How often does it occur?",
      "Primary Location/Environment",
      "Usage Pattern",
    ]) {
      expect(getByRole("combobox", { name })).toBeInTheDocument();
    }

    // The equipment-specific selects (rendered from the equipment config) are labelled too.
    await user.click(getByRole("button", { name: "Cars & SUVs" }));
    for (const name of ["Fuel Type", "Transmission"]) {
      expect(getByRole("combobox", { name })).toBeInTheDocument();
    }
  });

  it("displays all equipment type options", () => {
    const mockOnSubmit = jest.fn();
    const { getByText } = render(<DiagnosticForm onFormSubmit={mockOnSubmit} />);

    expect(getByText("Cars & SUVs")).toBeInTheDocument();
    expect(getByText("Gas Trucks")).toBeInTheDocument();
    expect(getByText("Diesel Trucks")).toBeInTheDocument();
    expect(getByText("Semi Trucks")).toBeInTheDocument();
    expect(getByText("Motorcycles")).toBeInTheDocument();
    expect(getByText("Power Tools")).toBeInTheDocument();
    expect(getByText("HVAC")).toBeInTheDocument();
    expect(getByText("Marine")).toBeInTheDocument();
  });

  it("allows selecting an equipment type", async () => {
    const user = userEvent.setup();
    const mockOnSubmit = jest.fn();
    const { getByText } = render(<DiagnosticForm onFormSubmit={mockOnSubmit} />);

    await user.click(getByText("Cars & SUVs"));

    // Should show make/model/year selects after selection
    expect(getByText("Make")).toBeInTheDocument();
    expect(getByText("Model")).toBeInTheDocument();
    expect(getByText("Year")).toBeInTheDocument();
  });

  it("renders the review button", () => {
    const mockOnSubmit = jest.fn();
    const { getByText, getByTestId } = render(<DiagnosticForm onFormSubmit={mockOnSubmit} />);

    expect(getByText("Review")).toBeInTheDocument();
    expect(getByTestId("photo-upload-handoff")).toHaveTextContent(
      "On the next step you can photograph the problem or the work order, or attach files, before you pay"
    );
  });

  it("calls onFormSubmit with form data when submitted with required fields", async () => {
    const user = userEvent.setup();
    const mockOnSubmit = jest.fn();
    const { getByText, getByPlaceholderText } = render(
      <DiagnosticForm onFormSubmit={mockOnSubmit} />
    );

    await user.click(getByText("Cars & SUVs"));
    // Fill required fields — name, email, and a problem description (the
    // backend requires symptoms OR problemDescription; the form mirrors it).
    await user.type(getByPlaceholderText("Your full name"), "John Doe");
    await user.type(getByPlaceholderText("your.email@example.com"), "john@example.com");
    await user.type(
      getByPlaceholderText(/Describe the problem in detail/),
      "engine misfires and idles rough on cold start"
    );

    // Submit
    await user.click(getByText("Review"));
    expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    expect(mockOnSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        fullName: "John Doe",
        email: "john@example.com",
        problemDescription: "engine misfires and idles rough on cold start",
      })
    );
  });

  it("allows submission with a symptom selected but no description (the OR branch)", async () => {
    const user = userEvent.setup();
    const mockOnSubmit = jest.fn();
    const { getByText, getByPlaceholderText } = render(
      <DiagnosticForm onFormSubmit={mockOnSubmit} />
    );

    await user.click(getByText("Cars & SUVs"));
    // Name + email + at least one symptom, but no free-text description — the
    // backend accepts symptoms OR problemDescription, so the gate must too.
    await user.type(getByPlaceholderText("Your full name"), "John Doe");
    await user.type(getByPlaceholderText("your.email@example.com"), "john@example.com");
    // Symptom checkboxes live behind the "Add Details" disclosure.
    await user.click(getByText(/Add Details for Better Results/));
    await user.click(getByText("Won't start"));

    await user.click(getByText("Review"));
    expect(mockOnSubmit).toHaveBeenCalledTimes(1);
    expect(mockOnSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ symptoms: expect.arrayContaining(["Won't start"]) })
    );
  });

  it("blocks submission when the problem is empty (no description, no symptoms)", async () => {
    const user = userEvent.setup();
    const mockOnSubmit = jest.fn();
    const { getByText, getByPlaceholderText, getByRole } = render(
      <DiagnosticForm onFormSubmit={mockOnSubmit} />
    );

    // Name + email present, but no problem description and no symptoms — this
    // is the state that previously sailed through to the Stripe step and hit a
    // raw 400 from saveSubmission.
    await user.click(getByText("Cars & SUVs"));
    await user.type(getByPlaceholderText("Your full name"), "John Doe");
    await user.type(getByPlaceholderText("your.email@example.com"), "john@example.com");

    await user.click(getByText("Review"));
    expect(mockOnSubmit).not.toHaveBeenCalled();
    expect(getByRole("alert")).toHaveTextContent("Describe the problem");
    expect(getByPlaceholderText(/Describe the problem in detail/)).toHaveFocus();
  });

  it.each(["not-an-email", "jane@example", "jane@example,com", "jane doe@example.com", "jane@example.com."])(
    "asks again for an address that cannot get the report link: %s", async (address) => {
      const user = userEvent.setup();
      const onSubmit = jest.fn();
      const { getByText, getByPlaceholderText, getByRole, queryByRole } = render(<DiagnosticForm onFormSubmit={onSubmit} />);
      await user.click(getByText("Cars & SUVs"));
      await user.type(getByPlaceholderText(/Describe the problem in detail/), "grinds when starting");
      await user.type(getByPlaceholderText("Your full name"), "Jane Doe");
      const email = getByPlaceholderText("your.email@example.com");
      fireEvent.change(email, { target: { value: address } });

      await user.click(getByText("Review"));
      expect(onSubmit).not.toHaveBeenCalled();
      expect(getByRole("alert")).toHaveTextContent("Check this email address");
      expect(email).toHaveFocus();
      expect(email).toHaveAccessibleDescription(/name@example.com/);

      fireEvent.change(email, { target: { value: "jane.doe+truck@mail.example.co.uk" } });
      expect(queryByRole("alert")).toBeNull();
      await user.click(getByText("Review"));
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ email: "jane.doe+truck@mail.example.co.uk" }));
    });
});
