import "../styles/manual.css";
import { lazy, Suspense, useEffect, useState } from "react";
import Header from "@/components/Header";
import Hero from "@/components/Hero";
import HowItWorks from "@/components/HowItWorks";
import DiagnosticForm from "@/components/DiagnosticForm";
import SampleReports from "@/components/SampleReports";
import Pricing from "@/components/Pricing";
import Footer from "@/components/Footer";
import type { FormData } from "@/components/DiagnosticForm";
import { loadDraft } from "@/lib/draft";
import { load } from "@/lib/page";

const DiagnosticReview = lazy(() => load(() => import("@/components/DiagnosticReview")));
const PaymentSuccess = lazy(() => load(() => import("@/components/PaymentSuccess")));

const Index = ({ initialEquipmentType }: { initialEquipmentType?: string }) => {
  const [currentStep, setCurrentStep] = useState<"form" | "review" | "success">("form");
  // A draft for other equipment does not belong on this equipment's page.
  const [saved] = useState(() => {
    const draft = loadDraft();
    const type = draft?.formData.equipmentType;
    return !initialEquipmentType || !type || type === initialEquipmentType ? draft : null;
  });
  const [reviewOrder, setReviewOrder] = useState(saved?.reviewOrder ?? false);
  // The problem picked from the machine picture, on its way into the form.
  const [picked, setPicked] = useState<{ problem: string }>();
  const [formData, setFormData] = useState<FormData | null>(saved?.formData ?? null);

  // The browser may resolve a footer link before this lazy route mounts.
  useEffect(() => {
    const target = window.location.hash.slice(1);
    if (["diagnostic-form", "walkthrough", "how-it-works", "examples", "pricing", "shops"].includes(target)) {
      // Images still loading can interrupt a smooth scroll or push the target down.
      const jump = () => document.getElementById(target)?.scrollIntoView({ behavior: "instant" });
      jump();
      if (document.readyState !== "complete") {
        window.addEventListener("load", jump, { once: true });
        return () => window.removeEventListener("load", jump);
      }
    }
  }, []);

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
      <main>
      {currentStep === "form" && <Hero equipmentType={initialEquipmentType} onStart={(review, problem) => {
        setReviewOrder(review);
        if (problem) setPicked({ problem });
        requestAnimationFrame(() => {
          const form = document.getElementById("diagnostic-form");
          form?.focus({ preventScroll: true });
          form?.scrollIntoView();
        });
      }} />}

      {/* Product surface first — form is the product */}
      {currentStep === "form" && <DiagnosticForm picked={picked} reviewOrder={reviewOrder} onChangeReview={setReviewOrder} initialEquipmentType={initialEquipmentType} draft={formData} onFormSubmit={handleFormSubmit} />}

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
      <SampleReports />
      <Pricing />
      </main>
      <Footer localSections />
    </div>
  );
};

export default Index;
