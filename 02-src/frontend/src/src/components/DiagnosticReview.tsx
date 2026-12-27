import { acquisitionSource } from "@/lib/acquisition";
import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getEquipmentConfig } from "@/data/equipment-configs";
import { Edit } from "lucide-react";
import { startAnalysis } from "@/services/diagnostics";
import { useToast } from "@/components/ui/use-toast";
import FirstLook from "@/components/FirstLook";
import PhotoAttachPanel from "@/components/PhotoAttachPanel";
import DocumentAttachPanel from "@/components/DocumentAttachPanel";
import type { FormData } from "./DiagnosticForm";

// Stripe Checkout only. Whop membership UI is deferred (backend left intact).

interface DiagnosticReviewProps {
  formData: FormData;
  onEdit: () => void;
  onPaymentSuccess: () => void;
}

const DiagnosticReview = ({ formData, onEdit, onPaymentSuccess }: DiagnosticReviewProps) => {
  const diy = formData.reportFocus === "diy";
  const [isDataSaved, setIsDataSaved] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [evidenceToken, setEvidenceToken] = useState<string | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [paymentInitiated, setPaymentInitiated] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [photosBusy, setPhotosBusy] = useState(false);
  const [documentsBusy, setDocumentsBusy] = useState(false);
  // The server locks attachments once payment lands, so an upload still on its
  // way would be lost. Payment waits for it.
  const uploading = photosBusy || documentsBusy;
  const { toast } = useToast();
  const paymentSectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const src = "https://js.stripe.com/v3/buy-button.js";
    if (document.querySelector(`script[src="${src}"]`)) return;
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onerror = () => script.remove();
    document.head.appendChild(script);
  }, []);

  // Handle payment success and trigger analysis
  const handlePaymentSuccess = async () => {
    if (!submissionId) return;

    try {
      console.log("Payment successful, starting analysis for:", submissionId);

      // Convert form data to the format expected by the analysis function
      const diagnosticData = {
        make: formData.make,
        model: formData.model,
        year: formData.year,
        equipmentType: formData.equipmentType,
        soundSummary: formData.soundSummary || "",
        problemDescription: formData.problemDescription,
        errorCodes: formData.errorCodes,
        symptoms: formData.symptoms,
        urgencyLevel: formData.urgencyLevel,
        shopQuoteAmount: formData.shopQuoteAmount,
        shopLaborRate: formData.shopLaborRate,
        // Add other relevant fields
      };

      // Start the analysis via the self-hosted backend
      const analysisResult = await startAnalysis(submissionId, diagnosticData);

      if (analysisResult.success) {
        toast({
          title: "Analysis Complete!",
          description: "Your diagnostic report is ready. Redirecting to download...",
        });

        // Trigger success callback to parent component
        // Backend handles status updates via SQLite
        onPaymentSuccess();
      } else {
        throw new Error(analysisResult.error || 'Analysis failed');
      }
    } catch (error) {
      console.error("Error during analysis:", error);
      toast({
        title: "Analysis Error",
        description: error instanceof Error ? error.message : "Failed to analyze diagnostic data",
        variant: "destructive",
      });
    }
  };

  // Save diagnostic data when component mounts
  useEffect(() => {
    const saveData = async () => {
      try {
        setIsProcessing(true);

        // Validate required fields before submission
        if (!formData.fullName || !formData.email || !formData.equipmentType) {
          throw new Error("Missing required fields: name, email, or equipment type");
        }

        // Generate request ID for tracking
        const reqId = crypto.randomUUID();

        // Build complete payload with ALL fields (per persistence rules)
        const payload = {
          equipmentType: formData.equipmentType ?? "",
          make: formData.make ?? "",
          model: formData.model || "Unknown",
          year: formData.year ?? "",
          mileageHours: formData.mileageHours ?? "",
          serialNumber: formData.serialNumber ?? "",
          errorCodes: formData.errorCodes ?? "",
          // Backend expects symptoms as a string, not array
          symptoms: Array.isArray(formData.symptoms) ? formData.symptoms.join(", ") : (formData.symptoms || ""),
          whenStarted: formData.whenStarted ?? "",
          frequency: formData.frequency ?? "",
          urgencyLevel: formData.urgencyLevel ?? "normal",
          locationEnvironment: formData.locationEnvironment ?? "",
          usagePattern: formData.usagePattern ?? "",
          equipmentDetails: formData.equipmentDetails || "",
          soundSummary: formData.soundSummary || "",
          reportFocus: formData.reportFocus,
          // Only a do-it-yourself guide uses these, so other orders leave them out.
          ...(diy && { diyExperience: formData.diyExperience || "", diyTools: formData.diyTools || "" }),
          problemDescription: formData.problemDescription.trim() ||
            (formData.reportFocus === "work_order" ? formData.shopRecommendation.trim() : ""),
          previousRepairs: formData.previousRepairs ?? "",
          modifications: formData.modifications ?? "",
          troubleshootingSteps: formData.troubleshootingSteps ?? "",
          shopQuoteAmount: formData.shopQuoteAmount ?? "",
          shopLaborRate: formData.shopLaborRate ?? "",
          shopRecommendation: formData.shopRecommendation ?? "",
          fullName: formData.fullName ?? "",
          email: formData.email ?? "",
          phone: formData.phone ?? ""
        };

        // Prepare full submission data
        const submissionRequest = {
          acquisitionSource: acquisitionSource(),
          payload,
          priceCents: 499,
          status: 'pending',
          reqId,
          userAgent: navigator.userAgent,
          clientIp: '' // Will be set by backend
        };

        console.log("Saving data via API Gateway...", {
          phase: 'saveSubmission',
          reqId,
          payloadKeys: Object.keys(payload),
          keyCount: Object.keys(payload).length
        });

        // Call backend endpoint (empty base = same-origin; Caddy proxies API paths)
        const apiGatewayUrl = import.meta.env.VITE_API_GATEWAY_URL || import.meta.env.VITE_API_BASE || '';
        const apiKey = import.meta.env.VITE_API_KEY || '';

        const response = await fetch(`${apiGatewayUrl}/saveSubmission`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(apiKey ? { 'x-api-key': apiKey } : {}),
            'x-dp-reqid': reqId
          },
          body: JSON.stringify(submissionRequest)
        });

        if (!response.ok) {
          const errorText = await response.text();
          console.error('Save failed:', {
            phase: 'saveSubmission',
            status: 'error',
            reqId,
            httpCode: response.status,
            error: errorText
          });
          // Show the customer a plain-language message; keep the raw backend
          // response in the console only (never render JSON at the pay step).
          const friendly =
            response.status === 503
              ? "We can't write reports right now, so we've paused payment. You haven't been charged. Keep this tab open and try again later. Your answers will still be here."
              : response.status === 400
              ? "Please go back and describe the problem (or select at least one symptom) before continuing."
              : "We couldn't save your submission. Please try again in a moment.";
          throw new Error(friendly);
        }

        const result = await response.json();
        const submissionId = result.submissionId;
        const accessToken = result.evidenceToken;
        if (!accessToken || typeof accessToken !== 'string') {
          throw new Error("We couldn't initialize secure attachment access. Please try again.");
        }

        console.log("Data saved successfully via API Gateway", {
          phase: 'saveSubmission',
          status: 'ok',
          reqId,
          submissionId,
          payloadKeys: Object.keys(payload)
        });

        // Store debugging info in window for verification
        window.__dp_lastPayload = {
          reqId,
          submissionId,
          payloadKeys: Object.keys(payload),
          ts: new Date().toISOString()
        };

        // Store the submission ID and request ID for payment processing
        setSubmissionId(submissionId);
        setEvidenceToken(accessToken);
        window.__dp_reqId = reqId;
        setIsDataSaved(true);
        setSaveError(null);

        toast({
          title: "Data Saved Successfully",
          description:
            "Your diagnostic information has been saved. You can now proceed with payment.",
        });

      } catch (error: unknown) {
        const errorObj = error as Error;
        console.error("Critical error during data save:", errorObj);
        console.error("Error details:", JSON.stringify(errorObj, null, 2));
        console.error("Form data state:", {
          hasRequiredFields: !!(formData.fullName && formData.email && formData.equipmentType),
          formDataKeys: Object.keys(formData),
        });

        // Provide specific error messages based on error type
        let errorMessage = "Unknown error occurred. Please try again.";

        if (errorObj?.message?.includes("row-level security")) {
          errorMessage = "Permission error: Unable to save data. Please refresh and try again.";
        } else if (errorObj?.message?.includes("required fields")) {
          errorMessage = "Please fill in all required fields before proceeding.";
        } else if (errorObj?.message?.includes("Database error")) {
          errorMessage = errorObj.message;
        } else if (errorObj?.message) {
          errorMessage = errorObj.message;
        }

        toast({
          title: "Unable to Save Data",
          description: errorMessage,
          variant: "destructive",
        });

        // Reset processing state so user can try again
        setIsDataSaved(false);
        setSaveError(errorMessage);
      } finally {
        setIsProcessing(false);
      }
    };

    saveData();
  }, [formData, toast]);

  return (
    <section id="diagnostic-form" className="py-14 md:py-16 border-b border-border/70">
      <div className="container mx-auto px-4">
        <div className="checkout-layout">
          <div className="checkout-intro">
            <h2 className="section-title mb-4">
              Confirm your details
            </h2>
            <p className="text-muted-foreground leading-relaxed">
              Review the details before you attach photos or work orders. You can edit your answers before paying.
            </p>
          </div>

          <div className="checkout-details">
          <Card className="shadow-none mb-5">
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                Your submission
                <Button variant="outline" size="sm" onClick={onEdit}>
                  <Edit className="h-4 w-4 mr-2" />
                  Edit
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <dl className="review-fields">
                {[
                  ["Equipment", getEquipmentConfig(formData.equipmentType)?.displayName || formData.equipmentType],
                  ["Model", [formData.year, formData.make, formData.model].filter(Boolean).join(" ")],
                  ["Mileage / hours", formData.mileageHours],
                  ["Serial number", formData.serialNumber],
                  ["Details", formData.equipmentDetails],
                  ["Problem", formData.problemDescription],
                  ["Symptoms", formData.symptoms?.join(", ")],
                  ["Error codes", formData.errorCodes],
                  ["First noticed", formData.whenStarted],
                  ["Frequency", formData.frequency],
                  ["Urgency", formData.urgencyLevel],
                  ["Environment", formData.locationEnvironment],
                  ["Usage", formData.usagePattern],
                  ["Previous repairs", formData.previousRepairs],
                  ["Modifications", formData.modifications],
                  ["Tests so far", formData.troubleshootingSteps],
                  ["Shop quote", formData.shopQuoteAmount],
                  ["Labor rate per hour", formData.shopLaborRate],
                  ["Recommendation", formData.shopRecommendation],
                  ["Sound measurements", formData.soundSummary],
                  ["Name", formData.fullName],
                  ["Email", formData.email],
                  ["Phone", formData.phone],
                ].map(([key, value]) => value && (
                  <div key={String(key)}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <div className="mb-6"><FirstLook data={formData} /></div>

          {!diy && <details className="mb-6 rounded-lg border p-5">
            <summary className="cursor-pointer font-semibold">Your free shop conversation starter</summary>
            <p className="my-3 text-sm">Share this with your service advisor. Check your description for personal information before sharing.</p>
            <textarea readOnly className="w-full rounded border bg-muted p-3 text-sm" rows={8}
              aria-label="Shop conversation starter" onFocus={event => event.target.select()}
              value={[`I'd like help with my ${[formData.year, formData.make, formData.model].filter(Boolean).join(" ") || formData.equipmentType}.`,
                formData.problemDescription, String(formData.symptoms || ""),
                formData.errorCodes && `Codes: ${formData.errorCodes}`,
                "What would you test first, and how much does diagnosis cost?",
                "Please separate urgent work from routine maintenance and itemize parts and labor. Call me before starting repairs."
              ].filter(Boolean).join("\n")} />
            <p className="text-sm">Select the text to copy it. The paid PDF adds possible causes, estimated costs and specific questions for your case.</p>
          </details>}
          <p className="mb-4 text-sm text-muted-foreground">Editing creates a new submission. Attach photos and documents after your final edits.</p>
          {isDataSaved && submissionId && evidenceToken && (
            <div className="mb-6 space-y-4">
              {formData.reportFocus === "work_order" && <DocumentAttachPanel submissionId={submissionId} evidenceToken={evidenceToken} onBusyChange={setDocumentsBusy} />}
              <PhotoAttachPanel submissionId={submissionId} evidenceToken={evidenceToken} onBusyChange={setPhotosBusy} />
              {formData.reportFocus !== "work_order" && <DocumentAttachPanel submissionId={submissionId} evidenceToken={evidenceToken} onBusyChange={setDocumentsBusy} />}
            </div>
          )}

          </div>
          {/* Payment Section — Stripe $4.99 only */}
          <Card ref={paymentSectionRef} className="checkout-total">
            <CardContent className="p-6">
              <div className="text-center">
                <h3>{formData.reportFocus === "work_order" ? "Work order review" : diy ? "Do-it-yourself report" : "One diagnostic report"}</h3>
                <p className="checkout-price">$4.99</p>
                <p className="text-muted-foreground">One-time payment through Stripe</p>
                <ul className="checkout-items">
                  {(diy
                    ? ["Likely causes, ranked", "Safe checks to do now, without touching the machine", "What each hands-on test can show", "An overview of the repair: tools, parts, time and dangers", "A PDF of the whole report"]
                    : ["15-section PDF for your equipment", "Likely causes and estimated costs", "Questions to take to your shop"]
                  ).map((item) => <li key={item}>{item}</li>)}
                </ul>
                {saveError ? (
                  <div className="space-y-4">
                    <div className="text-destructive text-sm bg-destructive/10 p-3 rounded-lg">
                      <p className="font-medium">Unable to proceed with payment</p>
                      <p>{saveError}</p>
                    </div>
                    <Button
                      onClick={onEdit}
                      variant="outline"
                      className="w-full"
                    >
                      Return to form
                    </Button>
                  </div>
                ) : isDataSaved && submissionId ? (
                  <div className="space-y-4">
                    {/* Env vars win so a Stripe account swap only needs a rebuild with new
                        VITE_STRIPE_* values; publishable keys are public, so a hardcoded
                        fallback to the current live account is acceptable. */}
                    <p role="status" className={uploading ? "text-sm font-medium" : "sr-only"}>
                      {uploading ? "Finishing your upload. You can pay as soon as it's done." : ""}
                    </p>
                    <div data-testid="pay" className={uploading ? "opacity-40" : ""} {...(uploading ? { inert: "" } : {})}>
                    <stripe-buy-button
                      client-reference-id={submissionId}
                      buy-button-id={import.meta.env.VITE_STRIPE_BUY_BUTTON_ID || "buy_btn_1SC6LyJfyCDmId8XPHZozmzJ"}
                      publishable-key={import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || "pk_live_51RgbAkJfyCDmId8XfY0H7dLS8v2mjL6887WNfScroA9v6ggvcPbXSQUjrLkY2dVZh26QdbcS3nXegFKnf6C6RMEb00po2qC8Fg"}
                    >
                    </stripe-buy-button>
                    </div>
                    <div className="text-center space-y-2">
                      <p className="text-xs text-muted-foreground">
                        Submission ID: {submissionId || "Not generated"}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div role="status" className="text-muted-foreground">
                    {isProcessing ? "Saving your data..." : "Preparing payment..."}
                  </div>
                )}
                <p className="text-sm mt-4">
                  <strong>Your money back.</strong> If we can&apos;t deliver your report, we refund you
                  automatically. Not satisfied? Email support@diagnosticpro.io within 30 days for a full refund.
                </p>
                <p className="text-xs text-muted-foreground mt-4">
                  After payment, your report opens on the next page. We also email you a private link to it.
                </p>
                <div className="text-xs text-muted-foreground mt-2">
                  By purchasing, you agree to our{" "}
                  <a href="/terms" className="underline hover:text-primary">
                    Terms of Service
                  </a>{" "}
                  and{" "}
                  <a href="/privacy" className="underline hover:text-primary">
                    Privacy Policy
                  </a>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
};

export default DiagnosticReview;
