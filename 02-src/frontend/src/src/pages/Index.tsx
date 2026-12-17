import { lazy, Suspense, useState } from "react";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import ProblemSection from "@/components/ProblemSection";
import HowItWorks from "@/components/HowItWorks";
import DiagnosticForm from "@/components/DiagnosticForm";
import SuccessStories from "@/components/SuccessStories";
import Pricing from "@/components/Pricing";
import Footer from "@/components/Footer";
import type { FormData } from "@/components/DiagnosticForm";

const DiagnosticReview = lazy(() => import("@/components/DiagnosticReview"));
const PaymentSuccess = lazy(() => import("@/components/PaymentSuccess"));

const Index = ({ initialEquipmentType }: { initialEquipmentType?: string }) => {
  const [currentStep, setCurrentStep] = useState<"form" | "review" | "success">("form");
  const [formData, setFormData] = useState<FormData | null>(null);

  const handleFormSubmit = (data: FormData) => {
    setFormData(data);
    setCurrentStep("review");
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const handleEdit = () => {
    setCurrentStep("form");
    requestAnimationFrame(() => document.getElementById("diagnostic-form")?.scrollIntoView());
  };

  const handlePaymentSuccess = () => {
    setCurrentStep("success");
  };

  return (
    <div className="min-h-screen bg-background">
      <Header showPartner={false} localSections />
      {currentStep === "form" && <Hero />}

      {/* Product surface first — form is the product */}
      {currentStep === "form" && <DiagnosticForm initialEquipmentType={initialEquipmentType} draft={formData} onFormSubmit={handleFormSubmit} />}

      <Suspense fallback={<p role="status" className="min-h-screen p-12">Loading report details…</p>}>
        {currentStep === "review" && formData && (
          <DiagnosticReview
            formData={formData}
            onEdit={handleEdit}
            onPaymentSuccess={handlePaymentSuccess}
          />
        )}

        {currentStep === "success" && <PaymentSuccess />}
      </Suspense>

      <HowItWorks />
      <ProblemSection />
      <SuccessStories />
      <Pricing />
      <Footer />
    </div>
  );
};

export default Index;
