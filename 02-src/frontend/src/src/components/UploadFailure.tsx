import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** One file that did not make it, why, and the two things to do about it. */
const UploadFailure = ({ name, reason, onRetry, onRemove }: {
  name: string; reason: string; onRetry: () => void; onRemove: () => void;
}) => (
  <li role="alert" className="rounded border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm">
    <p className="flex items-start gap-2 font-medium">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
      <span className="min-w-0 break-words">{name} is not attached. {reason}</span>
    </p>
    <div className="mt-1 flex gap-2">
      <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={onRetry}>Try again</Button>
      <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={onRemove}>Remove</Button>
    </div>
  </li>
);

export default UploadFailure;
