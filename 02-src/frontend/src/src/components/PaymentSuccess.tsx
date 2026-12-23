import { useState, useEffect, useRef } from "react";
import { CheckCircle, Clock, AlertCircle, RefreshCw } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/use-toast";
import { clearDraft } from "@/lib/draft";
import { FAILURE_COPY, fetchPdfUrls, isFailure, reportLink } from "@/services/reports";

const PaymentSuccess = () => {
  const [status, setStatus] = useState<string>('checking');
  const [diagnosticId, setDiagnosticId] = useState<string>('');
  const [downloadUrl, setDownloadUrl] = useState<string>('');
  const [viewUrl, setViewUrl] = useState<string>('');
  const [privateLink, setPrivateLink] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const { toast } = useToast();
  const pollingRef = useRef<boolean>(false);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const sessionId = urlParams.get('session_id');
    const submissionId = urlParams.get('submission_id');
    if (sessionId || submissionId) clearDraft(); // this order is placed

    if (sessionId) {
      // New Buy Button flow: session_id → /checkout/session → client_reference_id
      if (!pollingRef.current) {
        pollingRef.current = true;
        fetchSubmissionIdFromSession(sessionId);
      }
    } else if (submissionId) {
      // Old address without proof of payment: the report page explains.
      window.location.replace(`/report/${encodeURIComponent(submissionId)}`);
    } else {
      setStatus('error');
      setErrorMessage('Open the original checkout link or contact support@diagnosticpro.io for help.');
    }
  }, []);

  const fetchSubmissionIdFromSession = async (sessionId: string) => {
    // Empty base = same-origin relative path (self-host: Caddy proxies API paths)
    const API_BASE = import.meta.env.VITE_API_GATEWAY_URL || import.meta.env.VITE_API_BASE || '';
    const API_KEY = import.meta.env.VITE_API_KEY || '';
    // The order is confirmed when Stripe's message reaches us, usually in seconds.
    const MAX_RETRIES = 30;
    const RETRY_DELAY = 2000; // 2 seconds

    setStatus('checking');

    for (let retryCount = 0; retryCount < MAX_RETRIES; retryCount++) {
      try {

        const response = await fetch(
          `${API_BASE}/checkout/session?id=${encodeURIComponent(sessionId)}`,
          {
            method: 'GET',
            headers: API_KEY ? { 'x-api-key': API_KEY } : {}
          }
        );

        console.log('📡 Response status:', response.status);

        if (response.ok) {
          const data = await response.json();

          // Accept either submissionId or client_reference_id
          const submissionId = data.submissionId || data.client_reference_id;

          if (submissionId && data.reportKey) {
            setDiagnosticId(submissionId);
            setPrivateLink(reportLink(submissionId, data.reportKey));
            startAutoDownload(submissionId, data.reportKey);
            return;
          }
        }

        // If no submission found or request failed, wait and retry
        if (retryCount < MAX_RETRIES - 1) {
          console.log(`⏳ Retrying in ${RETRY_DELAY / 1000} seconds...`);
          await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
          continue;
        } else {
          throw new Error('Session not ready after retries');
        }

      } catch (error) {
        console.error(`❌ Attempt ${retryCount + 1} failed:`, error);

        if (retryCount >= MAX_RETRIES - 1) {
          setStatus('error');
          setErrorMessage('We have not received the payment confirmation yet. Refresh this page in a minute. If it still does not open, email support@diagnosticpro.io.');
          return;
        }

        // Wait before retrying
        if (retryCount < MAX_RETRIES - 1) {
          await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
        }
      }
    }
  };

  const startAutoDownload = async (submissionId: string, key: string) => {
    // A report takes 1–3 minutes, longer when the server has to try again. Ten
    // minutes covers all three tries; three seconds stays under the rate limit.
    const MAX_ATTEMPTS = 200;
    const INTERVAL_MS = 3000;

    setStatus('polling');

    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      try {
        const response = await fetchPdfUrls(submissionId, key);

        if (response.ok) {
          const data = await response.json();

          if (data.downloadUrl && data.viewUrl) {
            setDownloadUrl(data.downloadUrl);
            setViewUrl(data.viewUrl);
            setStatus('ready');

            // Auto-download
            window.location.href = data.downloadUrl;

            toast({
              title: "Report Ready!",
              description: "Your download should start automatically.",
            });
            return;
          }
        } else {
          const { status: orderStatus } = await response.json();
          if (isFailure(orderStatus)) {
            setStatus(orderStatus);
            return;
          }
        }
      } catch (error) {
        console.error(`Attempt ${i + 1} failed:`, error);
      }

      await new Promise(resolve => setTimeout(resolve, INTERVAL_MS));
    }

    // Max attempts reached
    setStatus('timeout');
    setErrorMessage('Your order is saved and your report is still being written. Refresh this page to check again.');
  };

  const getStatusInfo = () => {
    if (isFailure(status)) {
      return { icon: <AlertCircle className="h-8 w-8 text-red-500" />, ...FAILURE_COPY[status] };
    }
    switch (status) {
      case 'ready':
        return {
          icon: <CheckCircle className="h-8 w-8 text-green-500" />,
          title: "Report Ready!",
          description: "Your diagnostic report is downloading automatically.",
        };
      case 'polling':
        return {
          icon: <RefreshCw className="h-8 w-8 text-blue-500 animate-spin" />,
          title: "Writing your report",
          description: "This usually takes 1 to 3 minutes. It will appear here, and we will email you the link.",
        };
      case 'timeout':
        return {
          icon: <Clock className="h-8 w-8 text-yellow-500" />,
          title: "Taking longer than usual",
          description: errorMessage || "Report generation is taking longer than expected.",
        };
      case 'error':
        return {
          icon: <AlertCircle className="h-8 w-8 text-red-500" />,
          title: "We couldn’t open your report",
          description: errorMessage || "Unable to retrieve report.",
        };
      case 'checking':
      default:
        return {
          icon: <Clock className="h-8 w-8 text-muted-foreground" />,
          title: "Checking Status...",
          description: "Verifying your payment and report status.",
        };
    }
  };

  const statusInfo = getStatusInfo();

  return (
    <section className="delivery-page">
      <div className="container mx-auto px-4">
        <div className="max-w-2xl mx-auto text-center">
          <a href="/" className="delivery-brand">Diagnostic<span>Pro</span></a>
          <Card className="delivery-paper mb-6">
            <CardContent className="p-6 sm:p-10">
              <div role="status" aria-atomic="true">
                <div className="flex justify-center mb-5">{statusInfo.icon}</div>
                <h1>{statusInfo.title}</h1>
                <p className="text-muted-foreground my-5">{statusInfo.description}</p>
              </div>
              {diagnosticId && (
                <div className="bg-muted p-4 rounded-lg mb-4">
                  <p className="text-sm font-medium">Submission ID:</p>
                  <p className="text-sm font-mono">{diagnosticId}</p>
                </div>
              )}

              {privateLink && status === 'ready' && (
                <a href={privateLink} className="mb-4 inline-flex min-h-12 items-center px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-md hover:bg-primary-hover">
                  Open your report
                </a>
              )}

              {privateLink && !isFailure(status) && (
                <p className="mb-4 text-sm">
                  <a className="underline font-medium" href={privateLink}>Your private report link</a>{" "}
                  <span className="text-muted-foreground">Save it to come back later. Anyone who has it can open the report.</span>
                </p>
              )}

              {status === 'ready' && viewUrl && (
                <div className="mt-4 flex flex-wrap gap-3 items-center justify-center">
                  {downloadUrl && <a className="underline py-3" href={downloadUrl}>Download PDF</a>}
                  <a
                    href={viewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline py-3"
                  >
                    View Report in Browser
                  </a>
                </div>
              )}

              {status === 'timeout' && (
                <div className="mt-4">
                  <Button
                    onClick={() => window.location.reload()}
                    variant="outline"
                    size="lg"
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Refresh Page
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex gap-3 justify-center">
            <Button onClick={() => (window.location.href = "/")} variant="outline" size="lg">
              Return to Home
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
};

export default PaymentSuccess;
