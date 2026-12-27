import FirstLook from "./FirstLook";
import Garage from "./Garage";
import ReportPreview from "./ReportPreview";
import SoundPanel from "./SoundPanel";
import { useState, useEffect, useRef } from "react";
import { saveDraft, type Focus } from "@/lib/draft";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import {
  Smartphone,
  Camera,
  FileText,
  Car,
  Ship,
  Wrench,
  AlertCircle,
  Truck,
  Home,
  Drill,
  Bike,
  Tractor,
  TreePine,
  PlugZap,
  Thermometer,
  Zap,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { getManufacturers, getModels } from "@/data/manufacturers";
import { getEquipmentConfig } from "@/data/equipment-configs";
import type { EquipmentField } from "@/data/equipment-configs";

const latestYear = new Date().getFullYear() + 1;
const yearOptions = Array.from({length: latestYear - 1899}, (_, i) => {
  const year = String(latestYear - i);
  return <SelectItem key={year} value={year}>{year}</SelectItem>;
});

// The same rule as the server's validateSubmissionPayload.
const EMAIL = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export interface FormData {
  equipmentType: string;
  make: string;
  model: string;
  year: string;
  mileageHours: string;
  serialNumber: string;
  errorCodes: string;
  symptoms: string[];
  whenStarted: string;
  frequency: string;
  urgencyLevel: string;
  locationEnvironment: string;
  usagePattern: string;
  problemDescription: string;
  previousRepairs: string;
  modifications: string;
  troubleshootingSteps: string;
  shopQuoteAmount: string;
  shopLaborRate: string;
  shopRecommendation: string;
  fullName: string;
  email: string;
  phone: string;
  // Dynamic equipment-specific fields stored here
  [key: string]: string | string[];
}

interface DiagnosticFormProps {
  onFormSubmit: (formData: FormData) => void;
  focus?: Focus;
  onChangeFocus?: (focus: Focus) => void;
  draft?: FormData | null;
  initialEquipmentType?: string;
  /** A problem chosen from the machine picture. A new object means a new choice. */
  picked?: { problem: string };
}

// Shown under a dropdown when its answer is "Other", so the report gets the
// real answer instead of the word "other".
const OtherInput = ({ id, label, value, onChange }: {
  id: string; label: string; value: string; onChange: (value: string) => void;
}) => (
  <Input id={id} aria-label={label} placeholder={label} maxLength={80} value={value}
    onChange={(e) => onChange(e.target.value)} />
);

const OTHER = "other";
const isCustom = (value: string, known: string[]) => value === OTHER || (!!value && !known.includes(value));

const INTRO: Record<Focus, { title: string; text: string; change: string }> = {
  diy: {
    title: "Fix it yourself", change: "I’m fixing it myself",
    text: "Choose your equipment and describe what changed. Tell us which tools you have, and add a trouble code or sound clip if you have one.",
  },
  work_order: {
    title: "Get a second opinion", change: "Check my shop’s quote",
    text: "Choose your equipment and tell us what the shop recommended. You can attach the estimate or work order on the review screen before paying.",
  },
  diagnosis: {
    title: "Tell us what's going on", change: "Just tell me what’s wrong",
    text: "Choose your equipment and describe what changed. Add a trouble code or sound clip if you have one.",
  },
};

const DiagnosticForm = ({ onFormSubmit, draft, focus = "diagnosis", onChangeFocus, initialEquipmentType, picked }: DiagnosticFormProps) => {
  const reviewOrder = focus === "work_order";
  const diy = focus === "diy";
  const [equipmentType, setEquipmentType] = useState(draft?.equipmentType || initialEquipmentType || "");
  const [selectedMake, setSelectedMake] = useState(draft?.make || "");
  const [symptoms, setSymptoms] = useState<string[]>(draft?.symptoms || []);
  const [customMake, setCustomMake] = useState(isCustom(draft?.make || "", getManufacturers(draft?.equipmentType || "")));
  const [customModel, setCustomModel] = useState(isCustom(draft?.model || "", getModels(draft?.equipmentType || "", draft?.make || "")));
  const [showFlashingBorder, setShowFlashingBorder] = useState(false);
  const [showDetails, setShowDetails] = useState(!!draft);

  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ field: string; text: string } | null>(null);
  const [formData, setFormData] = useState<FormData>(draft || {
    equipmentType: initialEquipmentType || "",
    make: "",
    model: "",
    year: "",
    mileageHours: "",
    serialNumber: "",
    errorCodes: "",
    symptoms: [] as string[],
    whenStarted: "",
    frequency: "",
    urgencyLevel: "normal",
    locationEnvironment: "",
    usagePattern: "",
    problemDescription: "",
    previousRepairs: "",
    modifications: "",
    troubleshootingSteps: "",
    shopQuoteAmount: "",
    shopLaborRate: "",
    shopRecommendation: "",
    fullName: "",
    email: "",
    phone: "",
  });

  // Nothing is saved until something is entered, so opening the page never
  // replaces an earlier draft with an empty one.
  const untouched = useRef(formData);
  const started = useRef(false);
  useEffect(() => {
    if (formData === untouched.current) return;
    saveDraft({ formData, focus });
    if (!started.current) (window as { umami?: { track(name: string): void } }).umami?.track("form-start");
    started.current = true;
  }, [formData, focus]);

  // Replaces an earlier pick, but never the customer's own words.
  const lastPick = useRef("");
  useEffect(() => {
    if (!picked) return;
    const earlier = lastPick.current;
    lastPick.current = picked.problem;
    setFormData((prev) => {
      const own = (earlier ? prev.problemDescription.replace(earlier, "") : prev.problemDescription).trim();
      if (own.includes(picked.problem)) return prev;
      return { ...prev, problemDescription: own ? `${own}\n${picked.problem}` : picked.problem };
    });
  }, [picked]);

  const equipmentTypes = [
    { value: "automotive", label: "Cars & SUVs", icon: Car },
    { value: "gas-trucks", label: "Gas Trucks", icon: Truck },
    { value: "diesel-trucks", label: "Diesel Trucks", icon: Truck },
    { value: "semi-trucks", label: "Semi Trucks", icon: Truck },
    { value: "motorcycles", label: "Motorcycles", icon: Bike },
    { value: "atvs-utvs", label: "ATVs / UTVs", icon: Bike },
    { value: "rvs", label: "RVs", icon: Car },
    { value: "marine", label: "Marine", icon: Ship },
    { value: "farm-ag", label: "Farm & Ag", icon: Tractor },
    { value: "compact-equipment", label: "Compact Equipment", icon: Wrench },
    { value: "lawn-garden", label: "Lawn & Garden", icon: TreePine },
    { value: "generator", label: "Generators", icon: PlugZap },
    { value: "power-tools", label: "Power Tools", icon: Drill },
    { value: "hvac", label: "HVAC", icon: Thermometer },
    { value: "golf-carts", label: "Golf Carts", icon: Zap },
    { value: "electronics", label: "Electronics", icon: Smartphone },
  ];

  // Get equipment-specific config
  const equipmentConfig = equipmentType ? getEquipmentConfig(equipmentType) : undefined;

  // Dynamic labels based on equipment type
  const identifierLabel = equipmentConfig?.identifierLabel || "VIN / Serial Number";
  const usageMetricLabel = equipmentConfig?.usageMetricLabel || "Mileage / Hours";
  const usageMetricPlaceholder = equipmentConfig?.usageMetricPlaceholder || "e.g., 50,000 miles or 1,200 hours";
  const errorCodeHint = equipmentConfig?.errorCodeHint || "P0171, B1234, etc.";
  const currentSymptoms = equipmentConfig?.symptoms || [
    "Won't start", "Strange noises", "Overheating", "Power loss",
    "Electrical issues", "Leaking fluids", "Performance problems",
    "Error messages", "Intermittent operation", "Complete failure",
  ];
  const locationOptions = equipmentConfig?.locationOptions || [
    { value: "city", label: "City/Urban" },
    { value: "highway", label: "Highway/Road" },
    { value: "indoor", label: "Indoor" },
    { value: "outdoor", label: "Outdoor/Field" },
    { value: "other", label: "Other" },
  ];

  const handleSymptomChange = (symptom: string, checked: boolean) => {
    const newSymptoms = checked ? [...symptoms, symptom] : symptoms.filter((s) => s !== symptom);
    setProblem(null);
    setSymptoms(newSymptoms);
    setFormData((prev) => ({ ...prev, symptoms: newSymptoms }));
  };

  const handleInputChange = (field: string, value: string | string[]) => {
    setProblem(null);
    setFormData((prev) => ({ ...prev, [field]: value }));

    if (field === "equipmentType" && typeof value === "string") {
      setEquipmentType(value);
      setSelectedMake("");
      setCustomMake(false);
      setCustomModel(false);
      setSymptoms([]);
      // Reset to base fields only — clear any equipment-specific dynamic fields
      setFormData((prev) => ({
        ...prev,
        ...Object.fromEntries((equipmentConfig?.fields || []).map(field => [field.id, field.type === "checkbox" ? [] : ""])),
        equipmentType: value,
        year: "",
        make: "",
        model: "",
        symptoms: [],
        errorCodes: "",
        mileageHours: "",
        serialNumber: "",
        whenStarted: "",
        frequency: "",
        locationEnvironment: "",
        usagePattern: "",
        previousRepairs: "",
        modifications: "",
        troubleshootingSteps: "",
        shopQuoteAmount: equipmentType ? "" : prev.shopQuoteAmount,
        shopLaborRate: equipmentType ? "" : prev.shopLaborRate,
        shopRecommendation: equipmentType ? "" : prev.shopRecommendation,
      }));
    } else if (field === "make" && typeof value === "string") {
      setSelectedMake(value);
      setCustomMake(value === OTHER);
      setCustomModel(false);
      setFormData((prev) => ({ ...prev, model: "" }));
    } else if (field === "model") {
      setCustomModel(value === OTHER);
    }
  };

  const shopFields = (
    <div className="grid md:grid-cols-2 gap-4">
      <div className="space-y-2">
        <Label htmlFor="quote-amount">Shop Quote Amount</Label>
        <Input
          id="quote-amount"
          placeholder="$0.00"
          type="number"
          value={formData.shopQuoteAmount}
          onChange={(e) => handleInputChange("shopQuoteAmount", e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="shop-recommendation">What the Shop Recommended</Label>
        <Input
          id="shop-recommendation"
          placeholder="Parts or services recommended"
          value={formData.shopRecommendation}
          onChange={(e) => handleInputChange("shopRecommendation", e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="labor-rate">Shop Labor Rate per Hour (optional)</Label>
        <Input
          id="labor-rate"
          placeholder="$0.00"
          type="number"
          min={10}
          max={1000}
          step="any"
          aria-describedby="labor-rate-help"
          value={formData.shopLaborRate}
          onChange={(e) => handleInputChange("shopLaborRate", e.target.value)}
        />
        <p id="labor-rate-help" className="text-sm text-muted-foreground">Often posted at the counter. Your report uses it for labor costs.</p>
      </div>
    </div>
  );
  const hasRecommendation = reviewOrder && !!formData.shopRecommendation.trim();
  const intake = [
    { label: "Equipment", ready: !!equipmentType, target: "equipment-types" },
    { label: reviewOrder ? "Shop details" : "Problem", ready: hasRecommendation || !!formData.problemDescription.trim() || symptoms.length > 0, target: "description" },
    { label: "Contact", ready: !!(formData.fullName.trim() && formData.email.trim()), target: "full-name" },
  ];

  const preview = { data: formData, focus, equipment: equipmentTypes.find(type => type.value === equipmentType)?.label };

  /** Say what is missing beside the field it belongs to, and go there. */
  const stop = (field: string, text: string) => setProblem({ field, text });
  // After the message is drawn, or a phone stays where it was.
  useEffect(() => {
    if (!problem) return;
    const target = problem.field === "equipment-types"
      ? document.querySelector<HTMLElement>(".equipment-choice") : document.getElementById(problem.field);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView?.({ block: "center" });
  }, [problem]);
  const problemWith = (field: string) => problem?.field === field && (
    <p id={`${field}-problem`} role="alert" className="text-sm text-destructive">{problem.text}</p>
  );
  const invalid = (field: string) => problem?.field === field
    ? { "aria-invalid": true, "aria-describedby": `${field}-problem` } : {};

  const handleSubmit = () => {
    if (!equipmentType) return stop("equipment-types", "Select your equipment type.");
    // Mirror the backend saveSubmission contract, which requires `symptoms`
    // OR `problemDescription`. Without this gate a customer could reach the
    // Stripe payment step with an un-analyzable submission and hit a raw 400
    // there, with "Try Again" re-POSTing the same empty data in a loop.
    const hasProblemText = formData.problemDescription.trim().length > 0;
    const hasSymptoms = Array.isArray(formData.symptoms) && formData.symptoms.length > 0;
    if (!hasProblemText && !hasSymptoms && !hasRecommendation) {
      return stop("description", reviewOrder
        ? "Enter the shop’s recommendation or describe what you want checked."
        : "Describe the problem, or select at least one symptom under Add Details.");
    }
    if (!formData.fullName.trim()) return stop("full-name", "Enter your name.");
    if (!EMAIL.test(formData.email.trim())) {
      return stop("email", formData.email.trim()
        ? "Check this email address. It should look like name@example.com, and we send your report link there."
        : "Enter your email address. We send your report link there.");
    }
    setProblem(null);
    const equipmentDetails = (equipmentConfig?.fields || []).flatMap(field => {
      const raw = formData[field.id];
      const values = (Array.isArray(raw) ? raw : [raw]).filter(Boolean);
      if (!values.length) return [];
      const labels = values.map(v => (v === OTHER && formData[`${field.id}Other`])
        || field.options?.find(o => o.value === v)?.label || v);
      return [`${field.label}: ${labels.join(", ")}`];
    }).concat(formData.locationEnvironment === OTHER && formData.locationOther ? `Where used: ${formData.locationOther}` : []).join(" · ");
    const answer = (value: string) => (value === OTHER ? "" : value.trim());
    onFormSubmit({ ...formData, email: formData.email.trim(), make: answer(formData.make), model: answer(formData.model),
      equipmentDetails, reportFocus: focus });
  };

  // Listen for flash trigger from URL hash
  useEffect(() => {
    const handleFlashTrigger = () => {
      if (window.location.hash === '#diagnostic-form') {
        document.getElementById("diagnostic-form")?.scrollIntoView?.();
      } else if (window.location.hash === '#diagnostic-form-flash') {
        window.history.replaceState(null, null as unknown as string, '#diagnostic-form');
        setShowFlashingBorder(true);
        document.getElementById("diagnostic-form")?.scrollIntoView?.();
      }
    };
    handleFlashTrigger();
    window.addEventListener('hashchange', handleFlashTrigger);
    return () => window.removeEventListener('hashchange', handleFlashTrigger);
  }, []);

  // Render a dynamic equipment-specific field
  const renderEquipmentField = (field: EquipmentField) => {
    if (field.type === 'select' && field.options) {
      return (
        <div key={field.id} className="space-y-2">
          <Label htmlFor={field.id}>{field.label}</Label>
          <Select
            onValueChange={(value) => handleInputChange(field.id, value)}
            value={(formData[field.id] as string) || ""}
          >
            <SelectTrigger id={field.id}>
              <SelectValue placeholder={field.placeholder || `Select ${field.label.toLowerCase()}`} />
            </SelectTrigger>
            <SelectContent>
              {field.options.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {formData[field.id] === OTHER && <OtherInput id={`${field.id}-other`} label={`Which ${field.label.toLowerCase()}?`}
            value={String(formData[`${field.id}Other`] || "")} onChange={(value) => handleInputChange(`${field.id}Other`, value)} />}
        </div>
      );
    }

    if (field.type === 'checkbox' && field.options) {
      return (
        <div key={field.id} className="space-y-2">
          <Label>{field.label}</Label>
          <div className="grid grid-cols-2 gap-2">
            {field.options.map((opt) => {
              const currentValues = (formData[field.id] as string[] | undefined) || [];
              return (
                <div key={opt.value} className="flex items-center space-x-2">
                  <Checkbox
                    id={`${field.id}-${opt.value}`}
                    checked={currentValues.includes(opt.value)}
                    onCheckedChange={(checked) => {
                      const newValues = checked
                        ? [...currentValues, opt.value]
                        : currentValues.filter((v) => v !== opt.value);
                      handleInputChange(field.id, newValues);
                    }}
                  />
                  <Label htmlFor={`${field.id}-${opt.value}`} className="text-sm">
                    {opt.label}
                  </Label>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    // Default: text input
    return (
      <div key={field.id} className="space-y-2">
        <Label htmlFor={field.id}>{field.label}</Label>
        <Input
          id={field.id}
          placeholder={field.placeholder || ""}
          value={(formData[field.id] as string) || ""}
          onChange={(e) => handleInputChange(field.id, e.target.value)}
        />
      </div>
    );
  };

  return (
    <section className="py-8 md:py-16 border-b border-border/70" id="diagnostic-form" tabIndex={-1} aria-labelledby="intake-heading">
      <div className="container mx-auto px-4">
        <div className="max-w-6xl mx-auto grid gap-8 lg:grid-cols-12 lg:gap-x-12">
          <div className="min-w-0 intake-guide lg:col-span-4 lg:sticky lg:top-20 lg:self-start">
            <h2 id="intake-heading" className="section-title mb-4">
              {INTRO[focus].title}
            </h2>
            <p>{INTRO[focus].text}</p>
            {onChangeFocus && (
              <div className="flex flex-wrap gap-x-5">
                {(Object.keys(INTRO) as Focus[]).filter((other) => other !== focus).map((other) => (
                  <button key={other} type="button" className="min-h-11 text-sm text-primary underline underline-offset-4"
                    onClick={() => onChangeFocus(other)}>{INTRO[other].change}</button>
                ))}
              </div>
            )}
            <ReportPreview className="hidden lg:block" {...preview} />
            <div className="intake-progress lg:hidden">
              <div className="instrument-label">Report checklist <span>{intake.filter(item => item.ready).length} / 3</span></div>
              <ul aria-label="Report checklist">
                {intake.map(({ label, ready, target }, i) => (
                  <li key={target}>
                    <a href={`#${target}`}>
                      <span className={`check-point ${ready ? "filled" : ""}`} aria-hidden>{ready ? "✓" : i + 1}</span>
                      {label}
                      <span className="sr-only">{ready ? "provided" : "needed"}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
            <a href="#examples" className="sample-link">Explore sample reports ↓</a>
          </div>

          <div className="min-w-0 lg:col-span-8">
          <Card className={`shadow-[var(--shadow-card)] border-border transition-colors duration-300 ${
            showFlashingBorder ? 'border-primary/50 border-2' : ''
          }`}>
            <CardHeader>
              <CardTitle className="intake-title"><span aria-hidden>01</span>Basic information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-8">
              <Garage data={formData} onLoadProfile={p => {
                handleInputChange("equipmentType", p.equipmentType);
                setSelectedMake(p.make);
                setCustomMake(isCustom(p.make, getManufacturers(p.equipmentType)));
                setCustomModel(isCustom(p.model, getModels(p.equipmentType, p.make)));
                setFormData(prev => ({ ...prev, equipmentType: p.equipmentType, make: p.make, model: p.model,
                  year: p.year, mileageHours: p.mileageHours, previousRepairs: p.previousRepairs }));
                setShowDetails(true);
              }}/>
              {/* Equipment Type Grid */}
              <div className="space-y-4">
                <Label id="equipment-types" className="text-lg font-semibold">What type of equipment?</Label>
                <div className="grid grid-cols-2 min-[375px]:grid-cols-3 md:grid-cols-5 gap-2">
                  {equipmentTypes.map((type) => {
                    const Icon = type.icon;
                    return (
                      <button
                        type="button"
                        key={type.value}
                        aria-pressed={equipmentType === type.value}
                        onClick={() => equipmentType !== type.value && handleInputChange("equipmentType", type.value)}
                        className={`equipment-choice p-2 min-h-20 border rounded-md cursor-pointer transition-colors hover:bg-primary/5 active:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                          equipmentType === type.value
                            ? "border-foreground bg-foreground text-background hover:bg-foreground active:bg-foreground"
                            : "border-border"
                        }`}
                      >
                        <Icon className="h-5 w-5 mx-auto mb-1" aria-hidden />
                        <span className="block text-xs font-medium text-center">{type.label}</span>
                      </button>
                    );
                  })}
                </div>
                {problemWith("equipment-types")}
              </div>

              {/* Make / Model / Year */}
              <div className="grid md:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="make">Make</Label>
                  <Select
                    onValueChange={(value) => handleInputChange("make", value)}
                    value={customMake ? OTHER : formData.make}
                  >
                    <SelectTrigger id="make">
                      <SelectValue placeholder="Select manufacturer" />
                    </SelectTrigger>
                    <SelectContent>
                      {equipmentType &&
                        getManufacturers(equipmentType).map((make) => (
                          <SelectItem key={make} value={make}>
                            {make}
                          </SelectItem>
                        ))}
                      <SelectItem value="other">Other/Custom</SelectItem>
                    </SelectContent>
                  </Select>
                  {customMake && <OtherInput id="make-other" label="What make is it?" value={formData.make === OTHER ? "" : formData.make}
                    onChange={(make) => setFormData((prev) => ({ ...prev, make: make || OTHER }))} />}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="model">Model</Label>
                  {customMake ? <Input id="model" placeholder="Model name or number" maxLength={80} value={formData.model}
                    onChange={(e) => setFormData((prev) => ({ ...prev, model: e.target.value }))} /> : <><Select
                    onValueChange={(value) => handleInputChange("model", value)}
                    value={customModel ? OTHER : formData.model}
                  >
                    <SelectTrigger id="model">
                      <SelectValue placeholder="Select model" />
                    </SelectTrigger>
                    <SelectContent>
                      {equipmentType &&
                        selectedMake &&
                        getModels(equipmentType, selectedMake).map((model) => (
                          <SelectItem key={model} value={model}>
                            {model}
                          </SelectItem>
                        ))}
                      <SelectItem value="other">Other/Custom</SelectItem>
                    </SelectContent>
                  </Select>
                  {customModel && <OtherInput id="model-other" label="What model is it?" value={formData.model === OTHER ? "" : formData.model}
                    onChange={(model) => setFormData((prev) => ({ ...prev, model: model || OTHER }))} />}</>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="year">Year</Label>
                  <Select
                    onValueChange={(value) => handleInputChange("year", value)}
                    value={formData.year}
                  >
                    <SelectTrigger id="year">
                      <SelectValue placeholder="Select year" />
                    </SelectTrigger>
                    <SelectContent>
                      {yearOptions}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <p className="text-sm text-muted-foreground">Unsure of the model? Leave it blank for a less specific report.</p>
              {/* Problem Description */}
              <div className="space-y-2">
                <Label className="intake-title" htmlFor="description"><span aria-hidden>02</span>{reviewOrder ? "What would you like checked?" : "What’s the problem?"}</Label>
                {!reviewOrder && <div className="flex flex-wrap gap-2">
                  {["Noise", "Shop quote", "Maintenance"].map((intent, index) => !(diy && index === 1) &&
                    <Button type="button" key={intent} variant="outline" size="sm" onClick={() => {
                      const prompt = ["I hear … when … It seems to come from …", "The shop recommends … for … I want to verify …", "Last service was … Current usage is … What should I check next?"][index];
                      setHint(prompt);
                      if (index === 1) onChangeFocus?.("work_order");
                      if (index === 2) setShowDetails(true);
                      document.getElementById("description")?.focus();
                    }}>{intent}</Button>)}
                </div>}
                <Textarea
                  id="description"
                  {...invalid("description")}
                  placeholder={reviewOrder ? "The shop quoted a new starter. What tests support that repair, and is the labor charge reasonable?" : hint || "Describe the problem in detail: sounds, behaviors, and the conditions when it happens."}
                  className="min-h-[100px]"
                  value={formData.problemDescription}
                  onChange={(e) => handleInputChange("problemDescription", e.target.value)}
                />
                {problemWith("description")}
              </div>

              {reviewOrder && shopFields}
              {diy && (
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="diy-experience">How much repair work have you done? (optional)</Label>
                    <Select onValueChange={(value) => handleInputChange("diyExperience", value)} value={String(formData.diyExperience || "")}>
                      <SelectTrigger id="diy-experience"><SelectValue placeholder="Choose one" /></SelectTrigger>
                      <SelectContent>
                        {["First time", "Some", "Plenty"].map((level) => <SelectItem key={level} value={level}>{level}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="diy-tools">Tools you have (optional)</Label>
                    <Input id="diy-tools" maxLength={300} placeholder="Socket set, multimeter, jack stands"
                      value={String(formData.diyTools || "")} onChange={(e) => handleInputChange("diyTools", e.target.value)} />
                  </div>
                </div>
              )}
              <FirstLook data={formData} />
              <SoundPanel busy={busy} setBusy={setBusy} summary={String(formData.soundSummary || "")}
                change={value => handleInputChange("soundSummary", value)} />
              {/* Contact Info */}
              <div className="grid md:grid-cols-2 gap-4">
                <h3 className="intake-title md:col-span-2"><span aria-hidden>03</span>Contact details</h3>
                <div className="space-y-2">
                  <Label htmlFor="full-name">Full Name *</Label>
                  <Input
                    id="full-name"
                    {...invalid("full-name")}
                    placeholder="Your full name"
                    value={formData.fullName}
                    onChange={(e) => handleInputChange("fullName", e.target.value)}
                    required
                  />
                  {problemWith("full-name")}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email Address *</Label>
                  <Input
                    id="email"
                    {...invalid("email")}
                    type="email"
                    placeholder="your.email@example.com"
                    value={formData.email}
                    onChange={(e) => handleInputChange("email", e.target.value)}
                    required
                  />
                  {problemWith("email")}
                </div>
              </div>

              {/* Expandable Details Section */}
              <div className="border-t pt-6">
                <button
                  type="button"
                  aria-expanded={showDetails}
                  onClick={() => setShowDetails(!showDetails)}
                  className="flex min-h-11 items-center gap-2 whitespace-normal text-primary hover:text-primary-hover active:text-primary-active font-medium transition-colors w-full justify-center"
                >
                  {showDetails ? (
                    <>
                      <ChevronUp className="h-4 w-4" />
                      Hide Additional Details
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-4 w-4" />
                      Add Details for Better Results
                    </>
                  )}
                </button>

                {showDetails && (
                  <div className="mt-6 space-y-8">
                    <CardTitle className="text-xl">Additional details</CardTitle>

                    {/* Equipment-Specific Fields */}
                    {equipmentConfig && equipmentConfig.fields.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-semibold">{equipmentConfig.displayName} Details</h3>
                        <div className="grid md:grid-cols-2 gap-4">
                          {equipmentConfig.fields.map(renderEquipmentField)}
                        </div>
                      </div>
                    )}

                    {/* Identifier & Usage */}
                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="serial">{identifierLabel}</Label>
                        <Input
                          id="serial"
                          placeholder={`Enter ${identifierLabel.toLowerCase()}`}
                          value={formData.serialNumber}
                          onChange={(e) => handleInputChange("serialNumber", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="mileage">{usageMetricLabel}</Label>
                        <Input
                          id="mileage"
                          placeholder={usageMetricPlaceholder}
                          value={formData.mileageHours}
                          onChange={(e) => handleInputChange("mileageHours", e.target.value)}
                        />
                      </div>
                    </div>

                    {/* Error Codes */}
                    <div className="space-y-2">
                      <Label htmlFor="error-codes">Error Codes</Label>
                      <Input
                        id="error-codes"
                        placeholder={errorCodeHint}
                        value={formData.errorCodes}
                        onChange={(e) => handleInputChange("errorCodes", e.target.value)}
                      />
                    </div>

                    {/* Symptoms */}
                    <div className="space-y-2">
                      <Label>Symptoms (select all that apply)</Label>
                      <div className="grid grid-cols-2 gap-3">
                        {currentSymptoms.map((symptom) => (
                          <div key={symptom} className="flex items-center space-x-2">
                            <Checkbox
                              id={symptom}
                              checked={symptoms.includes(symptom)}
                              onCheckedChange={(checked) =>
                                handleSymptomChange(symptom, checked as boolean)
                              }
                            />
                            <Label htmlFor={symptom} className="text-sm">
                              {symptom}
                            </Label>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Timing & Frequency */}
                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="when-started">When did this start?</Label>
                        <Select
                          onValueChange={(value) => handleInputChange("whenStarted", value)}
                          value={formData.whenStarted}
                        >
                          <SelectTrigger id="when-started">
                            <SelectValue placeholder="Select timeframe" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="today">Today</SelectItem>
                            <SelectItem value="week">This week</SelectItem>
                            <SelectItem value="month">This month</SelectItem>
                            <SelectItem value="gradual">Gradual over time</SelectItem>
                            <SelectItem value="sudden">Sudden onset</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="frequency">How often does it occur?</Label>
                        <Select
                          onValueChange={(value) => handleInputChange("frequency", value)}
                          value={formData.frequency}
                        >
                          <SelectTrigger id="frequency">
                            <SelectValue placeholder="Select frequency" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="always">Always</SelectItem>
                            <SelectItem value="often">Often</SelectItem>
                            <SelectItem value="sometimes">Sometimes</SelectItem>
                            <SelectItem value="rarely">Rarely</SelectItem>
                            <SelectItem value="once">Only once</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Urgency */}
                    <div className="space-y-2">
                      <Label>Urgency Level</Label>
                      <RadioGroup
                        value={formData.urgencyLevel}
                        onValueChange={(value) => handleInputChange("urgencyLevel", value)}
                      >
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="low" id="low" />
                          <Label htmlFor="low">Low - Can wait</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="normal" id="normal" />
                          <Label htmlFor="normal">Normal - Needs attention soon</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="high" id="high" />
                          <Label htmlFor="high">High - Critical issue</Label>
                        </div>
                        <div className="flex items-center space-x-2">
                          <RadioGroupItem value="emergency" id="emergency" />
                          <Label htmlFor="emergency">Emergency - Safety concern</Label>
                        </div>
                      </RadioGroup>
                    </div>

                    {/* Location & Usage */}
                    <div className="grid md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="location">Primary Location/Environment</Label>
                        <Select
                          onValueChange={(value) => handleInputChange("locationEnvironment", value)}
                          value={formData.locationEnvironment}
                        >
                          <SelectTrigger id="location">
                            <SelectValue placeholder="Select environment" />
                          </SelectTrigger>
                          <SelectContent>
                            {locationOptions.map((opt) => (
                              <SelectItem key={opt.value} value={opt.value}>
                                {opt.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {formData.locationEnvironment === OTHER && <OtherInput id="location-other" label="Where is it used?"
                          value={String(formData.locationOther || "")} onChange={(value) => handleInputChange("locationOther", value)} />}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="usage">Usage Pattern</Label>
                        <Select
                          onValueChange={(value) => handleInputChange("usagePattern", value)}
                          value={formData.usagePattern}
                        >
                          <SelectTrigger id="usage">
                            <SelectValue placeholder="Select usage pattern" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="daily">Daily Use</SelectItem>
                            <SelectItem value="weekly">Weekly Use</SelectItem>
                            <SelectItem value="occasional">Occasional Use</SelectItem>
                            <SelectItem value="heavy">Heavy Duty</SelectItem>
                            <SelectItem value="light">Light Use</SelectItem>
                            <SelectItem value="commercial">Commercial</SelectItem>
                            <SelectItem value="recreational">Recreational</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Previous Repairs & Context */}
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="previous-repairs">Previous Repairs</Label>
                        <Textarea
                          id="previous-repairs"
                          placeholder="List any previous repairs, parts replaced, or work done"
                          className="min-h-[80px]"
                          value={formData.previousRepairs}
                          onChange={(e) => handleInputChange("previousRepairs", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="modifications">Modifications or Upgrades</Label>
                        <Textarea
                          id="modifications"
                          placeholder="Any modifications, upgrades, or aftermarket parts"
                          className="min-h-[60px]"
                          value={formData.modifications}
                          onChange={(e) => handleInputChange("modifications", e.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="troubleshooting">Steps Taken to Troubleshoot</Label>
                        <Textarea
                          id="troubleshooting"
                          placeholder="What have you already tried to fix the problem?"
                          className="min-h-[60px]"
                          value={formData.troubleshootingSteps}
                          onChange={(e) => handleInputChange("troubleshootingSteps", e.target.value)}
                        />
                      </div>
                    </div>

                    {focus === "diagnosis" && shopFields}

                    {/* Phone */}
                    <div className="space-y-2">
                      <Label htmlFor="phone">Phone Number (optional)</Label>
                      <Input
                        id="phone"
                        type="tel"
                        placeholder="(555) 123-4567"
                        value={formData.phone}
                        onChange={(e) => handleInputChange("phone", e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </div>

              <ReportPreview className="lg:hidden" {...preview} />
              {/* Submit */}
              <div className="pt-6 text-center">
                <Button size="lg" className="w-full min-h-12 text-base" data-umami-event="review-click" disabled={busy} onClick={handleSubmit}>
                  Review
                </Button>
                <p className="text-sm text-muted-foreground mt-4">
                  Review your information, then continue to payment for AI analysis ($4.99). After payment,
                  you'll get access to download your report.
                </p>
                <div
                  className="mt-5 mx-auto max-w-xl rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-left"
                  data-testid="photo-upload-handoff"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex items-center gap-1.5 shrink-0 text-primary mt-0.5">
                      <Camera className="h-5 w-5" />
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">Have photos or documents about the issue?</p>
                      <p className="text-sm text-muted-foreground mt-1">
                        Tap Review first. On the next step you can photograph the problem or the work order, or attach
                        files, before you pay. Attachments are optional.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
          </div>
        </div>
      </div>
    </section>
  );
};

export default DiagnosticForm;
