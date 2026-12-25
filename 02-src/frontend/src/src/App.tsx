import { Suspense } from "react";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import ErrorBoundary from "@/components/ErrorBoundary";
import LoadingSpinner from "@/components/LoadingSpinner";
import { RouteSeo } from "@/components/RouteSeo";
import { page } from "@/lib/page";

// Lazy load all routes for better performance
const Index = page(() => import("./pages/Index"));
const RepairQuestions = page(() => import("./pages/RepairQuestions"));
const Shops = page(() => import("./pages/Shops"));
const About = page(() => import("./pages/About"));
const Terms = page(() => import("./pages/Terms"));
const Privacy = page(() => import("./pages/Privacy"));
const AcceptableUse = page(() => import("./pages/AcceptableUse"));
const NotFound = page(() => import("./pages/NotFound"));
const PaymentSuccess = page(() => import("./components/PaymentSuccess"));
const Report = page(() => import("./pages/Report"));
const ShopReport = page(() => import("./pages/ShopReport"));
const SampleReport = page(() => import("./pages/SampleReport"));
const EquipmentLanding = page(() => import("./pages/EquipmentLanding"));
// Whop OAuth callback kept for later; route not linked from the public UI.
const AuthCallback = page(() => import("./pages/AuthCallback"));

// Optimized QueryClient configuration
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 10, // 10 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// The pages the build writes out ahead of time.
const readyMade = [
  [/^\/$/, Index],
  [/^\/questions(?:\/[^/]+)?\/?$/, RepairQuestions],
  [/^\/shops\/?$/, Shops],
  [/^\/about\/?$/, About],
  [/^\/terms\/?$/, Terms],
  [/^\/privacy\/?$/, Privacy],
  [/^\/acceptable-use\/?$/, AcceptableUse],
  [/^\/equipment\/[^/]+\/?$/, EquipmentLanding],
] as const;

/** Loads the page at this address, so it can replace its ready-made copy in one step. */
export const preloadPage = async (path: string) => {
  await readyMade.find(([address]) => address.test(path))?.[1].preload();
};

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Sonner
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            duration: 4000,
          }}
        />
        <BrowserRouter>
          <RouteSeo />
          <Suspense fallback={<LoadingSpinner />}>
            <Routes>
              <Route path="/" element={<Index />} />
              <Route path="/questions/:slug?" element={<RepairQuestions />} />
              <Route path="/shops" element={<Shops />} />
              <Route path="/about" element={<About />} />
              <Route path="/terms" element={<Terms />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/acceptable-use" element={<AcceptableUse />} />
              <Route path="/success" element={<PaymentSuccess />} />
              <Route path="/payment-success" element={<PaymentSuccess />} />
              <Route path="/report/:reportId" element={<Report />} />
              <Route path="/report/:reportId/shop" element={<ShopReport />} />
              <Route path="/sample/:slug" element={<SampleReport />} />
              <Route path="/equipment/:equipmentSlug" element={<EquipmentLanding />} />
              <Route path="/auth/callback" element={<AuthCallback />} />
              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
